import { z } from 'zod';

export const loginSchema = z
  .object({
    username: z.string().min(1).max(100).optional(),
    email: z.string().min(1).max(120).optional(),
    password: z.string().min(4).max(128),
  })
  .refine((data) => Boolean((data.username || data.email || '').trim()), {
    message: 'Username is required',
    path: ['username'],
  });

export const createOrderSchema = z.object({
  tableToken: z.string().min(12),
  idempotencyKey: z.string().min(8).max(128),
  customerSessionId: z.string().max(128).optional(),
  paymentMode: z.enum(['PAY_NOW', 'PAY_AFTER']),
  customerNote: z.string().max(400).optional().default(''),
  items: z
    .array(
      z.object({
        menuItemId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid menu item ID'),
        qty: z.number().int().min(1).max(50),
        notes: z.string().max(200).optional().default(''),
      }),
    )
    .min(1, 'Cart cannot be empty')
    .max(50),
});

export const cancelOrderSchema = z.object({
  reason: z.string().min(3).max(300),
  accessToken: z.string().optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    'APPROVED',
    'PREPARING',
    'READY',
    'SERVED',
    'COMPLETED',
    'REJECTED',
    'CANCELLED',
  ]),
  reason: z.string().max(300).optional(),
});

export const initiatePaymentSchema = z.object({
  accessToken: z.string().min(8).optional(),
  method: z.enum(['UPI', 'CARD', 'NETBANKING']).optional().default('UPI'),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export const offlinePaymentSchema = z.object({
  method: z.enum(['CASH', 'OFFLINE_CARD', 'OFFLINE_UPI']),
  receiptRef: z.string().max(100).optional(),
  note: z.string().max(300).optional(),
});

export const categorySchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(200).optional().default(''),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
  active: z.boolean().optional().default(true),
});

export const menuItemSchema = z.object({
  categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  name: z.string().min(2).max(80),
  description: z.string().max(400).optional().default(''),
  pricePaise: z.number().int().min(0).max(100_000_000),
  imageUrl: z.string().max(500).optional().default(''),
  dietary: z.enum(['VEG', 'NON_VEG', 'VEGAN', 'EGG']).optional().default('VEG'),
  spiceLevel: z.enum(['NONE', 'MILD', 'MEDIUM', 'HOT']).optional().default('NONE'),
  allergens: z.array(z.string().max(40)).max(12).optional().default([]),
  prepTimeMins: z.number().int().min(1).max(180).optional().default(15),
  available: z.boolean().optional().default(true),
  featured: z.boolean().optional().default(false),
});

export const tableSchema = z.object({
  tableNumber: z.string().min(1).max(20),
  label: z.string().max(60).optional().default(''),
  zone: z.string().max(40).optional().default('Main Hall'),
  capacity: z.number().int().min(1).max(30).optional().default(4),
  active: z.boolean().optional().default(true),
});

export const bulkTablesSchema = z.object({
  totalTables: z.number().int().min(1).max(100),
  defaultCapacity: z.number().int().min(1).max(20).optional().default(4),
  zone: z.string().max(40).optional().default('Main Hall'),
});

export const staffSchema = z.object({
  name: z.string().min(2).max(80),
  username: z.string().min(2).max(50),
  email: z.string().email().or(z.literal('')).optional().default(''),
  password: z.string().min(6).optional(),
  role: z.enum(['ADMIN', 'KITCHEN']),
  active: z.boolean().optional().default(true),
});

export const restaurantSettingsSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  tagline: z.string().max(200).optional(),
  address: z.string().max(300).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().email().or(z.literal('')).optional(),
  website: z.string().max(300).optional(),
  gstNumber: z.string().max(30).optional(),
  googlePlaceId: z.string().max(200).optional(),
  location: z
    .object({
      lat: z.number(),
      lng: z.number(),
    })
    .optional(),
  openingHours: z.array(z.string().max(160)).max(14).optional(),
  photos: z.array(z.string().max(500)).max(12).optional(),
  rating: z.number().min(0).max(5).optional(),
  userRatingsTotal: z.number().int().min(0).optional(),
  taxRates: z
    .object({
      cgstPercent: z.number().min(0).max(28),
      sgstPercent: z.number().min(0).max(28),
      serviceChargePercent: z.number().min(0).max(20),
    })
    .optional(),
  paymentSettings: z
    .object({
      payBeforeEatingEnabled: z.boolean(),
      payAfterEatingEnabled: z.boolean(),
      holdKitchenUntilPaid: z.boolean(),
      billPayableAfterStatus: z.enum(['PLACED', 'SERVED']),
      allowOfflinePayments: z.boolean(),
    })
    .optional(),
  invoicePrefix: z.string().min(1).max(12).optional(),
});
