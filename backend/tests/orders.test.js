import { provisionOperator } from '../src/services/authService.js';
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { db } from '../src/db/connection.js';
import { runMigrations } from '../src/db/migrations.js';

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

const EXPECTED_TOTAL = 85;
const ORDERS_PATH = '/api/orders';
const NON_EXISTENT_ID = 999999;
const MAX_ITEMS_PER_ORDER = 20;
const MAX_DELIVERY_ADDRESS_LENGTH = 200;
const MAX_NOTES_LENGTH = 500;

const tokens = {};
const userIds = {};

const authHeader = (token) => ({ Authorization: `Bearer ${token}` });

const registerUser = (payload) => request(app).post('/api/auth/register').send(payload);

const createOrder = (token, payload = VALID_ORDER) =>
  request(app).post(ORDERS_PATH).set(authHeader(token)).send(payload);

const buildItems = (count) =>
  Array.from({ length: count }, (_, index) => ({
    name: `Ítem ${index + 1}`,
    quantity: 1,
    unit_price: 10,
  }));

const buildText = (length) => 'x'.repeat(length);

const listOrders = (token, query = '') =>
  request(app).get(`${ORDERS_PATH}${query}`).set(authHeader(token));

const getOrder = (token, id) =>
  request(app).get(`${ORDERS_PATH}/${id}`).set(authHeader(token));

const patchStatus = (token, id, status) =>
  request(app)
    .patch(`${ORDERS_PATH}/${id}/status`)
    .set(authHeader(token))
    .send({ status });

async function createPendingOrder(token = tokens.clientA) {
  const response = await createOrder(token);
  return response.body;
}

async function operatorAdvance(id, statuses) {
  let lastResponse;
  for (const status of statuses) {
    lastResponse = await patchStatus(tokens.operator, id, status);
  }
  return lastResponse;
}

async function createOrderInStatus(status) {
  const order = await createPendingOrder();

  if (status === 'cancelled') {
    await patchStatus(tokens.clientA, order.id, 'cancelled');
    return order;
  }

  const pathToStatus = {
    pending: [],
    confirmed: ['confirmed'],
    on_the_way: ['confirmed', 'on_the_way'],
    delivered: ['confirmed', 'on_the_way', 'delivered'],
    rejected: ['rejected'],
  };

  await operatorAdvance(order.id, pathToStatus[status]);
  return order;
}

beforeAll(async () => {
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
  userIds.clientB = clientBResponse.body.user.id;
  userIds.operator = operatorResponse.body.user.id;
});

beforeEach(() => {
  db.prepare('DELETE FROM orders').run();
});

describe('POST /api/orders', () => {
  it('crea un pedido válido en estado pending con el total calculado', async () => {
    const response = await createOrder(tokens.clientA);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      id: expect.any(Number),
      user_id: userIds.clientA,
      delivery_address: VALID_ORDER.delivery_address,
      notes: VALID_ORDER.notes,
      total_amount: EXPECTED_TOTAL,
      status: 'pending',
      created_at: expect.any(String),
      updated_at: expect.any(String),
    });
    expect(response.body.items).toEqual(VALID_ORDER.items);
  });

  it('ignora user_id, status y total_amount enviados en el body', async () => {
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      user_id: userIds.clientB,
      status: 'delivered',
      total_amount: 9999,
    });

    expect(response.status).toBe(201);
    expect(response.body.user_id).toBe(userIds.clientA);
    expect(response.body.status).toBe('pending');
    expect(response.body.total_amount).toBe(EXPECTED_TOTAL);
  });

  it('redondea el total a 2 decimales', async () => {
    const response = await createOrder(tokens.clientA, {
      delivery_address: 'Calle 1',
      items: [{ name: 'Caramelo', quantity: 3, unit_price: 0.1 }],
    });

    expect(response.status).toBe(201);
    expect(response.body.total_amount).toBe(0.3);
  });

  it('persiste items como JSON en SQLite y los devuelve deserializados', async () => {
    const response = await createOrder(tokens.clientA);

    const storedRow = db
      .prepare('SELECT items FROM orders WHERE id = ?')
      .get(response.body.id);

    expect(typeof storedRow.items).toBe('string');
    expect(JSON.parse(storedRow.items)).toEqual(VALID_ORDER.items);
    expect(Array.isArray(response.body.items)).toBe(true);
  });

  it('devuelve 403 cuando un operator intenta crear un pedido', async () => {
    const response = await createOrder(tokens.operator);

    expect(response.status).toBe(403);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 401 sin token', async () => {
    const response = await request(app).post(ORDERS_PATH).send(VALID_ORDER);

    expect(response.status).toBe(401);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 400 cuando la dirección está vacía', async () => {
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      delivery_address: '   ',
    });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 400 cuando faltan items o el array está vacío', async () => {
    const { items, ...withoutItems } = VALID_ORDER;

    const missingResponse = await createOrder(tokens.clientA, withoutItems);
    const emptyResponse = await createOrder(tokens.clientA, { ...VALID_ORDER, items: [] });
    const notArrayResponse = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      items: 'no-array',
    });

    expect(missingResponse.status).toBe(400);
    expect(emptyResponse.status).toBe(400);
    expect(notArrayResponse.status).toBe(400);
  });

  it('devuelve 400 cuando un ítem no tiene nombre', async () => {
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      items: [{ quantity: 1, unit_price: 10 }],
    });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 400 cuando la cantidad es 0, negativa o no entera', async () => {
    const invalidQuantities = [0, -1, 1.5];

    for (const quantity of invalidQuantities) {
      const response = await createOrder(tokens.clientA, {
        ...VALID_ORDER,
        items: [{ name: 'Ítem', quantity, unit_price: 10 }],
      });

      expect(response.status).toBe(400);
    }
  });

  it('devuelve 400 cuando el precio unitario es 0, negativo o no numérico', async () => {
    const invalidPrices = [0, -5, '10'];

    for (const unit_price of invalidPrices) {
      const response = await createOrder(tokens.clientA, {
        ...VALID_ORDER,
        items: [{ name: 'Ítem', quantity: 1, unit_price }],
      });

      expect(response.status).toBe(400);
    }
  });
});

