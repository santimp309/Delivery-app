const DEFAULT_STATUS_CODE = 500;
const NOT_FOUND_STATUS_CODE = 404;
const PAYLOAD_TOO_LARGE_STATUS_CODE = 413;
const INVALID_JSON_STATUS_CODE = 400;

const DEFAULT_ERROR_MESSAGE = 'Error interno del servidor';
const NOT_FOUND_MESSAGE = 'Recurso no encontrado';
const PAYLOAD_TOO_LARGE_MESSAGE = 'El cuerpo de la solicitud es demasiado grande';
const INVALID_JSON_MESSAGE = 'El cuerpo de la solicitud no es un JSON válido';

const PAYLOAD_TOO_LARGE_ERROR_TYPE = 'entity.too.large';
const INVALID_JSON_ERROR_TYPE = 'entity.parse.failed';

export function notFoundHandler(req, res) {
  res.status(NOT_FOUND_STATUS_CODE).json({ error: NOT_FOUND_MESSAGE });
}

function isPayloadTooLargeError(error) {
  return error?.type === PAYLOAD_TOO_LARGE_ERROR_TYPE;
}

function isInvalidJsonError(error) {
  return error?.type === INVALID_JSON_ERROR_TYPE;
}

export function errorHandler(error, req, res, _next) {
  if (isPayloadTooLargeError(error)) {
    return res.status(PAYLOAD_TOO_LARGE_STATUS_CODE).json({ error: PAYLOAD_TOO_LARGE_MESSAGE });
  }

  if (isInvalidJsonError(error)) {
    return res.status(INVALID_JSON_STATUS_CODE).json({ error: INVALID_JSON_MESSAGE });
  }

  const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : DEFAULT_STATUS_CODE;
  const isServerError = statusCode >= DEFAULT_STATUS_CODE;

  if (isServerError) {
    console.error(error);
  }

  const message = isServerError ? DEFAULT_ERROR_MESSAGE : error.message;

  return res.status(statusCode).json({ error: message });
}
