export const MIN_JWT_SECRET_LENGTH = 32;

const TEST_ENVIRONMENT = 'test';

export function assertValidJwtSecret(env = process.env) {
  if (env.NODE_ENV === TEST_ENVIRONMENT) {
    return;
  }

  const secret = env.JWT_SECRET;

  if (typeof secret !== 'string' || secret.trim() === '') {
    throw new Error('JWT_SECRET no está configurado');
  }

  if (secret.trim().length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET debe tener al menos ${MIN_JWT_SECRET_LENGTH} caracteres`);
  }
}

export function parseCorsOrigins(rawValue) {
  if (typeof rawValue !== 'string') {
    return [];
  }

  return rawValue
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '');
}
