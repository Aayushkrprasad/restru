import { Router } from 'express';
import { KitchenTicket, Order, Payment, Restaurant, Table } from '../models';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth';
import { offlinePaymentSchema, updateOrderStatusSchema } from '../utils/validators';
import {
  canRoleTransitionTo,
  canTransitionOrder,
  computeCustomerStatus,
} from '../utils/orderState';
import { HttpError } from '../middleware/errorHandler';
import { emitKitchenTicket, emitOrderUpdate } from '../services/realtime';
import { recordAudit } from '../services/audit';
import { assignInvoiceNumber } from '../services/paymentSettlement';
import { generateOpaqueToken } from '../utils/crypto';

export const staffRouter = Router();

staffRouter.use(requireAuth);

function decorateOrder(orderDoc: { toObject(): Record<string, unknown> }) {
  const obj = orderDoc.toObject();
  return {
    ...obj,
    customerDisplayStatus: computeCustomerStatus(
      obj.status as never,
      obj.paymentMode as never,
      obj.paymentStatus as never,
    ),
  };
}

// Kitchen tickets endpoint — strictly shows Admin-approved orders!
staffRouter.get('/kitchen-tickets', async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = req.user!;
    const includePending = req.query.includePending === 'true' && user.role === 'ADMIN';
    const filter: Record<string, unknown> = { restaurantId: user.restaurantId };

    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      filter.kitchenStatus = {
        $in: req.query.status.split(',').map((s) => s.trim().toUpperCase()),
      };
    } else if (!includePending) {
      filter.kitchenStatus = {
        $in: ['APPROVED', 'PREPARING', 'READY', 'SERVED'],
      };
    }

    const tickets = await KitchenTicket.find(filter).sort({ orderTime: 1 }).limit(150);
    res.json({ tickets });
  } catch (err) {
    next(err);
  }
});

// List full orders (for Admin/Billing and Kitchen reference)
staffRouter.get('/orders', async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = req.user!;
    const filter: Record<string, unknown> = { restaurantId: user.restaurantId };

    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      filter.status = {
        $in: req.query.status.split(',').map((s) => s.trim().toUpperCase()),
      };
    }
    if (typeof req.query.paymentStatus === 'string' && req.query.paymentStatus.trim()) {
      filter.paymentStatus = req.query.paymentStatus.trim().toUpperCase();
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = req.query.search.trim();
      filter.$or = [
        { orderCode: { $regex: q, $options: 'i' } },
        { tableNumber: { $regex: q, $options: 'i' } },
        { invoiceNumber: { $regex: q, $options: 'i' } },
        { transactionId: { $regex: q, $options: 'i' } },
      ];
    }

    const limit = Math.min(Number(req.query.limit || 150), 300);
    const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(limit);
    res.json({ orders: orders.map(decorateOrder) });
  } catch (err) {
    next(err);
  }
});

// Get single order with linked kitchen ticket + payment history
staffRouter.get('/orders/:orderId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = req.user!;
    const order = await Order.findOne({
      _id: req.params.orderId,
      restaurantId: user.restaurantId,
    });
    if (!order) throw new HttpError(404, 'Order not found');
    const [payments, kitchenTicket] = await Promise.all([
      Payment.find({ orderId: order._id }).sort({ createdAt: -1 }),
      KitchenTicket.findOne({ orderId: order._id }),
    ]);
    res.json({ order: decorateOrder(order), payments, kitchenTicket });
  } catch (err) {
    next(err);
  }
});

