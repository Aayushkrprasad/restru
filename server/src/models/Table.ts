import { Schema, model, type Document, type Types } from 'mongoose';

export interface ITable extends Document {
  restaurantId: Types.ObjectId;
  tableNumber: string;
  label: string;
  zone: string;
  capacity: number;
  qrToken: string;
  active: boolean;
  currentStatus: 'AVAILABLE' | 'OCCUPIED' | 'BILLING';
  createdAt: Date;
  updatedAt: Date;
}

const tableSchema = new Schema<ITable>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    tableNumber: { type: String, required: true, trim: true },
    label: { type: String, default: '' },
    zone: { type: String, default: 'Main Hall' },
    capacity: { type: Number, default: 4, min: 1, max: 30 },
    qrToken: { type: String, required: true, unique: true, index: true },
    active: { type: Boolean, default: true },
    currentStatus: {
      type: String,
      enum: ['AVAILABLE', 'OCCUPIED', 'BILLING'],
      default: 'AVAILABLE',
    },
  },
  { timestamps: true },
);

tableSchema.index({ restaurantId: 1, tableNumber: 1 }, { unique: true });

export const Table = model<ITable>('Table', tableSchema);