describe('POST /api/orders - límite máximo de ítems', () => {
  it('acepta un pedido con exactamente 20 ítems', async () => {
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      items: buildItems(MAX_ITEMS_PER_ORDER),
    });

    expect(response.status).toBe(201);
    expect(response.body.items).toHaveLength(MAX_ITEMS_PER_ORDER);
  });

  it('devuelve 400 cuando el pedido supera los 20 ítems', async () => {
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      items: buildItems(MAX_ITEMS_PER_ORDER + 1),
    });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('no persiste el pedido rechazado por superar el límite de ítems', async () => {
    const countBefore = db.prepare('SELECT COUNT(*) AS total FROM orders').get().total;

    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      items: buildItems(MAX_ITEMS_PER_ORDER + 1),
    });

    const countAfter = db.prepare('SELECT COUNT(*) AS total FROM orders').get().total;

    expect(response.status).toBe(400);
    expect(countAfter).toBe(countBefore);
  });
});

describe('POST /api/orders - límites de longitud de dirección y notas', () => {
  it('acepta una dirección de entrega con exactamente 200 caracteres', async () => {
    const deliveryAddress = buildText(MAX_DELIVERY_ADDRESS_LENGTH);

    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      delivery_address: deliveryAddress,
    });

    expect(response.status).toBe(201);
    expect(response.body.delivery_address).toHaveLength(MAX_DELIVERY_ADDRESS_LENGTH);
  });

  it('devuelve 400 cuando la dirección de entrega supera los 200 caracteres', async () => {
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      delivery_address: buildText(MAX_DELIVERY_ADDRESS_LENGTH + 1),
    });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('valida la longitud de la dirección después de aplicar trim', async () => {
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      delivery_address: `  ${buildText(MAX_DELIVERY_ADDRESS_LENGTH + 1)}  `,
    });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('acepta notas con exactamente 500 caracteres', async () => {
    const notes = buildText(MAX_NOTES_LENGTH);

    const response = await createOrder(tokens.clientA, { ...VALID_ORDER, notes });

    expect(response.status).toBe(201);
    expect(response.body.notes).toHaveLength(MAX_NOTES_LENGTH);
  });

  it('devuelve 400 cuando las notas superan los 500 caracteres', async () => {
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      notes: buildText(MAX_NOTES_LENGTH + 1),
    });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('valida la longitud de las notas después de aplicar trim', async () => {
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      notes: `  ${buildText(MAX_NOTES_LENGTH + 1)}  `,
    });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('persiste notes como null cuando no se envían', async () => {
    const { notes, ...withoutNotes } = VALID_ORDER;

    const response = await createOrder(tokens.clientA, withoutNotes);

    expect(response.status).toBe(201);
    expect(response.body.notes).toBeNull();
  });

  it('persiste notes como null cuando solo se envían espacios', async () => {
    const response = await createOrder(tokens.clientA, {
      ...VALID_ORDER,
      notes: '   ',
    });

    expect(response.status).toBe(201);
    expect(response.body.notes).toBeNull();
  });
});

