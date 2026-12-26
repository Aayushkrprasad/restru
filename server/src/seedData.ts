import bcrypt from 'bcryptjs';
import {
  AuditLog,
  Category,
  KitchenTicket,
  MenuItem,
  Order,
  Payment,
  Restaurant,
  Table,
  User,
} from './models';

export const DEMO_ACCOUNTS = {
  admin: {
    username: 'admin',
    email: 'admin@tableflow.local',
    password: 'admin123',
    name: 'Admin',
    role: 'ADMIN' as const,
  },
  kitchen: {
    username: 'kitchen',
    email: 'kitchen@tableflow.local',
    password: 'kitchen123',
    name: 'Kitchen Staff',
    role: 'KITCHEN' as const,
  },
};

/**
 * Seeds ONLY the base restaurant record and the required Admin & Kitchen accounts.
 * - NO hardcoded food items
 * - NO sample tables
 * - NO demo orders or fake payments
 * Admin creates tables, QR codes, categories, and menu items from the Admin Dashboard.
 */
export async function seedDatabase(options?: { force?: boolean }) {
  if (options?.force) {
    await Promise.all([
      Restaurant.deleteMany({}),
      User.deleteMany({}),
      Table.deleteMany({}),
      Category.deleteMany({}),
      MenuItem.deleteMany({}),
      Order.deleteMany({}),
      KitchenTicket.deleteMany({}),
      Payment.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  }

  let restaurant = await Restaurant.findOne({ slug: 'tableflow-restaurant' });
  if (!restaurant) {
    restaurant = await Restaurant.findOne();
  }
  if (!restaurant) {
    restaurant = await Restaurant.create({
      name: 'My Restaurant',
      slug: 'tableflow-restaurant',
      tagline: 'Freshly prepared, ordered digitally from your table.',
      address: '',
      phone: '',
      email: '',
      website: '',
      gstNumber: '',
      currency: 'INR',
      openingHours: [],
      photos: [],
      taxRates: {
        cgstPercent: 2.5,
        sgstPercent: 2.5,
        serviceChargePercent: 0,
      },
      paymentSettings: {
        payBeforeEatingEnabled: true,
        payAfterEatingEnabled: true,
        holdKitchenUntilPaid: false,
        billPayableAfterStatus: 'SERVED',
        allowOfflinePayments: true,
      },
      invoicePrefix: 'INV',
      orderPrefix: 'ORD',
      nextInvoiceSeq: 1001,
      nextOrderSeq: 1001,
    });
  }

  // Ensure exact demo accounts exist in MongoDB (idempotent upsert)
  for (const acc of Object.values(DEMO_ACCOUNTS)) {
    const existingUser = await User.findOne({ username: acc.username });
    if (!existingUser) {
      const passwordHash = await bcrypt.hash(acc.password, 10);
      await User.create({
        restaurantId: restaurant._id,
        name: acc.name,
        username: acc.username,
        email: acc.email,
        passwordHash,
        role: acc.role,
        active: true,
      });
    }
  }

  console.log('[Seed] Ready! Accounts: admin/admin123 & kitchen/kitchen123 (0 hardcoded menu/orders).');
  return { restaurant, skipped: false };
}
