import * as authService from '../services/authService.js';

const HTTP_STATUS = {
  ok: 200,
  created: 201,
};

export function register(req, res, next) {
  try {
    const result = authService.register(req.body);
    res.status(HTTP_STATUS.created).json(result);
  } catch (error) {
    next(error);
  }
}

export function login(req, res, next) {
  try {
    const result = authService.login(req.body);
    res.status(HTTP_STATUS.ok).json(result);
  } catch (error) {
    next(error);
  }
}
