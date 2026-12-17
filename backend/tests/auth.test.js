import { provisionOperator } from '../src/services/authService.js';
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import app from '../src/app.js';
import { db } from '../src/db/connection.js';
import { runMigrations } from '../src/db/migrations.js';
import { authenticate, authorize } from '../src/middlewares/authMiddleware.js';
import { errorHandler } from '../src/middlewares/errorMiddleware.js';

const CLIENT_USER = {
  name: 'Ana Pérez',
  email: 'ana@example.com',
  password: 'Password123!',
  role: 'client',
};

const OPERATOR_USER = {
  name: 'Carlos Operador',
  email: 'carlos@example.com',
  password: 'Password123!',
  role: 'operator',
};

const PROTECTED_PATH = '/protected';
const OPERATOR_ONLY_PATH = '/operator-only';

function buildProtectedApp() {
  const protectedApp = express();
  protectedApp.use(express.json());

  protectedApp.get(PROTECTED_PATH, authenticate, (req, res) => {
    res.json({ user: req.user });
  });

  protectedApp.get(OPERATOR_ONLY_PATH, authenticate, authorize('operator'), (req, res) => {
    res.json({ ok: true });
  });

  protectedApp.use(errorHandler);
  return protectedApp;
}

const protectedApp = buildProtectedApp();

const registerUser = (payload) => request(app).post('/api/auth/register').send(payload);
const loginUser = (payload) => request(app).post('/api/auth/login').send(payload);

beforeAll(() => {
  runMigrations(db);
});

beforeEach(() => {
  db.prepare('DELETE FROM users').run();
});

describe('POST /api/auth/register', () => {
  it('registra un usuario y devuelve 201 con user y token sin password_hash', async () => {
    const response = await registerUser(CLIENT_USER);

    expect(response.status).toBe(201);
    expect(response.body.user).toEqual({
      id: expect.any(Number),
      name: CLIENT_USER.name,
      email: CLIENT_USER.email,
      role: CLIENT_USER.role,
    });
    expect(typeof response.body.token).toBe('string');
    expect(response.body.token.length).toBeGreaterThan(0);
    expect(response.body.user).not.toHaveProperty('password_hash');
    expect(JSON.stringify(response.body)).not.toContain('password_hash');
  });

  it('normaliza el email a minúsculas', async () => {
    const response = await registerUser({ ...CLIENT_USER, email: 'ANA@Example.COM' });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('ana@example.com');
  });

  it('usa el rol client por defecto cuando no se envía role', async () => {
    const { role, ...payloadWithoutRole } = CLIENT_USER;
    const response = await registerUser(payloadWithoutRole);

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('client');
  });

  it('devuelve 409 cuando el email ya está registrado', async () => {
    await registerUser(CLIENT_USER);
    const response = await registerUser(CLIENT_USER);

    expect(response.status).toBe(409);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 400 cuando faltan campos obligatorios', async () => {
    const response = await registerUser({ email: 'incompleto@example.com' });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 400 cuando el password tiene menos de 8 caracteres', async () => {
    const response = await registerUser({ ...CLIENT_USER, password: 'corto' });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 400 cuando el rol es inválido', async () => {
    const response = await registerUser({ ...CLIENT_USER, role: 'admin' });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 400 cuando el email tiene formato inválido', async () => {
    const response = await registerUser({ ...CLIENT_USER, email: 'no-es-email' });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await registerUser(CLIENT_USER);
  });

  it('devuelve 200 con user y token cuando las credenciales son válidas', async () => {
    const response = await loginUser({ email: CLIENT_USER.email, password: CLIENT_USER.password });

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({
      id: expect.any(Number),
      name: CLIENT_USER.name,
      email: CLIENT_USER.email,
      role: CLIENT_USER.role,
    });
    expect(typeof response.body.token).toBe('string');
    expect(JSON.stringify(response.body)).not.toContain('password_hash');
  });

  it('devuelve 401 cuando el password es incorrecto', async () => {
    const response = await loginUser({ email: CLIENT_USER.email, password: 'PasswordIncorrecta' });

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 401 cuando el email no existe', async () => {
    const response = await loginUser({ email: 'nadie@example.com', password: CLIENT_USER.password });

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 400 cuando los campos están vacíos', async () => {
    const response = await loginUser({ email: '', password: '' });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });
});

describe('Auth middleware', () => {
  it('devuelve 401 cuando falta el token', async () => {
    const response = await request(protectedApp).get(PROTECTED_PATH);

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 401 cuando el token es inválido', async () => {
    const response = await request(protectedApp)
      .get(PROTECTED_PATH)
      .set('Authorization', 'Bearer token-invalido');

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('error');
  });

  it('permite el acceso con un token válido y adjunta el usuario al request', async () => {
    const { body } = await registerUser(CLIENT_USER);

    const response = await request(protectedApp)
      .get(PROTECTED_PATH)
      .set('Authorization', `Bearer ${body.token}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({ id: body.user.id, role: 'client' });
  });

  it('devuelve 403 cuando el rol no está autorizado', async () => {
    const { body } = await registerUser(CLIENT_USER);

    const response = await request(protectedApp)
      .get(OPERATOR_ONLY_PATH)
      .set('Authorization', `Bearer ${body.token}`);

    expect(response.status).toBe(403);
    expect(response.body).toHaveProperty('error');
  });

  it('permite el acceso a la ruta restringida cuando el rol está autorizado', async () => {
    provisionOperator(OPERATOR_USER);
    const { body } = await loginUser(OPERATOR_USER).expect(200);
    expect(body.user.role).toBe('operator');

    const response = await request(protectedApp)
      .get(OPERATOR_ONLY_PATH)
      .set('Authorization', `Bearer ${body.token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });
});
