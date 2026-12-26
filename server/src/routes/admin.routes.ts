import { Router } from 'express';
import bcrypt from 'bcryptjs';
import {
  AuditLog,
  Category,
  MenuItem,
  Order,
  Payment,
  Restaurant,
  Table,
  User,
} from '../models';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth';
import { uploadFoodImage } from '../middleware/upload';
import {
  bulkTablesSchema,
  categorySchema,
  menuItemSchema,
  restaurantSettingsSchema,
  staffSchema,
  tableSchema,
} from '../utils/validators';
import { generateOpaqueToken } from '../utils/crypto';
import { buildTableQrUrl, generateQrCodeDataUrl } from '../services/qr';
import {
  fetchGooglePlacePhoto,
  getRestaurantDetailsGooglePlaces,
  isGooglePlacesConfigured,
  searchRestaurantsGooglePlaces,
} from '../services/googlePlaces';
import { recordAudit } from '../services/audit';
import { emitMenuUpdate } from '../services/realtime';
import { HttpError } from '../middleware/errorHandler';

export const adminRouter = Router();

// Public-safe photo proxy (keeps GOOGLE_PLACES_API_KEY strictly server-side!)
adminRouter.get('/places/photo', async (req, res) => {
  try {
    const name = String(req.query.name || '');
    if (!name.startsWith('places/')) {
      res.status(400).json({ error: 'Invalid photo reference' });
      return;
    }
    const { contentType, buffer } = await fetchGooglePlacePhoto(name, 800);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buffer);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to fetch Google Place photo',
    });
  }
});

adminRouter.use(requireAuth, requireRole('ADMIN'));

// --- Google Places API Restaurant Discovery ---
adminRouter.get('/places/status', (_req, res) => {
  res.json({ configured: isGooglePlacesConfigured() });
});

