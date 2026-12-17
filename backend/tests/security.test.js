import { provisionOperator } from '../src/services/authService.js';
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import app, { createApp } from '../src/app.js';
import { createAuthRateLimiter } from '../src/middlewares/rateLimitMiddleware.js';
import { errorHandler } from '../src/middlewares/errorMiddleware.js';
import { assertValidJwtSecret, parseCorsOrigins } from '../src/utils/envValidators.js';
import { db } from '../src/db/connection.js';
import { runMigrations } from '../src/db/migrations.js';

const SECURITY_TEST_SECRET = 'security-test-secret-with-at-least-32-characters';
const OTHER_SECRET = 'otro-secreto-de-prueba-distinto-y-suficientemente-largo';

const CLIENT_A = {
  name: 'Ana Pérez',
  email: 'ana@example.com',
  password: 'Password123!',
  role: 'client',
};

const CLIENT_B = {
  name: 'Bruno Cliente',
  email: 'bruno@example.com',
  password: 'Password123!',
  role: 'client',
};

const OPERATOR = {
  name: 'Carlos Operador',
  email: 'carlos@example.com',
  password: 'Password123!',
  role: 'operator',
};

const VALID_ORDER = {
  delivery_address: 'Av. Arce 2140, La Paz',
  notes: 'Tocar el timbre 2B',
  items: [
    { name: 'Hamburguesa Clásica', quantity: 2, unit_price: 35.0 },
    { name: 'Papas Fritas', quantity: 1, unit_price: 15.0 },
  ],
};

const HEALTH_PATH = '/api/health';
const REGISTER_PATH = '/api/auth/register';
const LOGIN_PATH = '/api/auth/login';
const ORDERS_PATH = '/api/orders';

const DEV_ORIGIN = 'http://localhost:5173';
const EVIL_ORIGIN = 'http://evil.example';
const ALLOWED_ORIGIN = 'http://allowed.example';

const JSON_LIMIT_BYTES = 10 * 1024;
const HUGE_BODY_SIZE = 200_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 2;

const tokens = {};
const userIds = {};

const authHeader = (token) => ({ Authorization: `Bearer ${token}` });

const registerUser = (payload) => request(app).post(REGISTER_PATH).send(payload);

const loginUser = (payload, target = app) => request(target).post(LOGIN_PATH).send(payload);

const createOrder = (token, payload = VALID_ORDER) =>
  request(app).post(ORDERS_PATH).set(authHeader(token)).send(payload);

function encodeSegment(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decodePayload(token) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
}

function overrideCorsOrigin(value) {
  const previous = process.env.CORS_ORIGIN;
  process.env.CORS_ORIGIN = value;

  return () => {
    if (previous === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = previous;
    }
  };
}

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', SECURITY_TEST_SECRET);
  runMigrations(db);
  db.prepare('DELETE FROM orders').run();
  db.prepare('DELETE FROM users').run();

  const clientAResponse = await registerUser(CLIENT_A);
  const clientBResponse = await registerUser(CLIENT_B);
  provisionOperator(OPERATOR);
  const operatorResponse = await request(app).post('/api/auth/login').send(OPERATOR).expect(200);

  tokens.clientA = clientAResponse.body.token;
  tokens.clientB = clientBResponse.body.token;
  tokens.operator = operatorResponse.body.token;

  userIds.clientA = clientAResponse.body.user.id;
});

