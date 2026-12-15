import { pathToFileURL } from 'node:url';
import { db as defaultDb } from './connection.js';

export const MIGRATION_SQL = `
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('client', 'operator')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    delivery_address TEXT NOT NULL,
    items TEXT NOT NULL,
    total_amount REAL NOT NULL CHECK(total_amount > 0),
    notes TEXT,
    status TEXT NOT NULL CHECK(status IN ('pending', 'confirmed', 'on_the_way', 'delivered', 'rejected', 'cancelled')) DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
  CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
`;

export function runMigrations(database = defaultDb) {
  database.exec(MIGRATION_SQL);
}

const isDirectExecution = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectExecution) {
  runMigrations();
  console.log('Migrations completed successfully.');
}