// Update order & linked kitchen ticket status (synchronizes across ALL 3 panels instantly!)
staffRouter.patch('/orders/:orderId/status', async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = req.user!;
    const parsed = updateOrderStatusSchema.parse(req.body);
    const order = await Order.findOne({
      _id: req.params.orderId,
      restaurantId: user.restaurantId,
    });
    if (!order) throw new HttpError(404, 'Order not found');

    if (!canRoleTransitionTo(user.role, parsed.status)) {
      throw new HttpError(
        403,
        `Role ${user.role} cannot transition order to ${parsed.status}`,
      );
    }
    if (!canTransitionOrder(order.status, parsed.status)) {
      throw new HttpError(
        400,
        `Invalid transition from ${order.status} to ${parsed.status}`,
      );
    }
    if (
      (parsed.status === 'REJECTED' || parsed.status === 'CANCELLED') &&
      (!parsed.reason || parsed.reason.trim().length < 3)
    ) {
      throw new HttpError(400, `A reason is required when marking an order ${parsed.status}`);
    }
    if (parsed.status === 'COMPLETED' && order.paymentStatus !== 'PAID') {
      throw new HttpError(400, 'Order must be PAID before closing/completing the bill');
    }

    const previousStatus = order.status;
    const now = new Date();
    order.status = parsed.status;

    if (parsed.status === 'REJECTED') order.rejectionReason = parsed.reason;
    if (parsed.status === 'CANCELLED') order.cancelReason = parsed.reason;
    if (parsed.status === 'SERVED') order.servedAt = now;
    if (parsed.status === 'COMPLETED') {
      order.closedAt = now;
      if (!order.invoiceNumber) {
        order.invoiceNumber = await assignInvoiceNumber(user.restaurantId);
      }
    }

    // Mirror status onto linked KitchenTicket
    const nextKitchenStatus =
      parsed.status === 'COMPLETED' ? 'SERVED' : parsed.status;
    order.kitchenStatus = nextKitchenStatus as never;

    order.statusHistory.push({
      status: parsed.status,
      byRole: user.role,
      byUserId: user.sub as never,
      byUserName: user.name,
      reason:
        parsed.status === 'SERVED' && order.paymentStatus !== 'PAID'
          ? 'Food served — bill is now PAYMENT PENDING'
          : parsed.reason,
      at: now,
    });
    await order.save();

    const ticketUpdate: Record<string, unknown> = { kitchenStatus: nextKitchenStatus };
    if (parsed.status === 'APPROVED') ticketUpdate.acceptedAt = now;
    if (parsed.status === 'PREPARING') ticketUpdate.preparingAt = now;
    if (parsed.status === 'READY') ticketUpdate.readyAt = now;
    if (parsed.status === 'SERVED') ticketUpdate.servedAt = now;
    if (parsed.status === 'REJECTED') ticketUpdate.rejectionReason = parsed.reason;

    const ticket = await KitchenTicket.findOneAndUpdate(
      { orderId: order._id },
      { $set: ticketUpdate },
      { new: true },
    );

    // Sync table occupancy state
    const activeOrdersAtTable = await Order.countDocuments({
      tableId: order.tableId,
      status: { $nin: ['COMPLETED', 'REJECTED', 'CANCELLED'] },
    });
    if (activeOrdersAtTable === 0) {
      await Table.findByIdAndUpdate(order.tableId, { currentStatus: 'AVAILABLE' });
    } else if (parsed.status === 'SERVED' && order.paymentStatus !== 'PAID') {
      await Table.findByIdAndUpdate(order.tableId, { currentStatus: 'BILLING' });
    }

    await recordAudit({
      restaurantId: user.restaurantId,
      actorId: user.sub,
      actorName: user.name,
      actorRole: user.role,
      action: `ORDER_${parsed.status}`,
      entityType: 'Order',
      entityId: order._id.toString(),
      summary: `${order.orderCode} moved ${previousStatus} → ${parsed.status}${parsed.reason ? ` (${parsed.reason})` : ''}`,
      metadata: { previousStatus, nextStatus: parsed.status, reason: parsed.reason },
      ip: req.ip,
    });

    const decorated = decorateOrder(order);
    emitOrderUpdate('order:updated', decorated as never, {
      previousStatus,
      nextStatus: parsed.status,
    });
    if (ticket) {
      if (parsed.status === 'APPROVED') {
        // First time Kitchen sees this order! Push as created event so Kitchen chimes & displays immediately.
        emitKitchenTicket('kitchen_ticket:created', user.restaurantId, ticket.toObject());
      } else {
        emitKitchenTicket('kitchen_ticket:updated', user.restaurantId, ticket.toObject());
      }
    }

    res.json({ order: decorated, kitchenTicket: ticket });
  } catch (err) {
    next(err);
  }
});

