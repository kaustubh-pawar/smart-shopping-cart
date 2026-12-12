const crypto = require('node:crypto');
const db = require('../config/database');
const { parsePositiveInt } = require('../middleware/validate');
const { calculateOrderTotals } = require('../utils/pricing');
const invoiceService = require('../services/invoiceService');
const { AppError } = require('../utils/errors');

function generateOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ORD-${datePart}-${rand}`;
}

async function createOrder(req, res, next) {
  try {
    const created = await db.withTransaction(async (conn) => {
      const [cartRows] = await conn.execute(
        'SELECT cart_id FROM carts WHERE user_id = ? LIMIT 1',
        [req.user.user_id]
      );
      if (!cartRows.length) {
        throw new AppError('Your shopping cart is empty', 400, 'EMPTY_CART');
      }

      const cartId = cartRows[0].cart_id;
      const [cartItems] = await conn.execute(
        `SELECT ci.cart_item_id, ci.quantity,
                p.product_id, p.product_name, p.sku, p.barcode, p.price,
                p.gst_percent, p.stock_quantity, p.status
         FROM cart_items ci
         JOIN products p ON p.product_id = ci.product_id
         WHERE ci.cart_id = ?
         FOR UPDATE`,
        [cartId]
      );

      if (!cartItems.length) {
        throw new AppError('Your shopping cart is empty', 400, 'EMPTY_CART');
      }

      for (const item of cartItems) {
        if (item.status !== 'active') {
          throw new AppError(
            `Product "${item.product_name}" is no longer available`,
            409,
            'PRODUCT_UNAVAILABLE'
          );
        }
        if (item.quantity > item.stock_quantity) {
          throw new AppError(
            `Insufficient stock for "${item.product_name}". Available: ${item.stock_quantity}`,
            409,
            'INSUFFICIENT_STOCK'
          );
        }
      }

      // Server-side authoritative total calculation from DB prices & GST
      const totals = calculateOrderTotals(cartItems);
      const orderNumber = generateOrderNumber();

      const [orderInsert] = await conn.execute(
        `INSERT INTO orders
         (order_number, user_id, subtotal, tax_amount, grand_total, payment_status, order_status)
         VALUES (?, ?, ?, ?, ?, 'PENDING', 'CREATED')`,
        [
          orderNumber,
          req.user.user_id,
          totals.subtotal.toFixed(2),
          totals.tax_amount.toFixed(2),
          totals.grand_total.toFixed(2),
        ]
      );

      const orderId = orderInsert.insertId;

      for (const item of totals.items) {
        await conn.execute(
          `INSERT INTO order_items
           (order_id, product_id, product_name, sku, barcode, quantity, unit_price, gst_percent, tax_amount, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            item.product_id,
            item.product_name,
            item.sku,
            item.barcode,
            item.quantity,
            item.unit_price.toFixed(2),
            item.gst_percent.toFixed(2),
            item.tax_amount.toFixed(2),
            item.line_total.toFixed(2),
          ]
        );
      }

      const [orderRows] = await conn.execute('SELECT * FROM orders WHERE order_id = ?', [orderId]);
      const [orderItemRows] = await conn.execute('SELECT * FROM order_items WHERE order_id = ?', [orderId]);

      return {
        order: orderRows[0],
        items: orderItemRows,
      };
    });

    res.status(201).json({
      success: true,
      message: 'Order created. Complete payment to generate invoice and exit QR.',
      data: created,
    });
  } catch (err) {
    next(err);
  }
}

async function listOrders(req, res, next) {
  try {
    const rows = await db.query(
      `SELECT o.order_id, o.order_number, o.invoice_number, o.subtotal, o.tax_amount,
              o.grand_total, o.payment_status, o.order_status, o.qr_expires_at,
              o.exit_verified_at, o.created_at,
              COUNT(oi.order_item_id) AS item_count
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.order_id
       WHERE o.user_id = ?
       GROUP BY o.order_id
       ORDER BY o.created_at DESC`,
      [req.user.user_id]
    );

    res.json({
      success: true,
      data: { orders: rows },
    });
  } catch (err) {
    next(err);
  }
}

