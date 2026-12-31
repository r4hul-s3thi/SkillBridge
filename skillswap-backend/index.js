require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const http = require('http');
const { Server } = require('socket.io');
const db = require('./db');

const app = express();
const server = http.createServer(app);

const allowedOrigins = [
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
  process.env.FRONTEND_URL?.trim().replace(/\/$/, ''),
].filter(Boolean);

const io = new Server(server, {
  cors: { origin: allowedOrigins, credentials: true },
});

const jwt = require('jsonwebtoken');
const onlineUsers = new Map();
app.set('io', io);

io.use((socket, next) => {
  try {
    const session = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!Number.isSafeInteger(session.id) || !session.exp) throw new Error();
    socket.data.userId = session.id;
    socket.data.expires = session.exp * 1000;
    next();
  } catch {
    next(new Error('Sign in again to use live chat.'));
  }
});

io.on('connection', (socket) => {
  const uid = socket.data.userId;
  socket.join('user:' + uid);
  onlineUsers.set(uid, (onlineUsers.get(uid) || 0) + 1);
  io.emit('presence:update', [...onlineUsers.keys()]);
  let expiry;
  function checkExpiry() {
    const left = socket.data.expires - Date.now();
    if (left <= 0) return socket.disconnect(true);
    expiry = setTimeout(checkExpiry, Math.min(left, 2_147_483_647));
  }

  for (const event of ['typing:start', 'typing:stop']) {
    socket.on(event, (data) => {
      const rid = data?.receiverId;
      if (Number.isSafeInteger(rid) && rid > 0 && rid !== uid) {
        io.to('user:' + rid).emit(event, { senderId: uid });
      }
    });
  }
  socket.on('disconnect', () => {
    clearTimeout(expiry);
    const count = onlineUsers.get(uid) - 1;
    if (count) onlineUsers.set(uid, count);
    else onlineUsers.delete(uid);
    io.emit('presence:update', [...onlineUsers.keys()]);
  });
  checkExpiry();
});

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());

