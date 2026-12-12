require('dotenv').config();
const app = require('./src/app');
const db = require('./src/config/database');
const { runSeed } = require('./scripts/seed');

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  try {
    await db.testConnection();
    console.log('MySQL database connection established.');
    if (process.env.AUTO_SEED_DB !== 'false') {
      await runSeed({ onlyIfEmpty: true });
    }
  } catch (err) {
    console.warn('Warning: Could not connect to MySQL on startup:', err.message);
    console.warn('Server will start anyway; database-backed endpoints require MySQL running.');
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Shopping Cart API listening on port ${PORT}`);
  });
}

startServer();