beforeEach(() => {
  db.prepare('DELETE FROM orders').run();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('Cabeceras de seguridad (helmet)', () => {
  it('elimina X-Powered-By y añade X-Content-Type-Options: nosniff en GET /api/health', async () => {
    const response = await request(app).get(HEALTH_PATH);

    expect(response.status).toBe(200);
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('incluye Content-Security-Policy, X-Frame-Options y Referrer-Policy', async () => {
    const response = await request(app).get(HEALTH_PATH);

    expect(response.headers['content-security-policy']).toBeDefined();
    expect(response.headers['x-frame-options']).toBeDefined();
    expect(response.headers['referrer-policy']).toBeDefined();
  });
});

describe('CORS restringido', () => {
  it('no devuelve Access-Control-Allow-Origin para un origen no permitido', async () => {
    const restoreCorsOrigin = overrideCorsOrigin('');

    try {
      const targetApp = createApp();
      const response = await request(targetApp).get(HEALTH_PATH).set('Origin', EVIL_ORIGIN);

      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      restoreCorsOrigin();
    }
  });

  it('permite el origen de desarrollo por defecto cuando CORS_ORIGIN no está definido', async () => {
    const restoreCorsOrigin = overrideCorsOrigin('');

    try {
      const targetApp = createApp();
      const response = await request(targetApp).get(HEALTH_PATH).set('Origin', DEV_ORIGIN);

      expect(response.headers['access-control-allow-origin']).toBe(DEV_ORIGIN);
    } finally {
      restoreCorsOrigin();
    }
  });

  it('respeta la allowlist configurada en CORS_ORIGIN', async () => {
    const restoreCorsOrigin = overrideCorsOrigin(ALLOWED_ORIGIN);

    try {
      const targetApp = createApp();
      const allowedResponse = await request(targetApp).get(HEALTH_PATH).set('Origin', ALLOWED_ORIGIN);
      const blockedResponse = await request(targetApp).get(HEALTH_PATH).set('Origin', EVIL_ORIGIN);

      expect(allowedResponse.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
      expect(blockedResponse.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      restoreCorsOrigin();
    }
  });

  it('en producción sin orígenes configurados tampoco autoriza Vite', async () => {
    const previous = process.env.NODE_ENV;
    const restore = overrideCorsOrigin('');
    try {
      process.env.NODE_ENV = 'production';
      const response = await request(createApp()).get(HEALTH_PATH).set('Origin', DEV_ORIGIN);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      process.env.NODE_ENV = previous;
      restore();
    }
  });

  it('parseCorsOrigins separa, limpia espacios y descarta entradas vacías', () => {
    expect(parseCorsOrigins(' http://a.example , http://b.example , ')).toEqual([
      'http://a.example',
      'http://b.example',
    ]);
    expect(parseCorsOrigins(undefined)).toEqual([]);
  });
});

describe('Límite de tamaño del body (DoS)', () => {
  const oversizedPayload = {
    email: CLIENT_A.email,
    password: 'x'.repeat(HUGE_BODY_SIZE),
  };

  it('responde 413 cuando el JSON supera 10kb', async () => {
    const response = await request(app).post(LOGIN_PATH).send(oversizedPayload);

    expect(JSON.stringify(oversizedPayload).length).toBeGreaterThan(JSON_LIMIT_BYTES);
    expect(response.status).toBe(413);
  });

  it('responde 413 con { error } genérico sin exponer detalles del parser', async () => {
    const response = await request(app).post(LOGIN_PATH).send(oversizedPayload);

    expect(response.body).toEqual({ error: 'El cuerpo de la solicitud es demasiado grande' });
    expect(JSON.stringify(response.body)).not.toMatch(/entity\.too\.large|stack|at /i);
  });
});

describe('SE-02 Anti-IDOR en pedidos', () => {
  it('cliente A recibe 403 al consultar un pedido de B', async () => {
    const order = (await createOrder(tokens.clientB)).body;

    const response = await request(app)
      .get(`${ORDERS_PATH}/${order.id}`)
      .set(authHeader(tokens.clientA));

    expect(response.status).toBe(403);
  });

  it('cliente A recibe 403 al modificar un pedido de B', async () => {
    const order = (await createOrder(tokens.clientB)).body;

    const response = await request(app)
      .patch(`${ORDERS_PATH}/${order.id}/status`)
      .set(authHeader(tokens.clientA))
      .send({ status: 'cancelled' });

    expect(response.status).toBe(403);
  });

  it('un operator recibe 200 al consultar el pedido de cualquier client (control positivo)', async () => {
    const order = (await createOrder(tokens.clientA)).body;

    const response = await request(app)
      .get(`${ORDERS_PATH}/${order.id}`)
      .set(authHeader(tokens.operator));

    expect(response.status).toBe(200);
    expect(response.body.id).toBe(order.id);
  });
});

describe('SE-02 Escalación de privilegios vertical (roles)', () => {
  it('rechaza el registro público de un operador sin crear cuenta ni emitir JWT', async () => {
    const email = 'nuevo-operador@example.com';
    const response = await registerUser({ ...OPERATOR, email });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect(db.prepare('SELECT id FROM users WHERE email = ?').get(email)).toBeUndefined();
  });

  it('cliente recibe 403 en la operación exclusiva del operador PATCH a confirmed', async () => {
    const order = (await createOrder(tokens.clientA)).body;

    const response = await request(app)
      .patch(`${ORDERS_PATH}/${order.id}/status`)
      .set(authHeader(tokens.clientA))
      .send({ status: 'confirmed' });

    expect(response.status).toBe(403);
  });

  it('un client recibe 403 al intentar marcar su pedido como delivered', async () => {
    const order = (await createOrder(tokens.clientA)).body;

    const response = await request(app)
      .patch(`${ORDERS_PATH}/${order.id}/status`)
      .set(authHeader(tokens.clientA))
      .send({ status: 'delivered' });

    expect(response.status).toBe(403);
  });

  it('un operator recibe 403 al intentar crear un pedido', async () => {
    const response = await createOrder(tokens.operator);

    expect(response.status).toBe(403);
  });
});

describe('SE-01 JWT manipulado, expirado o con algoritmo inválido', () => {
  it('limita los JWT de registro y login a 15 minutos', () => {
    const lifetimeSeconds = 15 * 60;
    for (const token of [tokens.clientA, tokens.operator]) {
      const { iat, exp } = decodePayload(token);
      expect(exp - iat).toBe(lifetimeSeconds);
    }
  });

  it('rechaza un token firmado sin expiración', async () => {
    const token = jwt.sign({ id: userIds.clientA, role: 'client' }, SECURITY_TEST_SECRET);
    await request(app).get(ORDERS_PATH).set(authHeader(token)).expect(401);
  });

  it('rechaza con 401 un token con payload alterado (role operator) y firma original', async () => {
    const [header, , signature] = tokens.clientA.split('.');
    const tamperedPayload = { ...decodePayload(tokens.clientA), role: 'operator' };
    const tamperedToken = `${header}.${encodeSegment(tamperedPayload)}.${signature}`;

    const response = await request(app).get(ORDERS_PATH).set(authHeader(tamperedToken));

    expect(response.status).toBe(401);
  });

  it('rechaza con 401 un token expirado', async () => {
    const expiredToken = jwt.sign({ id: userIds.clientA, role: 'client' }, SECURITY_TEST_SECRET, {
      expiresIn: '-1s',
      algorithm: 'HS256',
    });

    const response = await request(app).get(ORDERS_PATH).set(authHeader(expiredToken));

    expect(response.status).toBe(401);
  });

  it('rechaza con 401 un token con alg "none"', async () => {
    const noneHeader = encodeSegment({ alg: 'none', typ: 'JWT' });
    const nonePayload = encodeSegment({ id: userIds.clientA, role: 'operator' });
    const noneToken = `${noneHeader}.${nonePayload}.`;

    const response = await request(app).get(ORDERS_PATH).set(authHeader(noneToken));

    expect(response.status).toBe(401);
  });

  it('rechaza con 401 un token firmado con otro secreto', async () => {
    const foreignToken = jwt.sign({ id: userIds.clientA, role: 'operator' }, OTHER_SECRET, {
      algorithm: 'HS256',
    });

    const response = await request(app).get(ORDERS_PATH).set(authHeader(foreignToken));

    expect(response.status).toBe(401);
  });

  it('rechaza con 401 un token con formato inválido', async () => {
    const response = await request(app).get(ORDERS_PATH).set(authHeader('esto.no.es-un-jwt'));

    expect(response.status).toBe(401);
  });
});

describe('Validación de JWT_SECRET al arranque', () => {
  it('assertValidJwtSecret lanza error si JWT_SECRET falta fuera de test', () => {
    expect(() => assertValidJwtSecret({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
  });

  it('assertValidJwtSecret lanza error si JWT_SECRET tiene menos de 32 caracteres', () => {
    expect(() =>
      assertValidJwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'secreto-corto' })
    ).toThrow(/32/);
  });

  it('assertValidJwtSecret acepta un secreto de 32+ caracteres', () => {
    expect(() =>
      assertValidJwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'a'.repeat(32) })
    ).not.toThrow();
  });

  it('assertValidJwtSecret no valida en NODE_ENV=test', () => {
    expect(() => assertValidJwtSecret({ NODE_ENV: 'test' })).not.toThrow();
  });
});

describe('No fuga de información en errores', () => {
  function buildLeakyApp() {
    const leakyApp = express();

    leakyApp.get('/boom', () => {
      const error = new Error('SQLITE_ERROR: no such table: secret_users');
      error.code = 'SQLITE_ERROR';
      throw error;
    });

    leakyApp.use(errorHandler);
    return leakyApp;
  }

  it('responde 500 genérico sin stack ni mensajes de SQLite ante un error interno simulado', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const response = await request(buildLeakyApp()).get('/boom');

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ error: 'Error interno del servidor' });
      expect(JSON.stringify(response.body)).not.toMatch(/SQLITE_ERROR|no such table|stack/i);
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('responde 400 genérico ante un JSON malformado sin detalle del parser', async () => {
    const response = await request(app)
      .post(LOGIN_PATH)
      .set('Content-Type', 'application/json')
      .send('{"broken"');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'El cuerpo de la solicitud no es un JSON válido' });
  });
});

describe('SE-03 Inyección SQL', () => {
  it('no permite bypass de login con email de inyección', async () => {
    const response = await loginUser({ email: "' OR '1'='1", password: 'Password123!' });

    expect(response.status).toBe(401);
    expect(response.body).not.toHaveProperty('token');
  });

  it('no permite bypass de login con password de inyección y email válido', async () => {
    const response = await loginUser({ email: CLIENT_A.email, password: "' OR '1'='1" });

    expect(response.status).toBe(401);
    expect(response.body).not.toHaveProperty('token');
  });

  it('rechaza filtros de estado con payload de inyección (400)', async () => {
    const response = await request(app)
      .get(ORDERS_PATH)
      .query({ status: "pending' OR '1'='1" })
      .set(authHeader(tokens.clientA));

    expect(response.status).toBe(400);
  });

  it('rechaza ids no numéricos con payload de inyección (404)', async () => {
    const response = await request(app)
      .get(`${ORDERS_PATH}/${encodeURIComponent('1 OR 1=1')}`)
      .set(authHeader(tokens.clientA));

    expect(response.status).toBe(404);
  });

  it('mantiene la tabla users intacta tras los intentos', async () => {
    const countUsers = () => db.prepare('SELECT COUNT(*) AS total FROM users').get().total;
    const usersBefore = countUsers();

    await loginUser({ email: "' OR '1'='1' --", password: "' OR '1'='1" });
    await request(app).post(REGISTER_PATH).send({
      name: "Robert'); DROP TABLE users;--",
      email: "' OR 1=1 --",
      password: 'Password123!',
    });

    expect(countUsers()).toBe(usersBefore);
  });
});

describe('SE-03 XSS', () => {
  const script = '<ScRiPt>alert(1)</ScRiPt>';

  it.each([
    { delivery_address: script },
    { notes: '<script>alert(1)</script>' },
    { items: [{ name: script, quantity: 1, unit_price: 5 }] },
  ])('rechaza script en pedido con 400 sin persistir ni reflejar el contenido %j', async (changes) => {
    const response = await createOrder(tokens.clientA, { ...VALID_ORDER, ...changes });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect(response.text).not.toMatch(/<script/i);
    expect(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n).toBe(0);
  });

  it('rechaza script en el nombre de registro sin devolver 500 ni credenciales', async () => {
    const response = await registerUser({ ...CLIENT_A, name: script, email: 'xss@example.com' });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect(response.text).not.toMatch(/<script/i);
  });
});

describe('Rate limiting en /api/auth', () => {
  const INVALID_CREDENTIALS = { email: 'nadie@example.com', password: 'Password123!' };

  function buildLimitedApp() {
    return createApp({
      authRateLimiter: createAuthRateLimiter({
        windowMs: RATE_LIMIT_WINDOW_MS,
        limit: RATE_LIMIT_MAX,
      }),
    });
  }

  it('devuelve 429 con { error } al superar el límite configurado', async () => {
    const limitedApp = buildLimitedApp();

    await loginUser(INVALID_CREDENTIALS, limitedApp);
    await loginUser(INVALID_CREDENTIALS, limitedApp);
    const blockedResponse = await loginUser(INVALID_CREDENTIALS, limitedApp);

    expect(blockedResponse.status).toBe(429);
    expect(blockedResponse.body).toEqual({ error: expect.any(String) });
  });

  it('incluye cabeceras RateLimit (draft-7) en la respuesta 429', async () => {
    const limitedApp = buildLimitedApp();

    await loginUser(INVALID_CREDENTIALS, limitedApp);
    await loginUser(INVALID_CREDENTIALS, limitedApp);
    const blockedResponse = await loginUser(INVALID_CREDENTIALS, limitedApp);

    expect(blockedResponse.headers['ratelimit']).toBeDefined();
  });
});

describe('SE-03 Texto de entrega', () => {
  it.each([
    ['delivery_address', '<img src=x onerror="alert(1)">'],
    ['notes', '<SvG/onload="alert(1)">'],
    ['delivery_address', 'Entrada\u0000sur'],
    ['notes', 'Piso\u001b2'],
    ['delivery_address', ['Calle 1']],
    ['notes', { texto: 'Timbre' }],
    ['delivery_address', 123],
    ['notes', false],
  ])('rechaza %s inválido (%j) sin reflejarlo ni guardar filas', async (field, value) => {
    const response = await createOrder(tokens.clientA, { ...VALID_ORDER, [field]: value });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect(response.body.error).not.toContain(String(value));
    expect(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n).toBe(0);
  });

  it('acepta notas nulas y conserva apóstrofes, acentos y comparaciones', async () => {
    const address = "Pasaje O'Hara, portón < 10 & piso > 1";
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER, delivery_address: address, notes: null,
    }).expect(201);
    expect(response.body).toMatchObject({ delivery_address: address, notes: null });
  });

  it('conserva saltos de línea y tabulaciones interiores en notas', async () => {
    const notes = 'Piso 2\nTimbre\tB';
    const response = await createOrder(tokens.clientA, { ...VALID_ORDER, notes }).expect(201);
    expect(response.body.notes).toBe(notes);
  });
});

