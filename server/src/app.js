const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const AppError = require('./utils/AppError');
const { sanitizeNoSqlInput } = require('./middleware/sanitizeMiddleware');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');
const authRoutes = require('./routes/authRoutes');
const bookRoutes = require('./routes/bookRoutes');
const adminBookRoutes = require('./routes/adminBookRoutes');
const cartRoutes = require('./routes/cartRoutes');
const { createRentalRoutes } = require('./routes/rentalRoutes');

function createApp({ rentalService } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        // Allow requests without an Origin header (e.g. curl, health checks, same-origin).
        if (!origin || origin === env.clientOrigin) {
          return callback(null, true);
        }
        return callback(
          new AppError(403, 'Origin not allowed by CORS policy.', { code: 'CORS_FORBIDDEN' })
        );
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Idempotency-Key', 'Authorization'],
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(sanitizeNoSqlInput);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        service: 'booklane-api',
      },
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/books', bookRoutes);
  app.use('/api/admin/books', adminBookRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/rentals', createRentalRoutes(rentalService));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
