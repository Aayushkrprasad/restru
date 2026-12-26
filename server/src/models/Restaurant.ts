import { Schema, model, type Document } from 'mongoose';

export interface IRestaurant extends Document {
  name: string;
  slug: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  gstNumber: string;
  currency: string;
  googlePlaceId?: string;
  location?: {
    lat: number;
    lng: number;
  };
  openingHours: string[];
  photos: string[];
  rating?: number;
  userRatingsTotal?: number;
  taxRates: {
    cgstPercent: number;
    sgstPercent: number;
    serviceChargePercent: number;
  };
  paymentSettings: {
    payBeforeEatingEnabled: boolean;
    payAfterEatingEnabled: boolean;
    holdKitchenUntilPaid: boolean;
    billPayableAfterStatus: 'PLACED' | 'SERVED';
    allowOfflinePayments: boolean;
  };
  invoicePrefix: string;
  orderPrefix: string;
  nextInvoiceSeq: number;
  nextOrderSeq: number;
  createdAt: Date;
  updatedAt: Date;
}

const restaurantSchema = new Schema<IRestaurant>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    tagline: { type: String, default: '' },
    address: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    website: { type: String, default: '' },
    gstNumber: { type: String, default: '' },
    currency: { type: String, default: 'INR' },
    googlePlaceId: { type: String, default: '' },
    location: {
      lat: { type: Number },
      lng: { type: Number },
    },
    openingHours: { type: [String], default: [] },
    photos: { type: [String], default: [] },
    rating: { type: Number },
    userRatingsTotal: { type: Number },
    taxRates: {
      cgstPercent: { type: Number, default: 2.5, min: 0, max: 28 },
      sgstPercent: { type: Number, default: 2.5, min: 0, max: 28 },
      serviceChargePercent: { type: Number, default: 0, min: 0, max: 20 },
    },
    paymentSettings: {
      payBeforeEatingEnabled: { type: Boolean, default: true },
      payAfterEatingEnabled: { type: Boolean, default: true },
      holdKitchenUntilPaid: { type: Boolean, default: true },
      billPayableAfterStatus: {
        type: String,
        enum: ['PLACED', 'SERVED'],
        default: 'SERVED',
      },
      allowOfflinePayments: { type: Boolean, default: true },
    },
    invoicePrefix: { type: String, default: 'INV' },
    orderPrefix: { type: String, default: 'TF' },
    nextInvoiceSeq: { type: Number, default: 1001 },
    nextOrderSeq: { type: Number, default: 1001 },
  },
  { timestamps: true },
);

export const Restaurant = model<IRestaurant>('Restaurant', restaurantSchema);
