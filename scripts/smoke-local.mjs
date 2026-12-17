import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const backend = fileURLToPath(new URL('../backend/', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'delivery-smoke-'));
const keyBytes = 32;
const generateKey = () => randomBytes(keyBytes).toString('hex');
const operator = { email: 'operator@example.com', password: generateKey() };
const client = { name: 'Prueba', email: 'client@example.com', password: generateKey() };
const order = { delivery_address: 'Temporal', items: [{ name: 'Pan', quantity: 2, unit_price: 3 }] };

Object.assign(process.env, {
  NODE_ENV: 'production', JWT_SECRET: generateKey(), DB_PATH: join(folder, 'smoke.db'),
  CORS_ORIGIN: 'http://localhost', AUTH_RATE_LIMIT_MAX: '10',
});

function runScript(script, args = [], input = '') {
  execFileSync(process.execPath, [script, ...args], { cwd: backend, input, stdio: 'pipe' });
}

async function check(base, method, path, expected, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
  assert.equal(response.status, expected, path);
  console.log(method, path, response.status);
  return response.json();
}

async function exercise(base) {
  for (const path of ['/health', '/api/health']) {
    const health = await check(base, 'GET', path, 200);
    assert.equal(health.database, 'connected');
  }
  await check(base, 'POST', '/api/auth/register', 403, { ...client, role: 'operator' });
  const customer = await check(base, 'POST', '/api/auth/register', 201, client);
  assert.equal(customer.user.role, 'client');
  const staff = await check(base, 'POST', '/api/auth/login', 200, operator);
  assert.equal(staff.user.role, 'operator');
  const created = await check(base, 'POST', '/api/orders', 201, order, customer.token);
  assert.equal(created.total_amount, 6);
  const path = `/api/orders/${created.id}/status`;
  await check(base, 'PATCH', path, 403, { status: 'confirmed' }, customer.token);
  await check(base, 'PATCH', path, 200, { status: 'confirmed' }, staff.token);
  const { orders } = await check(base, 'GET', '/api/orders', 200, undefined, customer.token);
  assert.equal(orders[0].status, 'confirmed');
}

async function verifyBackup() {
  runScript('scripts/backup.js');
  const backups = join(folder, 'backups');
  const [filename] = readdirSync(backups);
  const { createConnection } = await import('../backend/src/db/connection.js');
  const { findAll } = await import('../backend/src/models/orderModel.js');
  const restored = createConnection(join(backups, filename));
  try {
    assert.equal(restored.pragma('integrity_check', { simple: true }), 'ok');
    assert.equal(findAll('confirmed', restored).length, 1);
    console.log('Copia SQLite reabierta, integridad ok y pedido confirmado presente.');
  } finally {
    restored.close();
  }
}

try {
  runScript('scripts/create-operator.js', ['Operador', operator.email], operator.password);
  console.log('Alta local mediante CLI completada.');
  const { default: app } = await import('../backend/src/app.js');
  const { db } = await import('../backend/src/db/connection.js');
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    await exercise(base);
    await verifyBackup();
    db.close();
    const health = await check(base, 'GET', '/health', 503);
    assert.deepEqual(health, { status: 'error', database: 'disconnected' });
  } finally {
    server.close();
    if (db.open) db.close();
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
