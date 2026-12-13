const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const { BOOK_FORMATS } = require('../models/Book');

const MAX_MERGE_ITEMS = 50;
const MAX_ITEM_QUANTITY = 20;

function validateAddCartItemInput(body) {
  const errors = [];
  const bookId = typeof body?.bookId === 'string' ? body.bookId.trim() : '';
  const format = typeof body?.format === 'string' ? body.format.trim() : '';
  const quantity = body?.quantity === undefined ? 1 : Number(body.quantity);

  if (!mongoose.Types.ObjectId.isValid(bookId)) {
    errors.push({ field: 'bookId', message: 'A valid bookId is required.' });
  }

  if (!BOOK_FORMATS.includes(format)) {
    errors.push({
      field: 'format',
      message: `Format must be one of: ${BOOK_FORMATS.join(', ')}.`,
    });
  }

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) {
    errors.push({
      field: 'quantity',
      message: `Quantity must be an integer between 1 and ${MAX_ITEM_QUANTITY}.`,
    });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Invalid cart item data.', {
      code: 'VALIDATION_ERROR',
      details: errors,
    });
  }

  return { bookId, format, quantity };
}

function validateUpdateCartItemInput(body) {
  const errors = [];
  const quantity = Number(body?.quantity);
  const format = body?.format !== undefined ? String(body.format).trim() : undefined;

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) {
    errors.push({
      field: 'quantity',
      message: `Quantity must be an integer between 1 and ${MAX_ITEM_QUANTITY}.`,
    });
  }

  if (format !== undefined && !BOOK_FORMATS.includes(format)) {
    errors.push({
      field: 'format',
      message: `Format must be one of: ${BOOK_FORMATS.join(', ')}.`,
    });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Invalid cart update data.', {
      code: 'VALIDATION_ERROR',
      details: errors,
    });
  }

  return { quantity, format };
}

function validateMergeCartInput(body) {
  if (!Array.isArray(body?.items)) {
    throw new AppError(400, 'Guest cart merge requires an items array.', {
      code: 'VALIDATION_ERROR',
      details: [{ field: 'items', message: 'items must be an array.' }],
    });
  }

  if (body.items.length > MAX_MERGE_ITEMS) {
    throw new AppError(400, `Cannot merge more than ${MAX_MERGE_ITEMS} items at once.`, {
      code: 'VALIDATION_ERROR',
    });
  }

  return body.items.map((item) => ({
    bookId: typeof item?.bookId === 'string' ? item.bookId.trim() : '',
    format: typeof item?.format === 'string' ? item.format.trim() : '',
    quantity: Number(item?.quantity),
  }));
}

module.exports = {
  MAX_ITEM_QUANTITY,
  validateAddCartItemInput,
  validateUpdateCartItemInput,
  validateMergeCartInput,
};
