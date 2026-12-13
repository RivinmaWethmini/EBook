const AppError = require('../utils/AppError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateRegisterInput(body) {
  const errors = [];
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (name.length < 2 || name.length > 100) {
    errors.push({ field: 'name', message: 'Name must be between 2 and 100 characters.' });
  }

  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
    errors.push({ field: 'email', message: 'Please provide a valid email address.' });
  }

  if (password.length < 8 || password.length > 72) {
    errors.push({
      field: 'password',
      message: 'Password must be between 8 and 72 characters.',
    });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Please fix the highlighted registration fields.', {
      code: 'VALIDATION_ERROR',
      details: errors,
    });
  }

  return { name, email, password };
}

function validateLoginInput(body) {
  const errors = [];
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!email || !EMAIL_REGEX.test(email)) {
    errors.push({ field: 'email', message: 'Please provide a valid email address.' });
  }

  if (!password) {
    errors.push({ field: 'password', message: 'Password is required.' });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Please provide a valid email and password.', {
      code: 'VALIDATION_ERROR',
      details: errors,
    });
  }

  return { email, password };
}

module.exports = {
  validateRegisterInput,
  validateLoginInput,
};
