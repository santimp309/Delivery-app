import { db as defaultDb } from '../db/connection.js';

const USER_COLUMNS = 'id, name, email, password_hash, role, created_at';

export function findByEmail(email, database = defaultDb) {
  return database
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE email = ?`)
    .get(email);
}

export function findById(id, database = defaultDb) {
  return database
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`)
    .get(id);
}

export function create({ name, email, passwordHash, role }, database = defaultDb) {
  const result = database
    .prepare(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, ?)`
    )
    .run(name, email, passwordHash, role);

  return findById(result.lastInsertRowid, database);
}
