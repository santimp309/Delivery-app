import { db } from '../db/connection.js';

export function checkDatabase() {
  db.prepare('SELECT 1').get();
}
