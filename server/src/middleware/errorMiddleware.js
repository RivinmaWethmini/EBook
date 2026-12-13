const multer = require('multer');
const env = require('../config/env');
const AppError = require('../utils/AppError');

function notFoundHandler(req, _res, next) {
  next(
    new AppError(404, `Route ${req.method} ${req.originalUrl} not found.`, {
      code: 'NOT_FOUND',
    })
  );
}

function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_SERVER_ERROR';
  let message = err.message || 'An unexpected server error occurred.';
  let details = err.details || null;

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      statusCode = 413;
      code = 'FILE_TOO_LARGE';
      message = `Uploaded cover image exceeds the maximum allowed size of ${Math.round(
        env.maxCoverSizeBytes / (1024 * 1024)
      )} MB.`;
    } else {
      statusCode = 400;
      code = 'UPLOAD_ERROR';
      message = 'Invalid file upload request.';
    }
  } else if (err.type === 'entity.too.large') {
    statusCode = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body is too large.';
  } else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON payload.';
  } else if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed.';
    details = Object.values(err.errors).map((entry) => ({
      field: entry.path,
      message: entry.message,
    }));
  } else if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid value for ${err.path}.`;
  } else if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    message = `A record with this ${field} already exists.`;
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid or expired authentication token.';
  }

  if (statusCode >= 500 && !err.isOperational) {
    if (!env.isTest) {
      console.error('[ServerError]', err);
    }
    if (env.isProduction) {
      message = 'An internal server error occurred.';
      details = null;
    }
  }

  const payload = {
    success: false,
    code,
    message,
  };

  if (details) {
    payload.details = details;
  }

  res.status(statusCode).json(payload);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
