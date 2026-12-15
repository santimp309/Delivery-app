const DEFAULT_STATUS_CODE = 500;
const NOT_FOUND_STATUS_CODE = 404;

const DEFAULT_ERROR_MESSAGE = 'Error interno del servidor';
const NOT_FOUND_MESSAGE = 'Recurso no encontrado';

export function notFoundHandler(req, res) {
  res.status(NOT_FOUND_STATUS_CODE).json({ error: NOT_FOUND_MESSAGE });
}

export function errorHandler(error, req, res, _next) {
  const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : DEFAULT_STATUS_CODE;
  const isServerError = statusCode >= DEFAULT_STATUS_CODE;

  if (isServerError) {
    console.error(error);
  }

  const message = isServerError ? DEFAULT_ERROR_MESSAGE : error.message;

  res.status(statusCode).json({ error: message });
}
