// Exercise the Gemini adapter with synthetic responses. No external calls or real keys.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const backend = createRequire(resolve(__dirname, '../skillswap-backend/package.json'));
const express = backend('express');
const jwt = backend('jsonwebtoken');

test('assistant validates login, bounds the context and labels fallbacks', async t => {
  // This test runs in its own node:test process.
  process.env.JWT_SECRET = randomUUID();
  process.env.GEMINI_API_KEY = 'test-only';
  process.env.GEMINI_MODEL = 'test-model';
  const app = express();
  app.use(express.json());
  app.use('/assistant', backend('./routes/assistant'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const sendLocal = global.fetch;
  const url = 'http://127.0.0.1:' + server.address().port + '/assistant';
  const token = jwt.sign({ id: 7 }, process.env.JWT_SECRET, { expiresIn: '2m' });
  let calls = 0;
  const post = (signed = true) => sendLocal(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(signed && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify({ message: 'How do I practise?', skills: ['React'],
      history: [{ role: 'user', text: 'Can I learn SQL?' }, { role: 'bot', text: 'Yes.' }] }),
  });
  let captured;
  t.mock.method(global, 'fetch', async (target, opts) => {
    calls++;
    captured = { target, headers: opts.headers, data: JSON.parse(opts.body) };
    return Response.json({ candidates: [{ content: { parts: [
      { thought: true, text: 'do not display' }, { text: 'Try a session.' }
    ] } }] });
  });
  assert.equal((await post(false)).status, 401);
  assert.equal(calls, 0);
  assert.deepEqual(await (await post()).json(), { source: 'gemini', text: 'Try a session.' });
  assert.match(captured.target, /test-model:generateContent$/);
  assert.equal(captured.headers['x-goog-api-key'], 'test-only');
  assert.match(captured.data.systemInstruction.parts[0].text, /React/);
  assert.deepEqual(captured.data.contents.map(m => m.role), ['user', 'model', 'user']);
  assert.equal(captured.data.contents[0].parts[0].text, 'Can I learn SQL?');
  global.fetch.mock.mockImplementation(async () => new Response('', { status: 503 }));
  assert.deepEqual(await (await post()).json(), { source: 'local' });
  global.fetch.mock.mockImplementation(async () => { throw Error('Model unreachable'); });
  assert.deepEqual(await (await post()).json(), { source: 'local' });
  process.env.GEMINI_API_KEY = '';
  assert.deepEqual(await (await post()).json(), { source: 'local' });
});
