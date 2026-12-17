import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import { createConnection } from '../src/db/connection.js';
import { runMigrations } from '../src/db/migrations.js';
import { runSeed, SEED_USERS } from '../src/db/seed.js';

const DEMO_PASSWORD = 'Password123!';

describe('Database Layer (SQLite in-memory)', () => {
  let testDb;

  beforeEach(() => {
    testDb = createConnection(':memory:');
    runMigrations(testDb);
  });

  afterEach(() => {
    testDb.close();
    vi.unstubAllEnvs();
  });

  describe('Migrations', () => {
    it('creates users and orders tables with expected indexes', () => {
      const tables = testDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('users', 'orders')")
        .all()
        .map((row) => row.name);

      expect(tables).toContain('users');
      expect(tables).toContain('orders');

      const indexes = testDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index'")
        .all()
        .map((row) => row.name);

      expect(indexes).toContain('idx_users_email');
      expect(indexes).toContain('idx_orders_user_id');
      expect(indexes).toContain('idx_orders_status');
    });

    it('enforces role check constraint on users table', () => {
      const insertUser = testDb.prepare(`
        INSERT INTO users (name, email, password_hash, role)
        VALUES ('Admin', 'admin@example.com', 'hash', 'invalid_role')
      `);

      expect(() => insertUser.run()).toThrow(/CHECK constraint failed/);
    });

    it('enforces unique email constraint on users table', () => {
      const insertUser = testDb.prepare(`
        INSERT INTO users (name, email, password_hash, role)
        VALUES ('User 1', 'unique@example.com', 'hash', 'client')
      `);
      insertUser.run();

      const insertDuplicate = testDb.prepare(`
        INSERT INTO users (name, email, password_hash, role)
        VALUES ('User 2', 'unique@example.com', 'hash', 'operator')
      `);

      expect(() => insertDuplicate.run()).toThrow(/UNIQUE constraint failed/);
    });

    it('enforces total_amount > 0 and status constraints on orders table', () => {
      const insertUser = testDb.prepare(`
        INSERT INTO users (name, email, password_hash, role)
        VALUES ('Cliente', 'client@example.com', 'hash', 'client')
      `);
      const { lastInsertRowid: userId } = insertUser.run();

      const insertZeroTotalOrder = testDb.prepare(`
        INSERT INTO orders (user_id, delivery_address, items, total_amount, status)
        VALUES (?, 'Calle 1', '[]', 0, 'pending')
      `);
      expect(() => insertZeroTotalOrder.run(userId)).toThrow(/CHECK constraint failed/);

      const insertInvalidStatusOrder = testDb.prepare(`
        INSERT INTO orders (user_id, delivery_address, items, total_amount, status)
        VALUES (?, 'Calle 1', '[]', 10, 'shipped')
      `);
      expect(() => insertInvalidStatusOrder.run(userId)).toThrow(/CHECK constraint failed/);
    });

    it('enforces foreign key constraint on orders.user_id', () => {
      const insertOrder = testDb.prepare(`
        INSERT INTO orders (user_id, delivery_address, items, total_amount, status)
        VALUES (9999, 'Calle Inexistente', '[]', 25.5, 'pending')
      `);

      expect(() => insertOrder.run()).toThrow(/FOREIGN KEY constraint failed/);
    });
  });

  describe('Seed', () => {
    it('bloquea la semilla en producción incluso con contraseña', () => {
      vi.stubEnv('NODE_ENV', 'production');
      expect(() => runSeed(testDb, DEMO_PASSWORD)).toThrow(/development/);
      expect(testDb.prepare('SELECT COUNT(*) AS n FROM users').get().n).toBe(0);
    });

    it('exige una contraseña explícita para la demostración', () => {
      expect(() => runSeed(testDb, '')).toThrow(/DEMO_PASSWORD/);
    });

    it('seeds the initial client and operator correctly', () => {
      runSeed(testDb, DEMO_PASSWORD);

      const users = testDb.prepare('SELECT id, name, email, password_hash, role FROM users').all();
      expect(users).toHaveLength(2);

      const client = users.find((u) => u.role === 'client');
      const operator = users.find((u) => u.role === 'operator');

      expect(client).toBeDefined();
      expect(client.email).toBe('ana@example.com');
      expect(bcrypt.compareSync(DEMO_PASSWORD, client.password_hash)).toBe(true);

      expect(operator).toBeDefined();
      expect(operator.email).toBe('carlos@example.com');
      expect(bcrypt.compareSync(DEMO_PASSWORD, operator.password_hash)).toBe(true);
    });

    it('is idempotent when executed multiple times', () => {
      runSeed(testDb, DEMO_PASSWORD);
      runSeed(testDb, DEMO_PASSWORD);

      const count = testDb.prepare('SELECT COUNT(*) as count FROM users').get().count;
      expect(count).toBe(SEED_USERS.length);
    });
  });
});