describe('Regresiones de autenticación y permisos', () => {
  it('rechaza un JWT de más de 15 minutos aunque exp siga vigente', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = jwt.sign({
      id: userIds.clientA, role: 'client', iat: now - 16 * 60, exp: now + 60,
    }, SECURITY_TEST_SECRET, { algorithm: 'HS256' });
    await request(app).get(ORDERS_PATH).set(authHeader(token)).expect(401);
  });

  it('conserva el estado tras denegar modificaciones por propiedad y rol', async () => {
    const { body: order } = await createOrder(tokens.clientA).expect(201);
    const path = `${ORDERS_PATH}/${order.id}`;
    for (const [token, status] of [[tokens.clientB, 'cancelled'], [tokens.clientA, 'confirmed']]) {
      await request(app).patch(path + '/status').set(authHeader(token)).send({ status }).expect(403);
      const response = await request(app).get(path).set(authHeader(tokens.clientA)).expect(200);
      expect(response.body.status).toBe('pending');
    }
  });

  it('aplica Helmet también a errores 401', async () => {
    const response = await request(app).get(ORDERS_PATH).expect(401);
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toBeDefined();
  });

  it('comparte la cuota de autenticación entre login y registro', async () => {
    const authRateLimiter = createAuthRateLimiter({ limit: 1, windowMs: RATE_LIMIT_WINDOW_MS });
    const target = createApp({ authRateLimiter });
    await loginUser({}, target).expect(400);
    await request(target).post(REGISTER_PATH).send({}).expect(429);
  });
});
