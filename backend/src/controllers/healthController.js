import { checkDatabase } from '../models/healthModel.js';

const SERVICE_UNAVAILABLE = 503;

export function health(req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    checkDatabase();
  } catch {
    return res.status(SERVICE_UNAVAILABLE).json({ status: 'error', database: 'disconnected' });
  }

  return res.json({ status: 'ok', database: 'connected' });
}
