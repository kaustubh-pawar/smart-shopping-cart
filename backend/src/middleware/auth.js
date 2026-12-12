const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { AppError } = require('../utils/errors');

// Lightweight in-memory revoked JWT store (pruned by expiration)
const revokedTokens = new Map();

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured on the server', 500, 'SERVER_CONFIG_ERROR');
  }
  return secret;
}

function revokeToken(token) {
  try {
    const decoded = jwt.decode(token);
    const expMs = decoded && decoded.exp ? decoded.exp * 1000 : Date.now() + 7 * 24 * 3600 * 1000;
    revokedTokens.set(token, expMs);
    // Prune expired entries occasionally
    if (revokedTokens.size > 1000) {
      const now = Date.now();
      for (const [tok, exp] of revokedTokens.entries()) {
        if (exp <= now) revokedTokens.delete(tok);
      }
    }
  } catch (_) {
    // Ignore decode errors
  }
}

function isTokenRevoked(token) {
  const exp = revokedTokens.get(token);
  if (!exp) return false;
  if (exp <= Date.now()) {
    revokedTokens.delete(token);
    return false;
  }
  return true;
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user.user_id,
      email: user.email,
      role: user.role,
      name: user.full_name,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication token required', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    if (!token || isTokenRevoked(token)) {
      throw new AppError('Invalid or logged-out token', 401, 'UNAUTHORIZED');
    }

    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret());
    } catch (err) {
      throw new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN');
    }

    const rows = await db.query(
      'SELECT user_id, full_name, email, phone, role, staff_code, status FROM users WHERE user_id = ? LIMIT 1',
      [payload.sub]
    );

    if (!rows.length) {
      throw new AppError('User account no longer exists', 401, 'UNAUTHORIZED');
    }

    const user = rows[0];
    if (user.status !== 'active') {
      throw new AppError('Account is deactivated. Contact an administrator.', 403, 'ACCOUNT_INACTIVE');
    }

    req.user = user;
    req.token = token;
    next();
  } catch (err) {
    next(err);
  }
}

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Required role: ${allowedRoles.join(' or ')}`,
          403,
          'FORBIDDEN'
        )
      );
    }
    return next();
  };
}

module.exports = {
  signToken,
  revokeToken,
  authenticate,
  authorize,
};
