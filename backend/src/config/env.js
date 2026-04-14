'use strict';

require('dotenv').config();

const env = {
  port: process.env.PORT || 3000,

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    name: process.env.DB_NAME || 'data_analytics_engine',
  },

  python: {
    bin: process.env.PYTHON_BIN || 'python3',
  },
};

module.exports = env;
