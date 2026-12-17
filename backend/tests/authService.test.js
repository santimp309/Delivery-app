import { afterEach, expect, it, vi } from 'vitest';
import * as users from '../src/models/userModel.js';
import { provisionOperator, register } from '../src/services/authService.js';

vi.mock('../src/models/userModel.js', () => ({ findByEmail: vi.fn(), create: vi.fn() }));

const input = { name: 'Ana', email: 'Ana@Example.com', password: 'Password123!' };

afterEach(() => vi.resetAllMocks());

it.each([['operator', 403], [null, 400], [['operator'], 400]])(
  'rechaza role=%j antes de buscar o crear cuentas', (role, statusCode) => {
    expect(() => register({ ...input, role })).toThrow(expect.objectContaining({ statusCode }));
    expect(users.findByEmail).not.toHaveBeenCalled();
    expect(users.create).not.toHaveBeenCalled();
  }
);

it('el aprovisionamiento fuerza operador, usa bcrypt y devuelve solo el perfil', () => {
  users.create.mockImplementation(({ name, email, passwordHash, role }) => ({
    id: 1, name, email, password_hash: passwordHash, role,
  }));
  const profile = provisionOperator({ ...input, role: 'client' });
  expect(profile).toEqual({ id: 1, name: 'Ana', email: 'ana@example.com', role: 'operator' });
  expect(users.create.mock.calls[0][0].passwordHash).toMatch(/^\$2[aby]\$/);
});

it('un correo ocupado no permite promover una cuenta existente', () => {
  users.findByEmail.mockReturnValue({ id: 1, role: 'client' });
  expect(() => provisionOperator(input)).toThrow(expect.objectContaining({ statusCode: 409 }));
  expect(users.create).not.toHaveBeenCalled();
});
