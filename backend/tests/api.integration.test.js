const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const { PassThrough } = require('node:stream');
const bcrypt = require('bcrypt');

process.env.JWT_SECRET = 'integration_test_jwt_secret_key_123456';
process.env.QR_SECRET = 'integration_test_qr_secret_key_123456';
process.env.RAZORPAY_KEY_ID = 'rzp_test_integration';
process.env.RAZORPAY_KEY_SECRET = 'integration_razorpay_secret';
process.env.RAZORPAY_DEV_SIMULATION = 'true';

const db = require('../src/config/database');
const app = require('../src/app');
const qrService = require('../src/services/qrService');

/**
 * Dispatches an HTTP request directly into the Express app in-process
 * without binding a TCP port or opening socket connections.
 */
function dispatchApp(expressApp, urlPath, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = '127.0.0.1';

    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = urlPath;
    req.headers = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
    );

    const payloadBuf = body !== null && body !== undefined
      ? Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))
      : null;

    if (payloadBuf) {
      req.headers['content-length'] = String(payloadBuf.length);
    }

    const res = new http.ServerResponse(req);
    const chunks = [];
    res.assignSocket(socket);
    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };
    const origEnd = res.end.bind(res);
    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      const rawBuffer = Buffer.concat(chunks);
      // Remove HTTP response headers prefix if ServerResponse wrote directly to socket
      const str = rawBuffer.toString('utf8');
      const headerEndIdx = str.indexOf('\r\n\r\n');
      const bodyBuf = headerEndIdx !== -1
        ? rawBuffer.subarray(headerEndIdx + 4)
        : rawBuffer;

      resolve({
        status: res.statusCode,
        headers: {
          get: (name) => {
            const val = res.getHeader(name);
            return val === undefined ? null : String(val);
          },
        },
        json: async () => JSON.parse(bodyBuf.toString('utf8')),
        arrayBuffer: async () => bodyBuf.buffer.slice(bodyBuf.byteOffset, bodyBuf.byteOffset + bodyBuf.byteLength),
      });
      if (typeof cb === 'function') cb();
      return res;
    };

    expressApp(req, res, (err) => {
      if (err) reject(err);
    });

    process.nextTick(() => {
      if (payloadBuf) req.push(payloadBuf);
      req.push(null);
    });
  });
}

/**
 * Lightweight stateful in-memory mock DB matching SQL patterns used by the API,
 * allowing full end-to-end HTTP integration tests without an external MySQL daemon.
 */
