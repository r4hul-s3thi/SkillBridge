// Render's private Postgres endpoints use a self-signed certificate.
// Require encryption there and keep CA verification on external endpoints.
function databaseOptions(env) {
  const connectionString = env.DATABASE_URL;
  const config = { connectionString, connectionTimeoutMillis: 10000 };
  if (env.NODE_ENV !== 'production') return config;
  if (!connectionString) throw new Error('Set DATABASE_URL in the service environment.');
  let url;
  try { url = new URL(connectionString); }
  catch { throw new Error('DATABASE_URL must be a PostgreSQL URL.'); }
  const internal = env.RENDER === 'true' && /^dpg-[a-z0-9]+-[a-z0-9]+$/.test(url.hostname);
  // node-postgres replaces the ssl object when a URL contains sslmode.
  if (!url.searchParams.has('sslmode') && !url.searchParams.has('ssl')) {
    config.ssl = { rejectUnauthorized: !internal };
  }
  return config;
}
module.exports = { databaseOptions };
