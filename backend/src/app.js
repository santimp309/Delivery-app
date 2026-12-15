import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes from './routes/authRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import { db } from './db/connection.js';
import { errorHandler, notFoundHandler } from './middlewares/errorMiddleware.js';
import { createAuthRateLimiter } from './middlewares/rateLimitMiddleware.js';
import { parseCorsOrigins } from './utils/envValidators.js';

const API_PREFIX = '/api';
const AUTH_PREFIX = '/auth';
const ORDERS_PREFIX = '/orders';
const HEALTH_PATH = '/health';

const JSON_BODY_LIMIT = '10kb';
const DEV_FALLBACK_ORIGIN = 'http://localhost:5173';
const PRODUCTION_ENVIRONMENT = 'production';

function buildCorsOptions() {
  const configuredOrigins = parseCorsOrigins(process.env.CORS_ORIGIN);

  if (configuredOrigins.length > 0) {
    return { origin: configuredOrigins };
  }

  const isProduction = process.env.NODE_ENV === PRODUCTION_ENVIRONMENT;

  return { origin: isProduction ? false : [DEV_FALLBACK_ORIGIN] };
}

export function createApp({ authRateLimiter = createAuthRateLimiter() } = {}) {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get(`${API_PREFIX}${HEALTH_PATH}`, (req, res) => {
    const isDatabaseConnected = db.open;

    res.json({
      status: 'ok',
      database: isDatabaseConnected ? 'connected' : 'disconnected',
    });
  });

  app.use(`${API_PREFIX}${AUTH_PREFIX}`, authRateLimiter, authRoutes);
  app.use(`${API_PREFIX}${ORDERS_PREFIX}`, orderRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
