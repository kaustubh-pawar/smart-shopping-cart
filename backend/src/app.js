const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const barcodeRoutes = require('./routes/barcodeRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const staffRoutes = require('./routes/staffRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const db = require('./config/database');

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const corsOrigin = process.env.CORS_ORIGIN || '*';
app.use(
  cors({
    origin: corsOrigin === '*' ? '*' : corsOrigin.split(',').map((o) => o.trim()),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Razorpay-Signature'],
  })
);

// Raw body parsing for Razorpay webhook signature verification
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));

// JSON body parsing for standard REST endpoints
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', async (req, res) => {
  let databaseOk = false;
  try {
    databaseOk = await db.testConnection();
  } catch (_) {
    databaseOk = false;
  }

  res.status(databaseOk ? 200 : 503).json({
    success: databaseOk,
    service: 'smart-shopping-cart-api',
    database: databaseOk ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/barcodes', barcodeRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/admin', adminRoutes);

// Resolve static dashboard folders (works both in monorepo root and Railway backend/ root)
function resolveDashboardDir(localName, railwayPublicName) {
  const localPath = path.resolve(__dirname, '../../', localName);
  if (fs.existsSync(localPath)) return localPath;
  const publicPath = path.resolve(__dirname, '../public', railwayPublicName);
  if (fs.existsSync(publicPath)) return publicPath;
  return null;
}

const salespersonDir = resolveDashboardDir('salesperson-dashboard', 'salesperson');
const adminDir = resolveDashboardDir('admin-dashboard', 'admin');

// Ensure trailing slash so relative CSS/JS links resolve cleanly under /salesperson/ and /admin/
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const pathOnly = req.originalUrl.split('?')[0];
  if (
    pathOnly === '/salesperson' ||
    pathOnly === '/Salesperson' ||
    pathOnly === '/salesperson-dashboard' ||
    pathOnly === '/Salesperson%20Dashboard'
  ) {
    return res.redirect(302, '/salesperson/');
  }
  if (
    pathOnly === '/admin' ||
    pathOnly === '/Admin' ||
    pathOnly === '/admin-dashboard' ||
    pathOnly === '/Admin%20Dashboard'
  ) {
    return res.redirect(302, '/admin/');
  }
  return next();
});

if (salespersonDir) {
  app.use('/salesperson', express.static(salespersonDir));
  app.use('/Salesperson', express.static(salespersonDir));
}
if (adminDir) {
  app.use('/admin', express.static(adminDir));
  app.use('/Admin', express.static(adminDir));
}

app.get('/', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Smart Shopping Cart — Portals</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; min-height: 100vh; margin: 0; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 560px; width: 100%; background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 32px; box-shadow: 0 20px 50px rgba(0,0,0,0.35); }
    h1 { margin: 0 0 8px; font-size: 1.6rem; }
    p { color: #94a3b8; margin: 0 0 24px; }
    .links { display: grid; gap: 12px; }
    a { display: flex; justify-content: space-between; align-items: center; padding: 14px 18px; border-radius: 10px; text-decoration: none; font-weight: 600; color: #fff; background: #2563eb; }
    a.admin { background: #4f46e5; }
    a.health { background: #0f172a; border: 1px solid #334155; color: #cbd5e1; }
    a:hover { opacity: 0.92; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Smart Shopping Cart</h1>
    <p>Unified API &amp; Web Dashboards</p>
    <div class="links">
      <a href="/salesperson/index.html">Salesperson Dashboard <span>&rarr;</span></a>
      <a href="/admin/index.html" class="admin">Admin Dashboard <span>&rarr;</span></a>
      <a href="/api/health" class="health">API &amp; MySQL Health Check <span>&rarr;</span></a>
    </div>
  </div>
</body>
</html>`);
});

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
