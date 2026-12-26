import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import type { StaffRole } from './orderState';

export interface AuthTokenPayload {
  sub: string;
  restaurantId: string;
  role: StaffRole;
  name: string;
  username: string;
  email: string;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
}
