const { test } = require('node:test');
const assert = require('node:assert/strict');
const { databaseOptions } = require('../skillswap-backend/database-options');
const env = { NODE_ENV: 'production', RENDER: 'true', DATABASE_URL: 'postgresql://dpg-example123-a:5432/demo' };

test('use encrypted private Render connections only for the internal hostname on Render', () => {
  assert.deepEqual(databaseOptions(env).ssl, { rejectUnauthorized:false });
  assert.deepEqual(databaseOptions({ ...env, RENDER:undefined }).ssl, { rejectUnauthorized:true });
  assert.deepEqual(databaseOptions({ ...env, DATABASE_URL:'postgresql://dpg-example123-a.region.example.com/demo' }).ssl, { rejectUnauthorized:true });
  assert.equal(databaseOptions({ ...env, NODE_ENV:'test' }).ssl, undefined);
});
test('honour explicit driver TLS configuration and report incomplete deploy settings safely', () => {
  const connection = env.DATABASE_URL + '?sslmode=verify-full';
  assert.equal(databaseOptions({ ...env, DATABASE_URL:connection }).connectionString, connection);
  assert.equal(databaseOptions({ ...env, DATABASE_URL:connection }).ssl, undefined);
  assert.throws(() => databaseOptions({NODE_ENV:'production'}), /Set DATABASE_URL/);
  assert.throws(() => databaseOptions({...env,DATABASE_URL:'invalid'}), /must be a PostgreSQL URL/);
});
