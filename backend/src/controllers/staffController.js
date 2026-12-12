const db = require('../config/database');
const { requireFields } = require('../middleware/validate');
const qrService = require('../services/qrService');

async function getDashboard(req, res, next) {
  try {
    const [productStats] = await db.query(
      `SELECT COUNT(*) AS total_products,
              SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_products,
              SUM(CASE WHEN status = 'active' AND stock_quantity <= low_stock_threshold THEN 1 ELSE 0 END) AS low_stock_count
       FROM products`
    );

    const [orderStats] = await db.query(
      `SELECT COUNT(*) AS total_orders,
              SUM(CASE WHEN payment_status = 'PAID' AND order_status = 'PAID' THEN 1 ELSE 0 END) AS awaiting_exit_count
       FROM orders`
    );

    const [exitStats] = await db.query(
      `SELECT COUNT(*) AS today_verified_exits
       FROM exit_logs
       WHERE verification_result = 'VALID' AND DATE(verified_at) = CURDATE()`
    );

    const lowStockProducts = await db.query(
      `SELECT product_id, product_name, sku, barcode, stock_quantity, low_stock_threshold
       FROM products
       WHERE status = 'active' AND stock_quantity <= low_stock_threshold
       ORDER BY stock_quantity ASC
       LIMIT 10`
    );

    const recentExits = await db.query(
      `SELECT el.*, o.order_number, o.grand_total, u.full_name AS verified_by_name
       FROM exit_logs el
       LEFT JOIN orders o ON o.order_id = el.order_id
       JOIN users u ON u.user_id = el.verified_by
       ORDER BY el.verified_at DESC
       LIMIT 8`
    );

    res.json({
      success: true,
      data: {
        stats: {
          total_products: Number(productStats?.total_products || 0),
          active_products: Number(productStats?.active_products || 0),
          low_stock_count: Number(productStats?.low_stock_count || 0),
          total_orders: Number(orderStats?.total_orders || 0),
          awaiting_exit_count: Number(orderStats?.awaiting_exit_count || 0),
          today_verified_exits: Number(exitStats?.today_verified_exits || 0),
        },
        low_stock_products: lowStockProducts,
        recent_exits: recentExits,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getProducts(req, res, next) {
  try {
    const conditions = [];
    const params = [];

    if (req.query.status) {
      conditions.push('p.status = ?');
      params.push(req.query.status);
    }
    if (req.query.search) {
      const term = `%${String(req.query.search).trim()}%`;
      conditions.push('(p.product_name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)');
      params.push(term, term, term);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.query(
      `SELECT p.*, c.category_name
       FROM products p
       JOIN categories c ON c.category_id = p.category_id
       ${where}
       ORDER BY p.product_id DESC`,
      params
    );

    res.json({
      success: true,
      data: { products: rows },
    });
  } catch (err) {
    next(err);
  }
}

async function getOrders(req, res, next) {
  try {
    const rows = await db.query(
      `SELECT o.order_id, o.order_number, o.invoice_number, o.grand_total,
              o.payment_status, o.order_status, o.qr_expires_at, o.exit_verified_at, o.created_at,
              u.full_name AS customer_name, u.email AS customer_email
       FROM orders o
       JOIN users u ON u.user_id = o.user_id
       ORDER BY o.created_at DESC
       LIMIT 100`
    );

    res.json({
      success: true,
      data: { orders: rows },
    });
  } catch (err) {
    next(err);
  }
}

async function verifyQr(req, res, next) {
  try {
    requireFields(req.body, ['qr_token']);
    const qrToken = String(req.body.qr_token).trim();

    const verification = await db.withTransaction((conn) =>
      qrService.verifyAndConsumeQrToken(conn, qrToken, req.user.user_id)
    );

    const statusCode = verification.allowed ? 200 : 200;
    // Return 200 with structured verification result (VALID, INVALID, EXPIRED, ALREADY_USED, UNPAID)
    // so scanners cleanly render the specific outcome badge & audio/visual alert.
    res.status(statusCode).json({
      success: verification.allowed,
      data: verification,
    });
  } catch (err) {
    next(err);
  }
}

async function getExitHistory(req, res, next) {
  try {
    const conditions = [];
    const params = [];

    if (req.query.result) {
      conditions.push('el.verification_result = ?');
      params.push(String(req.query.result).trim().toUpperCase());
    }
    if (req.query.search) {
      const term = `%${String(req.query.search).trim()}%`;
      conditions.push('(o.order_number LIKE ? OR c.full_name LIKE ? OR s.full_name LIKE ?)');
      params.push(term, term, term);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.query(
      `SELECT el.*, o.order_number, o.invoice_number, o.grand_total,
              c.full_name AS customer_name,
              s.full_name AS verified_by_name, s.staff_code
       FROM exit_logs el
       LEFT JOIN orders o ON o.order_id = el.order_id
       LEFT JOIN users c ON c.user_id = o.user_id
       JOIN users s ON s.user_id = el.verified_by
       ${where}
       ORDER BY el.verified_at DESC, el.exit_log_id DESC
       LIMIT 200`,
      params
    );

    res.json({
      success: true,
      data: { exit_logs: rows },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  getProducts,
  getOrders,
  verifyQr,
  getExitHistory,
};