app.use('/api/assistant', require('./routes/assistant'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/skills', require('./routes/skills'));
app.use('/api/matches', require('./routes/matches'));
app.use('/api/sessions', require('./routes/sessions'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/ratings', require('./routes/ratings'));
app.use('/api/collabs', require('./routes/collabs'));
app.use('/api/leaderboard', require('./routes/leaderboard'));

const localDemo = process.env.SKILLBRIDGE_LOCAL_DEMO === '1';
if (localDemo) {
  const path = require('node:path');
  const dist = path.resolve(__dirname, '../skillswap/dist');
  app.use(express.static(dist));
  app.get(/^\/(?!api(?:\/|$)).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  app.get('/', (req, res) => res.send('SkillBridge API is running!'));
}
app.get('/api/health', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});
app.get('/api/online-users', require('./middleware/auth'), (req, res) => {
  res.json({ onlineUserIds: Array.from(onlineUsers.keys()) });
});

const PORT = process.env.PORT || 8080;

async function initDB() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(150) NOT NULL UNIQUE,
      password VARCHAR(255),
      avatar TEXT,
      bio TEXT,
      location VARCHAR(150),
      rating DECIMAL(3,2) DEFAULT 0.00,
      total_sessions INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS skills (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      skill_name VARCHAR(100) NOT NULL,
      type VARCHAR(10) NOT NULL CHECK (type IN ('offer', 'want')),
      level VARCHAR(20) DEFAULT 'Intermediate' CHECK (level IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS matches (
      id SERIAL PRIMARY KEY,
      user1_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user2_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status VARCHAR(10) DEFAULT 'pending' CHECK (status IN ('pending', 'active')),
      compatibility_score INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user1_id, user2_id)
    )
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS sessions (
      id SERIAL PRIMARY KEY,
      match_id INT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      requester_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      participant_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic VARCHAR(200) NOT NULL,
      date TIMESTAMP NOT NULL,
      duration INT NOT NULL DEFAULT 60,
      status VARCHAR(10) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'completed')),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      receiver_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS ratings (
      id SERIAL PRIMARY KEY,
      from_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
      feedback TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (from_user_id, to_user_id)
    )
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS collab_posts (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(200) NOT NULL,
      description TEXT NOT NULL,
      skills_have TEXT NOT NULL,
      skills_needed TEXT NOT NULL,
      project_type VARCHAR(100),
      status VARCHAR(10) DEFAULT 'open' CHECK (status IN ('open', 'closed')),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS collab_requests (
      id SERIAL PRIMARY KEY,
      post_id INT NOT NULL REFERENCES collab_posts(id) ON DELETE CASCADE,
      requester_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message TEXT,
      status VARCHAR(10) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (post_id, requester_id)
    )
  `);
  // Older databases used a 500-character URL column. Keep existing values when widening.
  await db.query(`DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema()
      AND table_name = 'users' AND column_name = 'avatar' AND data_type = 'character varying') THEN
      ALTER TABLE users ALTER COLUMN avatar TYPE TEXT;
    END IF;
  END $$`);
  await db.query('ALTER TABLE messages ADD COLUMN IF NOT EXISTS read_at TIMESTAMP');
  await db.query('CREATE INDEX IF NOT EXISTS messages_inbox_idx ON messages (receiver_id, sender_id, id)');
  console.log('✅ Database tables ready');
}

async function autoSeed() {
  const { rows } = await db.query('SELECT COUNT(*) FROM users');
  if (parseInt(rows[0].count) > 0) return;

  console.log('🌱 Auto-seeding demo data...');
  const password = await bcrypt.hash('password123', 10);

  const users = [
    [1, 'Aarav Patel',   'aarav.patel@example.com',   password, 'https://randomuser.me/api/portraits/men/32.jpg',   'Full-stack developer passionate about building products.',  'Bengaluru, India', 4.8, 24],
    [2, 'Priya Sharma',  'priya.sharma@example.com',  password, 'https://randomuser.me/api/portraits/women/44.jpg',  'UI/UX Designer with 5 years of experience.',               'Mumbai, India',    4.9, 31],
    [3, 'Rahul Singh',   'rahul.singh@example.com',   password, 'https://randomuser.me/api/portraits/men/46.jpg',   'Backend engineer specializing in Java.',                    'Delhi, India',     4.7, 18],
    [4, 'Ananya Bose',   'ananya.bose@example.com',   password, 'https://randomuser.me/api/portraits/women/65.jpg', 'Data Scientist. Python, ML, TensorFlow expert.',           'Kolkata, India',   4.6, 22],
    [5, 'Vikram Desai',  'vikram.desai@example.com',  password, 'https://randomuser.me/api/portraits/men/55.jpg',   'DevOps engineer. Docker, Kubernetes, AWS.',                'Pune, India',      4.5, 15],
    [6, 'Neha Reddy',    'neha.reddy@example.com',    password, 'https://randomuser.me/api/portraits/women/26.jpg', 'Frontend engineer with React and Vue expertise.',          'Hyderabad, India', 4.8, 20],
    [7, 'Arjun Mehta',   'arjun.mehta@example.com',   password, 'https://randomuser.me/api/portraits/men/77.jpg',   'Cloud architect with AWS and Azure skills.',               'Chennai, India',   4.7, 17],
    [8, 'Rahul Sethi',   'rahul.sethi@example.com',   password, null,   'Full-stack developer. Built SkillBridge. React + Node.js.','Jaipur, India',    5.0, 10],
  ];
  if (localDemo) for (const user of users) user[4] = null;
  for (const u of users)
    await db.query('INSERT INTO users (id,name,email,password,avatar,bio,location,rating,total_sessions) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', u);

  const skills = [
    [1,'React','offer','Expert',1],[2,'JavaScript','offer','Expert',1],[3,'Node.js','offer','Advanced',1],
    [4,'Python','want','Beginner',1],[5,'Machine Learning','want','Beginner',1],[6,'UI/UX Design','want','Intermediate',1],
    [7,'Figma','offer','Expert',2],[8,'UI/UX Design','offer','Expert',2],[9,'React','want','Intermediate',2],[10,'JavaScript','want','Beginner',2],
    [11,'Java','offer','Expert',3],[12,'Spring Boot','offer','Expert',3],[13,'Node.js','want','Intermediate',3],
    [14,'Python','offer','Expert',4],[15,'Machine Learning','offer','Expert',4],[16,'TensorFlow','offer','Advanced',4],[17,'JavaScript','want','Beginner',4],
    [18,'Docker','offer','Expert',5],[19,'Kubernetes','offer','Expert',5],[20,'AWS','offer','Advanced',5],[21,'React','want','Beginner',5],
    [22,'Vue','offer','Expert',6],[23,'TypeScript','offer','Advanced',6],[24,'JavaScript','want','Intermediate',6],
    [28,'React','offer','Expert',8],[29,'Node.js','offer','Expert',8],[30,'TypeScript','offer','Advanced',8],
    [31,'UI/UX Design','want','Beginner',8],[32,'DevOps','want','Intermediate',8],
  ];
  for (const s of skills)
    await db.query('INSERT INTO skills (id,skill_name,type,level,user_id) VALUES ($1,$2,$3,$4,$5)', s);

  const matches = [
    [1,1,2,'active',94],[2,1,3,'active',87],[3,1,4,'active',88],
    [4,1,5,'active',85],[5,1,6,'pending',79],[6,1,7,'pending',72],
    [7,1,8,'active',96],[8,2,8,'pending',88],[9,3,8,'pending',82],
  ];
  for (const m of matches)
    await db.query('INSERT INTO matches (id,user1_id,user2_id,status,compatibility_score) VALUES ($1,$2,$3,$4,$5)', m);

  const sessions = [
    [1,1,1,2,'React Hooks Deep Dive','2026-03-24 15:00:00',60,'accepted'],
    [2,2,1,3,'Spring Boot REST APIs','2026-03-25 10:00:00',90,'pending'],
    [3,3,1,4,'Python for Data Science','2026-03-26 14:00:00',60,'pending'],
    [4,1,1,2,'Figma Basics','2026-03-20 15:00:00',45,'completed'],
    [5,2,1,3,'JavaScript Advanced Patterns','2026-03-18 11:00:00',60,'completed'],
  ];
  for (const s of sessions)
    await db.query('INSERT INTO sessions (id,match_id,requester_id,participant_id,topic,date,duration,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', s);

  const messages = [
    [1,2,1,"Hey! I saw your React skills. I'd love to collaborate!"],
    [2,1,2,"Hi! Sure, let's build something together. I need UI/UX help."],
    [3,2,1,"That's a great deal! When are you free?"],
    [4,1,2,"I'm free tomorrow afternoon. How about 3pm?"],
    [5,3,1,"I can help you with Spring Boot basics."],
    [6,4,1,"Python for ML sounds great!"],
    [7,8,1,"Hey Aarav! Saw your React skills. Want to collab on my project?"],
    [8,1,8,"Hey Rahul! Sure, what are you building?"],
    [9,8,2,"Priya, love your Figma work. Need a designer for my app!"],
    [10,8,3,"Rahul, need a backend dev for my project. Interested?"],
  ];
  for (const m of messages)
    await db.query('INSERT INTO messages (id,sender_id,receiver_id,message) VALUES ($1,$2,$3,$4)', m);

  const ratings = [
    [1,2,1,5,'Aarav is an amazing React teacher!'],
    [2,3,1,4,'Great session on JavaScript.'],
    [3,4,1,5,'Excellent explanation of async/await.'],
  ];
  for (const r of ratings)
    await db.query('INSERT INTO ratings (id,from_user_id,to_user_id,rating,feedback) VALUES ($1,$2,$3,$4,$5)', r);

  await db.query(`SELECT setval('users_id_seq', (SELECT MAX(id) FROM users))`);
  await db.query(`SELECT setval('skills_id_seq', (SELECT MAX(id) FROM skills))`);
  await db.query(`SELECT setval('matches_id_seq', (SELECT MAX(id) FROM matches))`);
  await db.query(`SELECT setval('sessions_id_seq', (SELECT MAX(id) FROM sessions))`);
  await db.query(`SELECT setval('messages_id_seq', (SELECT MAX(id) FROM messages))`);
  await db.query(`SELECT setval('ratings_id_seq', (SELECT MAX(id) FROM ratings))`);

  const collabs = [
    [1, 1, 'Building a Full-Stack E-Commerce App', 'Looking for a UI/UX designer to collaborate on a React + Node.js e-commerce platform. I have the backend ready, need help with design and frontend polish.', JSON.stringify(['React','Node.js','PostgreSQL']), JSON.stringify(['Figma','UI/UX Design']), 'Full Stack', 'open'],
    [2, 4, 'ML-Powered Resume Analyzer', 'Building an AI tool that analyzes resumes and gives feedback. Need a frontend developer to build the dashboard UI.', JSON.stringify(['Python','Machine Learning','TensorFlow']), JSON.stringify(['React','TypeScript','Dashboard Design']), 'AI/ML', 'open'],
    [3, 5, 'DevOps Pipeline for Open Source Project', 'Setting up a full CI/CD pipeline with Docker and Kubernetes for an open source project. Need a backend developer to help with the app side.', JSON.stringify(['Docker','Kubernetes','AWS','CI/CD']), JSON.stringify(['Node.js','Express','REST APIs']), 'DevOps', 'open'],
    [4, 2, 'Design System for SaaS Product', 'Creating a comprehensive design system in Figma for a SaaS startup. Need a React developer to implement the components.', JSON.stringify(['Figma','UI/UX Design','Design Systems']), JSON.stringify(['React','TypeScript','Tailwind CSS']), 'Design', 'open'],
    [5, 7, 'Cloud-Native Microservices Architecture', 'Designing a scalable microservices system on AWS. Looking for a backend developer experienced with Node.js or Java.', JSON.stringify(['AWS','Cloud Architecture','System Design']), JSON.stringify(['Node.js','Java','Spring Boot']), 'Full Stack', 'open'],
  ];
  for (const c of collabs)
    await db.query('INSERT INTO collab_posts (id,user_id,title,description,skills_have,skills_needed,project_type,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', c);
  await db.query(`SELECT setval('collab_posts_id_seq', (SELECT MAX(id) FROM collab_posts))`);

  console.log('✅ Demo data seeded — login: aarav.patel@example.com / password123');
}

if (!process.env.JWT_SECRET) throw new Error('Set JWT_SECRET before starting the server.');
db.query('SELECT 1')
  .then(async () => {
    console.log('✅ PostgreSQL connected');
    await initDB();
    if (['development', 'test'].includes(process.env.NODE_ENV)) await autoSeed();
    server.listen(Number(PORT), localDemo ? '127.0.0.1' : undefined, () => {
      console.log('Server running on http://' + (localDemo ? '127.0.0.1' : 'localhost') + ':' + PORT);
    });
  })
  .catch((err) => {
    console.error('❌ PostgreSQL connection failed:', err.message);
    process.exit(1);
  });
