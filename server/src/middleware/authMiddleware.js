const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models/User');
const AppError = require('../utils/AppError');
const { AUTH_COOKIE_NAME } = require('./csrfMiddleware');

function extractToken(req) {
  if (req.cookies && req.cookies[AUTH_COOKIE_NAME]) {
    return { token: req.cookies[AUTH_COOKIE_NAME], source: 'cookie' };
  }

  const authHeader = req.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      return { token, source: 'bearer' };
    }
  }

  return { token: null, source: null };
}

async function requireAuth(req, _res, next) {
  try {
    const { token, source } = extractToken(req);

    if (!token) {
      return next(
        new AppError(401, 'Authentication is required to access this resource.', {
          code: 'UNAUTHORIZED',
        })
      );
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch (error) {
      const message =
        error.name === 'TokenExpiredError'
          ? 'Your session has expired. Please sign in again.'
          : 'Invalid authentication token.';
      return next(new AppError(401, message, { code: 'INVALID_TOKEN' }));
    }

    const user = await User.findById(payload.sub)
      .select('_id name email role createdAt')
      .lean();

    if (!user) {
      return next(
        new AppError(401, 'Authenticated user account no longer exists.', {
          code: 'UNAUTHORIZED',
        })
      );
    }

    req.user = user;
    req.authSource = source;
    return next();
  } catch (error) {
    return next(error);
  }
}

function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(
      new AppError(403, 'Administrator privileges are required for this action.', {
        code: 'FORBIDDEN',
      })
    );
  }
  return next();
}

module.exports = {
  requireAuth,
  requireAdmin,
};
