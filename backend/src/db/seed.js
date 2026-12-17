import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { db as defaultDb } from './connection.js';
import { runMigrations } from './migrations.js';

export const BCRYPT_SALT_ROUNDS = 10;

export const SEED_USERS = [
  {
    name: 'Ana Pérez',
    email: 'ana@example.com',
    role: 'client',
  },
  {
    name: 'Carlos Operador',
    email: 'carlos@example.com',
    role: 'operator',
  },
];

const MIN_PASSWORD_LENGTH = 8;

export function runSeed(database = defaultDb, password = process.env.DEMO_PASSWORD) {
  const isLocal = ['development', 'test'].includes(process.env.NODE_ENV);
  if (!isLocal) {
    throw new Error('La semilla solo está disponible en development o test');
  }
  if (typeof password !== 'string' || password.trim().length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Define DEMO_PASSWORD con al menos ${MIN_PASSWORD_LENGTH} caracteres`);
  }

  runMigrations(database);

  const insertUserStatement = database.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (@name, @email, @password_hash, @role)
    ON CONFLICT(email) DO NOTHING
  `);

  const seedTransaction = database.transaction((users) => {
    for (const user of users) {
      const password_hash = bcrypt.hashSync(password.trim(), BCRYPT_SALT_ROUNDS);
      insertUserStatement.run({
        name: user.name,
        email: user.email,
        password_hash,
        role: user.role,
      });
    }
  });

  seedTransaction(SEED_USERS);
}

const isDirectExecution = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectExecution) {
  runSeed();
  console.log('Database seeded successfully.');
}
