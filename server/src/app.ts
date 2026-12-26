import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { env } from './config/env';
import { initRealtime } from './services/realtime';
import { authRouter } from './routes/auth.routes';
import { publicRouter } from './routes/public.routes';
import { webhookRouter } from './routes/webhook.routes';
import { staffRouter } from './routes/staff.routes';
import { adminRouter } from './routes/admin.routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { uploadsDir } from './middleware/upload';

export function createApp() {
  const app = express();
  const httpServer = createServer(app);

  // Security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.allowedOrigins.includes(origin) || !env.isProd) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      credentials: true,
    }),
  );

  // Rate limiting
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.isProd ? 400 : 2000,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  // Capture raw body for webhook HMAC verification
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(cookieParser());

  // Serve uploaded food images
  app.use('/uploads', express.static(uploadsDir));

  // Routes
  app.get('/api/health', (_req, res) =>
    res.json({
      status: 'ok',
      service: 'tableflow-api',
      timestamp: new Date().toISOString(),
    }),
  );
  app.use('/api/auth', authRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/webhooks', webhookRouter);
  app.use('/api/staff', staffRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  const io = initRealtime(httpServer);

  return { app, httpServer, io };
}
