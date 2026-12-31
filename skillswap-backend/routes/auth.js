const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const auth = require('../middleware/auth');

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function formatUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatar: row.avatar,
    bio: row.bio,
    location: row.location,
    rating: parseFloat(row.rating) || 0,
    totalSessions: row.total_sessions || 0,
  };
}

router.post('/register', async (req, res) => {
  const { name, email, password } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim() || name.length > 100 ||
      typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 150 ||
      typeof password !== 'string')
    return res.status(400).json({ message: 'Enter your name, a valid email address and a password' });

  try {
    if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72)
      return res.status(400).json({ message: 'Use at least 8 characters and at most 72 bytes for the password.' });
    const existing = await db.query('SELECT id FROM users WHERE lower(email) = lower($1)', [email.trim()]);
    if (existing.rows.length > 0)
      return res.status(409).json({ message: 'Email already registered' });

    const hashed = await bcrypt.hash(password, 10);
    const result = await db.query(
      'INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING *',
      [name.trim(), email.trim().toLowerCase(), hashed]
    );
    const user = formatUser(result.rows[0]);
    const token = signToken(user);
    res.status(201).json({ user, token });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Email already registered' });
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password)
    return res.status(400).json({ message: 'Email and password are required' });

  try {
    const result = await db.query('SELECT * FROM users WHERE lower(email) = lower($1) ORDER BY (email = $1) DESC, id LIMIT 1', [email.trim()]);
    if (result.rows.length === 0)
      return res.status(401).json({ message: 'Invalid email or password' });

    const user = result.rows[0];
    const valid = user.password && await bcrypt.compare(password, user.password);
    if (!valid)
      return res.status(401).json({ message: 'Invalid email or password' });

    const formatted = formatUser(user);
    const token = signToken(formatted);
    res.json({ user: formatted, token });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Social sign-in requires verified provider tokens. Only password login is enabled.
router.patch('/profile', auth, async (req, res) => {
  const { name, bio, location, avatar } = req.body;
  try {
    if (avatar != null && (typeof avatar !== 'string' || avatar.length > 50000)) {
      return res.status(400).json({ message: 'Choose a smaller profile photo.' });
    }
    const result = await db.query(
      `UPDATE users SET
        name = COALESCE($1, name),
        bio = COALESCE($2, bio),
        location = COALESCE($3, location),
        avatar = CASE WHEN $4::text IS NULL THEN avatar ELSE NULLIF($4::text, '') END
       WHERE id = $5 RETURNING *`,
      [name || null, bio || null, location || null, avatar ?? null, req.user.id]
    );
    res.json(formatUser(result.rows[0]));
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