describe('GET /api/orders', () => {
  it('un client solo ve sus propios pedidos', async () => {
    await createPendingOrder(tokens.clientA);
    await createPendingOrder(tokens.clientB);

    const response = await listOrders(tokens.clientA);

    expect(response.status).toBe(200);
    expect(response.body.orders).toHaveLength(1);
    expect(response.body.orders[0].user_id).toBe(userIds.clientA);
  });

  it('un operator ve todos los pedidos', async () => {
    await createPendingOrder(tokens.clientA);
    await createPendingOrder(tokens.clientB);

    const response = await listOrders(tokens.operator);

    expect(response.status).toBe(200);
    expect(response.body.orders).toHaveLength(2);
  });

  it('un operator puede filtrar por status', async () => {
    const pendingOrder = await createPendingOrder(tokens.clientA);
    const confirmedOrder = await createPendingOrder(tokens.clientA);
    await patchStatus(tokens.operator, confirmedOrder.id, 'confirmed');

    const response = await listOrders(tokens.operator, '?status=confirmed');

    expect(response.status).toBe(200);
    expect(response.body.orders).toHaveLength(1);
    expect(response.body.orders[0].id).toBe(confirmedOrder.id);
    expect(response.body.orders[0].id).not.toBe(pendingOrder.id);
  });

  it('un client filtra dentro de sus propios pedidos', async () => {
    const order = await createPendingOrder(tokens.clientA);
    await patchStatus(tokens.clientA, order.id, 'cancelled');

    const cancelledResponse = await listOrders(tokens.clientA, '?status=cancelled');
    const confirmedResponse = await listOrders(tokens.clientA, '?status=confirmed');

    expect(cancelledResponse.body.orders).toHaveLength(1);
    expect(confirmedResponse.body.orders).toHaveLength(0);
  });

  it('devuelve 400 cuando el filtro status es inválido', async () => {
    const response = await listOrders(tokens.operator, '?status=shipped');

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 401 sin token', async () => {
    const response = await request(app).get(ORDERS_PATH);

    expect(response.status).toBe(401);
  });

  it('devuelve el resumen sin items, notes ni updated_at', async () => {
    await createPendingOrder(tokens.clientA);

    const response = await listOrders(tokens.clientA);
    const [summary] = response.body.orders;

    expect(Object.keys(summary).sort()).toEqual([
      'created_at',
      'delivery_address',
      'id',
      'status',
      'total_amount',
      'user_id',
    ]);
  });
});

describe('GET /api/orders/:id', () => {
  it('devuelve 200 al client dueño del pedido', async () => {
    const order = await createPendingOrder(tokens.clientA);

    const response = await getOrder(tokens.clientA, order.id);

    expect(response.status).toBe(200);
    expect(response.body.id).toBe(order.id);
    expect(response.body.items).toEqual(VALID_ORDER.items);
  });

  it('devuelve 200 a un operator', async () => {
    const order = await createPendingOrder(tokens.clientA);

    const response = await getOrder(tokens.operator, order.id);

    expect(response.status).toBe(200);
    expect(response.body.id).toBe(order.id);
  });

  it('devuelve 403 cuando un client consulta el pedido de otro', async () => {
    const order = await createPendingOrder(tokens.clientA);

    const response = await getOrder(tokens.clientB, order.id);

    expect(response.status).toBe(403);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 404 cuando el pedido no existe', async () => {
    const response = await getOrder(tokens.clientA, NON_EXISTENT_ID);

    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 404 cuando el id no es numérico', async () => {
    const response = await getOrder(tokens.clientA, 'abc');

    expect(response.status).toBe(404);
  });

  it('devuelve 401 sin token', async () => {
    const order = await createPendingOrder(tokens.clientA);

    const response = await request(app).get(`${ORDERS_PATH}/${order.id}`);

    expect(response.status).toBe(401);
  });
});

