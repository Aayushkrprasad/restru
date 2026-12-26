import { Schema, model, type Document, type Types } from 'mongoose';
import type { KitchenStatus } from '../utils/orderState';

export interface IKitchenTicketItem {
  menuItemId: Types.ObjectId;
  name: string;
  qty: number;
  notes: string;
  dietary: 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG';
}

export interface IKitchenTicket extends Document {
  restaurantId: Types.ObjectId;
  orderId: Types.ObjectId;
  orderCode: string;
  tableId: Types.ObjectId;
  tableNumber: string;
  items: IKitchenTicketItem[];
  customerNote: string;
  paymentMode: 'PAY_NOW' | 'PAY_AFTER';
  kitchenStatus: KitchenStatus;
  rejectionReason?: string;
  orderTime: Date;
  acceptedAt?: Date;
  preparingAt?: Date;
  readyAt?: Date;
  servedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const kitchenTicketItemSchema = new Schema<IKitchenTicketItem>(
  {
    menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true },
    qty: { type: Number, required: true, min: 1 },
    notes: { type: String, default: '' },
    dietary: {
      type: String,
      enum: ['VEG', 'NON_VEG', 'VEGAN', 'EGG'],
      default: 'VEG',
    },
  },
  { _id: false },
);

const kitchenTicketSchema = new Schema<IKitchenTicket>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true, index: true },
    orderCode: { type: String, required: true, index: true },
    tableId: { type: Schema.Types.ObjectId, ref: 'Table', required: true },
    tableNumber: { type: String, required: true },
    items: { type: [kitchenTicketItemSchema], required: true },
    customerNote: { type: String, default: '' },
    paymentMode: { type: String, enum: ['PAY_NOW', 'PAY_AFTER'], required: true },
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
    rejectionReason: { type: String },
    orderTime: { type: Date, default: Date.now },
    acceptedAt: { type: Date },
    preparingAt: { type: Date },
    readyAt: { type: Date },
    servedAt: { type: Date },
  },
  { timestamps: true },
);

kitchenTicketSchema.index({ restaurantId: 1, kitchenStatus: 1, orderTime: 1 });

export const KitchenTicket = model<IKitchenTicket>('KitchenTicket', kitchenTicketSchema);
