const crypto = require('node:crypto');
const db = require('../config/database');
const {
  cleanEnvValue,
  getRazorpayCredentials,
  isRazorpayConfigured,
  getRazorpayClient,
  getRazorpayPublicKey,
} = require('../config/razorpay');
const { toPaise } = require('../utils/pricing');
const { AppError } = require('../utils/errors');
const qrService = require('./qrService');

function isDevSimulationEnabled() {
  if (cleanEnvValue(process.env.RAZORPAY_DEV_SIMULATION) === 'true') {
    return true;
  }
  if (cleanEnvValue(process.env.REQUIRE_LIVE_RAZORPAY) === 'true') {
    return false;
  }
  return !isRazorpayConfigured();
}

function getPaymentSigningSecret() {
  const { keySecret } = getRazorpayCredentials();
  if (keySecret && !keySecret.includes('placeholder') && !keySecret.includes('YOUR_')) {
    return keySecret;
  }
  if (isDevSimulationEnabled()) {
    return (
      keySecret ||
      cleanEnvValue(process.env.QR_SECRET) ||
      cleanEnvValue(process.env.JWT_SECRET) ||
      'smartcart_sim_secret'
    );
  }
  throw new AppError('RAZORPAY_KEY_SECRET is not configured', 500, 'SERVER_CONFIG_ERROR');
}

function toRazorpayGatewayError(err, actionLabel = 'create payment order') {
  if (err instanceof AppError) {
    return err;
  }
  const upstreamStatus = Number(err?.statusCode || err?.response?.status);
  const rzCode = err?.error?.code || err?.code;
  const rzDesc =
    err?.error?.description ||
    err?.error?.reason ||
    err?.response?.data?.error?.description ||
    err?.message;

  console.error(`Razorpay ${actionLabel} failed:`, {
    statusCode: upstreamStatus || null,
    code: rzCode || null,
    message: rzDesc || String(err),
  });

  if (upstreamStatus === 401 || upstreamStatus === 403 || rzDesc === 'Authentication failed') {
    return new AppError(
      'Razorpay authentication failed. Verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
      502,
      'RAZORPAY_AUTH_FAILED'
    );
  }

  const safeDetail =
    rzDesc && !String(rzDesc).includes("reading 'status'")
      ? String(rzDesc)
      : 'Unable to reach Razorpay payment gateway. Please try again.';

  return new AppError(
    `Payment gateway error while attempting to ${actionLabel}: ${safeDetail}`,
    upstreamStatus >= 400 && upstreamStatus < 500 ? 400 : 502,
    'RAZORPAY_GATEWAY_ERROR'
  );
}

function generateInvoiceNumber(orderId) {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `INV-${datePart}-${String(orderId).padStart(5, '0')}`;
}

