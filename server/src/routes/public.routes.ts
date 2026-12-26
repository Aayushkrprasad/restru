import { Router } from 'express';
import {
  Category,
  KitchenTicket,
  MenuItem,
  Order,
  Payment,
  Restaurant,
  Table,
} from '../models';
import {
  cancelOrderSchema,
  createOrderSchema,
  initiatePaymentSchema,
} from '../utils/validators';
import { calculateBillTotals } from '../utils/money';
import { generateOpaqueToken } from '../utils/crypto';
import { canTransitionOrder, computeCustomerStatus } from '../utils/orderState';
import { HttpError } from '../middleware/errorHandler';
import {
  createRazorpayOrder,
  getPaymentGatewayStatus,
  isRazorpayConfigured,
  verifyRazorpayCheckoutSignature,
} from '../services/paymentProvider';
import { finalizeVerifiedPayment } from '../services/paymentSettlement';
import { emitKitchenTicket, emitOrderUpdate } from '../services/realtime';
import { recordAudit } from '../services/audit';

export const publicRouter = Router();

function serializeOrderWithCustomerStatus(
  orderDoc: { toObject(): Record<string, unknown> } | Record<string, unknown>,
) {
  const obj: Record<string, unknown> =
    typeof (orderDoc as { toObject?: () => Record<string, unknown> }).toObject === 'function'
      ? (orderDoc as { toObject(): Record<string, unknown> }).toObject()
      : (orderDoc as Record<string, unknown>);
  return {
    ...obj,
    customerDisplayStatus: computeCustomerStatus(
      obj.status as never,
      obj.paymentMode as never,
      obj.paymentStatus as never,
    ),
  };
}

publicRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'tableflow-api',
    paymentGateway: getPaymentGatewayStatus(),
    timestamp: new Date().toISOString(),
  });
});

publicRouter.get('/payment-status', (_req, res) => {
  res.json(getPaymentGatewayStatus());
});

// List tables for QR scanning entry page (real DB records only)
publicRouter.get('/demo-tables', async (_req, res, next) => {
  try {
    const restaurant = await Restaurant.findOne().select(
      'name slug tagline address openingHours rating userRatingsTotal currency',
    );
    if (!restaurant) {
      res.json({ restaurant: null, tables: [] });
      return;
    }
    const tables = await Table.find({ restaurantId: restaurant._id, active: true })
      .sort({ tableNumber: 1 })
      .select('tableNumber label zone capacity qrToken currentStatus');
    res.json({ restaurant, tables });
  } catch (err) {
    next(err);
  }
});

// Resolve scanned table QR token -> real restaurant info, table info, menu & active orders
publicRouter.get('/tables/:qrToken', async (req, res, next) => {
  try {
    const { qrToken } = req.params;
    const table = await Table.findOne({ qrToken, active: true });
    if (!table) {
      throw new HttpError(
        404,
        'Invalid or deactivated table QR code. Please contact restaurant staff.',
      );
    }

    const restaurant = await Restaurant.findById(table.restaurantId).select(
      'name slug tagline address phone email website openingHours rating userRatingsTotal photos gstNumber currency taxRates paymentSettings invoicePrefix',
    );
    if (!restaurant) throw new HttpError(404, 'Restaurant not found');

    const [categories, items, activeOrders] = await Promise.all([
      Category.find({ restaurantId: restaurant._id, active: true }).sort({
        sortOrder: 1,
        name: 1,
      }),
      MenuItem.find({ restaurantId: restaurant._id }).sort({ featured: -1, name: 1 }),
      Order.find({
        tableId: table._id,
        status: { $nin: ['COMPLETED', 'REJECTED', 'CANCELLED'] },
      })
        .sort({ createdAt: -1 })
        .select('-__v'),
    ]);

    res.json({
      restaurant,
      table: {
        id: table._id.toString(),
        tableNumber: table.tableNumber,
        label: table.label,
        zone: table.zone,
        capacity: table.capacity,
        qrToken: table.qrToken,
        currentStatus: table.currentStatus,
      },
      categories,
      items,
      activeOrders: activeOrders.map(serializeOrderWithCustomerStatus),
      paymentGateway: getPaymentGatewayStatus(),
    });
  } catch (err) {
    next(err);
  }
});

