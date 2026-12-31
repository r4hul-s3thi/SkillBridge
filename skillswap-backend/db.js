const { Pool } = require('pg');
require('dotenv').config();

const pool = process.env.SKILLBRIDGE_LOCAL_DEMO === '1'
  ? require('../local-demo/database.cjs')
  : new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : false,
    });

module.exports = pool;
