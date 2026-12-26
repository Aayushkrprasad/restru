import { Server } from 'socket.io';
import type { Server as HttpServer } from 'http';
import { env } from '../config/env';
import { verifyAuthToken } from '../utils/jwt';

let ioInstance: Server | null = null;

export function initRealtime(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: env.allowedOrigins,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    // Authenticated staff (ADMIN or KITCHEN) join restaurant & role room
    socket.on('join:staff', (token: string) => {
      try {
        const payload = verifyAuthToken(token);
        socket.join(`restaurant:${payload.restaurantId}`);
        socket.join(`role:${payload.restaurantId}:${payload.role}`);
      } catch {
        socket.emit('auth:error', { message: 'Invalid staff socket token' });
      }
    });

    // Customer joins a specific table room (by opaque qrToken)
    socket.on('join:table', (tableToken: string) => {
      if (typeof tableToken === 'string' && tableToken.length >= 12) {
        socket.join(`table:${tableToken}`);
      }
    });

    // Customer joins a specific order room
    socket.on('join:order', (payload: { orderId: string; accessToken: string }) => {
      if (
        payload &&
        typeof payload.orderId === 'string' &&
        typeof payload.accessToken === 'string'
      ) {
        socket.join(`order:${payload.orderId}:${payload.accessToken}`);
      }
    });
  });

  ioInstance = io;
  return io;
}

export function getIO(): Server | null {
  return ioInstance;
}

export function emitOrderUpdate(
  event: 'order:created' | 'order:updated' | 'payment:updated',
  order: {
    _id: { toString(): string } | string;
    restaurantId: { toString(): string } | string;
    tableToken: string;
    accessToken: string;
    [key: string]: unknown;
  },
  extra?: Record<string, unknown>,
): void {
  if (!ioInstance) return;
  const orderId = order._id.toString();
  const restaurantId = order.restaurantId.toString();
  const payload = {
    orderId,
    tableToken: order.tableToken,
    ...extra,
    order,
  };
  ioInstance.to(`restaurant:${restaurantId}`).emit(event, payload);
  ioInstance.to(`table:${order.tableToken}`).emit(event, payload);
  ioInstance.to(`order:${orderId}:${order.accessToken}`).emit(event, payload);
}

export function emitKitchenTicket(
  event: 'kitchen_ticket:created' | 'kitchen_ticket:updated',
  restaurantId: string,
  ticket: unknown,
): void {
  if (!ioInstance) return;
  ioInstance.to(`restaurant:${restaurantId}`).emit(event, { ticket });
  ioInstance.to(`role:${restaurantId}:KITCHEN`).emit(event, { ticket });
  ioInstance.to(`role:${restaurantId}:ADMIN`).emit(event, { ticket });
}

export function emitMenuUpdate(restaurantId: string): void {
  if (!ioInstance) return;
  ioInstance.emit('menu:updated', { restaurantId });
}