// Real Order & Payment History from MongoDB for a table
publicRouter.get('/tables/:qrToken/history', async (req, res, next) => {
  try {
    const { qrToken } = req.params;
    const table = await Table.findOne({ qrToken, active: true });
    if (!table) throw new HttpError(404, 'Invalid table QR code');

    const restaurant = await Restaurant.findById(table.restaurantId).select(
      'name tagline address phone email gstNumber currency taxRates paymentSettings invoicePrefix',
    );

    const orders = await Order.find({ tableId: table._id }).sort({ createdAt: -1 }).limit(100);
    const orderIds = orders.map((o) => o._id);
    const payments = await Payment.find({ orderId: { $in: orderIds } })
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({
      restaurant,
      table: {
        id: table._id.toString(),
        tableNumber: table.tableNumber,
        label: table.label,
        qrToken: table.qrToken,
      },
      orders: orders.map(serializeOrderWithCustomerStatus),
      payments,
    });
  } catch (err) {
    next(err);
  }
});

// Place order -> saves BOTH Order (Admin/Billing) AND linked KitchenTicket (Kitchen) in MongoDB
// Immediately broadcasts via Socket.IO to Customer, Kitchen, and Admin panels!
publicRouter.post('/orders', async (req, res, next) => {
  try {
    const parsed = createOrderSchema.parse(req.body);

    const table = await Table.findOne({ qrToken: parsed.tableToken, active: true });
    if (!table) throw new HttpError(404, 'Invalid or inactive table QR code');

    const restaurant = await Restaurant.findById(table.restaurantId);
    if (!restaurant) throw new HttpError(404, 'Restaurant not found');

    if (
      parsed.paymentMode === 'PAY_NOW' &&
      !restaurant.paymentSettings.payBeforeEatingEnabled
    ) {
      throw new HttpError(400, 'Pay Now is currently disabled by this restaurant');
    }
    if (
      parsed.paymentMode === 'PAY_AFTER' &&
      !restaurant.paymentSettings.payAfterEatingEnabled
    ) {
      throw new HttpError(400, 'Pay Later is currently disabled by this restaurant');
    }

    // Idempotency guard against duplicate order submissions
    const existing = await Order.findOne({
      restaurantId: restaurant._id,
      idempotencyKey: parsed.idempotencyKey,
    });
    if (existing) {
      const existingTicket = await KitchenTicket.findOne({ orderId: existing._id });
      res.status(200).json({
        order: serializeOrderWithCustomerStatus(existing),
        kitchenTicket: existingTicket,
        duplicate: true,
      });
      return;
    }

    // Fetch authoritative prices from MongoDB
    const itemIds = parsed.items.map((i) => i.menuItemId);
    const dbItems = await MenuItem.find({
      _id: { $in: itemIds },
      restaurantId: restaurant._id,
    });
    const dbItemMap = new Map(dbItems.map((item) => [item._id.toString(), item]));

    const orderItems = [];
    const ticketItems = [];
    for (const reqItem of parsed.items) {
      const dbItem = dbItemMap.get(reqItem.menuItemId);
      if (!dbItem) throw new HttpError(400, `Menu item not found: ${reqItem.menuItemId}`);
      if (!dbItem.available) throw new HttpError(400, `"${dbItem.name}" is currently sold out`);

      orderItems.push({
        menuItemId: dbItem._id,
        name: dbItem.name,
        pricePaise: dbItem.pricePaise,
        qty: reqItem.qty,
        notes: reqItem.notes || '',
        dietary: dbItem.dietary,
        imageUrl: dbItem.imageUrl,
        lineTotalPaise: dbItem.pricePaise * reqItem.qty,
      });
      ticketItems.push({
        menuItemId: dbItem._id,
        name: dbItem.name,
        qty: reqItem.qty,
        notes: reqItem.notes || '',
        dietary: dbItem.dietary,
      });
    }

    const pricing = calculateBillTotals(orderItems, restaurant.taxRates);

    const seqDoc = await Restaurant.findByIdAndUpdate(
      restaurant._id,
      { $inc: { nextOrderSeq: 1 } },
      { new: true },
    );
    const orderSeq = seqDoc ? seqDoc.nextOrderSeq - 1 : Date.now();
    const orderCode = `${restaurant.orderPrefix}-${orderSeq}`;

    // Every new order starts as PENDING APPROVAL for Admin.
    // Linked KitchenTicket waits as AWAITING_APPROVAL until Admin explicitly approves it!
    const initialKitchenStatus = 'AWAITING_APPROVAL';

    const accessToken = generateOpaqueToken(18);
    const now = new Date();

    const order = await Order.create({
      restaurantId: restaurant._id,
      tableId: table._id,
      tableNumber: table.tableNumber,
      tableToken: table.qrToken,
      customerSessionId: parsed.customerSessionId,
      orderCode,
      kitchenStatus: initialKitchenStatus,
      accessToken,
      idempotencyKey: parsed.idempotencyKey,
      paymentMode: parsed.paymentMode,
      status: 'PLACED',
      paymentStatus: 'PENDING',
      customerNote: parsed.customerNote || '',
      items: orderItems,
      pricing,
      createdAt: now,
      statusHistory: [
        {
          status: 'PENDING_APPROVAL',
          byRole: 'CUSTOMER',
          byUserName: `Table ${table.tableNumber}`,
          reason: 'Order placed — waiting for Admin approval',
          at: now,
        },
      ],
    });

    const kitchenTicket = await KitchenTicket.create({
      restaurantId: restaurant._id,
      orderId: order._id,
      orderCode,
      tableId: table._id,
      tableNumber: table.tableNumber,
      items: ticketItems,
      customerNote: parsed.customerNote || '',
      paymentMode: parsed.paymentMode,
      kitchenStatus: initialKitchenStatus,
      orderTime: now,
    });

    order.kitchenTicketId = kitchenTicket._id as never;
    await order.save();

    await Table.findByIdAndUpdate(table._id, { currentStatus: 'OCCUPIED' });
    await Promise.all(
      orderItems.map((i) =>
        MenuItem.findByIdAndUpdate(i.menuItemId, { $inc: { orderCount: i.qty } }),
      ),
    );

    await recordAudit({
      restaurantId: restaurant._id,
      actorName: `Table ${table.tableNumber}`,
      actorRole: 'CUSTOMER',
      action: 'ORDER_CREATED',
      entityType: 'Order',
      entityId: order._id.toString(),
      summary: `Order ${orderCode} placed at Table ${table.tableNumber} — PENDING APPROVAL`,
      metadata: { kitchenTicketId: kitchenTicket._id.toString(), totalPaise: pricing.totalPaise },
      ip: req.ip,
    });

    const serialized = serializeOrderWithCustomerStatus(order);
    emitOrderUpdate('order:created', serialized as never, {
      kitchenTicketId: kitchenTicket._id.toString(),
    });

    res.status(201).json({ order: serialized, kitchenTicket, duplicate: false });
  } catch (err) {
    next(err);
  }
});

