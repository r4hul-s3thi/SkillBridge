import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed, dispatch } from '../skillswap/src/services/showcase.mjs';

test('profile matches reflect real skill choices and preserve existing contacts',()=>{
  const db=seed();
  const list=()=>dispatch(db,1,'get','/matches');
  const priya=list().find(m=>m.id===12);
  assert.deepEqual(priya.matchedSkills,{offer:['React'],want:['Figma']});
  assert.equal(priya.status,'active');
  const s=dispatch(db,1,'post','/skills',{type:'want',skillName:' UI design '});
  assert.ok(list().find(m=>m.id===12).matchedSkills.want.includes('UI design'));
  dispatch(db,1,'delete','/skills/'+s.id);
  assert.equal(list().find(m=>m.id===12).matchedSkills.want.length,1);
});
test('two demo profiles exchange one message and clear only what was read',()=>{
  const db=seed(),events=[];
  const send=text=>dispatch(db,1,'post','/messages',{receiverId:2,message:text},(...e)=>events.push(e));
  const m=send('Demo 1');send('Demo 2');
  assert.deepEqual(events[0][2],[1,2]);
  assert.equal(dispatch(db,2,'get','/messages/1').length,2);
  assert.equal(dispatch(db,3,'get','/messages/1').length,0);
  dispatch(db,2,'patch','/messages/1/read',{through:m.id});
  assert.equal(dispatch(db,2,'get','/messages/conversations')[0].unreadCount,1);
});
test('sessions require peer acceptance and create just one review opportunity',()=>{
  const db=seed();
  const events=[];
  const info={matchId:12,topic:'React',date:new Date(Date.now()+3600000).toISOString(),duration:30};
  assert.throws(()=>dispatch(db,1,'post','/sessions',{...info,date:'2020-01-01'}));
  const session=dispatch(db,1,'post','/sessions',info,(...event)=>events.push(event));
  assert.deepEqual(events,[['sessions:changed',{id:session.id},[1,2]]]);
  const change=(uid,status)=>dispatch(db,uid,'patch','/sessions/'+session.id,{status});
  const rate=()=>dispatch(db,1,'post','/ratings',{toUserId:2,rating:5});
  assert.throws(()=>change(1,'accepted'));assert.throws(rate);
  change(2,'accepted');change(1,'completed');rate();assert.throws(rate);
  assert.equal(dispatch(db,1,'get','/leaderboard')[0].score,101);
  assert.equal(dispatch(db,2,'get','/ratings')[0].rating,5);
});
test('join requests are private to the owner',()=>{
  const db=seed();
  const req=dispatch(db,1,'post','/collabs/1/requests',{message:'Hi'});
  assert.throws(()=>dispatch(db,3,'get','/collabs/1/requests'));
  assert.equal(dispatch(db,2,'get','/collabs/1/requests')[0].id,req.id);
  dispatch(db,2,'patch','/collabs/requests/'+req.id,{status:'accepted'});
  assert.equal(db.requests[0].status,'accepted');
});