// Authorized offline payment recording (Admin / Billing Panel ONLY)
staffRouter.post(
  '/orders/:orderId/offline-payment',
  requireRole('ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = req.user!;
      const parsed = offlinePaymentSchema.parse(req.body);

      const restaurant = await Restaurant.findById(user.restaurantId);
      if (!restaurant?.paymentSettings.allowOfflinePayments) {
        throw new HttpError(403, 'Offline payment recording is disabled in settings');
      }

      const order = await Order.findOne({
        _id: req.params.orderId,
        restaurantId: user.restaurantId,
      });
      if (!order) throw new HttpError(404, 'Order not found');
      if (order.status === 'REJECTED' || order.status === 'CANCELLED') {
        throw new HttpError(400, 'Cannot record payment for rejected/cancelled order');
      }
      if (order.paymentStatus === 'PAID') {
        throw new HttpError(409, 'Order is already paid');
      }

      const txnRef = parsed.receiptRef || `OFF-${order.orderCode}`;
      const payment = await Payment.create({
        restaurantId: order.restaurantId,
        orderId: order._id,
        orderCode: order.orderCode,
        provider: 'offline',
        method: parsed.method,
        amountPaise: order.pricing.totalPaise,
        currency: restaurant.currency || 'INR',
        status: 'SUCCEEDED',
        gatewayOrderId: `offline_${generateOpaqueToken(10)}`,
        gatewayPaymentId: txnRef,
        idempotencyKey: `offline_${order._id.toString()}`,
        receiptRef: txnRef,
        recordedByUserId: user.sub,
        recordedByName: user.name,
        note: parsed.note,
        verifiedAt: new Date(),
      });

      order.paymentStatus = 'PAID';
      order.paymentMethod = parsed.method;
      order.transactionId = txnRef;
      order.paidAt = new Date();
      if (!order.invoiceNumber) {
        order.invoiceNumber = await assignInvoiceNumber(user.restaurantId);
      }

      order.statusHistory.push({
        status: 'PAYMENT_SUCCESSFUL',
        byRole: user.role,
        byUserName: user.name,
        reason: `Offline payment settled (${parsed.method} · Ref: ${txnRef})`,
        at: new Date(),
      });
      await order.save();

      await recordAudit({
        restaurantId: user.restaurantId,
        actorId: user.sub,
        actorName: user.name,
        actorRole: user.role,
        action: 'OFFLINE_PAYMENT_RECORDED',
        entityType: 'Order',
        entityId: order._id.toString(),
        summary: `${user.name} recorded ${parsed.method} payment of ₹${(payment.amountPaise / 100).toFixed(2)} for ${order.orderCode}`,
        metadata: { method: parsed.method, receiptRef: txnRef, note: parsed.note },
        ip: req.ip,
      });

      const decorated = decorateOrder(order);
      emitOrderUpdate('payment:updated', decorated as never, {
        paymentId: payment._id.toString(),
        paymentStatus: 'PAID',
        transactionId: txnRef,
        paymentMethod: parsed.method,
        amountPaise: payment.amountPaise,
      });

      res.status(201).json({ order: decorated, payment });
    } catch (err) {
      next(err);
    }
  },
);

staffRouter.get('/tables', async (req: AuthenticatedRequest, res, next) => {
  try {
    const tables = await Table.find({ restaurantId: req.user!.restaurantId }).sort({
      tableNumber: 1,
    });
    res.json({ tables });
  } catch (err) {
    next(err);
  }
});

staffRouter.get(
  '/payments',
  requireRole('ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payments = await Payment.find({ restaurantId: req.user!.restaurantId })
        .sort({ createdAt: -1 })
        .limit(200);
      res.json({ payments });
    } catch (err) {
      next(err);
    }
  },
);
