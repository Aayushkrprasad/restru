import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, Restaurant } from '../models';
import { loginSchema } from '../utils/validators';
import { signAuthToken } from '../utils/jwt';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth';
import { recordAudit } from '../services/audit';

export const authRouter = Router();

authRouter.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const identifier = (parsed.username || parsed.email || '').trim().toLowerCase();
    if (!identifier) {
      res.status(400).json({ error: 'Username is required' });
      return;
    }

    const user = await User.findOne({
      $or: [{ username: identifier }, { email: identifier }],
    }).select('+passwordHash');

    if (!user || !user.active) {
      res.status(401).json({ error: 'Invalid username or password' });
      return;
    }

    const ok = await bcrypt.compare(parsed.password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid username or password' });
      return;
    }

    user.lastLoginAt = new Date();
    await user.save();

    const restaurant = await Restaurant.findById(user.restaurantId).select(
      'name slug currency taxRates paymentSettings invoicePrefix',
    );

    const token = signAuthToken({
      sub: user._id.toString(),
      restaurantId: user.restaurantId.toString(),
      role: user.role,
      name: user.name,
      username: user.username,
      email: user.email || '',
    });

    await recordAudit({
      restaurantId: user.restaurantId,
      actorId: user._id,
      actorName: user.name,
      actorRole: user.role,
      action: 'STAFF_LOGIN',
      entityType: 'User',
      entityId: user._id.toString(),
      summary: `${user.username} (${user.role}) signed in`,
      ip: req.ip,
    });

    res.cookie('tableflow_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 12 * 60 * 60 * 1000,
    });

    res.json({
      token,
      user: {
        id: user._id.toString(),
        name: user.name,
        username: user.username,
        email: user.email || '',
        role: user.role,
        restaurantId: user.restaurantId.toString(),
      },
      restaurant,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie('tableflow_token');
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = req.user!;
    const restaurant = await Restaurant.findById(user.restaurantId).select(
      'name slug tagline address phone email website gstNumber currency taxRates paymentSettings invoicePrefix',
    );
    res.json({
      user: {
        id: user.sub,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        restaurantId: user.restaurantId,
      },
      restaurant,
    });
  } catch (err) {
    next(err);
  }
});
