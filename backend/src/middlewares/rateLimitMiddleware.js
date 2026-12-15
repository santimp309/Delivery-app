import rateLimit from 'express-rate-limit';

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_MAX_ATTEMPTS = 10;
const TOO_MANY_REQUESTS_STATUS = 429;
const TEST_ENVIRONMENT = 'test';
const RATE_LIMIT_MESSAGE = 'Demasiados intentos. Intente nuevamente más tarde.';

function readPositiveInteger(rawValue, fallback) {
  const parsedValue = Number(rawValue);
  const isValidNumber = Number.isInteger(parsedValue) && parsedValue > 0;

  return isValidNumber ? parsedValue : fallback;
}

export function createAuthRateLimiter({ windowMs, limit } = {}) {
  const isTestEnvironment = process.env.NODE_ENV === TEST_ENVIRONMENT;
  const hasExplicitLimit = limit !== undefined || process.env.AUTH_RATE_LIMIT_MAX !== undefined;
  const shouldSkip = isTestEnvironment && !hasExplicitLimit;

  const resolvedWindowMs =
    windowMs ?? readPositiveInteger(process.env.AUTH_RATE_LIMIT_WINDOW_MS, DEFAULT_WINDOW_MS);
  const resolvedLimit =
    limit ?? readPositiveInteger(process.env.AUTH_RATE_LIMIT_MAX, DEFAULT_MAX_ATTEMPTS);

  return rateLimit({
    windowMs: resolvedWindowMs,
    limit: resolvedLimit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => shouldSkip,
    handler: (req, res) => {
      res.status(TOO_MANY_REQUESTS_STATUS).json({ error: RATE_LIMIT_MESSAGE });
    },
  });
}
