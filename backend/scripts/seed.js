require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');

function resolveTargetDatabase() {
  if (process.env.MYSQL_URL) {
    try {
      const parsed = new URL(process.env.MYSQL_URL);
      const dbFromUrl = parsed.pathname.replace(/^\//, '');
      if (dbFromUrl) return dbFromUrl;
    } catch (_) {
      // Fallback below
    }
  }
  return process.env.DB_NAME || process.env.MYSQLDATABASE || 'smart_shopping_cart';
}

async function openRootConnection(targetDb) {
  if (process.env.MYSQL_URL) {
    const parsed = new URL(process.env.MYSQL_URL);
    return mysql.createConnection({
      host: parsed.hostname,
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, '') || targetDb,
      multipleStatements: true,
      allowPublicKeyRetrieval: true,
    });
  }

  return mysql.createConnection({
    host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
    user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
    password: process.env.DB_PASSWORD ?? process.env.MYSQLPASSWORD ?? '',
    port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
    multipleStatements: true,
    allowPublicKeyRetrieval: true,
    // Connect without database when targeting local default so CREATE DATABASE works
    ...(targetDb !== 'smart_shopping_cart' ? { database: targetDb } : {}),
  });
}

function stripDbHeader(sql, allowCreateDb) {
  if (allowCreateDb) return sql;
  return sql
    .replace(/CREATE DATABASE IF NOT EXISTS[\s\S]*?;/gi, '')
    .replace(/USE\s+smart_shopping_cart\s*;/gi, '');
}

async function ensurePrimaryAdmin(conn, targetDb) {
  const adminEmail = (process.env.ADMIN_EMAIL || 'aachaltandulkar1118@gmail.com').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'aachal@123';
  const adminName = process.env.ADMIN_NAME || 'Aachal Tandulkar';
  const adminHash = await bcrypt.hash(adminPassword, 10);

  await conn.query(
    `INSERT INTO ${mysql.escapeId(targetDb)}.users
     (full_name, email, phone, password_hash, role, staff_code, status)
     VALUES (?, ?, NULL, ?, 'admin', 'ADM-002', 'active')
     ON DUPLICATE KEY UPDATE
       password_hash = VALUES(password_hash),
       role = 'admin',
       status = 'active'`,
    [adminName, adminEmail, adminHash]
  );
}

async function runSeed({ onlyIfEmpty = false } = {}) {
  const targetDb = resolveTargetDatabase();
  const allowCreateDb = targetDb === 'smart_shopping_cart';
  let schemaPath = path.resolve(__dirname, '../../database/schema.sql');
  let seedPath = path.resolve(__dirname, '../../database/sample-data.sql');

  // Fallback for Railway Root Directory = backend/
  if (!fs.existsSync(schemaPath) || !fs.existsSync(seedPath)) {
    schemaPath = path.resolve(__dirname, '../sql/schema.sql');
    seedPath = path.resolve(__dirname, '../sql/sample-data.sql');
  }

  if (!fs.existsSync(schemaPath) || !fs.existsSync(seedPath)) {
    console.warn('Schema or seed SQL files not found; skipping automatic DB initialization.');
    return;
  }

  const conn = await openRootConnection(targetDb);

  try {
    if (onlyIfEmpty) {
      const [tables] = await conn.query(
        'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?',
        [targetDb, 'users']
      );
      if (tables.length > 0) {
        await ensurePrimaryAdmin(conn, targetDb);
        return; // Already initialized
      }
      console.log(`Database "${targetDb}" is empty; applying initial schema and seed data...`);
    } else {
      console.log(`Applying database/schema.sql to "${targetDb}"...`);
    }

    const schemaSql = stripDbHeader(fs.readFileSync(schemaPath, 'utf8'), allowCreateDb);
    await conn.query(schemaSql);

    if (!allowCreateDb) {
      await conn.changeUser({ database: targetDb });
    }

    const seedSql = stripDbHeader(fs.readFileSync(seedPath, 'utf8'), allowCreateDb);
    await conn.query(seedSql);

    const hash = await bcrypt.hash('Password@123', 10);
    await conn.query(
      `UPDATE ${mysql.escapeId(targetDb)}.users
       SET password_hash = ?
       WHERE email IN ('admin@smartcart.local', 'staff@smartcart.local', 'exitdesk@smartcart.local', 'customer@smartcart.local', 'sneha@smartcart.local')`,
      [hash]
    );

    await ensurePrimaryAdmin(conn, targetDb);

    console.log('Database initialized and seeded successfully.');
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  runSeed({ onlyIfEmpty: false }).catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}

module.exports = { runSeed };