// Get single order from MongoDB
publicRouter.get('/orders/:orderId', async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const accessToken = String(req.query.accessToken || '');
    const tableToken = String(req.query.tableToken || '');

    const order = await Order.findById(orderId);
    if (!order) throw new HttpError(404, 'Order not found');

    const authorized =
      (accessToken && order.accessToken === accessToken) ||
      (tableToken && order.tableToken === tableToken);
    if (!authorized) {
      throw new HttpError(403, 'Valid order accessToken or tableToken required');
    }

    const [restaurant, payments, kitchenTicket] = await Promise.all([
      Restaurant.findById(order.restaurantId).select(
        'name tagline address phone email website gstNumber currency taxRates paymentSettings invoicePrefix',
      ),
      Payment.find({ orderId: order._id }).sort({ createdAt: -1 }),
      KitchenTicket.findOne({ orderId: order._id }),
    ]);

    res.json({
      order: serializeOrderWithCustomerStatus(order),
      kitchenTicket,
      restaurant,
      payments,
      paymentGateway: getPaymentGatewayStatus(),
    });
  } catch (err) {
    next(err);
  }
});

// Cancel order (only while PLACED)
publicRouter.post('/orders/:orderId/cancel', async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const parsed = cancelOrderSchema.parse(req.body);
    const order = await Order.findById(orderId);
    if (!order) throw new HttpError(404, 'Order not found');
    if (!parsed.accessToken || parsed.accessToken !== order.accessToken) {
      throw new HttpError(403, 'Invalid order access token');
    }
    if (order.status !== 'PLACED' || !canTransitionOrder(order.status, 'CANCELLED')) {
      throw new HttpError(400, 'Order can only be cancelled before preparation starts');
    }

    order.status = 'CANCELLED';
    order.kitchenStatus = 'CANCELLED';
    order.cancelReason = parsed.reason;
    order.statusHistory.push({
      status: 'CANCELLED',
      byRole: 'CUSTOMER',
      byUserName: `Table ${order.tableNumber}`,
      reason: parsed.reason,
      at: new Date(),
    });
    await order.save();

    const ticket = await KitchenTicket.findOneAndUpdate(
      { orderId: order._id },
      { $set: { kitchenStatus: 'CANCELLED' } },
      { new: true },
    );

    const serialized = serializeOrderWithCustomerStatus(order);
    emitOrderUpdate('order:updated', serialized as never);
    if (ticket) {
      emitKitchenTicket('kitchen_ticket:updated', order.restaurantId.toString(), ticket.toObject());
    }
    res.json({ order: serialized });
  } catch (err) {
    next(err);
  }
});

