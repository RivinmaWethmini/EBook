const AppError = require('../utils/AppError');

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasUnsafeKey(value) {
  if (!value || typeof value !== 'object') {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeKey(item));
  }

  for (const key of Object.keys(value)) {
    if (DANGEROUS_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
      return true;
    }
    if (hasUnsafeKey(value[key])) {
      return true;
    }
  }

  return false;
}

/**
 * Rejects request payloads containing MongoDB operator keys (e.g. $gt, $ne)
 * or prototype-pollution keys across body and query parameters.
 * Route parameters (:id, :itemId) are validated per-route via validateObjectId.
 */
function sanitizeNoSqlInput(req, _res, next) {
  if (hasUnsafeKey(req.body) || hasUnsafeKey(req.query)) {
    return next(
      new AppError(400, 'Request contains disallowed input keys.', {
        code: 'INVALID_INPUT',
      })
    );
  }
  return next();
}

module.exports = {
  sanitizeNoSqlInput,
};
