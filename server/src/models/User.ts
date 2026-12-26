import { Schema, model, type Document, type Types } from 'mongoose';
import type { StaffRole } from '../utils/orderState';

export interface IUser extends Document {
  restaurantId: Types.ObjectId;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role: StaffRole;
  active: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    name: { type: String, required: true, trim: true },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, default: '', lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['ADMIN', 'KITCHEN'],
      required: true,
    },
    active: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

export const User = model<IUser>('User', userSchema);