// Initiate REAL Razorpay order (never fakes/simulates payment success!)
publicRouter.post('/orders/:orderId/pay/initiate', async (req, res, next) => {
  try {
    if (!isRazorpayConfigured()) {
      res.status(503).json({
        configured: false,
        error:
          'Online payment gateway is not configured yet. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in server/.env to enable real Razorpay UPI/Card payments. You can also ask the Admin panel to settle Cash/POS payments.',
      });
      return;
    }

    const { orderId } = req.params;
    const parsed = initiatePaymentSchema.parse(req.body);
    const order = await Order.findById(orderId);
    if (!order) throw new HttpError(404, 'Order not found');
    if (parsed.accessToken && parsed.accessToken !== order.accessToken) {
      throw new HttpError(403, 'Invalid order access token');
    }
    if (order.status === 'REJECTED' || order.status === 'CANCELLED') {
      throw new HttpError(400, 'Cannot pay for a rejected or cancelled order');
    }
    if (order.paymentStatus === 'PAID') {
      res.json({ alreadyPaid: true, order: serializeOrderWithCustomerStatus(order) });
      return;
    }

    const restaurant = await Restaurant.findById(order.restaurantId);
    if (!restaurant) throw new HttpError(404, 'Restaurant not found');

    if (
      order.paymentMode === 'PAY_AFTER' &&
      restaurant.paymentSettings.billPayableAfterStatus === 'SERVED' &&
      !['SERVED', 'COMPLETED'].includes(order.status)
    ) {
      throw new HttpError(
        400,
        'Bill becomes payable once the kitchen marks your order as SERVED.',
      );
    }

    // Reuse an existing pending Razorpay order for duplicate-charge prevention
    const existingPending = await Payment.findOne({
      orderId: order._id,
      provider: 'razorpay',
      status: 'PENDING',
      amountPaise: order.pricing.totalPaise,
    });
    if (existingPending) {
      res.json({
        payment: existingPending,
        gateway: {
          provider: 'razorpay',
          gatewayOrderId: existingPending.gatewayOrderId,
          amountPaise: existingPending.amountPaise,
          currency: existingPending.currency,
          keyId: process.env.RAZORPAY_KEY_ID,
        },
        reused: true,
      });
      return;
    }

    const razorpayOrder = await createRazorpayOrder({
      amountPaise: order.pricing.totalPaise,
      currency: restaurant.currency || 'INR',
      receipt: order.orderCode,
      orderCode: order.orderCode,
    });

    const payment = await Payment.create({
      restaurantId: order.restaurantId,
      orderId: order._id,
      orderCode: order.orderCode,
      provider: 'razorpay',
      method: parsed.method,
      amountPaise: razorpayOrder.amountPaise,
      currency: razorpayOrder.currency,
      status: 'PENDING',
      gatewayOrderId: razorpayOrder.gatewayOrderId,
      idempotencyKey: `rzp_${razorpayOrder.gatewayOrderId}`,
    });

    order.paymentStatus = 'PENDING';
    await order.save();
    await Table.findByIdAndUpdate(order.tableId, { currentStatus: 'BILLING' });

    emitOrderUpdate('payment:updated', serializeOrderWithCustomerStatus(order) as never, {
      paymentId: payment._id.toString(),
      paymentStatus: 'PENDING',
    });

    res.status(201).json({ payment, gateway: razorpayOrder, reused: false });
  } catch (err) {
    next(err);
  }
});

// Verify REAL Razorpay Checkout signature server-side (HMAC-SHA256)
publicRouter.post('/orders/:orderId/pay/verify', async (req, res, next) => {
  try {
    if (!isRazorpayConfigured()) {
      throw new HttpError(503, 'Razorpay payment gateway is not configured');
    }

    const { orderId } = req.params;
    const {
      accessToken,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      method,
    } = req.body || {};

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      throw new HttpError(400, 'Missing Razorpay verification fields');
    }

    const order = await Order.findById(orderId);
    if (!order) throw new HttpError(404, 'Order not found');
    if (accessToken && order.accessToken !== accessToken) {
      throw new HttpError(403, 'Invalid order access token');
    }

    const valid = verifyRazorpayCheckoutSignature({
      razorpayOrderId: String(razorpay_order_id),
      razorpayPaymentId: String(razorpay_payment_id),
      razorpaySignature: String(razorpay_signature),
    });
    if (!valid) {
      throw new HttpError(401, 'Invalid Razorpay payment signature');
    }

    const result = await finalizeVerifiedPayment({
      gatewayOrderId: String(razorpay_order_id),
      gatewayPaymentId: String(razorpay_payment_id),
      method: method ? String(method) : 'UPI',
      sourceLabel: 'Razorpay Verified Callback',
    });

    if (!result.found || !result.order) {
      throw new HttpError(404, 'Payment record not found');
    }

    res.json({
      ok: true,
      paymentStatus: 'PAID',
      order: serializeOrderWithCustomerStatus(result.order),
    });
  } catch (err) {
    next(err);
  }
});
