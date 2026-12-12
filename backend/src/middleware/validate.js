const { AppError } = require('../utils/errors');

function requireFields(body, fields) {
  const missing = fields.filter((field) => {
    const val = body ? body[field] : undefined;
    return val === undefined || val === null || (typeof val === 'string' && val.trim() === '');
  });

  if (missing.length > 0) {
    throw new AppError(
      `Missing required fields: ${missing.join(', ')}`,
      400,
      'VALIDATION_ERROR',
      { missing }
    );
  }
}

function parsePositiveInt(value, fieldName = 'id') {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`${fieldName} must be a positive integer`, 400, 'VALIDATION_ERROR');
  }
  return num;
}

function parseNonNegativeNumber(value, fieldName = 'value') {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(`${fieldName} must be a non-negative number`, 400, 'VALIDATION_ERROR');
  }
  return num;
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

module.exports = {
  requireFields,
  parsePositiveInt,
  parseNonNegativeNumber,
  isValidEmail,
};
