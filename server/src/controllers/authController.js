const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { validateRegisterInput, validateLoginInput } = require('../validators/authValidator');
const {
  AUTH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  issueCsrfToken,
  clearCsrfCookie,
} = require('../middleware/csrfMiddleware');

function parseDurationMs(value, fallbackMs) {
  if (typeof value !== 'string') return fallbackMs;
  const match = value.trim().match(/^(\d+)([smhd])$/i);
  if (!match) return fallbackMs;
  const amount = Number.parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * multipliers[unit];
}

function buildAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
    maxAge: parseDurationMs(env.jwtExpiresIn, 7 * 24 * 60 * 60 * 1000),
  };
}

function signAccessToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

function formatSafeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = validateRegisterInput(req.body);

  const existing = await User.findOne({ email }).select('_id').lean();
  if (existing) {
    throw new AppError(409, 'An account with this email address already exists.', {
      code: 'EMAIL_ALREADY_EXISTS',
    });
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role: 'member',
  });

  const token = signAccessToken(user);
  res.cookie(AUTH_COOKIE_NAME, token, buildAuthCookieOptions());
  const csrfToken = issueCsrfToken(res);

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    data: {
      user: formatSafeUser(user),
      csrfToken,
    },
  });
});

// Pre-hashed dummy value used on unknown emails to keep login latency uniform.
const DUMMY_PASSWORD_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8l3hM7l1oD9mI8c3wO6H1v9dC6j2yS';

const login = asyncHandler(async (req, res) => {
  const { email, password } = validateLoginInput(req.body);

  const user = await User.findOne({ email })
    .select('_id name email role passwordHash createdAt')
    .lean();

  // Compare against a dummy hash when user is absent to reduce timing-based account enumeration.
  const hashToCompare = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
  const isPasswordValid = await bcrypt.compare(password, hashToCompare);

  if (!user || !isPasswordValid) {
    throw new AppError(401, 'Invalid email or password.', {
      code: 'INVALID_CREDENTIALS',
    });
  }

  const token = signAccessToken(user);
  res.cookie(AUTH_COOKIE_NAME, token, buildAuthCookieOptions());
  const csrfToken = issueCsrfToken(res);

  res.status(200).json({
    success: true,
    message: 'Signed in successfully.',
    data: {
      user: formatSafeUser(user),
      csrfToken,
    },
  });
});

const logout = asyncHandler(async (_req, res) => {
  const cookieOptions = buildAuthCookieOptions();
  delete cookieOptions.maxAge;
  res.clearCookie(AUTH_COOKIE_NAME, cookieOptions);
  clearCsrfCookie(res);

  res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
});

const getMe = asyncHandler(async (req, res) => {
  const existingCsrf = req.cookies && req.cookies[CSRF_COOKIE_NAME];
  const csrfToken = existingCsrf || issueCsrfToken(res);

  res.status(200).json({
    success: true,
    data: {
      user: formatSafeUser(req.user),
      csrfToken,
    },
  });
});

const getCsrfToken = asyncHandler(async (_req, res) => {
  const csrfToken = issueCsrfToken(res);
  res.status(200).json({
    success: true,
    data: { csrfToken },
  });
});

module.exports = {
  register,
  login,
  logout,
  getMe,
  getCsrfToken,
};
