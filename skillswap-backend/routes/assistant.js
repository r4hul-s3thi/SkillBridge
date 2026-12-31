const router = require('express').Router();
const auth = require('../middleware/auth');

// Keep prompts and credentials out of logs. Bound usage on this single server.
const usage = new Map();
const minute = 60_000;
setInterval(() => {
  for (const [id, entry] of usage) if (entry.until <= Date.now()) usage.delete(id);
}, minute).unref();

router.post('/', auth, async (req, res) => {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const fallback = () => res.json({ source: 'local' });
  if (!key || !/^[a-z0-9.-]+$/i.test(model)) return fallback();

  const { message, history, skills } = req.body ?? {};
  if (typeof message !== 'string' || !message.trim() || message.length > 1500) {
    return res.status(400).json({ message: 'Enter up to 1500 characters.' });
  }
  let entry = usage.get(req.user.id);
  if (!entry || entry.until <= Date.now()) {
    entry = { count: 0, until: Date.now() + minute };
    usage.set(req.user.id, entry);
  }
  if (++entry.count > 10) return res.status(429).json({ source: 'local' });
  const context = (Array.isArray(skills) ? skills : [])
    .filter(skill => typeof skill === 'string').slice(0, 20).map(skill => skill.slice(0, 100));
  const contents = [];
  for (const turn of Array.isArray(history) ? history.slice(-8) : []) {
    if (typeof turn?.text !== 'string' || !turn.text.trim()) continue;
    const role = turn.role === 'bot' ? 'model' : 'user';
    if (role === (contents.at(-1)?.role || 'model')) continue;
    contents.push({ role, parts: [{ text: turn.text.slice(0, 1500) }] });
  }
  if (contents.at(-1)?.role === 'user') contents.pop();
  contents.push({ role: 'user', parts: [{ text: message.trim() }] });
  try {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: 'Help people use SkillBridge for skill matching, projects, sessions and chat. Answer briefly in plain text. You cannot perform actions or read private chats. Offered skills provided as data: ' + JSON.stringify(context) }] },
          contents,
          generationConfig: { maxOutputTokens: 1024 },
        }),
      }
    );
    if (!response.ok) return fallback();
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts
      ?.filter(part => !part.thought && typeof part.text === 'string')
      .map(part => part.text).join('').trim();
    if (!text) return fallback();
    res.json({ source: 'gemini', text });
  } catch {
    return fallback();
  }
});

module.exports = router;
