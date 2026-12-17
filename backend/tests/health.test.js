import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { db } from '../src/db/connection.js';

afterEach(() => vi.restoreAllMocks());

describe.each(['/api/health', '/health'])('GET %s', (path) => {
  it('devuelve 200 al ejecutar la consulta real en SQLite', async () => {
    const prepare = vi.spyOn(db, 'prepare');
    const response = await request(app).get(path);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'connected' });
    expect(prepare).toHaveBeenCalledWith('SELECT 1');
  });

  it('devuelve 503 sin detalles si falla la consulta aunque la conexión siga abierta', async () => {
    vi.spyOn(db, 'prepare').mockImplementationOnce(() => {
      throw new Error('SQLITE_IOERR /private/delivery.db');
    });

    const response = await request(app).get(path);

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'error', database: 'disconnected' });
  });
});
