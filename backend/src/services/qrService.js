const crypto = require('node:crypto');
const { AppError } = require('../utils/errors');

function getQrSecret() {
  const secret = process.env.QR_SECRET;
  if (!secret) {
    throw new AppError('QR_SECRET is not configured on the server', 500, 'SERVER_CONFIG_ERROR');
  }
  return secret;
}

function hashToken(tokenPayload) {
  return crypto.createHash('sha256').update(String(tokenPayload)).digest('hex');
}

function signBody(body) {
  return crypto
    .createHmac('sha256', getQrSecret())
    .update(body)
    .digest('base64url');
}

/**
 * Generates an unpredictable, HMAC-SHA256 authenticated, time-limited QR payload
 * containing no sensitive payment secrets or customer PII.
 */
function createQrTokenForOrder(orderId, expiryMinutes = null) {
  const mins = Number(expiryMinutes || process.env.QR_EXPIRY_MINUTES || 30);
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + mins * 60;
  const nonce = crypto.randomBytes(16).toString('base64url');
  const body = `SSC1.${orderId}.${expSec}.${nonce}`;
  const sig = signBody(body);
  const payload = `${body}.${sig}`;

  return {
    qrPayload: payload,
    qrTokenHash: hashToken(payload),
    expiresAt: new Date(expSec * 1000),
  };
}

function verifyQrSignature(qrPayload) {
  if (typeof qrPayload !== 'string') return { valid: false };
  const trimmed = qrPayload.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 5 || parts[0] !== 'SSC1') {
    return { valid: false };
  }

  const [version, orderIdStr, expStr, nonce, providedSig] = parts;
  const orderId = Number(orderIdStr);
  const expSec = Number(expStr);
  if (!Number.isInteger(orderId) || orderId <= 0 || !Number.isInteger(expSec) || !nonce || !providedSig) {
    return { valid: false };
  }

  const body = `${version}.${orderIdStr}.${expStr}.${nonce}`;
  const expectedSig = signBody(body);

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (providedBuf.length !== expectedBuf.length) {
    return { valid: false };
  }

  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false };
  }

  return {
    valid: true,
    payload: trimmed,
    orderId,
    expSec,
    tokenHash: hashToken(trimmed),
  };
}

/**
 * Atomically verifies and marks a checkout QR as EXIT_VERIFIED inside a transaction.
 * Guarantees single-use even under concurrent exit terminal requests.
 */
