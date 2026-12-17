import { expect, it } from 'vitest';
import { assertValidJwtSecret, parseCorsOrigins } from '../src/utils/envValidators.js';

const production = { NODE_ENV: 'production' };
const minimumLength = 32;

it.each([' '.repeat(minimumLength), 'x'.repeat(minimumLength - 1) + ' ', null, 123])(
  'rechaza secretos vacíos, con relleno o de tipo incorrecto (%j)', (secret) => {
    expect(() => assertValidJwtSecret({ ...production, JWT_SECRET: secret })).toThrow(/JWT_SECRET/);
  }
);

it('admite el límite exacto sin modificar el entorno', () => {
  const env = Object.freeze({ ...production, JWT_SECRET: 'a'.repeat(minimumLength) });
  expect(() => assertValidJwtSecret(env)).not.toThrow();
});

it.each([null, false, ' , , '])('una configuración CORS vacía %j no agrega orígenes', (raw) => {
  expect(parseCorsOrigins(raw)).toEqual([]);
});
