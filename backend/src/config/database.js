const mysql = require('mysql2/promise');

let pool = null;

function parseMysqlUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 3306),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, '') || 'railway',
  };
}

function buildDbConfig() {
  const base = process.env.MYSQL_URL
    ? parseMysqlUrl(process.env.MYSQL_URL)
    : {
        host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
        user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
        password: process.env.DB_PASSWORD ?? process.env.MYSQLPASSWORD ?? '',
        database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'smart_shopping_cart',
        port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
      };

  return {
    ...base,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    decimalNumbers: true,
    allowPublicKeyRetrieval: true,
  };
}

function getPool() {
  if (!pool) {
    pool = mysql.createPool(buildDbConfig());
  }
  return pool;
}

/**
 * Allows injecting a custom/mock pool during automated testing.
 */
function setPool(customPool) {
  pool = customPool;
}

async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

async function getConnection() {
  return getPool().getConnection();
}

async function withTransaction(callback) {
  const conn = await getConnection();
  try {
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch (_) {
      // Ignore rollback errors if connection already dropped
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function testConnection() {
  const rows = await query('SELECT 1 AS ok');
  return rows[0]?.ok === 1;
}

module.exports = {
  getPool,
  setPool,
  query,
  getConnection,
  withTransaction,
  testConnection,
};
