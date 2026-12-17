import { containsInvalidDeliveryText, containsScriptTag } from '../utils/textValidators.js';
import * as orderModel from '../models/orderModel.js';

export const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  REJECTED: 'rejected',
  ON_THE_WAY: 'on_the_way',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
});

const VALID_STATUSES = new Set(Object.values(ORDER_STATUS));
const CENTS_PER_UNIT = 100;
const MIN_ITEM_QUANTITY = 1;
const MAX_ITEMS_PER_ORDER = 20;
const MAX_DELIVERY_ADDRESS_LENGTH = 200;
const MAX_NOTES_LENGTH = 500;
const EMPTY_TARGETS = new Set();

const TRANSITIONS = Object.freeze({
  client: {
    [ORDER_STATUS.PENDING]: new Set([ORDER_STATUS.CANCELLED]),
  },
  operator: {
    [ORDER_STATUS.PENDING]: new Set([ORDER_STATUS.CONFIRMED, ORDER_STATUS.REJECTED]),
    [ORDER_STATUS.CONFIRMED]: new Set([ORDER_STATUS.ON_THE_WAY]),
    [ORDER_STATUS.ON_THE_WAY]: new Set([ORDER_STATUS.DELIVERED]),
  },
});

const ROLE_TARGET_STATUSES = Object.freeze({
  client: new Set([ORDER_STATUS.CANCELLED]),
  operator: new Set([
    ORDER_STATUS.CONFIRMED,
    ORDER_STATUS.REJECTED,
    ORDER_STATUS.ON_THE_WAY,
    ORDER_STATUS.DELIVERED,
  ]),
});

const HTTP_STATUS = {
  badRequest: 400,
  forbidden: 403,
  notFound: 404,
};

const ERROR_MESSAGES = {
  unsafeText: 'No se permiten etiquetas script en el pedido',
  invalidDeliveryText: 'Dirección y notas deben ser texto plano',
  invalidId: 'Pedido no encontrado',
  notFound: 'Pedido no encontrado',
  forbiddenOwnership: 'No tiene permiso para acceder a este pedido',
  forbiddenTransition: 'Su rol no tiene permiso para realizar esta transición',
  invalidStatusFilter: 'El filtro de estado es inválido',
  invalidStatus: 'El estado solicitado es inválido',
  sameStatus: 'El pedido ya se encuentra en ese estado',
  invalidTransition: 'Transición de estado no permitida',
  emptyAddress: 'La dirección de entrega es obligatoria',
  addressTooLong: `La dirección de entrega no puede superar los ${MAX_DELIVERY_ADDRESS_LENGTH} caracteres`,
  invalidItems: 'El pedido debe incluir al menos un ítem',
  tooManyItems: `El pedido no puede superar los ${MAX_ITEMS_PER_ORDER} ítems`,
  invalidItemName: 'Cada ítem debe tener un nombre válido',
  invalidItemQuantity: `La cantidad de cada ítem debe ser un entero mayor o igual a ${MIN_ITEM_QUANTITY}`,
  invalidItemPrice: 'El precio unitario de cada ítem debe ser mayor a 0',
  invalidNotes: 'Las notas deben ser texto',
  notesTooLong: `Las notas no pueden superar los ${MAX_NOTES_LENGTH} caracteres`,
  invalidTotal: 'El monto total del pedido debe ser mayor a 0',
};

export class OrderError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = 'OrderError';
    this.statusCode = statusCode;
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function isValidQuantity(quantity) {
  return Number.isSafeInteger(quantity) && quantity >= MIN_ITEM_QUANTITY;
}

function isValidUnitPrice(unitPrice) {
  return typeof unitPrice === 'number' && Number.isFinite(unitPrice) && unitPrice > 0;
}

function parseOrderId(rawId) {
  const id = Number(rawId);
  const isValidId = Number.isSafeInteger(id) && id > 0;

  if (!isValidId) {
    throw new OrderError(ERROR_MESSAGES.invalidId, HTTP_STATUS.notFound);
  }

  return id;
}

function findExistingOrder(id) {
  const order = orderModel.findById(id);

  if (!order) {
    throw new OrderError(ERROR_MESSAGES.notFound, HTTP_STATUS.notFound);
  }

  return order;
}

function assertOwnership(order, user) {
  const isClient = user.role === 'client';
  const isOwner = order.user_id === user.id;

  if (isClient && !isOwner) {
    throw new OrderError(ERROR_MESSAGES.forbiddenOwnership, HTTP_STATUS.forbidden);
  }
}

function assertWithinMaxLength(value, maxLength, errorMessage) {
  if (value.length > maxLength) {
    throw new OrderError(errorMessage, HTTP_STATUS.badRequest);
  }
}

function trimDisplayText(value) {
  if (containsScriptTag(value)) {
    throw new OrderError(ERROR_MESSAGES.unsafeText, HTTP_STATUS.badRequest);
  }
  return value.trim();
}

function trimDeliveryText(value) {
  const trimmed = trimDisplayText(value);
  if (containsInvalidDeliveryText(value)) {
    throw new OrderError(ERROR_MESSAGES.invalidDeliveryText, HTTP_STATUS.badRequest);
  }
  return trimmed;
}

