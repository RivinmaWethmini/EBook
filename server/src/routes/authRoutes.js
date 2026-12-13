const express = require('express');
const {
  register,
  login,
  logout,
  getMe,
  getCsrfToken,
} = require('../controllers/authController');
const { requireAuth } = require('../middleware/authMiddleware');
const { verifyCsrf } = require('../middleware/csrfMiddleware');
const { createAuthRateLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();
const authRateLimiter = createAuthRateLimiter();

router.get('/csrf-token', getCsrfToken);
router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, login);
router.post('/logout', verifyCsrf, logout);
router.get('/me', requireAuth, getMe);

module.exports = router;