async function verifyAndConsumeQrToken(conn, qrPayload, staffUserId) {
  const sigCheck = verifyQrSignature(qrPayload);

  if (!sigCheck.valid) {
    const fallbackHash = typeof qrPayload === 'string' && qrPayload.trim()
      ? hashToken(qrPayload.trim())
      : null;

    await conn.execute(
      `INSERT INTO exit_logs (order_id, verified_by, scanned_token_hash, verification_result, notes)
       VALUES (NULL, ?, ?, 'INVALID', 'Malformed or tampered QR signature')`,
      [staffUserId, fallbackHash]
    );

    return {
      result: 'INVALID',
      allowed: false,
      message: 'Invalid QR code. Signature verification failed.',
    };
  }

  const [orderRows] = await conn.execute(
    `SELECT o.order_id, o.order_number, o.invoice_number, o.user_id, o.subtotal, o.tax_amount,
            o.grand_total, o.payment_status, o.order_status, o.qr_token_hash,
            o.qr_expires_at, o.exit_verified_at, o.created_at,
            u.full_name AS customer_name, u.email AS customer_email
     FROM orders o
     JOIN users u ON u.user_id = o.user_id
     WHERE o.order_id = ?
     FOR UPDATE`,
    [sigCheck.orderId]
  );

  if (!orderRows.length) {
    await conn.execute(
      `INSERT INTO exit_logs (order_id, verified_by, scanned_token_hash, verification_result, notes)
       VALUES (NULL, ?, ?, 'INVALID', 'Order not found for QR token')`,
      [staffUserId, sigCheck.tokenHash]
    );
    return {
      result: 'INVALID',
      allowed: false,
      message: 'Order associated with this QR code was not found.',
    };
  }

  const order = orderRows[0];

  if (!order.qr_token_hash || order.qr_token_hash !== sigCheck.tokenHash) {
    await conn.execute(
      `INSERT INTO exit_logs (order_id, verified_by, scanned_token_hash, verification_result, notes)
       VALUES (?, ?, ?, 'INVALID', 'Token hash mismatch')`,
      [order.order_id, staffUserId, sigCheck.tokenHash]
    );
    return {
      result: 'INVALID',
      allowed: false,
      message: 'QR token does not match the active token for this order.',
    };
  }

  if (order.payment_status !== 'PAID') {
    await conn.execute(
      `INSERT INTO exit_logs (order_id, verified_by, scanned_token_hash, verification_result, notes)
       VALUES (?, ?, ?, 'UNPAID', 'Payment not verified')`,
      [order.order_id, staffUserId, sigCheck.tokenHash]
    );
    return {
      result: 'UNPAID',
      allowed: false,
      message: 'Order payment is not verified. Reject exit.',
      order: {
        order_id: order.order_id,
        order_number: order.order_number,
        payment_status: order.payment_status,
      },
    };
  }

  if (order.order_status === 'EXIT_VERIFIED' || order.exit_verified_at !== null) {
    await conn.execute(
      `INSERT INTO exit_logs (order_id, verified_by, scanned_token_hash, verification_result, notes)
       VALUES (?, ?, ?, 'ALREADY_USED', 'Duplicate exit scan rejected')`,
      [order.order_id, staffUserId, sigCheck.tokenHash]
    );
    return {
      result: 'ALREADY_USED',
      allowed: false,
      message: 'QR code has already been used for exit verification.',
      order: {
        order_id: order.order_id,
        order_number: order.order_number,
        exit_verified_at: order.exit_verified_at,
      },
    };
  }

  const expiresAtMs = order.qr_expires_at ? new Date(order.qr_expires_at).getTime() : sigCheck.expSec * 1000;
  if (Date.now() > expiresAtMs) {
    await conn.execute(
      `INSERT INTO exit_logs (order_id, verified_by, scanned_token_hash, verification_result, notes)
       VALUES (?, ?, ?, 'EXPIRED', 'QR token expired')`,
      [order.order_id, staffUserId, sigCheck.tokenHash]
    );
    return {
      result: 'EXPIRED',
      allowed: false,
      message: 'QR code has expired. Please ask the customer to contact store staff.',
      order: {
        order_id: order.order_id,
        order_number: order.order_number,
        qr_expires_at: order.qr_expires_at,
      },
    };
  }

  const [updateResult] = await conn.execute(
    `UPDATE orders
     SET order_status = 'EXIT_VERIFIED',
         exit_verified_at = NOW(),
         exit_verified_by = ?
     WHERE order_id = ?
       AND payment_status = 'PAID'
       AND order_status = 'PAID'
       AND exit_verified_at IS NULL`,
    [staffUserId, order.order_id]
  );

  if (updateResult.affectedRows !== 1) {
    await conn.execute(
      `INSERT INTO exit_logs (order_id, verified_by, scanned_token_hash, verification_result, notes)
       VALUES (?, ?, ?, 'ALREADY_USED', 'Concurrent exit attempt blocked')`,
      [order.order_id, staffUserId, sigCheck.tokenHash]
    );
    return {
      result: 'ALREADY_USED',
      allowed: false,
      message: 'QR code was already redeemed by another terminal.',
    };
  }

  await conn.execute(
    `INSERT INTO exit_logs (order_id, verified_by, scanned_token_hash, verification_result, notes)
     VALUES (?, ?, ?, 'VALID', 'Exit verified successfully')`,
    [order.order_id, staffUserId, sigCheck.tokenHash]
  );

  const [itemRows] = await conn.execute(
    `SELECT product_id, product_name, sku, barcode, quantity, unit_price, gst_percent, tax_amount, line_total
     FROM order_items
     WHERE order_id = ?
     ORDER BY order_item_id ASC`,
    [order.order_id]
  );

  return {
    result: 'VALID',
    allowed: true,
    message: 'Valid exit pass. Customer is cleared to leave.',
    order: {
      order_id: order.order_id,
      order_number: order.order_number,
      invoice_number: order.invoice_number,
      customer_name: order.customer_name,
      customer_email: order.customer_email,
      subtotal: Number(order.subtotal),
      tax_amount: Number(order.tax_amount),
      grand_total: Number(order.grand_total),
      payment_status: order.payment_status,
      order_status: 'EXIT_VERIFIED',
      exit_verified_at: new Date().toISOString(),
      items: itemRows,
    },
  };
}

module.exports = {
  hashToken,
  createQrTokenForOrder,
  verifyQrSignature,
  verifyAndConsumeQrToken,
};
