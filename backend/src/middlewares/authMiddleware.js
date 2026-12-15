import { AuthError, verifyToken } from '../services/authService.js';

const BEARER_PATTERN = /^Bearer\s+(.+)$/i;
const HTTP_STATUS = {
  unauthorized: 401,
  forbidden: 403,
};

export function authenticate(req, res, next) {
  const authorizationHeader = req.headers.authorization ?? '';
  const bearerMatch = authorizationHeader.match(BEARER_PATTERN);
  const token = bearerMatch ? bearerMatch[1].trim() : '';

  if (!token) {
    return next(new AuthError('Token de autenticación requerido', HTTP_STATUS.unauthorized));
  }

  try {
    const { id, role } = verifyToken(token);
    req.user = { id, role };
    return next();
  } catch (error) {
    return next(error);
  }
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthError('No autenticado', HTTP_STATUS.unauthorized));
    }

    const hasPermission = allowedRoles.includes(req.user.role);
    if (!hasPermission) {
      return next(new AuthError('No tiene permiso para acceder a este recurso', HTTP_STATUS.forbidden));
    }

    return next();
  };
}
