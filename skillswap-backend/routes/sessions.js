const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// Both participants refresh from their own authenticated view. No topic travels over the socket.
function changed(req, session) {
  req.app.get('io').to('user:' + session.requester_id).to('user:' + session.participant_id)
    .emit('sessions:changed', { id: session.id });
}

router.get('/', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT s.*, s.date AT TIME ZONE 'UTC' AS begins_at,
        u.id as pu_id, u.name as pu_name, u.email as pu_email,
        u.avatar as pu_avatar, u.rating as pu_rating, u.total_sessions as pu_total_sessions
       FROM sessions s
       JOIN users u ON u.id = CASE WHEN s.requester_id = $1 THEN s.participant_id ELSE s.requester_id END
       WHERE s.requester_id = $2 OR s.participant_id = $3
       ORDER BY s.date DESC`,
      [req.user.id, req.user.id, req.user.id]
    );

    res.json(result.rows.map((r) => ({
      id: r.id,
      matchId: r.match_id,
      requesterId: r.requester_id,
      date: r.begins_at,
      status: r.status,
      topic: r.topic,
      duration: r.duration,
      participant: {
        id: r.pu_id,
        name: r.pu_name,
        email: r.pu_email,
        avatar: r.pu_avatar,
        rating: parseFloat(r.pu_rating) || 0,
        totalSessions: r.pu_total_sessions || 0,
      },
    })));
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.post('/', auth, async (req, res) => {
  const { matchId, date, topic, duration } = req.body;
  if (typeof date !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/i.test(date) ||
      !Number.isFinite(Date.parse(date)) || Date.parse(date) <= Date.now())
    return res.status(400).json({ message: 'Select a start time in the future.' });
  if (!Number.isInteger(matchId) ||
      typeof topic !== 'string' || !topic.trim() || topic.length > 150 ||
      ![30,45,60,90,120].includes(duration ?? 60))
    return res.status(400).json({ message: 'matchId, date and topic are required' });

  try {
    const matchResult = await db.query("SELECT * FROM matches WHERE id = $1 AND status = 'active' AND $2 IN (user1_id, user2_id)", [matchId, req.user.id]);
    if (matchResult.rows.length === 0)
      return res.status(404).json({ message: 'Match not found' });

    const match = matchResult.rows[0];
    const participantId = match.user1_id === req.user.id ? match.user2_id : match.user1_id;

    const result = await db.query(
      `INSERT INTO sessions (match_id, requester_id, participant_id, topic, date, duration)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *, date AT TIME ZONE 'UTC' AS begins_at`,
      [matchId, req.user.id, participantId, topic.trim(), new Date(date).toISOString(), duration || 60]
    );

    const s = result.rows[0];
    const userResult = await db.query('SELECT * FROM users WHERE id = $1', [participantId]);
    const u = userResult.rows[0];
    changed(req, s);
    res.status(201).json({
      id: s.id,
      matchId: s.match_id,
      requesterId: s.requester_id,
      date: s.begins_at,
      status: s.status,
      topic: s.topic,
      duration: s.duration,
      participant: { id: u.id, name: u.name, email: u.email, avatar: u.avatar },
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

router.patch('/:id', auth, async (req, res) => {
  const { status } = req.body;
  const validStatuses = ['accepted', 'rejected', 'completed'];
  if (!validStatuses.includes(status))
    return res.status(400).json({ message: 'Invalid status' });

  try {
    // Change the status and award completion credit in a single statement.
    const result = await db.query(
      `WITH changed AS (
        UPDATE sessions SET status = $1
        WHERE id = $2 AND $3 IN (requester_id, participant_id)
          AND ((status = 'pending' AND participant_id = $3 AND $1 IN ('accepted','rejected'))
            OR (status = 'accepted' AND $1 = 'completed'))
        RETURNING id, requester_id, participant_id, status
      ), counted AS (
        UPDATE users u SET total_sessions = u.total_sessions + 1
        FROM changed c WHERE c.status = 'completed' AND u.id IN (c.requester_id, c.participant_id)
      ) SELECT * FROM changed`,
      [status, req.params.id, req.user.id]
    );
    if (!result.rowCount) return res.status(409).json({ message: 'This action is unavailable. Refresh the session and check its status.' });
    changed(req, result.rows[0]);
    res.json({ message: 'Session updated' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
