import { db as defaultDb } from '../db/connection.js';

const ORDER_DETAIL_COLUMNS =
  'id, user_id, delivery_address, items, total_amount, notes, status, created_at, updated_at';
const ORDER_SUMMARY_COLUMNS = 'id, user_id, delivery_address, total_amount, status, created_at';
const ORDER_BY_RECENT_FIRST = 'ORDER BY id DESC';

function toDetail(row) {
  return row ? { ...row, items: JSON.parse(row.items) } : null;
}

function buildListQuery({ userId, status }) {
  const conditions = [];
  const params = [];

  if (userId !== undefined) {
    conditions.push('user_id = ?');
    params.push(userId);
  }

  if (status) {
    conditions.push('status = ?');
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  return {
    sql: `SELECT ${ORDER_SUMMARY_COLUMNS} FROM orders ${whereClause} ${ORDER_BY_RECENT_FIRST}`,
    params,
  };
}

export function findById(id, database = defaultDb) {
  const row = database
    .prepare(`SELECT ${ORDER_DETAIL_COLUMNS} FROM orders WHERE id = ?`)
    .get(id);

  return toDetail(row);
}

export function findByUserId(userId, status, database = defaultDb) {
  const { sql, params } = buildListQuery({ userId, status });
  return database.prepare(sql).all(...params);
}

export function findAll(status, database = defaultDb) {
  const { sql, params } = buildListQuery({ status });
  return database.prepare(sql).all(...params);
}

export function create(
  { userId, deliveryAddress, items, totalAmount, notes },
  database = defaultDb
) {
  const result = database
    .prepare(
      `INSERT INTO orders (user_id, delivery_address, items, total_amount, notes)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(userId, deliveryAddress, JSON.stringify(items), totalAmount, notes);

  return findById(result.lastInsertRowid, database);
}

export function updateStatus(id, status, database = defaultDb) {
  const result = database
    .prepare(
      `UPDATE orders
       SET status = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .run(status, id);

  return result.changes > 0 ? findById(id, database) : null;
}
