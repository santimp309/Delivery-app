import * as orderService from '../services/orderService.js';

const HTTP_STATUS = {
  ok: 200,
  created: 201,
};

export function create(req, res, next) {
  try {
    const order = orderService.createOrder(req.user, req.body);
    res.status(HTTP_STATUS.created).json(order);
  } catch (error) {
    next(error);
  }
}

export function list(req, res, next) {
  try {
    const orders = orderService.listOrders(req.user, { status: req.query.status });
    res.status(HTTP_STATUS.ok).json({ orders });
  } catch (error) {
    next(error);
  }
}

export function getById(req, res, next) {
  try {
    const order = orderService.getOrderById(req.user, req.params.id);
    res.status(HTTP_STATUS.ok).json(order);
  } catch (error) {
    next(error);
  }
}

export function updateStatus(req, res, next) {
  try {
    const order = orderService.updateOrderStatus(req.user, req.params.id, req.body.status);
    res.status(HTTP_STATUS.ok).json(order);
  } catch (error) {
    next(error);
  }
}
