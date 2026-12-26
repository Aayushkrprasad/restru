import { io, type Socket } from 'socket.io-client';
import { API_BASE } from './api';

let sharedSocket: Socket | null = null;

export function getSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io(API_BASE || window.location.origin, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1200,
    });
  }
  return sharedSocket;
}
