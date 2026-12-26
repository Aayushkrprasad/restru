import { env } from '../config/env';
import { verifyHmacSha256 } from '../utils/crypto';

export interface CreateGatewayOrderInput {
  amountPaise: number;
  currency: string;
  receipt: string;
  orderCode: string;
}

export interface CreatedRazorpayOrder {
  provider: 'razorpay';
  gatewayOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
}

export function isRazorpayConfigured(): boolean {
  return Boolean(
    env.razorpayKeyId &&
      env.razorpayKeyId.trim().length > 5 &&
      env.razorpayKeySecret &&
      env.razorpayKeySecret.trim().length > 5,
  );
}

export function getPaymentGatewayStatus(): {
  provider: 'razorpay' | 'unconfigured';
  configured: boolean;
  keyId?: string;
} {
  if (isRazorpayConfigured()) {
    return {
      provider: 'razorpay',
      configured: true,
      keyId: env.razorpayKeyId,
    };
  }
  return { provider: 'unconfigured', configured: false };
}

/**
 * Creates a real Razorpay Order via Razorpay's REST API.
 * Throws PAYMENT_GATEWAY_NOT_CONFIGURED if real credentials are not set — never fakes/simulates payments.
 */
export async function createRazorpayOrder(
  input: CreateGatewayOrderInput,
): Promise<CreatedRazorpayOrder> {
  if (!isRazorpayConfigured()) {
    throw new Error('PAYMENT_GATEWAY_NOT_CONFIGURED');
  }

  const authHeader = Buffer.from(
    `${env.razorpayKeyId}:${env.razorpayKeySecret}`,
  ).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: input.amountPaise,
      currency: input.currency,
      receipt: input.receipt,
      notes: { orderCode: input.orderCode },
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Razorpay order creation failed (${response.status}): ${text}`);
  }

  const data = (await response.json()) as {
    id: string;
    amount: number;
    currency: string;
  };

  return {
    provider: 'razorpay',
    gatewayOrderId: data.id,
    amountPaise: data.amount,
    currency: data.currency,
    keyId: env.razorpayKeyId,
  };
}

/**
 * Verifies Razorpay Checkout callback signature using HMAC-SHA256(order_id + "|" + payment_id, RAZORPAY_KEY_SECRET).
 */
export function verifyRazorpayCheckoutSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  if (!isRazorpayConfigured()) return false;
  const body = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  return verifyHmacSha256(body, params.razorpaySignature, env.razorpayKeySecret);
}

/**
 * Verifies Razorpay server-to-server webhook signature using HMAC-SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET).
 */
export function verifyWebhookSignature(
  provider: 'razorpay',
  rawBody: Buffer | string,
  signature: string,
): boolean {
  const secret = env.razorpayWebhookSecret || env.razorpayKeySecret;
  if (!secret || provider !== 'razorpay') return false;
  return verifyHmacSha256(rawBody, signature, secret);
}
