import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import * as userModel from '../models/userModel.js';

const BCRYPT_SALT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;
const TOKEN_EXPIRATION = '1d';
const JWT_ALGORITHM = 'HS256';
const DEFAULT_ROLE = 'client';
const VALID_ROLES = new Set(['client', 'operator']);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEST_JWT_SECRET = 'test-jwt-secret';
const UNIQUE_CONSTRAINT_CODE = 'SQLITE_CONSTRAINT_UNIQUE';

const ERROR_MESSAGES = {
  requiredField: (field) => `El campo ${field} es obligatorio`,
  invalidEmail: 'El formato del email es inválido',
  invalidRole: 'El rol debe ser client u operator',
  shortPassword: `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`,
  duplicateEmail: 'El correo electrónico ya está registrado',
  invalidCredentials: 'Credenciales inválidas',
  invalidToken: 'Token inválido o expirado',
};

const HTTP_STATUS = {
  badRequest: 400,
  unauthorized: 401,
  conflict: 409,
};

export class AuthError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = 'AuthError';
    this.statusCode = statusCode;
  }
}

function getJwtSecret() {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }

  if (process.env.NODE_ENV === 'test') {
    return TEST_JWT_SECRET;
  }

  throw new Error('JWT_SECRET no está configurado');
}

function assertRequiredString(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AuthError(ERROR_MESSAGES.requiredField(fieldName), HTTP_STATUS.badRequest);
  }

  return value.trim();
}

function normalizeEmail(email) {
  return email.toLowerCase();
}

function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, getJwtSecret(), {
    expiresIn: TOKEN_EXPIRATION,
    algorithm: JWT_ALGORITHM,
  });
}

function isUniqueConstraintError(error) {
  return error?.code === UNIQUE_CONSTRAINT_CODE;
}

export function verifyToken(token) {
  const secret = getJwtSecret();

  try {
    return jwt.verify(token, secret, { algorithms: [JWT_ALGORITHM] });
  } catch {
    throw new AuthError(ERROR_MESSAGES.invalidToken, HTTP_STATUS.unauthorized);
  }
}

export function register(payload = {}) {
  const name = assertRequiredString(payload.name, 'name');
  const email = normalizeEmail(assertRequiredString(payload.email, 'email'));
  const password = assertRequiredString(payload.password, 'password');
  const role = payload.role ?? DEFAULT_ROLE;

  if (!EMAIL_PATTERN.test(email)) {
    throw new AuthError(ERROR_MESSAGES.invalidEmail, HTTP_STATUS.badRequest);
  }

  if (!VALID_ROLES.has(role)) {
    throw new AuthError(ERROR_MESSAGES.invalidRole, HTTP_STATUS.badRequest);
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new AuthError(ERROR_MESSAGES.shortPassword, HTTP_STATUS.badRequest);
  }

  const existingUser = userModel.findByEmail(email);
  if (existingUser) {
    throw new AuthError(ERROR_MESSAGES.duplicateEmail, HTTP_STATUS.conflict);
  }

  const passwordHash = bcrypt.hashSync(password, BCRYPT_SALT_ROUNDS);

  let createdUser;
  try {
    createdUser = userModel.create({ name, email, passwordHash, role });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AuthError(ERROR_MESSAGES.duplicateEmail, HTTP_STATUS.conflict);
    }
    throw error;
  }

  const publicUser = toPublicUser(createdUser);
  return { user: publicUser, token: signToken(publicUser) };
}

export function login(payload = {}) {
  const email = normalizeEmail(assertRequiredString(payload.email, 'email'));
  const password = assertRequiredString(payload.password, 'password');

  const user = userModel.findByEmail(email);
  const isPasswordValid = user ? bcrypt.compareSync(password, user.password_hash) : false;

  if (!user || !isPasswordValid) {
    throw new AuthError(ERROR_MESSAGES.invalidCredentials, HTTP_STATUS.unauthorized);
  }

  const publicUser = toPublicUser(user);
  return { user: publicUser, token: signToken(publicUser) };
}