function createMockPool() {
  const state = {
    users: [],
    categories: [{ category_id: 1, category_name: 'Beverages', status: 'active' }],
    products: [
      {
        product_id: 1,
        product_name: 'Fresh Press Orange Juice 1L',
        description: 'Cold pressed juice',
        sku: 'SSC-BEV-1001',
        barcode: 'SSC-BEV-1001',
        barcode_type: 'CODE128',
        category_id: 1,
        price: 120.0,
        gst_percent: 12.0,
        stock_quantity: 10,
        low_stock_threshold: 3,
        image_url: null,
        status: 'active',
        updated_at: new Date(),
      },
    ],
    carts: [],
    cart_items: [],
    orders: [],
    order_items: [],
    payments: [],
    inventory_logs: [],
    exit_logs: [],
    store_settings: [
      { setting_key: 'store_name', setting_value: 'SmartCart Superstore' },
      { setting_key: 'qr_expiry_minutes', setting_value: '30' },
    ],
    seq: { user: 10, product: 10, cart: 1, cart_item: 1, order: 1, order_item: 1, payment: 1, inv: 1, exit: 1 },
  };

  async function execute(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q === 'SELECT 1 AS ok') return [[{ ok: 1 }]];

    // Users
    if (q.startsWith('SELECT user_id FROM users WHERE email = ?')) {
      const found = state.users.filter((u) => u.email === params[0]);
      return [found];
    }
    if (q.startsWith('INSERT INTO users')) {
      const id = ++state.seq.user;
      const hasStaffCode = q.includes('staff_code');
      state.users.push({
        user_id: id,
        full_name: params[0],
        email: params[1],
        phone: params[2],
        password_hash: params[3],
        role: hasStaffCode ? params[4] : 'customer',
        staff_code: hasStaffCode ? params[5] : null,
        status: 'active',
      });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.includes('FROM users WHERE email = ? OR staff_code = ?')) {
      const found = state.users.filter((u) => u.email === params[0] || u.staff_code === params[1]);
      return [found];
    }
    if (q.startsWith('SELECT user_id, full_name, email, phone, role, staff_code, status FROM users WHERE user_id = ?')) {
      return [state.users.filter((u) => u.user_id === params[0])];
    }

    // Products
    if (q.includes('FROM products p JOIN categories c') && q.includes('WHERE p.barcode = ?')) {
      const found = state.products
        .filter((p) => p.barcode === params[0] && p.status === 'active')
        .map((p) => ({ ...p, category_name: 'Beverages' }));
      return [found];
    }
    if (q.startsWith('SELECT * FROM products WHERE barcode = ?')) {
      return [state.products.filter((p) => p.barcode === params[0])];
    }
    if (q.startsWith('SELECT * FROM products WHERE product_id = ?')) {
      return [state.products.filter((p) => p.product_id === params[0])];
    }
    if (q.startsWith('SELECT product_id, product_name, stock_quantity, status FROM products WHERE product_id = ?')) {
      return [state.products.filter((p) => p.product_id === params[0])];
    }
    if (q.startsWith('SELECT product_id, product_name, stock_quantity FROM products WHERE product_id = ?')) {
      return [state.products.filter((p) => p.product_id === params[0])];
    }
    if (q.startsWith('UPDATE products SET stock_quantity = ? WHERE product_id = ?')) {
      const p = state.products.find((x) => x.product_id === params[1]);
      if (p) p.stock_quantity = params[0];
      return [{ affectedRows: p ? 1 : 0 }];
    }

    // Cart
    if (q.startsWith('SELECT cart_id FROM carts WHERE user_id = ?')) {
      return [state.carts.filter((c) => c.user_id === params[0])];
    }
    if (q.startsWith('INSERT INTO carts (user_id)')) {
      const id = ++state.seq.cart;
      state.carts.push({ cart_id: id, user_id: params[0] });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.startsWith('SELECT cart_item_id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ?')) {
      return [state.cart_items.filter((ci) => ci.cart_id === params[0] && ci.product_id === params[1])];
    }
    if (q.startsWith('INSERT INTO cart_items')) {
      const id = ++state.seq.cart_item;
      state.cart_items.push({
        cart_item_id: id,
        cart_id: params[0],
        product_id: params[1],
        quantity: params[2],
      });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE cart_items SET quantity = ? WHERE cart_item_id = ?')) {
      const ci = state.cart_items.find((x) => x.cart_item_id === params[1]);
      if (ci) ci.quantity = params[0];
      return [{ affectedRows: ci ? 1 : 0 }];
    }
    if (q.includes('FROM cart_items ci JOIN products p')) {
      const rows = state.cart_items
        .filter((ci) => ci.cart_id === params[0])
        .map((ci) => {
          const p = state.products.find((pr) => pr.product_id === ci.product_id);
          return { ...ci, ...p, category_name: 'Beverages' };
        });
      return [rows];
    }
    if (q.startsWith('DELETE ci FROM cart_items ci JOIN carts c')) {
      const cartIds = state.carts.filter((c) => c.user_id === params[0]).map((c) => c.cart_id);
      state.cart_items = state.cart_items.filter((ci) => !cartIds.includes(ci.cart_id));
      return [{ affectedRows: 1 }];
    }

    // Orders & Order Items
    if (q.startsWith('INSERT INTO orders')) {
      const id = ++state.seq.order;
      state.orders.push({
        order_id: id,
        order_number: params[0],
        invoice_number: null,
        user_id: params[1],
        subtotal: Number(params[2]),
        tax_amount: Number(params[3]),
        grand_total: Number(params[4]),
        payment_status: 'PENDING',
        order_status: 'CREATED',
        qr_token_hash: null,
        qr_token_payload: null,
        qr_expires_at: null,
        exit_verified_at: null,
        exit_verified_by: null,
        created_at: new Date(),
      });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO order_items')) {
      const id = ++state.seq.order_item;
      state.order_items.push({
        order_item_id: id,
        order_id: params[0],
        product_id: params[1],
        product_name: params[2],
        sku: params[3],
        barcode: params[4],
        quantity: params[5],
        unit_price: Number(params[6]),
        gst_percent: Number(params[7]),
        tax_amount: Number(params[8]),
        line_total: Number(params[9]),
      });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM orders WHERE order_id = ? AND user_id = ?')) {
      return [state.orders.filter((o) => o.order_id === params[0] && o.user_id === params[1])];
    }
    if (q.startsWith('SELECT * FROM orders WHERE order_id = ?')) {
      return [state.orders.filter((o) => o.order_id === params[0])];
    }
    if (q.includes('FROM orders o JOIN users u ON u.user_id = o.user_id WHERE o.order_id = ?')) {
      const found = state.orders
        .filter((o) => o.order_id === params[0])
        .map((o) => {
          const u = state.users.find((usr) => usr.user_id === o.user_id) || {};
          return {
            ...o,
            customer_name: u.full_name,
            customer_email: u.email,
            customer_phone: u.phone,
          };
        });
      return [found];
    }
    if (q.startsWith('SELECT * FROM order_items WHERE order_id = ?') || q.includes('FROM order_items WHERE order_id = ?')) {
      return [state.order_items.filter((oi) => oi.order_id === params[0])];
    }
    if (q.startsWith('UPDATE orders SET invoice_number = ?')) {
      const o = state.orders.find((ord) => ord.order_id === params[4]);
      if (o) {
        o.invoice_number = params[0];
        o.payment_status = 'PAID';
        o.order_status = 'PAID';
        o.qr_token_hash = params[1];
        o.qr_token_payload = params[2];
        o.qr_expires_at = params[3];
      }
      return [{ affectedRows: o ? 1 : 0 }];
    }
    if (q.startsWith("UPDATE orders SET order_status = 'EXIT_VERIFIED'")) {
      const o = state.orders.find(
        (ord) =>
          ord.order_id === params[1] &&
          ord.payment_status === 'PAID' &&
          ord.order_status === 'PAID' &&
          ord.exit_verified_at === null
      );
      if (!o) return [{ affectedRows: 0 }];
      o.order_status = 'EXIT_VERIFIED';
      o.exit_verified_at = new Date();
      o.exit_verified_by = params[0];
      return [{ affectedRows: 1 }];
    }

    // Payments
    if (q.startsWith('INSERT INTO payments')) {
      const id = ++state.seq.payment;
      state.payments.push({
        payment_id: id,
        order_id: params[0],
        gateway_order_id: params[1],
        gateway_payment_id: null,
        gateway_signature: null,
        payment_amount: params[2],
        currency: 'INR',
        payment_status: 'CREATED',
        payment_method: null,
        verified_at: null,
        created_at: new Date(),
      });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.includes('FROM payments p JOIN orders o ON o.order_id = p.order_id')) {
      const found = state.payments
        .filter((p) => p.gateway_order_id === params[0] && p.order_id === params[1])
        .map((p) => {
          const o = state.orders.find((ord) => ord.order_id === p.order_id);
          return o && o.user_id === params[2] ? { ...p, user_id: o.user_id, grand_total: o.grand_total } : null;
        })
        .filter(Boolean);
      return [found];
    }
    if (q.startsWith("UPDATE payments SET payment_status = 'FAILED'")) {
      const p = state.payments.find((x) => x.gateway_order_id === params[0]);
      if (p) p.payment_status = 'FAILED';
      return [{ affectedRows: p ? 1 : 0 }];
    }
    if (q.startsWith('UPDATE payments SET gateway_payment_id = ?')) {
      const p = state.payments.find((x) => x.order_id === params[3] && x.gateway_order_id === params[4]);
      if (p) {
        p.gateway_payment_id = params[0];
        p.gateway_signature = params[1];
        p.payment_status = 'CAPTURED';
        p.payment_method = params[2];
        p.verified_at = new Date();
      }
      return [{ affectedRows: p ? 1 : 0 }];
    }
    if (q.startsWith('SELECT * FROM payments WHERE order_id = ?')) {
      return [state.payments.filter((p) => p.order_id === params[0] && p.payment_status === 'CAPTURED')];
    }

    // Settings & Logs
    if (q.includes('FROM store_settings')) {
      if (q.includes('WHERE setting_key')) {
        return [state.store_settings.filter((s) => s.setting_key === params[0])];
      }
      return [state.store_settings];
    }
    if (q.startsWith('INSERT INTO inventory_logs')) {
      state.inventory_logs.push({ log_id: ++state.seq.inv, params });
      return [{ insertId: state.seq.inv, affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO exit_logs')) {
      state.exit_logs.push({ exit_log_id: ++state.seq.exit, params });
      return [{ insertId: state.seq.exit, affectedRows: 1 }];
    }

    throw new Error(`Unhandled mock SQL: ${q}`);
  }

  return {
    state,
    execute,
    async getConnection() {
      return {
        execute,
        async beginTransaction() {},
        async commit() {},
        async rollback() {},
        release() {},
      };
    },
  };
}

test('End-to-end customer checkout, Razorpay HMAC verification, PDF invoice, and atomic QR exit', async () => {
  const mockPool = createMockPool();
  // Seed a staff user for exit verification
  const staffHash = await bcrypt.hash('Password@123', 10);
  mockPool.state.users.push({
    user_id: 2,
    full_name: 'Priya Staff',
    email: 'staff@smartcart.local',
    phone: '9800000002',
    password_hash: staffHash,
    role: 'staff',
    staff_code: 'STF-001',
    status: 'active',
  });

  db.setPool(mockPool);

  // 1. Register customer
  const regRes = await dispatchApp(app, '/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: {
      full_name: 'Aarav Customer',
      email: 'aarav@example.com',
      password: 'Password@123',
    },
  });
  assert.equal(regRes.status, 201);
  const regJson = await regRes.json();
  const customerToken = regJson.data.token;
  assert.equal(regJson.data.user.role, 'customer');

  // 2. Customer blocked from staff endpoint (RBAC check)
  const forbiddenRes = await dispatchApp(app, '/api/staff/verify-qr', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${customerToken}`,
    },
    body: { qr_token: 'abc' },
  });
  assert.equal(forbiddenRes.status, 403);

  // 3. Barcode lookup
  const lookupRes = await dispatchApp(app, '/api/products/barcode/SSC-BEV-1001');
  assert.equal(lookupRes.status, 200);
  const lookupJson = await lookupRes.json();
  assert.equal(lookupJson.data.product.product_name, 'Fresh Press Orange Juice 1L');

  // 4. Add to cart (2 units @ 120 + 12% GST = 268.80)
  const addRes = await dispatchApp(app, '/api/cart/items', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${customerToken}`,
    },
    body: { barcode: 'SSC-BEV-1001', quantity: 2 },
  });
  assert.equal(addRes.status, 201);
  const addJson = await addRes.json();
  assert.equal(addJson.data.cart.grand_total, 268.8);

  // 5. Create order
  const orderRes = await dispatchApp(app, '/api/orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(orderRes.status, 201);
  const orderJson = await orderRes.json();
  const orderId = orderJson.data.order.order_id;

  // 6. Verify QR is NOT available before payment
  const qrBeforePay = await dispatchApp(app, `/api/orders/${orderId}/qr`, {
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(qrBeforePay.status, 400);

  // 7. Create payment order
  const payCreateRes = await dispatchApp(app, '/api/payments/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${customerToken}`,
    },
    body: { order_id: orderId },
  });
  assert.equal(payCreateRes.status, 201);
  const payCreateJson = await payCreateRes.json();
  assert.equal(payCreateJson.data.amount, 26880);
  const gatewayOrderId = payCreateJson.data.gateway_order_id;

  // 8. Reject invalid payment signature
  const badVerifyRes = await dispatchApp(app, '/api/payments/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${customerToken}`,
    },
    body: {
      order_id: orderId,
      razorpay_order_id: gatewayOrderId,
      razorpay_payment_id: 'pay_test_001',
      razorpay_signature: 'invalid_sig',
    },
  });
  assert.equal(badVerifyRes.status, 400);

  // 9. Verify valid payment signature -> deducts stock once & generates QR
  const gatewayPaymentId = 'pay_test_001';
  const validSig = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${gatewayOrderId}|${gatewayPaymentId}`)
    .digest('hex');

  const verifyRes = await dispatchApp(app, '/api/payments/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${customerToken}`,
    },
    body: {
      order_id: orderId,
      razorpay_order_id: gatewayOrderId,
      razorpay_payment_id: gatewayPaymentId,
      razorpay_signature: validSig,
    },
  });
  assert.equal(verifyRes.status, 200);
  const verifyJson = await verifyRes.json();
  const qrToken = verifyJson.data.qr_token;
  assert.ok(qrToken);
  assert.equal(mockPool.state.products[0].stock_quantity, 8); // 10 - 2

  // 10. Download PDF invoice
  const invRes = await dispatchApp(app, `/api/orders/${orderId}/invoice`, {
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(invRes.status, 200);
  assert.equal(invRes.headers.get('content-type'), 'application/pdf');
  const pdfBuf = Buffer.from(await invRes.arrayBuffer());
  assert.equal(pdfBuf.slice(0, 4).toString('utf8'), '%PDF');

  // 11. Staff login using staff_code
  const staffLoginRes = await dispatchApp(app, '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: { identifier: 'STF-001', password: 'Password@123' },
  });
  assert.equal(staffLoginRes.status, 200);
  const staffToken = (await staffLoginRes.json()).data.token;

  // 12. First exit QR scan -> VALID
  const exit1Res = await dispatchApp(app, '/api/staff/verify-qr', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffToken}`,
    },
    body: { qr_token: qrToken },
  });
  const exit1Json = await exit1Res.json();
  assert.equal(exit1Json.data.result, 'VALID');
  assert.equal(exit1Json.data.allowed, true);

  // 13. Second exit QR scan -> ALREADY_USED
  const exit2Res = await dispatchApp(app, '/api/staff/verify-qr', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffToken}`,
    },
    body: { qr_token: qrToken },
  });
  const exit2Json = await exit2Res.json();
  assert.equal(exit2Json.data.result, 'ALREADY_USED');
  assert.equal(exit2Json.data.allowed, false);

  // 14. Tampered QR -> INVALID
  const exit3Res = await dispatchApp(app, '/api/staff/verify-qr', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffToken}`,
    },
    body: { qr_token: 'SSC1.999.9999999999.bad.sig' },
  });
  const exit3Json = await exit3Res.json();
  assert.equal(exit3Json.data.result, 'INVALID');

  // 15. Expired QR -> EXPIRED
  const expiredQr = qrService.createQrTokenForOrder(orderId, -5);
  mockPool.state.orders[0].order_status = 'PAID';
  mockPool.state.orders[0].exit_verified_at = null;
  mockPool.state.orders[0].qr_token_hash = expiredQr.qrTokenHash;
  mockPool.state.orders[0].qr_expires_at = expiredQr.expiresAt;

  const exit4Res = await dispatchApp(app, '/api/staff/verify-qr', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffToken}`,
    },
    body: { qr_token: expiredQr.qrPayload },
  });
  const exit4Json = await exit4Res.json();
  assert.equal(exit4Json.data.result, 'EXPIRED');

  // 16. Unified portal & dashboard static routes
  const homeRes = await dispatchApp(app, '/');
  assert.equal(homeRes.status, 200);
  const staffRedirectRes = await dispatchApp(app, '/salesperson');
  assert.equal(staffRedirectRes.status, 302);
  const staffIndexRes = await dispatchApp(app, '/salesperson/');
  assert.equal(staffIndexRes.status, 200);
  const staffLoginPageRes = await dispatchApp(app, '/salesperson/login.html');
  assert.equal(staffLoginPageRes.status, 200);
  const adminIndexRes = await dispatchApp(app, '/admin/');
  assert.equal(adminIndexRes.status, 200);
  const adminLoginPageRes = await dispatchApp(app, '/admin/login.html');
  assert.equal(adminLoginPageRes.status, 200);
});
