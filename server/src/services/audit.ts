import { AuditLog } from '../models';
import type { Types } from 'mongoose';

interface AuditInput {
  restaurantId: Types.ObjectId | string;
  actorId?: Types.ObjectId | string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  ip?: string;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await AuditLog.create({
      restaurantId: input.restaurantId,
      actorId: input.actorId,
      actorName: input.actorName,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      summary: input.summary,
      metadata: input.metadata,
      ip: input.ip,
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit entry:', err);
  }
}