adminRouter.get('/places/search', async (req, res, next) => {
  try {
    const query = String(req.query.query || '').trim();
    if (query.length < 2) {
      throw new HttpError(400, 'Please enter at least 2 characters to search');
    }
    if (!isGooglePlacesConfigured()) {
      res.status(503).json({
        configured: false,
        error:
          'Google Places API is not configured yet. Add GOOGLE_PLACES_API_KEY to server/.env to search live restaurants, or edit restaurant details manually below.',
        places: [],
      });
      return;
    }
    const places = await searchRestaurantsGooglePlaces(query);
    res.json({ configured: true, places });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/places/details/:placeId', async (req, res, next) => {
  try {
    if (!isGooglePlacesConfigured()) {
      throw new HttpError(
        503,
        'Google Places API key missing. Add GOOGLE_PLACES_API_KEY to server/.env.',
      );
    }
    const place = await getRestaurantDetailsGooglePlaces(req.params.placeId);
    res.json({ place });
  } catch (err) {
    next(err);
  }
});

// --- Restaurant settings & imported profile ---
adminRouter.get('/restaurant', async (req: AuthenticatedRequest, res, next) => {
  try {
    const restaurant = await Restaurant.findById(req.user!.restaurantId);
    res.json({ restaurant, googlePlacesConfigured: isGooglePlacesConfigured() });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/restaurant', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = restaurantSettingsSchema.parse(req.body);
    const restaurant = await Restaurant.findByIdAndUpdate(
      req.user!.restaurantId,
      { $set: parsed },
      { new: true },
    );
    if (!restaurant) throw new HttpError(404, 'Restaurant not found');

    await recordAudit({
      restaurantId: req.user!.restaurantId,
      actorId: req.user!.sub,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: parsed.googlePlaceId ? 'RESTAURANT_IMPORTED_PLACES' : 'RESTAURANT_UPDATED',
      entityType: 'Restaurant',
      entityId: restaurant._id.toString(),
      summary: parsed.googlePlaceId
        ? `${req.user!.name} imported restaurant "${restaurant.name}" from Google Places`
        : `${req.user!.name} updated restaurant settings`,
      metadata: parsed as Record<string, unknown>,
    });

    res.json({ restaurant });
  } catch (err) {
    next(err);
  }
});

// --- Categories ---
adminRouter.get('/categories', async (req: AuthenticatedRequest, res, next) => {
  try {
    const categories = await Category.find({ restaurantId: req.user!.restaurantId }).sort({
      sortOrder: 1,
      name: 1,
    });
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/categories', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = categorySchema.parse(req.body);
    const category = await Category.create({
      ...parsed,
      restaurantId: req.user!.restaurantId,
    });
    emitMenuUpdate(req.user!.restaurantId);
    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/categories/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = categorySchema.partial().parse(req.body);
    const category = await Category.findOneAndUpdate(
      { _id: req.params.id, restaurantId: req.user!.restaurantId },
      { $set: parsed },
      { new: true },
    );
    if (!category) throw new HttpError(404, 'Category not found');
    emitMenuUpdate(req.user!.restaurantId);
    res.json({ category });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/categories/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const inUse = await MenuItem.countDocuments({
      restaurantId: req.user!.restaurantId,
      categoryId: req.params.id,
    });
    if (inUse > 0) {
      throw new HttpError(
        400,
        `Cannot delete category with ${inUse} menu items. Delete or move them first.`,
      );
    }
    await Category.findOneAndDelete({
      _id: req.params.id,
      restaurantId: req.user!.restaurantId,
    });
    emitMenuUpdate(req.user!.restaurantId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- Menu Items & Image Upload ---
adminRouter.get('/menu-items', async (req: AuthenticatedRequest, res, next) => {
  try {
    const items = await MenuItem.find({ restaurantId: req.user!.restaurantId }).sort({
      name: 1,
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/upload-image',
  uploadFoodImage.single('image'),
  async (req: AuthenticatedRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'No image file provided' });
      return;
    }
    res.status(201).json({ imageUrl: `/uploads/${req.file.filename}` });
  },
);

adminRouter.post('/menu-items', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = menuItemSchema.parse(req.body);
    const category = await Category.findOne({
      _id: parsed.categoryId,
      restaurantId: req.user!.restaurantId,
    });
    if (!category) throw new HttpError(400, 'Selected category does not exist');

    const item = await MenuItem.create({
      ...parsed,
      restaurantId: req.user!.restaurantId,
    });
    emitMenuUpdate(req.user!.restaurantId);
    res.status(201).json({ item });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/menu-items/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = menuItemSchema.partial().parse(req.body);
    const item = await MenuItem.findOneAndUpdate(
      { _id: req.params.id, restaurantId: req.user!.restaurantId },
      { $set: parsed },
      { new: true },
    );
    if (!item) throw new HttpError(404, 'Menu item not found');
    emitMenuUpdate(req.user!.restaurantId);
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/menu-items/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const item = await MenuItem.findOneAndDelete({
      _id: req.params.id,
      restaurantId: req.user!.restaurantId,
    });
    if (!item) throw new HttpError(404, 'Menu item not found');
    emitMenuUpdate(req.user!.restaurantId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- Tables & Dynamic QR Codes ---
adminRouter.get('/tables', async (req: AuthenticatedRequest, res, next) => {
  try {
    const originHeader = req.headers.origin;
    const baseOrigin = typeof originHeader === 'string' ? originHeader : undefined;
    const tables = await Table.find({ restaurantId: req.user!.restaurantId }).sort({
      tableNumber: 1,
    });
    const enriched = await Promise.all(
      tables.map(async (t) => {
        const qrUrl = buildTableQrUrl(t.qrToken, baseOrigin);
        const qrDataUrl = await generateQrCodeDataUrl(qrUrl);
        return { ...t.toObject(), qrUrl, qrDataUrl };
      }),
    );
    res.json({ tables: enriched });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/tables', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = tableSchema.parse(req.body);
    const qrToken = generateOpaqueToken(18);
    const table = await Table.create({
      ...parsed,
      restaurantId: req.user!.restaurantId,
      qrToken,
    });
    const originHeader = req.headers.origin;
    const qrUrl = buildTableQrUrl(
      table.qrToken,
      typeof originHeader === 'string' ? originHeader : undefined,
    );
    const qrDataUrl = await generateQrCodeDataUrl(qrUrl);

    await recordAudit({
      restaurantId: req.user!.restaurantId,
      actorId: req.user!.sub,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: 'TABLE_CREATED',
      entityType: 'Table',
      entityId: table._id.toString(),
      summary: `Created Table ${table.tableNumber}`,
    });

    res.status(201).json({ table: { ...table.toObject(), qrUrl, qrDataUrl } });
  } catch (err) {
    next(err);
  }
});

// Bulk set total restaurant tables -> creates missing tables 1..N with unique QR codes
adminRouter.post('/tables/bulk', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = bulkTablesSchema.parse(req.body);
    const originHeader = req.headers.origin;
    const baseOrigin = typeof originHeader === 'string' ? originHeader : undefined;

    const existing = await Table.find({ restaurantId: req.user!.restaurantId });
    const existingNums = new Set(existing.map((t) => String(parseInt(t.tableNumber, 10) || t.tableNumber)));

    let createdCount = 0;
    for (let i = 1; i <= parsed.totalTables; i++) {
      if (!existingNums.has(String(i))) {
        await Table.create({
          restaurantId: req.user!.restaurantId,
          tableNumber: i < 10 ? `0${i}` : String(i),
          label: `Table ${i}`,
          zone: parsed.zone,
          capacity: parsed.defaultCapacity,
          qrToken: generateOpaqueToken(18),
          active: true,
        });
        createdCount++;
      }
    }

    const tables = await Table.find({ restaurantId: req.user!.restaurantId }).sort({
      tableNumber: 1,
    });
    const enriched = await Promise.all(
      tables.map(async (t) => {
        const qrUrl = buildTableQrUrl(t.qrToken, baseOrigin);
        const qrDataUrl = await generateQrCodeDataUrl(qrUrl);
        return { ...t.toObject(), qrUrl, qrDataUrl };
      }),
    );

    await recordAudit({
      restaurantId: req.user!.restaurantId,
      actorId: req.user!.sub,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: 'TABLES_BULK_SET',
      entityType: 'Table',
      entityId: req.user!.restaurantId,
      summary: `Set total tables to ${parsed.totalTables} (${createdCount} new created)`,
    });

    res.status(201).json({ createdCount, tables: enriched });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/tables/:id/rotate-qr', async (req: AuthenticatedRequest, res, next) => {
  try {
    const table = await Table.findOne({
      _id: req.params.id,
      restaurantId: req.user!.restaurantId,
    });
    if (!table) throw new HttpError(404, 'Table not found');
    table.qrToken = generateOpaqueToken(18);
    await table.save();

    const originHeader = req.headers.origin;
    const qrUrl = buildTableQrUrl(
      table.qrToken,
      typeof originHeader === 'string' ? originHeader : undefined,
    );
    const qrDataUrl = await generateQrCodeDataUrl(qrUrl);

    await recordAudit({
      restaurantId: req.user!.restaurantId,
      actorId: req.user!.sub,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: 'TABLE_QR_ROTATED',
      entityType: 'Table',
      entityId: table._id.toString(),
      summary: `Rotated secure QR token for Table ${table.tableNumber}`,
    });

    res.json({ table: { ...table.toObject(), qrUrl, qrDataUrl } });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/tables/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const activeOrders = await Order.countDocuments({
      tableId: req.params.id,
      status: { $nin: ['COMPLETED', 'REJECTED', 'CANCELLED'] },
    });
    if (activeOrders > 0) {
      throw new HttpError(400, 'Cannot delete a table with active orders');
    }
    await Table.findOneAndDelete({
      _id: req.params.id,
      restaurantId: req.user!.restaurantId,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- Staff Accounts (ADMIN + KITCHEN only) ---
adminRouter.get('/staff', async (req: AuthenticatedRequest, res, next) => {
  try {
    const staff = await User.find({ restaurantId: req.user!.restaurantId })
      .sort({ role: 1, name: 1 })
      .select('-passwordHash');
    res.json({ staff });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/staff', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = staffSchema.parse(req.body);
    if (!parsed.password) {
      throw new HttpError(400, 'Password (min 6 chars) is required for new accounts');
    }
    const passwordHash = await bcrypt.hash(parsed.password, 10);
    const staffMember = await User.create({
      restaurantId: req.user!.restaurantId,
      name: parsed.name,
      username: parsed.username.toLowerCase().trim(),
      email: (parsed.email || '').toLowerCase().trim(),
      passwordHash,
      role: parsed.role,
      active: parsed.active,
    });

    res.status(201).json({
      staff: {
        _id: staffMember._id,
        name: staffMember.name,
        username: staffMember.username,
        email: staffMember.email,
        role: staffMember.role,
        active: staffMember.active,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/staff/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = staffSchema.partial().parse(req.body);
    const update: Record<string, unknown> = {};
    if (parsed.name !== undefined) update.name = parsed.name;
    if (parsed.role !== undefined) update.role = parsed.role;
    if (parsed.active !== undefined) update.active = parsed.active;
    if (parsed.password) {
      update.passwordHash = await bcrypt.hash(parsed.password, 10);
    }
    const staffMember = await User.findOneAndUpdate(
      { _id: req.params.id, restaurantId: req.user!.restaurantId },
      { $set: update },
      { new: true },
    ).select('-passwordHash');
    if (!staffMember) throw new HttpError(404, 'Staff account not found');
    res.json({ staff: staffMember });
  } catch (err) {
    next(err);
  }
});

// --- Daily & Monthly Sales Analytics ---
adminRouter.get('/analytics', async (req: AuthenticatedRequest, res, next) => {
  try {
    const restaurantId = req.user!.restaurantId;
    const days = Math.min(Math.max(Number(req.query.days || 30), 1), 365);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(startOfToday.getFullYear(), startOfToday.getMonth(), 1);

    const [orders, monthOrders, tablesCount, menuCount, recentPayments] = await Promise.all([
      Order.find({ restaurantId, createdAt: { $gte: since } }).sort({ createdAt: 1 }),
      Order.find({
        restaurantId,
        createdAt: { $gte: startOfMonth },
        paymentStatus: 'PAID',
      }),
      Table.countDocuments({ restaurantId, active: true }),
      MenuItem.countDocuments({ restaurantId }),
      Payment.find({ restaurantId, status: 'SUCCEEDED' }).sort({ createdAt: -1 }).limit(10),
    ]);

    const nonCancelled = orders.filter(
      (o) => o.status !== 'CANCELLED' && o.status !== 'REJECTED',
    );
    const paidOrders = nonCancelled.filter((o) => o.paymentStatus === 'PAID');

    const totalRevenuePaise = paidOrders.reduce((s, o) => s + o.pricing.totalPaise, 0);
    const dailyRevenuePaise = paidOrders
      .filter((o) => o.createdAt >= startOfToday)
      .reduce((s, o) => s + o.pricing.totalPaise, 0);
    const monthlyRevenuePaise = monthOrders.reduce((s, o) => s + o.pricing.totalPaise, 0);
    const unpaidRevenuePaise = nonCancelled
      .filter((o) => o.paymentStatus !== 'PAID')
      .reduce((s, o) => s + o.pricing.totalPaise, 0);
    const avgOrderValuePaise = paidOrders.length
      ? Math.round(totalRevenuePaise / paidOrders.length)
      : 0;

    // Daily trend (last min(days, 14) days for clean chart)
    const chartDays = Math.min(days, 14);
    const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
    for (let i = chartDays - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, {
        date: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        revenue: 0,
        orders: 0,
      });
    }
    for (const o of nonCancelled) {
      const key = o.createdAt.toISOString().slice(0, 10);
      const bucket = dailyMap.get(key);
      if (bucket) {
        bucket.orders += 1;
        if (o.paymentStatus === 'PAID') {
          bucket.revenue += Number((o.pricing.totalPaise / 100).toFixed(2));
        }
      }
    }

    // Popular dishes
    const itemStats = new Map<
      string,
      { name: string; qty: number; revenuePaise: number; dietary: string }
    >();
    for (const o of nonCancelled) {
      for (const item of o.items) {
        const cur = itemStats.get(item.name) || {
          name: item.name,
          qty: 0,
          revenuePaise: 0,
          dietary: item.dietary,
        };
        cur.qty += item.qty;
        cur.revenuePaise += item.lineTotalPaise;
        itemStats.set(item.name, cur);
      }
    }
    const popularItems = [...itemStats.values()]
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8)
      .map((i) => ({ ...i, revenue: Number((i.revenuePaise / 100).toFixed(2)) }));

    res.json({
      summary: {
        totalRevenuePaise,
        dailyRevenuePaise,
        monthlyRevenuePaise,
        unpaidRevenuePaise,
        totalOrders: orders.length,
        paidOrdersCount: paidOrders.length,
        activeOrdersCount: orders.filter(
          (o) => !['COMPLETED', 'REJECTED', 'CANCELLED'].includes(o.status),
        ).length,
        cancelledOrRejectedCount: orders.filter((o) =>
          ['REJECTED', 'CANCELLED'].includes(o.status),
        ).length,
        avgOrderValuePaise,
        tablesCount,
        menuCount,
      },
      dailyTrend: [...dailyMap.values()],
      popularItems,
      paymentSplit: [
        {
          name: 'Pay Before Eating',
          value: nonCancelled.filter((o) => o.paymentMode === 'PAY_NOW').length,
        },
        {
          name: 'Pay After Eating',
          value: nonCancelled.filter((o) => o.paymentMode === 'PAY_AFTER').length,
        },
      ],
      recentPayments,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (req: AuthenticatedRequest, res, next) => {
  try {
    const logs = await AuditLog.find({ restaurantId: req.user!.restaurantId })
      .sort({ createdAt: -1 })
      .limit(120);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});
