const bcrypt = require('bcrypt');
const db = require('../config/database');
const { requireFields, parsePositiveInt, isValidEmail } = require('../middleware/validate');
const { AppError } = require('../utils/errors');

async function getDashboard(req, res, next) {
  try {
    const [salesStats] = await db.query(
      `SELECT COALESCE(SUM(CASE WHEN payment_status = 'PAID' THEN grand_total ELSE 0 END), 0) AS total_sales,
              COUNT(*) AS total_orders,
              SUM(CASE WHEN payment_status = 'PAID' THEN 1 ELSE 0 END) AS paid_orders,
              SUM(CASE WHEN order_status = 'EXIT_VERIFIED' THEN 1 ELSE 0 END) AS verified_exits
       FROM orders`
    );

    const [customerStats] = await db.query(
      "SELECT COUNT(*) AS registered_customers FROM users WHERE role = 'customer'"
    );

    const [productStats] = await db.query(
      `SELECT SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_products,
              SUM(CASE WHEN status = 'active' AND stock_quantity <= low_stock_threshold THEN 1 ELSE 0 END) AS low_stock_products
       FROM products`
    );

    const recentOrders = await db.query(
      `SELECT o.order_id, o.order_number, o.grand_total, o.payment_status, o.order_status, o.created_at,
              u.full_name AS customer_name
       FROM orders o
       JOIN users u ON u.user_id = o.user_id
       ORDER BY o.created_at DESC
       LIMIT 8`
    );

    const dailyTrend = await db.query(
      `SELECT DATE(created_at) AS sale_date,
              COUNT(*) AS orders_count,
              COALESCE(SUM(grand_total), 0) AS revenue
       FROM orders
       WHERE payment_status = 'PAID' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY DATE(created_at)
       ORDER BY sale_date ASC`
    );

    res.json({
      success: true,
      data: {
        stats: {
          total_sales: Number(salesStats?.total_sales || 0),
          total_orders: Number(salesStats?.total_orders || 0),
          paid_orders: Number(salesStats?.paid_orders || 0),
          verified_exits: Number(salesStats?.verified_exits || 0),
          registered_customers: Number(customerStats?.registered_customers || 0),
          active_products: Number(productStats?.active_products || 0),
          low_stock_products: Number(productStats?.low_stock_products || 0),
        },
        recent_orders: recentOrders,
        daily_trend: dailyTrend,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function listStaff(req, res, next) {
  try {
    const rows = await db.query(
      `SELECT user_id, full_name, email, phone, role, staff_code, status, created_at, updated_at
       FROM users
       WHERE role IN ('staff', 'admin')
       ORDER BY role ASC, user_id DESC`
    );
    res.json({ success: true, data: { staff: rows } });
  } catch (err) {
    next(err);
  }
}

async function createStaff(req, res, next) {
  try {
    requireFields(req.body, ['full_name', 'email', 'password']);

    const fullName = String(req.body.full_name).trim();
    const email = String(req.body.email).trim().toLowerCase();
    const phone = req.body.phone ? String(req.body.phone).trim() : null;
    const role = req.body.role ? String(req.body.role).trim().toLowerCase() : 'staff';
    const password = String(req.body.password);
    const staffCode = req.body.staff_code
      ? String(req.body.staff_code).trim().toUpperCase()
      : `${role === 'admin' ? 'ADM' : 'STF'}-${Date.now().toString().slice(-4)}`;

    if (!isValidEmail(email)) {
      throw new AppError('Invalid email address', 400, 'VALIDATION_ERROR');
    }
    if (!['staff', 'admin'].includes(role)) {
      throw new AppError('Role must be staff or admin', 400, 'VALIDATION_ERROR');
    }
    if (password.length < 6) {
      throw new AppError('Password must be at least 6 characters', 400, 'VALIDATION_ERROR');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await db.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, staff_code, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      [fullName, email, phone, passwordHash, role, staffCode]
    );

    const rows = await db.query(
      'SELECT user_id, full_name, email, phone, role, staff_code, status, created_at FROM users WHERE user_id = ?',
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Staff account created',
      data: { staff: rows[0] },
    });
  } catch (err) {
    next(err);
  }
}

async function updateStaff(req, res, next) {
  try {
    const staffId = parsePositiveInt(req.params.id, 'staff_id');
    const existing = await db.query(
      "SELECT * FROM users WHERE user_id = ? AND role IN ('staff', 'admin') LIMIT 1",
      [staffId]
    );
    if (!existing.length) {
      throw new AppError('Staff account not found', 404, 'STAFF_NOT_FOUND');
    }

    const curr = existing[0];
    const fullName = req.body.full_name !== undefined ? String(req.body.full_name).trim() : curr.full_name;
    const phone = req.body.phone !== undefined ? req.body.phone : curr.phone;
    const role = req.body.role !== undefined ? String(req.body.role).trim().toLowerCase() : curr.role;
    const status = req.body.status !== undefined ? String(req.body.status).trim().toLowerCase() : curr.status;
    const staffCode = req.body.staff_code !== undefined
      ? String(req.body.staff_code).trim().toUpperCase()
      : curr.staff_code;

    if (!['staff', 'admin'].includes(role)) {
      throw new AppError('Role must be staff or admin', 400, 'VALIDATION_ERROR');
    }
    if (!['active', 'inactive'].includes(status)) {
      throw new AppError('Status must be active or inactive', 400, 'VALIDATION_ERROR');
    }
    if (staffId === req.user.user_id && status === 'inactive') {
      throw new AppError('You cannot deactivate your own active admin account', 400, 'VALIDATION_ERROR');
    }

    let passwordHash = curr.password_hash;
    if (req.body.password && String(req.body.password).length >= 6) {
      passwordHash = await bcrypt.hash(String(req.body.password), 10);
    }

    await db.query(
      `UPDATE users
       SET full_name = ?, phone = ?, role = ?, staff_code = ?, status = ?, password_hash = ?
       WHERE user_id = ?`,
      [fullName, phone, role, staffCode, status, passwordHash, staffId]
    );

    const rows = await db.query(
      'SELECT user_id, full_name, email, phone, role, staff_code, status, created_at, updated_at FROM users WHERE user_id = ?',
      [staffId]
    );

    res.json({
      success: true,
      message: 'Staff account updated',
      data: { staff: rows[0] },
    });
  } catch (err) {
    next(err);
  }
}

async function getOrders(req, res, next) {
  try {
    const conditions = [];
    const params = [];

    if (req.query.payment_status) {
      conditions.push('o.payment_status = ?');
      params.push(String(req.query.payment_status).trim().toUpperCase());
    }
    if (req.query.order_status) {
      conditions.push('o.order_status = ?');
      params.push(String(req.query.order_status).trim().toUpperCase());
    }
    if (req.query.search) {
      const term = `%${String(req.query.search).trim()}%`;
      conditions.push('(o.order_number LIKE ? OR o.invoice_number LIKE ? OR u.full_name LIKE ? OR u.email LIKE ?)');
      params.push(term, term, term, term);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.query(
      `SELECT o.order_id, o.order_number, o.invoice_number, o.subtotal, o.tax_amount,
              o.grand_total, o.payment_status, o.order_status, o.exit_verified_at, o.created_at,
              u.full_name AS customer_name, u.email AS customer_email,
              p.gateway_payment_id, p.payment_method
       FROM orders o
       JOIN users u ON u.user_id = o.user_id
       LEFT JOIN payments p ON p.order_id = o.order_id
       ${where}
       ORDER BY o.created_at DESC
       LIMIT 200`,
      params
    );

    res.json({ success: true, data: { orders: rows } });
  } catch (err) {
    next(err);
  }
}

async function getPayments(req, res, next) {
  try {
    const conditions = [];
    const params = [];

    if (req.query.status) {
      conditions.push('p.payment_status = ?');
      params.push(String(req.query.status).trim().toUpperCase());
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await db.query(
      `SELECT p.*, o.order_number, o.invoice_number, o.order_status,
              u.full_name AS customer_name, u.email AS customer_email
       FROM payments p
       JOIN orders o ON o.order_id = p.order_id
       JOIN users u ON u.user_id = o.user_id
       ${where}
       ORDER BY p.created_at DESC
       LIMIT 200`,
      params
    );

    res.json({ success: true, data: { payments: rows } });
  } catch (err) {
    next(err);
  }
}

async function getReports(req, res, next) {
  try {
    const period = String(req.query.period || 'daily').toLowerCase();
    let dateExpr = 'DATE(o.created_at)';
    let intervalSql = 'INTERVAL 14 DAY';

    if (period === 'weekly') {
      dateExpr = "DATE_FORMAT(o.created_at, '%x-W%v')";
      intervalSql = 'INTERVAL 12 WEEK';
    } else if (period === 'monthly') {
      dateExpr = "DATE_FORMAT(o.created_at, '%Y-%m')";
      intervalSql = 'INTERVAL 12 MONTH';
    }

    const salesByPeriod = await db.query(
      `SELECT ${dateExpr} AS period_label,
              COUNT(*) AS order_count,
              COALESCE(SUM(o.subtotal), 0) AS subtotal,
              COALESCE(SUM(o.tax_amount), 0) AS tax_amount,
              COALESCE(SUM(o.grand_total), 0) AS grand_total
       FROM orders o
       WHERE o.payment_status = 'PAID' AND o.created_at >= DATE_SUB(NOW(), ${intervalSql})
       GROUP BY period_label
       ORDER BY period_label DESC`
    );

    const productSales = await db.query(
      `SELECT oi.product_id, oi.product_name, oi.sku,
              SUM(oi.quantity) AS units_sold,
              COALESCE(SUM(oi.line_total), 0) AS revenue
       FROM order_items oi
       JOIN orders o ON o.order_id = oi.order_id
       WHERE o.payment_status = 'PAID'
       GROUP BY oi.product_id, oi.product_name, oi.sku
       ORDER BY revenue DESC
       LIMIT 20`
    );

    const exitSummary = await db.query(
      `SELECT verification_result, COUNT(*) AS count
       FROM exit_logs
       GROUP BY verification_result`
    );

    const inventorySummary = await db.query(
      `SELECT COUNT(*) AS total_skus,
              COALESCE(SUM(stock_quantity), 0) AS total_units,
              COALESCE(SUM(stock_quantity * price), 0) AS inventory_value,
              SUM(CASE WHEN stock_quantity <= low_stock_threshold THEN 1 ELSE 0 END) AS low_stock_skus
       FROM products
       WHERE status = 'active'`
    );

    res.json({
      success: true,
      data: {
        period,
        sales_by_period: salesByPeriod,
        product_sales: productSales,
        exit_summary: exitSummary,
        inventory_summary: inventorySummary[0] || {},
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getSettings(req, res, next) {
  try {
    const rows = await db.query('SELECT setting_key, setting_value, updated_at FROM store_settings');
    const settings = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
    res.json({ success: true, data: { settings } });
  } catch (err) {
    next(err);
  }
}

async function updateSettings(req, res, next) {
  try {
    const allowedKeys = [
      'store_name',
      'store_address',
      'store_phone',
      'store_gstin',
      'qr_expiry_minutes',
      'low_stock_threshold',
    ];

    const entries = Object.entries(req.body || {}).filter(([k]) => allowedKeys.includes(k));
    if (!entries.length) {
      throw new AppError('No valid settings fields provided', 400, 'VALIDATION_ERROR');
    }

    for (const [key, value] of entries) {
      await db.query(
        `INSERT INTO store_settings (setting_key, setting_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, String(value).trim()]
      );
    }

    const rows = await db.query('SELECT setting_key, setting_value FROM store_settings');
    const settings = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));

    res.json({
      success: true,
      message: 'Store settings updated',
      data: { settings },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  listStaff,
  createStaff,
  updateStaff,
  getOrders,
  getPayments,
  getReports,
  getSettings,
  updateSettings,
};
