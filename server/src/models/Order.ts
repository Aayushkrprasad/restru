import { Schema, model, type Document, type Types } from 'mongoose';
import type {
  KitchenStatus,
  OrderStatus,
  PaymentStatus,
  StaffRole,
} from '../utils/orderState';

export interface IOrderItem {
  menuItemId: Types.ObjectId;
  name: string;
  pricePaise: number;
  qty: number;
  notes: string;
  dietary: 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG';
  imageUrl: string;
  lineTotalPaise: number;
}

export interface IStatusHistoryEntry {
  status: string;
  byRole: StaffRole | 'CUSTOMER' | 'SYSTEM';
  byUserId?: Types.ObjectId;
  byUserName: string;
  reason?: string;
  at: Date;
}

export interface IOrder extends Document {
  restaurantId: Types.ObjectId;
  tableId: Types.ObjectId;
  tableNumber: string;
  tableToken: string;
  customerSessionId?: string;
  orderCode: string;
  kitchenTicketId?: Types.ObjectId;
  kitchenStatus: KitchenStatus;
  accessToken: string;
  idempotencyKey: string;
  paymentMode: 'PAY_NOW' | 'PAY_AFTER';
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  customerNote: string;
  items: IOrderItem[];
  pricing: {
    subtotalPaise: number;
    discountPaise: number;
    taxableAmountPaise: number;
    cgstPercent: number;
    cgstPaise: number;
    sgstPercent: number;
    sgstPaise: number;
    serviceChargePercent: number;
    serviceChargePaise: number;
    totalPaise: number;
  };
  rejectionReason?: string;
  cancelReason?: string;
  invoiceNumber?: string;
  paymentMethod?: string;
  transactionId?: string;
  paidAt?: Date;
  servedAt?: Date;
  closedAt?: Date;
  statusHistory: IStatusHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true },
    pricePaise: { type: Number, required: true, min: 0 },
    qty: { type: Number, required: true, min: 1 },
    notes: { type: String, default: '' },
    dietary: {
      type: String,
      enum: ['VEG', 'NON_VEG', 'VEGAN', 'EGG'],
      default: 'VEG',
    },
    imageUrl: { type: String, default: '' },
    lineTotalPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const statusHistorySchema = new Schema<IStatusHistoryEntry>(
  {
    status: { type: String, required: true },
    byRole: {
      type: String,
      enum: ['ADMIN', 'KITCHEN', 'CUSTOMER', 'SYSTEM'],
      required: true,
    },
    byUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    byUserName: { type: String, required: true },
    reason: { type: String },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const orderSchema = new Schema<IOrder>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    tableId: { type: Schema.Types.ObjectId, ref: 'Table', required: true, index: true },
    tableNumber: { type: String, required: true },
    tableToken: { type: String, required: true, index: true },
    customerSessionId: { type: String, index: true },
    orderCode: { type: String, required: true },
    kitchenTicketId: { type: Schema.Types.ObjectId, ref: 'KitchenTicket' },
    kitchenStatus: {
      type: String,
      enum: [
        'AWAITING_APPROVAL',
        'APPROVED',
        'PREPARING',
        'READY',
        'SERVED',
        'REJECTED',
        'CANCELLED',
      ],
      default: 'AWAITING_APPROVAL',
      index: true,
    },
    accessToken: { type: String, required: true },
    idempotencyKey: { type: String, required: true },
    paymentMode: {
      type: String,
      enum: ['PAY_NOW', 'PAY_AFTER'],
      required: true,
    },
    status: {
      type: String,
      enum: [
        'PLACED',
        'APPROVED',
        'PREPARING',
        'READY',
        'SERVED',
        'COMPLETED',
        'REJECTED',
        'CANCELLED',
      ],
      default: 'PLACED',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED'],
      default: 'UNPAID',
      index: true,
    },
    customerNote: { type: String, default: '' },
    items: { type: [orderItemSchema], required: true },
    pricing: {
      subtotalPaise: { type: Number, required: true },
      discountPaise: { type: Number, default: 0 },
      taxableAmountPaise: { type: Number, required: true },
      cgstPercent: { type: Number, required: true },
      cgstPaise: { type: Number, required: true },
      sgstPercent: { type: Number, required: true },
      sgstPaise: { type: Number, required: true },
      serviceChargePercent: { type: Number, required: true },
      serviceChargePaise: { type: Number, required: true },
      totalPaise: { type: Number, required: true },
    },
    rejectionReason: { type: String },
    cancelReason: { type: String },
    invoiceNumber: { type: String },
    paymentMethod: { type: String },
    transactionId: { type: String },
    paidAt: { type: Date },
    servedAt: { type: Date },
    closedAt: { type: Date },
    statusHistory: { type: [statusHistorySchema], default: [] },
  },
  { timestamps: true },
);

orderSchema.index({ restaurantId: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ restaurantId: 1, orderCode: 1 }, { unique: true });
orderSchema.index({ restaurantId: 1, createdAt: -1 });

export const Order = model<IOrder>('Order', orderSchema);
