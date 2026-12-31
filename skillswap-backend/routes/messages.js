const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

router.get('/conversations', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT
        u.id, u.name, u.email, u.avatar, u.location,
        m.message as last_message,
        m.created_at as last_message_at,
        (SELECT COUNT(*) FROM messages
         WHERE sender_id = u.id AND receiver_id = $1 AND read_at IS NULL) as unread_count
       FROM users u
       JOIN messages m ON m.id = (
         SELECT id FROM messages
         WHERE (sender_id = u.id AND receiver_id = $1) OR (sender_id = $1 AND receiver_id = u.id)
         ORDER BY created_at DESC, id DESC LIMIT 1
       )
       WHERE u.id != $1
       ORDER BY m.created_at DESC`,
      [req.user.id]
    );

    res.json(result.rows.map((r) => ({
      id: r.id,
      participant: {
        id: r.id,
        name: r.name,
        email: r.email,
        avatar: r.avatar,
        location: r.location,
        rating: 0,
        totalSessions: 0,
      },
      lastMessage: r.last_message,
      lastMessageAt: r.last_message_at,
      unreadCount: parseInt(r.unread_count) || 0,
    })));
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.patch('/:userId/read', auth, async (req, res) => {
  const through = req.body.through;
  if (!Number.isSafeInteger(through) || through < 1) return res.status(400).json({message: 'Missing message ID.'});
  try {
    const result = await db.query(
      'UPDATE messages SET read_at=CURRENT_TIMESTAMP WHERE sender_id=$1 AND receiver_id=$2 AND id<=$3 AND read_at IS NULL',
      [req.params.userId, req.user.id, through]
    );
    if (result.rowCount) req.app.get('io').to('user:' + req.user.id).emit('inbox:read');
    res.json({ updated: result.rowCount });
  } catch { res.status(500).json({message:'Read state could not be saved.'}); }
});

router.get('/:userId', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT * FROM messages
       WHERE (sender_id = $1 AND receiver_id = $2) OR (sender_id = $3 AND receiver_id = $4)
       ORDER BY created_at ASC, id ASC`,
      [req.user.id, req.params.userId, req.params.userId, req.user.id]
    );
    res.json(result.rows.map((r) => ({
      id: r.id,
      senderId: r.sender_id,
      receiverId: r.receiver_id,
      message: r.message,
      createdAt: r.created_at,
    })));
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/', auth, async (req, res) => {
  const { receiverId, message } = req.body;
  if (!Number.isSafeInteger(receiverId) || receiverId <= 0 || receiverId === req.user.id ||
      typeof message !== 'string' || !message.trim() || message.length > 4000)
    return res.status(400).json({ message: 'receiverId and message are required' });

  try {
    const result = await db.query(
      'INSERT INTO messages (sender_id, receiver_id, message) VALUES ($1, $2, $3) RETURNING *',
      [req.user.id, receiverId, message.trim()]
    );
    const r = result.rows[0];
    const sent = {
      id: r.id,
      senderId: r.sender_id,
      receiverId: r.receiver_id,
      message: r.message,
      createdAt: r.created_at,
    };
    // The POST is the only writer. Broadcast the saved ID to every tab for both users.
    req.app.get("io").to("user:" + sent.senderId).to("user:" + sent.receiverId).emit("message:receive", sent);
    res.status(201).json(sent);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
