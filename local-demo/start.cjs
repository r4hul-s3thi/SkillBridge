const path = require('node:path');
const { existsSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '..');
function npm(directory, ...args) {
  const cwd = path.join(root, directory);
  const opts = { cwd, stdio: 'inherit', env: { ...process.env, VITE_API_URL: '/api' } };
  if (process.platform === 'win32') execFileSync('cmd.exe', ['/d','/c','npm.cmd',...args], opts);
  else execFileSync('npm',args,opts);
}
function ensure(directory, dependency) {
  if (!existsSync(path.join(root,directory,'node_modules',dependency))) {
    npm(directory,'ci','--include=dev','--no-audit','--no-fund');
  }
}
ensure('skillswap-backend', 'express');
ensure('local-demo', '@electric-sql/pglite');
if (!existsSync(path.join(root,'skillswap','dist','index.html')) || process.argv.includes('--build')) {
  ensure('skillswap','vite');
  npm('skillswap','run','build');
}
// This process is isolated from the regular backend configuration.
Object.assign(process.env, {
  SKILLBRIDGE_LOCAL_DEMO: '1', NODE_ENV: 'development', JWT_SECRET: randomUUID(),
  PORT: '8080', FRONTEND_URL: 'http://127.0.0.1:8080', GEMINI_API_KEY: '', DATABASE_URL: ''
});
console.log('Local demo only. All demo records reset on exit. Use fictional data.');
require('../skillswap-backend/index.js');
