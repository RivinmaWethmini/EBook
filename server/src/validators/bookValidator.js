const AppError = require('../utils/AppError');
const { BOOK_CATEGORIES, BOOK_FORMATS } = require('../models/Book');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 24;
const MAX_SEARCH_LENGTH = 100;

function validateBookListQuery(query) {
  const errors = [];
  const search = typeof query?.search === 'string' ? query.search.trim() : '';

  if (search.length > MAX_SEARCH_LENGTH) {
    errors.push({
      field: 'search',
      message: `Search query must not exceed ${MAX_SEARCH_LENGTH} characters.`,
    });
  }

  const category = typeof query?.category === 'string' ? query.category.trim() : '';
  if (category && !BOOK_CATEGORIES.includes(category)) {
    errors.push({
      field: 'category',
      message: `Category must be one of: ${BOOK_CATEGORIES.join(', ')}.`,
    });
  }

  const format = typeof query?.format === 'string' ? query.format.trim() : '';
  if (format && !BOOK_FORMATS.includes(format)) {
    errors.push({
      field: 'format',
      message: `Format must be one of: ${BOOK_FORMATS.join(', ')}.`,
    });
  }

  const availabilityRaw =
    typeof query?.availability === 'string' ? query.availability.trim().toLowerCase() : 'all';
  const availability = availabilityRaw || 'all';
  if (!['all', 'available'].includes(availability)) {
    errors.push({
      field: 'availability',
      message: 'Availability must be either "available" or "all".',
    });
  }

  let page = DEFAULT_PAGE;
  if (query?.page !== undefined && query.page !== '') {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      errors.push({ field: 'page', message: 'Page must be a positive integer.' });
    } else {
      page = parsedPage;
    }
  }

  let limit = DEFAULT_LIMIT;
  if (query?.limit !== undefined && query.limit !== '') {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
      errors.push({ field: 'limit', message: 'Limit must be a positive integer.' });
    } else {
      limit = Math.min(parsedLimit, MAX_LIMIT);
    }
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Invalid book catalog query parameters.', {
      code: 'VALIDATION_ERROR',
      details: errors,
    });
  }

  return { search, category, format, availability, page, limit };
}

function slugifyTitle(title) {
  return String(title)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
}

function validateCreateBookInput(body) {
  const errors = [];
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const author = typeof body?.author === 'string' ? body.author.trim() : '';
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  const category = typeof body?.category === 'string' ? body.category.trim() : '';
  const slug =
    typeof body?.slug === 'string' && body.slug.trim()
      ? slugifyTitle(body.slug)
      : slugifyTitle(`${title}-${author}`);

  if (title.length < 2 || title.length > 200) {
    errors.push({ field: 'title', message: 'Title must be between 2 and 200 characters.' });
  }
  if (author.length < 2 || author.length > 150) {
    errors.push({ field: 'author', message: 'Author must be between 2 and 150 characters.' });
  }
  if (description.length < 10 || description.length > 2000) {
    errors.push({
      field: 'description',
      message: 'Description must be between 10 and 2000 characters.',
    });
  }
  if (!BOOK_CATEGORIES.includes(category)) {
    errors.push({
      field: 'category',
      message: `Category must be one of: ${BOOK_CATEGORIES.join(', ')}.`,
    });
  }

  const rawFormats = Array.isArray(body?.formats) ? body.formats : [];
  const normalizedFormats = [];
  const seenFormats = new Set();

  if (rawFormats.length === 0) {
    errors.push({ field: 'formats', message: 'At least one supported format is required.' });
  } else {
    for (const entry of rawFormats) {
      const fmt = typeof entry?.format === 'string' ? entry.format.trim() : '';
      const copies = Number(entry?.availableCopies);

      if (!BOOK_FORMATS.includes(fmt)) {
        errors.push({
          field: 'formats',
          message: `Unsupported format "${fmt}". Allowed: ${BOOK_FORMATS.join(', ')}.`,
        });
        continue;
      }
      if (seenFormats.has(fmt)) {
        errors.push({ field: 'formats', message: `Duplicate format "${fmt}" is not allowed.` });
        continue;
      }
      if (!Number.isInteger(copies) || copies < 0) {
        errors.push({
          field: 'formats',
          message: `availableCopies for ${fmt} must be a non-negative integer.`,
        });
        continue;
      }

      seenFormats.add(fmt);
      normalizedFormats.push({ format: fmt, availableCopies: copies });
    }
  }

  let rentalFeeMinor;
  if (body?.rentalFeeMinor !== undefined) {
    const parsedFee = Number(body.rentalFeeMinor);
    if (!Number.isInteger(parsedFee) || parsedFee < 0) {
      errors.push({
        field: 'rentalFeeMinor',
        message: 'rentalFeeMinor must be a non-negative integer.',
      });
    } else {
      rentalFeeMinor = parsedFee;
    }
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Invalid book payload.', {
      code: 'VALIDATION_ERROR',
      details: errors,
    });
  }

  const result = {
    slug,
    title,
    author,
    description,
    category,
    formats: normalizedFormats,
  };

  if (rentalFeeMinor !== undefined) {
    result.rentalFeeMinor = rentalFeeMinor;
  }

  return result;
}

module.exports = {
  DEFAULT_PAGE,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  validateBookListQuery,
  validateCreateBookInput,
  slugifyTitle,
};
