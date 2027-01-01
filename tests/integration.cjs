// Run only against a disposable local PostgreSQL database. Set TEST_DATABASE_URL first.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { join } = require('node:path');
const { io } = require('../skillswap/node_modules/socket.io-client');
const db = new URL(process.env.TEST_DATABASE_URL);
assert.ok(['127.0.0.1','localhost'].includes(db.hostname) && db.pathname.endsWith('_test'));
const base = 'http://127.0.0.1:18091';
const server = spawn(process.execPath, ['index.js'], {
  cwd: join(__dirname, '../skillswap-backend'),
  env: { ...process.env, NODE_ENV: 'test', PORT: '18091', DATABASE_URL: db.href,
    JWT_SECRET: randomUUID(), GEMINI_API_KEY: '' },
  stdio: ['ignore','pipe','inherit']
});
const sockets = [];
async function call(path, who, payload, method = payload ? 'POST' : 'GET', expect = 0) {
  const res = await fetch(base + '/api' + path, {
    method, signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/json', ...(who && { Authorization: 'Bearer ' + who.token }) },
    body: JSON.stringify(payload)
  });
  if (expect) assert.equal(res.status, expect, path + ' response');
  else assert.ok(res.ok, path + ' returned ' + res.status);
  return res.json();
}
const event = (socket, name) => once(socket, name, {signal: AbortSignal.timeout(5500)});
async function connect(person) {
  const socket = io(base, {auth: {token:person.token},forceNew:true,reconnection:false});
  sockets.push(socket);
  await event(socket, 'connect');
  return socket;
}

