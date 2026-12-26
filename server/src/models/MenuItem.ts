import { Schema, model, type Document, type Types } from 'mongoose';

export interface IMenuItem extends Document {
  restaurantId: Types.ObjectId;
  categoryId: Types.ObjectId;
  name: string;
  description: string;
  pricePaise: number;
  imageUrl: string;
  dietary: 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG';
  spiceLevel: 'NONE' | 'MILD' | 'MEDIUM' | 'HOT';
  allergens: string[];
  prepTimeMins: number;
  available: boolean;
  featured: boolean;
  orderCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const menuItemSchema = new Schema<IMenuItem>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    pricePaise: { type: Number, required: true, min: 0 },
    imageUrl: { type: String, default: '' },
    dietary: {
      type: String,
      enum: ['VEG', 'NON_VEG', 'VEGAN', 'EGG'],
      default: 'VEG',
    },
    spiceLevel: {
      type: String,
      enum: ['NONE', 'MILD', 'MEDIUM', 'HOT'],
      default: 'NONE',
    },
    allergens: { type: [String], default: [] },
    prepTimeMins: { type: Number, default: 15, min: 1, max: 180 },
    available: { type: Boolean, default: true },
    featured: { type: Boolean, default: false },
    orderCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

menuItemSchema.index({ restaurantId: 1, name: 'text', description: 'text' });

export const MenuItem = model<IMenuItem>('MenuItem', menuItemSchema);
