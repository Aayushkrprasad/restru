import { KitchenTicket, Order, Payment, Restaurant, Table, WebhookEvent } from '../models';
import { sha256Hex } from '../utils/crypto';
import { verifyWebhookSignature } from './paymentProvider';
import { recordAudit } from './audit';
import { emitKitchenTicket, emitOrderUpdate } from './realtime';

export async function assignInvoiceNumber(restaurantId: string): Promise<string> {
  const updated = await Restaurant.findByIdAndUpdate(
    restaurantId,
    { $inc: { nextInvoiceSeq: 1 } },
    { new: true },
  );
  if (!updated) return `INV-${Date.now()}`;
  const seq = updated.nextInvoiceSeq - 1;
  return `${updated.invoicePrefix}-${seq}`;
}

/**
 * Shared atomic settlement function used by BOTH:
 * 1) Verified Razorpay Checkout signature callback (server-side HMAC-SHA256)
 * 2) Verified Razorpay signed webhook (server-to-server HMAC-SHA256)
 */
export async function finalizeVerifiedPayment(params: {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  amountPaise?: number;
  method?: string;
  sourceLabel: string;
  eventId?: string;
}) {
  const payment = await Payment.findOne({ gatewayOrderId: params.gatewayOrderId });
  if (!payment) return { found: false, duplicate: false };

  const order = await Order.findById(payment.orderId);
  if (!order) return { found: false, duplicate: false };

  if (typeof params.amountPaise === 'number' && params.amountPaise !== payment.amountPaise) {
    throw new Error('PAYMENT_AMOUNT_MISMATCH');
  }

  if (order.paymentStatus === 'PAID') {
    return {
      found: true,
      duplicate: true,
      orderId: order._id.toString(),
      paymentStatus: 'PAID',
      order,
    };
  }

  payment.status = 'SUCCEEDED';
  payment.gatewayPaymentId = params.gatewayPaymentId;
  if (params.method) {
    const normalized = params.method.toUpperCase();
    if (['UPI', 'CARD', 'NETBANKING'].includes(normalized)) {
      payment.method = normalized as 'UPI' | 'CARD' | 'NETBANKING';
    }
  }
  payment.verifiedAt = new Date();
  await payment.save();

  order.paymentStatus = 'PAID';
  order.paymentMethod = payment.method;
  order.transactionId = params.gatewayPaymentId;
  order.paidAt = new Date();
  if (!order.invoiceNumber) {
    order.invoiceNumber = await assignInvoiceNumber(order.restaurantId.toString());
  }

  order.statusHistory.push({
    status: 'PAYMENT_SUCCESSFUL',
    byRole: 'SYSTEM',
    byUserName: params.sourceLabel,
    reason: `Verified payment (${payment.method} · Txn: ${params.gatewayPaymentId})`,
    at: new Date(),
  });
  await order.save();

  await recordAudit({
    restaurantId: order.restaurantId,
    actorName: params.sourceLabel,
    actorRole: 'SYSTEM',
    action: 'PAYMENT_VERIFIED',
    entityType: 'Order',
    entityId: order._id.toString(),
    summary: `Payment of ₹${(payment.amountPaise / 100).toFixed(2)} verified for ${order.orderCode} (Txn: ${params.gatewayPaymentId})`,
    metadata: {
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: params.gatewayPaymentId,
      method: payment.method,
      eventId: params.eventId,
    },
  });

  emitOrderUpdate('payment:updated', order.toObject() as never, {
    paymentId: payment._id.toString(),
    paymentStatus: 'PAID',
    transactionId: params.gatewayPaymentId,
    paymentMethod: payment.method,
    amountPaise: payment.amountPaise,
  });

  if (order.status === 'COMPLETED') {
    await Table.findByIdAndUpdate(order.tableId, { currentStatus: 'AVAILABLE' });
  }

  return {
    found: true,
    duplicate: false,
    orderId: order._id.toString(),
    paymentStatus: 'PAID',
    order,
  };
}

export async function processVerifiedPaymentWebhook(input: {
  provider: 'razorpay';
  rawBody: Buffer | string;
  signature: string;
}) {
  const valid = verifyWebhookSignature(input.provider, input.rawBody, input.signature);
  if (!valid) {
    throw new Error('INVALID_WEBHOOK_SIGNATURE');
  }

  const rawString =
    typeof input.rawBody === 'string' ? input.rawBody : input.rawBody.toString('utf8');
  const payload = JSON.parse(rawString) as {
    id?: string;
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          method?: string;
        };
      };
    };
  };

  const eventId = payload.id || sha256Hex(rawString);
  const eventType = payload.event || 'unknown';
  const payloadHash = sha256Hex(rawString);

  try {
    await WebhookEvent.create({
      provider: input.provider,
      eventId,
      eventType,
      payloadHash,
      status: 'PROCESSED',
    });
  } catch (err) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return { duplicate: true, status: 'IGNORED' as const };
    }
    throw err;
  }

  const entity = payload.payload?.payment?.entity;
  if (!entity?.order_id) {
    await WebhookEvent.updateOne({ provider: input.provider, eventId }, { status: 'IGNORED' });
    return { duplicate: false, status: 'IGNORED' as const };
  }

  const isSuccess =
    eventType === 'payment.captured' ||
    eventType === 'payment.succeeded' ||
    eventType === 'order.paid';
  const isFailure = eventType === 'payment.failed';

  if (isSuccess) {
    try {
      const result = await finalizeVerifiedPayment({
        gatewayOrderId: entity.order_id,
        gatewayPaymentId: entity.id || entity.order_id,
        amountPaise: entity.amount,
        method: entity.method,
        sourceLabel: 'Razorpay Webhook',
        eventId,
      });
      if (!result.found) {
        await WebhookEvent.updateOne({ provider: input.provider, eventId }, { status: 'IGNORED' });
        return { duplicate: false, status: 'IGNORED' as const };
      }
      return {
        duplicate: result.duplicate,
        status: result.duplicate ? ('IGNORED' as const) : ('PROCESSED' as const),
        orderId: result.orderId,
        paymentStatus: result.paymentStatus,
      };
    } catch (err) {
      await WebhookEvent.updateOne({ provider: input.provider, eventId }, { status: 'FAILED' });
      throw err;
    }
  }

  if (isFailure) {
    const payment = await Payment.findOne({ gatewayOrderId: entity.order_id });
    if (payment) {
      const order = await Order.findById(payment.orderId);
      if (order && order.paymentStatus !== 'PAID') {
        payment.status = 'FAILED';
        payment.gatewayPaymentId = entity.id || payment.gatewayPaymentId;
        await payment.save();
        order.paymentStatus = 'FAILED';
        await order.save();
        emitOrderUpdate('payment:updated', order.toObject() as never, {
          paymentId: payment._id.toString(),
          paymentStatus: 'FAILED',
        });
      }
    }
    return { duplicate: false, status: 'PROCESSED' as const, paymentStatus: 'FAILED' };
  }

  await WebhookEvent.updateOne({ provider: input.provider, eventId }, { status: 'IGNORED' });
  return { duplicate: false, status: 'IGNORED' as const };
}