async function run() {
  await new Promise((resolve,reject) => {
    const timer = setTimeout(() => reject(Error('Startup timed out')),10000);
    server.once('exit', () => { clearTimeout(timer); reject(Error('Server exited')); });
    server.stdout.on('data',chunk => {if(chunk.toString().includes('Server running')){clearTimeout(timer);resolve();}});
  });
  assert.equal((await call('/health')).status, 'ok');
  const suffix = randomUUID();
  const first = {name:'Test One',email:'one-'+suffix+'@example.test',password:randomUUID()};
  await call('/auth/register',null,{...first,password:'short'},'POST',400);
  const second = {name:'Test Two',email:'two-'+suffix+'@example.test',password:randomUUID()};
  await call('/auth/register',null,first);
  const a = await call('/auth/login',null,first);
  const b = await call('/auth/register',null,second);
  const avatar = 'data:image/jpeg;base64,' + 'A'.repeat(650);
  assert.equal((await call('/auth/profile',a,{avatar},'PATCH')).avatar,avatar);
  assert.equal((await call('/auth/profile',a,{avatar:''},'PATCH')).avatar,null);
  console.log('PASS registration, login, save and clear avatar');
  assert.deepEqual(await call('/matches',a),[]);
  const skill = await call('/skills',a,{skillName:'SQL',type:'offer'});
  await call('/skills',b,{skillName:' sql ',type:'want'});
  const pair = async () => (await call('/matches',a)).find(m=>m.matchedUser.id===b.user.id);
  const match = await pair();
  assert.equal(match.compatibilityScore,99);
  await call('/skills/'+skill.id,a,undefined,'DELETE');
  assert.equal(await pair(), undefined);
  const replacement = await call('/skills',a,{skillName:'SQL',type:'offer'});
  assert.deepEqual((await pair()).matchedSkills.offer, ['SQL']);
  await call('/matches/'+match.id,a,{status:'active'},'PATCH');
  await call('/skills/'+replacement.id,a,undefined,'DELETE');
  assert.equal((await pair()).status, 'active');
  assert.equal((await pair()).compatibilityScore, 0);
  console.log('PASS genuine matches, mixed case, refresh on removal and retained connections');
  const from = await connect(a), to = await connect(b), extra = await connect(b);
  extra.disconnect();
  const seen = event(to,'typing:start');
  from.emit('typing:start',{receiverId:b.user.id});
  assert.equal((await seen)[0].senderId,a.user.id);
  const received = event(to,'message:receive'),echo = event(from,'message:receive');
  const msg = await call('/messages',a,{receiverId:b.user.id,message:'Ready to practise?'});
  assert.deepEqual((await received)[0],msg);
  assert.deepEqual((await echo)[0],msg);
  assert.ok((await call('/online-users',a)).onlineUserIds.includes(b.user.id));
  to.disconnect();
  await call('/messages',a,{receiverId:b.user.id,message:'Offline delivery'});
  const history = await call('/messages/'+a.user.id,b);
  assert.equal(history.length,2);
  assert.equal(history.at(-1).message,'Offline delivery');
  assert.equal((await call('/messages/conversations',b))[0].participant.id,a.user.id);
  const inbox = async () => (await call('/messages/conversations',b))[0];
  assert.equal((await inbox()).unreadCount,2);
  await call('/messages/'+a.user.id+'/read',b,{through:msg.id},'PATCH');
  assert.equal((await inbox()).unreadCount,1);
  await call('/messages/'+a.user.id+'/read',b,{through:history.at(-1).id},'PATCH');
  assert.equal((await inbox()).unreadCount,0);
  console.log('PASS two-user chat, multi-tab presence, typing and offline history');
  await call('/sessions',a,{matchId:match.id,date:'2020-01-01T00:00:00Z',topic:'SQL'},'POST',400);
  const other = await connect(b);
  const requested = event(other, 'sessions:changed');
  const year = new Date().getUTCFullYear()+1;
  const slot = year+'-03-01T12:00:00+05:30';
  const session = await call('/sessions',a,{matchId:match.id,date:slot,topic:'SQL'});
  assert.deepEqual((await requested)[0],{id:session.id});
  assert.equal(session.date, new Date(slot).toISOString());
  assert.equal((await call('/sessions',b)).find(s=>s.id===session.id).date,session.date);
  assert.equal(session.requesterId,a.user.id);
  await call('/sessions/'+session.id,a,{status:'accepted'},'PATCH',409);
  await call('/sessions/'+session.id,b,{status:'completed'},'PATCH',409);
  await call('/ratings',a,{toUserId:b.user.id,rating:5},'POST',409);
  const accepted = event(from,'sessions:changed');
  await call('/sessions/'+session.id,b,{status:'accepted'},'PATCH');
  assert.deepEqual((await accepted)[0],{id:session.id});
  console.log('PASS live session events, time-zone conversion and past date rejection');
  await call('/sessions/'+session.id,a,{status:'completed'},'PATCH');
  await call('/sessions/'+session.id,a,{status:'completed'},'PATCH',409);
  assert.equal((await call('/auth/login',null,first)).user.totalSessions,1);
  await call('/ratings',a,{toUserId:b.user.id,rating:4,feedback:'Clear explanations'});
  await call('/ratings',a,{toUserId:b.user.id,rating:4},'POST',409);
  assert.equal((await call('/ratings',b))[0].rating,4);
  assert.equal((await call('/ratings',a)).length,1);
  const post=await call('/collabs',a,{title:'Sketchbook',description:'Make a drawing app',skillsHave:['React'],skillsNeeded:['CSS']});
  const join='/collabs/'+post.id+'/requests';
  await call(join,a,{message:'self'},'POST',409);
  const request=await call(join,b,{message:'I can help'});
  assert.equal((await call(join,a)).length,1);
  assert.equal((await call(join,b)).length,0);
  await call('/collabs/requests/'+request.id,a,{status:'accepted'},'PATCH');
  await call('/collabs/'+post.id+'/status',a,{status:'closed'},'PATCH');
  console.log('PASS request ownership, review eligibility and collaboration permissions');
  for (const path of ['/leaderboard','/ratings','/collabs','/sessions']) assert.ok(Array.isArray(await call(path,a)));
  assert.equal((await call('/assistant',a,{message:'Skills?'})).source,'local');
  console.log('PASS session counting, dashboard APIs and built-in assistant fallback');
}
run().catch(e=>{ console.error(e); process.exitCode=1; }).finally(()=>{
  for(const s of sockets) s.disconnect();
  server.kill();
});
