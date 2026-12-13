const rateLimit = require('express-rate-limit');

function createAuthRateLimiter() {
  const maxRequests = Number.parseInt(process.env.AUTH_RATE_LIMIT_MAX || '25', 10);

  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number.isInteger(maxRequests) && maxRequests > 0 ? maxRequests : 25,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.DISABLE_RATE_LIMIT_FOR_TESTS === 'true',
    handler(_req, res) {
      res.status(429).json({
        success: false,
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many authentication attempts. Please wait a few minutes and try again.',
      });
    },
  });
}

module.exports = {
  createAuthRateLimiter,
};