async function loadAuthorizedOrder(orderId, user) {
  const rows = await db.query(
    `SELECT o.*, u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
     FROM orders o
     JOIN users u ON u.user_id = o.user_id
     WHERE o.order_id = ?
     LIMIT 1`,
    [orderId]
  );
  if (!rows.length) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }

  const order = rows[0];
  if (user.role === 'customer' && order.user_id !== user.user_id) {
    throw new AppError('Access denied to this order', 403, 'FORBIDDEN');
  }
  return order;
}

async function getOrderById(req, res, next) {
  try {
    const orderId = parsePositiveInt(req.params.id, 'order_id');
    const order = await loadAuthorizedOrder(orderId, req.user);

    const items = await db.query(
      'SELECT * FROM order_items WHERE order_id = ? ORDER BY order_item_id ASC',
      [orderId]
    );

    const payments = await db.query(
      `SELECT payment_id, gateway_order_id, gateway_payment_id, payment_amount,
              currency, payment_status, payment_method, verified_at, created_at
       FROM payments
       WHERE order_id = ?
       ORDER BY payment_id DESC`,
      [orderId]
    );

    // Only expose QR payload after verified payment
    const qrToken = order.payment_status === 'PAID' ? order.qr_token_payload : null;
    const sanitizedOrder = {
      order_id: order.order_id,
      order_number: order.order_number,
      invoice_number: order.invoice_number,
      user_id: order.user_id,
      customer_name: order.customer_name,
      customer_email: order.customer_email,
      customer_phone: order.customer_phone,
      subtotal: order.subtotal,
      tax_amount: order.tax_amount,
      grand_total: order.grand_total,
      payment_status: order.payment_status,
      order_status: order.order_status,
      qr_token: qrToken,
      qr_expires_at: order.qr_expires_at,
      exit_verified_at: order.exit_verified_at,
      created_at: order.created_at,
    };

    res.json({
      success: true,
      data: {
        order: sanitizedOrder,
        items,
        payment: payments[0] || null,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getOrderQr(req, res, next) {
  try {
    const orderId = parsePositiveInt(req.params.id, 'order_id');
    const order = await loadAuthorizedOrder(orderId, req.user);

    if (order.payment_status !== 'PAID' || !order.qr_token_payload) {
      throw new AppError(
        'Checkout QR is only generated after payment verification',
        400,
        'PAYMENT_REQUIRED'
      );
    }

    res.json({
      success: true,
      data: {
        order_id: order.order_id,
        order_number: order.order_number,
        order_status: order.order_status,
        qr_token: order.qr_token_payload,
        qr_expires_at: order.qr_expires_at,
        exit_verified_at: order.exit_verified_at,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getOrderInvoice(req, res, next) {
  try {
    const orderId = parsePositiveInt(req.params.id, 'order_id');
    const order = await loadAuthorizedOrder(orderId, req.user);

    if (order.payment_status !== 'PAID') {
      throw new AppError(
        'Digital invoice is only available for paid orders',
        400,
        'PAYMENT_REQUIRED'
      );
    }

    const items = await db.query(
      'SELECT * FROM order_items WHERE order_id = ? ORDER BY order_item_id ASC',
      [orderId]
    );
    const payments = await db.query(
      "SELECT * FROM payments WHERE order_id = ? AND payment_status = 'CAPTURED' ORDER BY payment_id DESC LIMIT 1",
      [orderId]
    );
    const settingRows = await db.query('SELECT setting_key, setting_value FROM store_settings');
    const storeSettings = Object.fromEntries(settingRows.map((r) => [r.setting_key, r.setting_value]));

    const pdfBuffer = await invoiceService.buildInvoicePdfBuffer({
      order,
      items,
      payment: payments[0] || null,
      storeSettings,
    });

    const filename = `${order.invoice_number || order.order_number}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createOrder,
  listOrders,
  getOrderById,
  getOrderQr,
  getOrderInvoice,
};