function normalizeAddress(deliveryAddress) {
  if (!isNonEmptyString(deliveryAddress)) {
    throw new OrderError(ERROR_MESSAGES.emptyAddress, HTTP_STATUS.badRequest);
  }

  const trimmedAddress = trimDeliveryText(deliveryAddress);

  assertWithinMaxLength(
    trimmedAddress,
    MAX_DELIVERY_ADDRESS_LENGTH,
    ERROR_MESSAGES.addressTooLong
  );

  return trimmedAddress;
}

function normalizeNotes(notes) {
  if (notes === undefined || notes === null) {
    return null;
  }

  if (typeof notes !== 'string') {
    throw new OrderError(ERROR_MESSAGES.invalidNotes, HTTP_STATUS.badRequest);
  }

  const trimmedNotes = trimDeliveryText(notes);

  assertWithinMaxLength(trimmedNotes, MAX_NOTES_LENGTH, ERROR_MESSAGES.notesTooLong);

  return trimmedNotes === '' ? null : trimmedNotes;
}

function assertItemsWithinLimit(items) {
  if (items.length > MAX_ITEMS_PER_ORDER) {
    throw new OrderError(ERROR_MESSAGES.tooManyItems, HTTP_STATUS.badRequest);
  }
}

function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new OrderError(ERROR_MESSAGES.invalidItems, HTTP_STATUS.badRequest);
  }

  assertItemsWithinLimit(items);

  return items.map((item) => {
    const isObject = typeof item === 'object' && item !== null;

    if (!isObject || !isNonEmptyString(item.name)) {
      throw new OrderError(ERROR_MESSAGES.invalidItemName, HTTP_STATUS.badRequest);
    }

    if (!isValidQuantity(item.quantity)) {
      throw new OrderError(ERROR_MESSAGES.invalidItemQuantity, HTTP_STATUS.badRequest);
    }

    if (!isValidUnitPrice(item.unit_price)) {
      throw new OrderError(ERROR_MESSAGES.invalidItemPrice, HTTP_STATUS.badRequest);
    }

    return {
      name: trimDisplayText(item.name),
      quantity: item.quantity,
      unit_price: item.unit_price,
    };
  });
}

function calculateTotalAmount(items) {
  const rawTotal = items.reduce(
    (sum, item) => sum + item.quantity * item.unit_price,
    0
  );
  const cents = Math.round(rawTotal * CENTS_PER_UNIT);

  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw new OrderError(ERROR_MESSAGES.invalidTotal, HTTP_STATUS.badRequest);
  }

  return cents / CENTS_PER_UNIT;
}

function validateStatusFilter(status) {
  if (status === undefined || status === '') {
    return undefined;
  }

  const isValidFilter = typeof status === 'string' && VALID_STATUSES.has(status);

  if (!isValidFilter) {
    throw new OrderError(ERROR_MESSAGES.invalidStatusFilter, HTTP_STATUS.badRequest);
  }

  return status;
}

function validateRequestedStatus(requestedStatus) {
  const isValidStatus =
    typeof requestedStatus === 'string' && VALID_STATUSES.has(requestedStatus);

  if (!isValidStatus) {
    throw new OrderError(ERROR_MESSAGES.invalidStatus, HTTP_STATUS.badRequest);
  }

  return requestedStatus;
}

function assertRoleCanSetStatus(role, requestedStatus) {
  const allowedTargets = ROLE_TARGET_STATUSES[role] ?? EMPTY_TARGETS;
  const hasPermission = allowedTargets.has(requestedStatus);

  if (!hasPermission) {
    throw new OrderError(ERROR_MESSAGES.forbiddenTransition, HTTP_STATUS.forbidden);
  }
}

function assertTransitionAllowed(role, currentStatus, requestedStatus) {
  const allowedTargets = TRANSITIONS[role]?.[currentStatus] ?? EMPTY_TARGETS;
  const isAllowed = allowedTargets.has(requestedStatus);

  if (!isAllowed) {
    throw new OrderError(ERROR_MESSAGES.invalidTransition, HTTP_STATUS.badRequest);
  }
}

export function createOrder(user, payload = {}) {
  const deliveryAddress = normalizeAddress(payload.delivery_address);
  const items = normalizeItems(payload.items);
  const totalAmount = calculateTotalAmount(items);
  const notes = normalizeNotes(payload.notes);

  return orderModel.create({
    userId: user.id,
    deliveryAddress,
    items,
    totalAmount,
    notes,
  });
}

export function listOrders(user, { status } = {}) {
  const statusFilter = validateStatusFilter(status);
  const isOperator = user.role === 'operator';

  if (isOperator) {
    return orderModel.findAll(statusFilter);
  }

  return orderModel.findByUserId(user.id, statusFilter);
}

export function getOrderById(user, rawId) {
  const id = parseOrderId(rawId);
  const order = findExistingOrder(id);

  assertOwnership(order, user);

  return order;
}

export function updateOrderStatus(user, rawId, requestedStatus) {
  const id = parseOrderId(rawId);
  const order = findExistingOrder(id);

  assertOwnership(order, user);

  const nextStatus = validateRequestedStatus(requestedStatus);

  if (nextStatus === order.status) {
    throw new OrderError(ERROR_MESSAGES.sameStatus, HTTP_STATUS.badRequest);
  }

  assertRoleCanSetStatus(user.role, nextStatus);
  assertTransitionAllowed(user.role, order.status, nextStatus);

  const updatedOrder = orderModel.updateStatus(id, nextStatus);

  if (!updatedOrder) {
    throw new OrderError(ERROR_MESSAGES.notFound, HTTP_STATUS.notFound);
  }

  return updatedOrder;
}
