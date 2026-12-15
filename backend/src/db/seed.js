import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { db as defaultDb } from './connection.js';
import { runMigrations } from './migrations.js';

export const BCRYPT_SALT_ROUNDS = 10;

export const SEED_USERS = [
  {
    name: 'Ana Pérez',
    email: 'ana@example.com',
    password: 'Password123!',
    role: 'client',
  },
  {
    name: 'Carlos Operador',
    email: 'carlos@example.com',
    password: 'Password123!',
    role: 'operator',
  },
];

export function runSeed(database = defaultDb) {
  runMigrations(database);

  const insertUserStatement = database.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (@name, @email, @password_hash, @role)
    ON CONFLICT(email) DO NOTHING
  `);

  const seedTransaction = database.transaction((users) => {
    for (const user of users) {
      const password_hash = bcrypt.hashSync(user.password, BCRYPT_SALT_ROUNDS);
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
