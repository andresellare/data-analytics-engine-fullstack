'use strict';

require('dotenv').config();

const app = require('./app');
const env = require('./config/env');
const pool = require('./db/connection');

async function start() {
  // Verify database connectivity before accepting requests
  try {
    const conn = await pool.getConnection();
    conn.release();
    console.log('[server] Database connection established.');
  } catch (err) {
    console.error('[server] Unable to connect to the database:', err.message);
    process.exit(1);
  }

  app.listen(env.port, () => {
    console.log(`[server] Running on http://localhost:${env.port}`);
  });
}

start();