describe('PATCH /api/orders/:id/status - transiciones válidas', () => {
  it('operator: pending -> confirmed', async () => {
    const order = await createPendingOrder();

    const response = await patchStatus(tokens.operator, order.id, 'confirmed');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('confirmed');
    expect(response.body.updated_at).toEqual(expect.any(String));
  });

  it('operator: pending -> rejected', async () => {
    const order = await createPendingOrder();

    const response = await patchStatus(tokens.operator, order.id, 'rejected');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('rejected');
  });

  it('operator: confirmed -> on_the_way', async () => {
    const order = await createOrderInStatus('confirmed');

    const response = await patchStatus(tokens.operator, order.id, 'on_the_way');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('on_the_way');
  });

  it('operator: on_the_way -> delivered', async () => {
    const order = await createOrderInStatus('on_the_way');

    const response = await patchStatus(tokens.operator, order.id, 'delivered');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('delivered');
  });

  it('client dueño: pending -> cancelled', async () => {
    const order = await createPendingOrder();

    const response = await patchStatus(tokens.clientA, order.id, 'cancelled');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('cancelled');
  });
});

describe('PATCH /api/orders/:id/status - transiciones inválidas (400)', () => {
  it('operator: pending -> on_the_way (salto de estado)', async () => {
    const order = await createPendingOrder();

    const response = await patchStatus(tokens.operator, order.id, 'on_the_way');

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('operator: confirmed -> rejected', async () => {
    const order = await createOrderInStatus('confirmed');

    const response = await patchStatus(tokens.operator, order.id, 'rejected');

    expect(response.status).toBe(400);
  });

  it('operator: on_the_way -> confirmed (retroceso)', async () => {
    const order = await createOrderInStatus('on_the_way');

    const response = await patchStatus(tokens.operator, order.id, 'confirmed');

    expect(response.status).toBe(400);
  });

  it('operator: delivered -> on_the_way (estado final)', async () => {
    const order = await createOrderInStatus('delivered');

    const response = await patchStatus(tokens.operator, order.id, 'on_the_way');

    expect(response.status).toBe(400);
  });

  it('client dueño: confirmed -> cancelled (cancelación tardía)', async () => {
    const order = await createOrderInStatus('confirmed');

    const response = await patchStatus(tokens.clientA, order.id, 'cancelled');

    expect(response.status).toBe(400);
  });

  it('devuelve 400 cuando el estado es el mismo (no-op)', async () => {
    const order = await createPendingOrder();

    const response = await patchStatus(tokens.operator, order.id, 'pending');

    expect(response.status).toBe(400);
  });

  it('devuelve 400 cuando el estado solicitado es desconocido', async () => {
    const order = await createPendingOrder();

    const response = await patchStatus(tokens.operator, order.id, 'shipped');

    expect(response.status).toBe(400);
  });

  it('devuelve 400 al intentar cambiar un pedido cancelled', async () => {
    const order = await createOrderInStatus('cancelled');

    const response = await patchStatus(tokens.clientA, order.id, 'cancelled');

    expect(response.status).toBe(400);
  });
});

describe('PATCH /api/orders/:id/status - permisos (403)', () => {
  it('client no puede confirmar un pedido', async () => {
    const order = await createPendingOrder();

    const response = await patchStatus(tokens.clientA, order.id, 'confirmed');

    expect(response.status).toBe(403);
    expect(response.body).toHaveProperty('error');
  });

  it('operator no puede cancelar un pedido', async () => {
    const order = await createPendingOrder();

    const response = await patchStatus(tokens.operator, order.id, 'cancelled');

    expect(response.status).toBe(403);
  });

  it('client B no puede cancelar el pedido de client A', async () => {
    const order = await createPendingOrder(tokens.clientA);

    const response = await patchStatus(tokens.clientB, order.id, 'cancelled');

    expect(response.status).toBe(403);
  });

  it('el control de propiedad tiene prioridad sobre la validación de estado', async () => {
    const order = await createPendingOrder(tokens.clientA);

    const response = await patchStatus(tokens.clientB, order.id, 'shipped');

    expect(response.status).toBe(403);
  });
});

describe('PATCH /api/orders/:id/status - no encontrado / no autenticado', () => {
  it('devuelve 404 cuando el pedido no existe', async () => {
    const response = await patchStatus(tokens.operator, NON_EXISTENT_ID, 'confirmed');

    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error');
  });

  it('devuelve 401 sin token', async () => {
    const order = await createPendingOrder();

    const response = await request(app)
      .patch(`${ORDERS_PATH}/${order.id}/status`)
      .send({ status: 'confirmed' });

    expect(response.status).toBe(401);
  });
});