function verifyRazorpaySignature(gatewayOrderId, gatewayPaymentId, signature) {
  const secret = getPaymentSigningSecret();
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${gatewayOrderId}|${gatewayPaymentId}`)
    .digest('hex');

  const providedBuf = Buffer.from(String(signature || ''));
  const expectedBuf = Buffer.from(expected);
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function verifyWebhookSignature(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const providedBuf = Buffer.from(String(signature));
  const expectedBuf = Buffer.from(expected);
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

async function getQrExpiryMinutes(conn) {
  const [rows] = await conn.execute(
    "SELECT setting_value FROM store_settings WHERE setting_key = 'qr_expiry_minutes' LIMIT 1"
  );
  const val = rows.length ? Number(rows[0].setting_value) : NaN;
  return Number.isFinite(val) && val > 0 ? val : Number(process.env.QR_EXPIRY_MINUTES || 30);
}

async function createPaymentOrder(orderId, userId) {
  const rows = await db.query(
    'SELECT * FROM orders WHERE order_id = ? AND user_id = ? LIMIT 1',
    [orderId, userId]
  );
  if (!rows.length) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }

  const order = rows[0];
  if (order.payment_status === 'PAID') {
    throw new AppError('Order is already paid', 400, 'ALREADY_PAID');
  }
  if (order.order_status === 'CANCELLED') {
    throw new AppError('Cancelled order cannot be paid', 400, 'ORDER_CANCELLED');
  }

  const amountPaise = toPaise(order.grand_total);
  if (amountPaise <= 0) {
    throw new AppError('Order payable amount must be positive', 400, 'INVALID_AMOUNT');
  }

  let gatewayOrder;
  const razorpay = getRazorpayClient();

  if (isDevSimulationEnabled()) {
    gatewayOrder = {
      id: `order_sim_${crypto.randomBytes(8).toString('hex')}`,
      amount: amountPaise,
      currency: 'INR',
      receipt: order.order_number,
      simulated: true,
    };
  } else if (razorpay) {
    try {
      gatewayOrder = await razorpay.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.order_number,
        notes: {
          order_id: String(order.order_id),
          user_id: String(userId),
        },
      });
    } catch (err) {
      throw toRazorpayGatewayError(err, 'create payment order');
    }
  } else {
    throw new AppError(
      'Razorpay test keys are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.',
      503,
      'PAYMENT_GATEWAY_UNCONFIGURED'
    );
  }

  await db.query(
    `INSERT INTO payments (order_id, gateway_order_id, payment_amount, currency, payment_status)
     VALUES (?, ?, ?, 'INR', 'CREATED')`,
    [order.order_id, gatewayOrder.id, Number(order.grand_total)]
  );

  return {
    order_id: order.order_id,
    order_number: order.order_number,
    gateway_order_id: gatewayOrder.id,
    amount: amountPaise,
    amount_rupees: Number(order.grand_total),
    currency: 'INR',
    razorpay_key_id: getRazorpayPublicKey(),
    simulated: Boolean(gatewayOrder.simulated),
  };
}

/**
 * Shared transactional finalizer: marks order PAID, deducts stock once with row locks,
 * writes inventory_logs, clears user's cart, and generates opaque checkout QR token.
 */
async function finalizeOrderPaymentTx(conn, {
  orderId,
  gatewayOrderId,
  gatewayPaymentId,
  gatewaySignature,
  paymentMethod = 'razorpay',
}) {
  const [orderRows] = await conn.execute(
    'SELECT * FROM orders WHERE order_id = ? FOR UPDATE',
    [orderId]
  );
  if (!orderRows.length) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }

  const order = orderRows[0];

  // Idempotent return if already finalized
  if (order.payment_status === 'PAID') {
    return {
      order_id: order.order_id,
      order_number: order.order_number,
      invoice_number: order.invoice_number,
      payment_status: order.payment_status,
      order_status: order.order_status,
      qr_token: order.qr_token_payload,
      qr_expires_at: order.qr_expires_at,
      already_processed: true,
    };
  }

  const [itemRows] = await conn.execute(
    'SELECT * FROM order_items WHERE order_id = ? ORDER BY order_item_id ASC',
    [order.order_id]
  );
  if (!itemRows.length) {
    throw new AppError('Order has no line items', 400, 'EMPTY_ORDER');
  }

  // Lock product rows and verify & deduct stock atomically
  for (const item of itemRows) {
    const [prodRows] = await conn.execute(
      'SELECT product_id, product_name, stock_quantity, status FROM products WHERE product_id = ? FOR UPDATE',
      [item.product_id]
    );
    if (!prodRows.length || prodRows[0].status !== 'active') {
      throw new AppError(
        `Product "${item.product_name}" is no longer available`,
        409,
        'PRODUCT_UNAVAILABLE'
      );
    }

    const prevQty = Number(prodRows[0].stock_quantity);
    const qtyBought = Number(item.quantity);
    if (prevQty < qtyBought) {
      throw new AppError(
        `Insufficient stock for "${item.product_name}". Available: ${prevQty}, requested: ${qtyBought}`,
        409,
        'INSUFFICIENT_STOCK'
      );
    }

    const newQty = prevQty - qtyBought;
    await conn.execute(
      'UPDATE products SET stock_quantity = ? WHERE product_id = ?',
      [newQty, item.product_id]
    );

    await conn.execute(
      `INSERT INTO inventory_logs
       (product_id, staff_id, order_id, change_type, quantity_changed, previous_quantity, new_quantity, reason)
       VALUES (?, NULL, ?, 'SALE', ?, ?, ?, ?)`,
      [
        item.product_id,
        order.order_id,
        -qtyBought,
        prevQty,
        newQty,
        `Order ${order.order_number} verified purchase`,
      ]
    );
  }

  const invoiceNumber = order.invoice_number || generateInvoiceNumber(order.order_id);
  const qrExpiryMinutes = await getQrExpiryMinutes(conn);
  const { qrPayload, qrTokenHash, expiresAt } = qrService.createQrTokenForOrder(
    order.order_id,
    qrExpiryMinutes
  );

  await conn.execute(
    `UPDATE orders
     SET invoice_number = ?,
         payment_status = 'PAID',
         order_status = 'PAID',
         qr_token_hash = ?,
         qr_token_payload = ?,
         qr_expires_at = ?
     WHERE order_id = ?`,
    [invoiceNumber, qrTokenHash, qrPayload, expiresAt, order.order_id]
  );

  await conn.execute(
    `UPDATE payments
     SET gateway_payment_id = ?,
         gateway_signature = ?,
         payment_status = 'CAPTURED',
         payment_method = ?,
         verified_at = NOW()
     WHERE order_id = ? AND gateway_order_id = ?`,
    [gatewayPaymentId, gatewaySignature || null, paymentMethod, order.order_id, gatewayOrderId]
  );

  // Clear customer's active cart after verified purchase
  await conn.execute(
    `DELETE ci FROM cart_items ci
     JOIN carts c ON c.cart_id = ci.cart_id
     WHERE c.user_id = ?`,
    [order.user_id]
  );

  return {
    order_id: order.order_id,
    order_number: order.order_number,
    invoice_number: invoiceNumber,
    payment_status: 'PAID',
    order_status: 'PAID',
    qr_token: qrPayload,
    qr_expires_at: expiresAt,
    already_processed: false,
  };
}

async function verifyPayment({
  orderId,
  userId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) {
  const paymentRows = await db.query(
    `SELECT p.*, o.user_id, o.grand_total
     FROM payments p
     JOIN orders o ON o.order_id = p.order_id
     WHERE p.gateway_order_id = ? AND o.order_id = ? AND o.user_id = ?
     LIMIT 1`,
    [razorpayOrderId, orderId, userId]
  );

  if (!paymentRows.length) {
    throw new AppError('Payment record not found for this order', 404, 'PAYMENT_NOT_FOUND');
  }

  const signatureValid = verifyRazorpaySignature(
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature
  );

  if (!signatureValid) {
    await db.query(
      "UPDATE payments SET payment_status = 'FAILED' WHERE gateway_order_id = ? AND payment_status = 'CREATED'",
      [razorpayOrderId]
    );
    throw new AppError('Invalid payment signature', 400, 'INVALID_PAYMENT_SIGNATURE');
  }

  let paymentMethod = 'razorpay';

  // Trusted server-side confirmation via Razorpay API when configured
  const razorpay = getRazorpayClient();
  if (razorpay && !isDevSimulationEnabled()) {
    let gatewayPayment;
    try {
      gatewayPayment = await razorpay.payments.fetch(razorpayPaymentId);
    } catch (err) {
      throw toRazorpayGatewayError(err, 'verify payment');
    }
    if (!gatewayPayment || gatewayPayment.order_id !== razorpayOrderId) {
      throw new AppError('Gateway payment does not match order', 400, 'PAYMENT_MISMATCH');
    }
    if (!['captured', 'authorized'].includes(gatewayPayment.status)) {
      throw new AppError(
        `Payment status is "${gatewayPayment.status}", expected captured or authorized`,
        400,
        'PAYMENT_NOT_CAPTURED'
      );
    }
    if (Number(gatewayPayment.amount) !== toPaise(paymentRows[0].grand_total)) {
      throw new AppError('Paid amount does not match order total', 400, 'AMOUNT_MISMATCH');
    }
    paymentMethod = gatewayPayment.method || 'razorpay';
  } else if (!isRazorpayConfigured() && !isDevSimulationEnabled()) {
    throw new AppError('Razorpay keys are not configured on server', 503, 'PAYMENT_GATEWAY_UNCONFIGURED');
  }

  return db.withTransaction((conn) =>
    finalizeOrderPaymentTx(conn, {
      orderId,
      gatewayOrderId: razorpayOrderId,
      gatewayPaymentId: razorpayPaymentId,
      gatewaySignature: razorpaySignature,
      paymentMethod,
    })
  );
}

async function handleWebhook(rawBody, signature) {
  if (!verifyWebhookSignature(rawBody, signature)) {
    throw new AppError('Invalid webhook signature', 400, 'INVALID_WEBHOOK_SIGNATURE');
  }

  const event = JSON.parse(rawBody.toString('utf8'));
  const eventType = event.event;
  const paymentEntity = event?.payload?.payment?.entity;

  if (!paymentEntity || !paymentEntity.order_id) {
    return { handled: false, event: eventType };
  }

  const rows = await db.query(
    'SELECT order_id FROM payments WHERE gateway_order_id = ? LIMIT 1',
    [paymentEntity.order_id]
  );

  if (!rows.length) {
    return { handled: false, reason: 'Order not found' };
  }

  const orderId = rows[0].order_id;

  if (eventType === 'payment.captured') {
    await db.withTransaction((conn) =>
      finalizeOrderPaymentTx(conn, {
        orderId,
        gatewayOrderId: paymentEntity.order_id,
        gatewayPaymentId: paymentEntity.id,
        gatewaySignature: signature,
        paymentMethod: paymentEntity.method || 'razorpay_webhook',
      })
    );
    return { handled: true, status: 'PAID' };
  }

  if (eventType === 'payment.failed') {
    await db.query(
      "UPDATE payments SET payment_status = 'FAILED' WHERE gateway_order_id = ? AND payment_status = 'CREATED'",
      [paymentEntity.order_id]
    );
    return { handled: true, status: 'FAILED' };
  }

  return { handled: false, event: eventType };
}

async function devSimulatePayment({ orderId, userId, razorpayOrderId }) {
  if (!isDevSimulationEnabled()) {
    throw new AppError(
      'Development payment simulation is disabled',
      403,
      'SIMULATION_DISABLED'
    );
  }

  const gatewayPaymentId = `pay_sim_${crypto.randomBytes(8).toString('hex')}`;
  const secret = getPaymentSigningSecret();

  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${razorpayOrderId}|${gatewayPaymentId}`)
    .digest('hex');

  return verifyPayment({
    orderId,
    userId,
    razorpayOrderId,
    razorpayPaymentId: gatewayPaymentId,
    razorpaySignature: signature,
  });
}

module.exports = {
  verifyRazorpaySignature,
  verifyWebhookSignature,
  toRazorpayGatewayError,
  createPaymentOrder,
  verifyPayment,
  devSimulatePayment,
  handleWebhook,
};
