import { Schema, model, type Document, type Types } from 'mongoose';

export interface IPayment extends Document {
  restaurantId: Types.ObjectId;
  orderId: Types.ObjectId;
  orderCode: string;
  provider: 'razorpay' | 'demo' | 'offline';
  method: 'UPI' | 'CARD' | 'NETBANKING' | 'CASH' | 'OFFLINE_CARD' | 'OFFLINE_UPI';
  amountPaise: number;
  currency: string;
  status: 'CREATED' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  idempotencyKey: string;
  paymentQrPayload?: string;
  receiptRef?: string;
  recordedByUserId?: Types.ObjectId;
  recordedByName?: string;
  note?: string;
  verifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderCode: { type: String, required: true },
    provider: {
      type: String,
      enum: ['razorpay', 'demo', 'offline'],
      required: true,
    },
    method: {
      type: String,
      enum: ['UPI', 'CARD', 'NETBANKING', 'CASH', 'OFFLINE_CARD', 'OFFLINE_UPI'],
      default: 'UPI',
    },
    amountPaise: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['CREATED', 'PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED'],
      default: 'CREATED',
      index: true,
    },
    gatewayOrderId: { type: String, required: true, unique: true, index: true },
    gatewayPaymentId: { type: String, sparse: true, index: true },
    idempotencyKey: { type: String, required: true, unique: true },
    paymentQrPayload: { type: String },
    receiptRef: { type: String },
    recordedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    recordedByName: { type: String },
    note: { type: String },
    verifiedAt: { type: Date },
  },
  { timestamps: true },
);

export const Payment = model<IPayment>('Payment', paymentSchema);
