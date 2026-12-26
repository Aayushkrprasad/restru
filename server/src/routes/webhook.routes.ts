import { Router, type Request } from 'express';
import { processVerifiedPaymentWebhook } from '../services/paymentSettlement';

export const webhookRouter = Router();

type RawBodyRequest = Request & { rawBody?: Buffer };

webhookRouter.post('/razorpay', async (req: RawBodyRequest, res) => {
  try {
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const result = await processVerifiedPaymentWebhook({
      provider: 'razorpay',
      rawBody,
      signature,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Webhook processing failed';
    if (message === 'INVALID_WEBHOOK_SIGNATURE') {
      res.status(401).json({ error: 'Invalid Razorpay webhook signature' });
      return;
    }
    if (message === 'PAYMENT_AMOUNT_MISMATCH') {
      res.status(400).json({ error: 'Payment amount mismatch' });
      return;
    }
    console.error('[Webhook Razorpay Error]', err);
    res.status(500).json({ error: 'Webhook processing error' });
  }
});
