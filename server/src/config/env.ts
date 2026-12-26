import 'dotenv/config';

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

if (isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 24)) {
  throw new Error('JWT_SECRET must be set (min 24 chars) in production.');
}

export const env = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT || 5000),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tableflow',
  useInMemoryDb:
    process.env.USE_IN_MEMORY_DB === 'true' || process.argv.includes('--memory'),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  allowedOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  jwtSecret:
    process.env.JWT_SECRET || 'tableflow-dev-jwt-secret-change-in-production-2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  paymentProvider: (process.env.PAYMENT_PROVIDER || 'demo') as 'demo' | 'razorpay',
  paymentWebhookSecret:
    process.env.PAYMENT_WEBHOOK_SECRET || 'tableflow-demo-webhook-secret-2026',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY || '',
};
