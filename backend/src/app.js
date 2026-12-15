import express from 'express';
import cors from 'cors';
import authRoutes from './routes/authRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import { db } from './db/connection.js';
import { errorHandler, notFoundHandler } from './middlewares/errorMiddleware.js';

const API_PREFIX = '/api';
const AUTH_PREFIX = '/auth';
const ORDERS_PREFIX = '/orders';
const HEALTH_PATH = '/health';

const app = express();

app.use(cors());
app.use(express.json());

app.get(`${API_PREFIX}${HEALTH_PATH}`, (req, res) => {
  const isDatabaseConnected = db.open;

  res.json({
    status: 'ok',
    database: isDatabaseConnected ? 'connected' : 'disconnected',
  });
});

app.use(`${API_PREFIX}${AUTH_PREFIX}`, authRoutes);
app.use(`${API_PREFIX}${ORDERS_PREFIX}`, orderRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
