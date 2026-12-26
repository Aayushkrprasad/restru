import type { NextFunction, Request, Response } from 'express';
import { verifyAuthToken, type AuthTokenPayload } from '../utils/jwt';
import { User } from '../models';
import type { StaffRole } from '../utils/orderState';

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.tableflow_token;
  if (typeof cookieToken === 'string' && cookieToken.length > 10) {
    return cookieToken;
  }
  return null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const decoded = verifyAuthToken(token);
    const user = await User.findById(decoded.sub).select(
      'active role restaurantId name username email',
    );
    if (!user || !user.active) {
      res.status(401).json({ error: 'Account inactive or not found' });
      return;
    }
    req.user = {
      sub: user._id.toString(),
      restaurantId: user.restaurantId.toString(),
      role: user.role,
      name: user.name,
      username: user.username,
      email: user.email || '',
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

export function requireRole(...allowedRoles: StaffRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Forbidden: requires role ${allowedRoles.join(' or ')}`,
      });
      return;
    }
    next();
  };
}
