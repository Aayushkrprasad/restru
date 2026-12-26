import { Schema, model, type Document } from 'mongoose';

export interface IWebhookEvent extends Document {
  provider: string;
  eventId: string;
  eventType: string;
  payloadHash: string;
  status: 'PROCESSED' | 'IGNORED' | 'FAILED';
  processedAt: Date;
}

const webhookEventSchema = new Schema<IWebhookEvent>({
  provider: { type: String, required: true },
  eventId: { type: String, required: true },
  eventType: { type: String, required: true },
  payloadHash: { type: String, required: true },
  status: {
    type: String,
    enum: ['PROCESSED', 'IGNORED', 'FAILED'],
    default: 'PROCESSED',
  },
  processedAt: { type: Date, default: Date.now },
});

webhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });

export const WebhookEvent = model<IWebhookEvent>('WebhookEvent', webhookEventSchema);
