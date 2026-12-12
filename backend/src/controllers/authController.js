const bcrypt = require('bcrypt');
const db = require('../config/database');
const { signToken, revokeToken } = require('../middleware/auth');
const { requireFields, isValidEmail } = require('../middleware/validate');
const { AppError } = require('../utils/errors');

const BCRYPT_ROUNDS = 10;

async function register(req, res, next) {
  try {
    requireFields(req.body, ['full_name', 'email', 'password']);

    const fullName = String(req.body.full_name).trim();
    const email = String(req.body.email).trim().toLowerCase();
    const phone = req.body.phone ? String(req.body.phone).trim() : null;
    const password = String(req.body.password);

    if (!isValidEmail(email)) {
      throw new AppError('Please provide a valid email address', 400, 'VALIDATION_ERROR');
    }
    if (password.length < 6) {
      throw new AppError('Password must be at least 6 characters long', 400, 'VALIDATION_ERROR');
    }

    const existing = await db.query(
      'SELECT user_id FROM users WHERE email = ? LIMIT 1',
      [email]
    );
    if (existing.length > 0) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const result = await db.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, status)
       VALUES (?, ?, ?, ?, 'customer', 'active')`,
      [fullName, email, phone, passwordHash]
    );

    const user = {
      user_id: result.insertId,
      full_name: fullName,
      email,
      phone,
      role: 'customer',
      staff_code: null,
      status: 'active',
    };

    const token = signToken(user);

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      data: { token, user },
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const identifierRaw = req.body?.email || req.body?.identifier || req.body?.staff_code;
    if (!identifierRaw || !req.body?.password) {
      throw new AppError('Email/Staff ID and password are required', 400, 'VALIDATION_ERROR');
    }

    const identifier = String(identifierRaw).trim();
    const password = String(req.body.password);

    const rows = await db.query(
      `SELECT user_id, full_name, email, phone, password_hash, role, staff_code, status
       FROM users
       WHERE email = ? OR staff_code = ?
       LIMIT 1`,
      [identifier.toLowerCase(), identifier.toUpperCase()]
    );

    if (!rows.length) {
      throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
    }

    const userRow = rows[0];
    if (userRow.status !== 'active') {
      throw new AppError('Your account is inactive. Please contact an administrator.', 403, 'ACCOUNT_INACTIVE');
    }

    const passwordMatches = await bcrypt.compare(password, userRow.password_hash);
    if (!passwordMatches) {
      throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
    }

    // Optional role gate when dashboards explicitly require staff/admin login
    if (req.body.expected_role) {
      const allowed = Array.isArray(req.body.expected_role)
        ? req.body.expected_role
        : [req.body.expected_role];
      if (!allowed.includes(userRow.role)) {
        throw new AppError('Access denied for this portal', 403, 'FORBIDDEN');
      }
    }

    const user = {
      user_id: userRow.user_id,
      full_name: userRow.full_name,
      email: userRow.email,
      phone: userRow.phone,
      role: userRow.role,
      staff_code: userRow.staff_code,
      status: userRow.status,
    };

    const token = signToken(user);

    res.json({
      success: true,
      message: 'Login successful',
      data: { token, user },
    });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    if (req.token) {
      revokeToken(req.token);
    }
    res.json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (err) {
    next(err);
  }
}

async function getProfile(req, res, next) {
  try {
    res.json({
      success: true,
      data: { user: req.user },
    });
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const fullName = req.body.full_name !== undefined
      ? String(req.body.full_name).trim()
      : req.user.full_name;
    const phone = req.body.phone !== undefined
      ? (req.body.phone ? String(req.body.phone).trim() : null)
      : req.user.phone;

    if (!fullName) {
      throw new AppError('Full name cannot be empty', 400, 'VALIDATION_ERROR');
    }

    await db.query(
      'UPDATE users SET full_name = ?, phone = ? WHERE user_id = ?',
      [fullName, phone, req.user.user_id]
    );

    const updated = {
      ...req.user,
      full_name: fullName,
      phone,
    };

    res.json({
      success: true,
      message: 'Profile updated',
      data: { user: updated },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  getProfile,
  updateProfile,
};
