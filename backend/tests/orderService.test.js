import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as model from '../src/models/orderModel.js';
import { createOrder, listOrders, updateOrderStatus } from '../src/services/orderService.js';

vi.mock('../src/models/orderModel.js', () => ({
  create: vi.fn(), findById: vi.fn(), findByUserId: vi.fn(), findAll: vi.fn(), updateStatus: vi.fn(),
}));

const owner = { id: 5, role: 'client' };
const operator = { id: 3, role: 'operator' };
const order = { id: 9, user_id: owner.id, status: 'pending' };
const item = { name: ' Pan ', quantity: 3, unit_price: 0.1 };

beforeEach(() => {
  vi.resetAllMocks();
  model.findById.mockReturnValue(order);
});

describe('Reglas de pedidos sin HTTP ni SQLite', () => {
  it('normaliza textos y calcula centavos ignorando identidad y total del cuerpo', () => {
    createOrder(owner, {
      delivery_address: ' Calle 1 ', items: [item], notes: ' ', user_id: operator.id, total_amount: 1,
    });
    expect(model.create).toHaveBeenCalledWith({
      userId: owner.id, deliveryAddress: 'Calle 1', notes: null, totalAmount: 0.3,
      items: [{ ...item, name: 'Pan' }],
    });
  });

  it.each([0.001, Number.MAX_VALUE])('rechaza un total fuera de rango para %s', (price) => {
    const payload = { delivery_address: 'Calle 1', items: [{ ...item, unit_price: price }] };
    expect(() => createOrder(owner, payload)).toThrow(expect.objectContaining({ statusCode: 400 }));
    expect(model.create).not.toHaveBeenCalled();
  });

  it('limita el filtro del cliente a su identidad', () => {
    listOrders(owner, { status: 'pending' });
    expect(model.findByUserId).toHaveBeenCalledWith(owner.id, 'pending');
    expect(model.findAll).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...owner, id: 99 }, 'cancelled', 403],
    [owner, 'confirmed', 403],
    [operator, 'delivered', 400],
    [operator, 'pending', 400],
  ])('impide la transición de %j a %s sin escribir', (actor, target, statusCode) => {
    expect(() => updateOrderStatus(actor, order.id, target)).toThrow(expect.objectContaining({ statusCode }));
    expect(model.updateStatus).not.toHaveBeenCalled();
  });

  it('permite que el dueño cancele un pedido pendiente', () => {
    const updated = { ...order, status: 'cancelled' };
    model.updateStatus.mockReturnValue(updated);
    expect(updateOrderStatus(owner, String(order.id), updated.status)).toEqual(updated);
    expect(model.updateStatus).toHaveBeenCalledWith(order.id, updated.status);
  });
});
