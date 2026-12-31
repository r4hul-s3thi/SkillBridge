const db = require('../db');

function groupSkills(rows) {
  const byOwner = new Map();
  for (const {user_id, type, skill_name} of rows) {
    const name = skill_name.trim().replace(/\s+/g, ' ');
    if (!name) continue;
    if (!byOwner.has(user_id)) byOwner.set(user_id, {offer:new Map(), want:new Map()});
    byOwner.get(user_id)[type].set(name.toLowerCase(), name);
  }
  return byOwner;
}

// Keep the display name from the person offering the skill. Repeated labels count once.
function compareSkills(mine, theirs) {
  const common = (a, b) => a && b ? [...a.offer].filter(([key]) => b.want.has(key)).map(([,label]) => label) : [];
  const offer = common(mine, theirs);
  const want = common(theirs, mine);
  const names = person => person ? [...person.offer.keys(), ...person.want.keys()] : [];
  const unique = new Set([...names(mine), ...names(theirs)]).size;
  const shared = offer.length + want.length;
  const compatibilityScore = shared ? Math.min(99, Math.round(50 + 50 * shared / unique)) : 0;
  return { matchedSkills: {offer, want}, compatibilityScore };
}

async function generateMatchesForUser(userId) {
  // Only create genuine suggestions. Keep earlier relationships, messages and sessions intact.
  const existing = await db.query('SELECT user1_id, user2_id FROM matches WHERE user1_id=$1 OR user2_id=$1', [userId]);
  const pairs = new Map(existing.rows.map(row => [row.user1_id === userId ? row.user2_id : row.user1_id, row]));
  const skills = await db.query('SELECT user_id, skill_name, type FROM skills');
  const grouped = groupSkills(skills.rows);
  const a = [], b = [], scores = [];
  for (const other of new Set([...grouped.keys(), ...pairs.keys()])) {
    if (other === userId) continue;
    const prior = pairs.get(other);
    const {compatibilityScore} = compareSkills(grouped.get(userId), grouped.get(other));
    if (!prior && !compatibilityScore) continue;
    a.push(prior?.user1_id ?? Math.min(userId, other));
    b.push(prior?.user2_id ?? Math.max(userId, other));
    scores.push(compatibilityScore);
  }
  if (a.length) await db.query(
    `INSERT INTO matches (user1_id, user2_id, compatibility_score)
     SELECT * FROM unnest($1::int[], $2::int[], $3::int[])
     ON CONFLICT (user1_id, user2_id) DO UPDATE SET compatibility_score=EXCLUDED.compatibility_score`,
    [a, b, scores]
  );
}

module.exports = generateMatchesForUser;
module.exports.groupSkills = groupSkills;
module.exports.compareSkills = compareSkills;
