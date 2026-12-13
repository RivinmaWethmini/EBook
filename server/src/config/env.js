const crypto = require('crypto');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseBoolean(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

let jwtSecret = process.env.JWT_SECRET || '';
if (!jwtSecret && isTest) {
  jwtSecret = crypto.randomBytes(32).toString('hex');
}

if (!jwtSecret || (isProduction && jwtSecret.length < 32)) {
  throw new Error(
    isProduction
      ? 'JWT_SECRET must be configured with at least 32 characters in production.'
      : 'JWT_SECRET is required. Copy server/.env.example to server/.env and configure JWT_SECRET.'
  );
}

const env = Object.freeze({
  nodeEnv,
  isProduction,
  isTest,
  port: parsePositiveInt(process.env.PORT, 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/reading_room?replicaSet=rs0',
  mongodbMaxPoolSize: parsePositiveInt(process.env.MONGODB_MAX_POOL_SIZE, 10),
  mongodbMinPoolSize: parsePositiveInt(process.env.MONGODB_MIN_POOL_SIZE, 2),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: parsePositiveInt(process.env.BCRYPT_ROUNDS, nodeEnv === 'test' ? 6 : 12),
  // Always enforce Secure cookies in production to prevent accidental downgrade via .env.
  cookieSecure: isProduction ? true : parseBoolean(process.env.COOKIE_SECURE, false),
  cookieSameSite: process.env.COOKIE_SAME_SITE || 'lax',
  rentalCurrency: process.env.RENTAL_CURRENCY || 'LKR',
  rentalFeeMinor: parsePositiveInt(process.env.RENTAL_FEE_MINOR, 15000),
  rentalPeriodDays: parsePositiveInt(process.env.RENTAL_PERIOD_DAYS, 14),
  maxCoverSizeBytes: parsePositiveInt(process.env.MAX_COVER_SIZE_BYTES, 2 * 1024 * 1024),
  emailMode: (process.env.EMAIL_MODE || (nodeEnv === 'test' ? 'json' : 'json')).toLowerCase(),
  emailFrom: process.env.EMAIL_FROM || 'Booklane <noreply@booklane.local>',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: parsePositiveInt(process.env.SMTP_PORT, 587),
  smtpSecure: parseBoolean(process.env.SMTP_SECURE, false),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
});

module.exports = env;
