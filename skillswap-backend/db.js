const { Pool } = require('pg');
const { databaseOptions } = require('./database-options');
require('dotenv').config();

module.exports = process.env.SKILLBRIDGE_LOCAL_DEMO === '1'
  ? require('../local-demo/database.cjs')
  : new Pool(databaseOptions(process.env));
