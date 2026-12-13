const AppError = require('../utils/AppError');

const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9_-]{8,128}$/;

function validateCheckoutInput(req) {
  const headerKey = req.get('idempotency-key');
  const bodyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : '';
  const idempotencyKey = (headerKey || bodyKey || '').trim();

  if (!idempotencyKey || !IDEMPOTENCY_KEY_REGEX.test(idempotencyKey)) {
    throw new AppError(
      400,
      'A valid Idempotency-Key header (8 to 128 alphanumeric, dash, or underscore characters) is required for checkout.',
      {
        code: 'INVALID_IDEMPOTENCY_KEY',
      }
    );
  }

  return { idempotencyKey };
}

function validateRentalListQuery(query) {
  const errors = [];
  let page = 1;
  let limit = 10;

  if (query?.page !== undefined && query.page !== '') {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      errors.push({ field: 'page', message: 'Page must be a positive integer.' });
    } else {
      page = parsedPage;
    }
  }

  if (query?.limit !== undefined && query.limit !== '') {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
      errors.push({ field: 'limit', message: 'Limit must be a positive integer.' });
    } else {
      limit = Math.min(parsedLimit, 25);
    }
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Invalid rental history pagination parameters.', {
      code: 'VALIDATION_ERROR',
      details: errors,
    });
  }

  return { page, limit };
}

module.exports = {
  validateCheckoutInput,
  validateRentalListQuery,
};
