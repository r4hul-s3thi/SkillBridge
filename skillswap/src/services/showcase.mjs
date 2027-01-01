// Built only for the browser showcase. No HTTP, API keys, passwords or server identities.
export const key = 'sb-showcase-v1';
const now = () => new Date().toISOString();
const test = (ok, message='This item is unavailable. Refresh and try again.') => {
  if (!ok) throw Object.assign(new Error(message), {response:{status:409,data:{message}}});
};
const peerKey = (a,b) => Math.min(a,b)*10+Math.max(a,b);
export function seed() {
  const accounts = [
    ['Aarav Patel', 'Bengaluru','I build interfaces in React and want to learn how to test my design ideas.', ['React','Node.js'],['Figma','Python']],
    ['Priya Sharma','Mumbai','I design accessible interfaces and want to bring my prototypes to life.', ['Figma','UI design'],['React','Data analysis']],
    ['Ananya Bose','Kolkata','I use Python for data analysis and want help building a dashboard.', ['Python','Data analysis'],['React','Figma']]
  ];
  const users=[],skills=[];
  accounts.forEach(([name,location,bio,offer,want],i)=>{
    const id=i+1;
    users.push({id,name,email:'profile'+id+'@example.org',location,bio,rating:0,totalSessions:0});
    for (const [type,names] of Object.entries({offer,want})) for (const skillName of names)
      skills.push({id:skills.length+1,userId:id,skillName,type,level:type==='offer'?'Advanced':'Beginner'});
  });
  return {seq:100,users,skills,active:[12],sessions:[],ratings:[],messages:[],requests:[],posts:[
    {id:1,title:'Campus bus tracker',description:'Help us turn a bus timetable into an accessible mobile view.',
     author:users[1],skillsHave:['Figma'],skillsNeeded:['React'],projectType:'Web',status:'open',createdAt:now()},
    {id:2,title:'Rainfall dashboard',description:'Build a simple chart to compare rainfall across districts.',
     author:users[2],skillsHave:['Python'],skillsNeeded:['UI design'],projectType:'Data',status:'open',createdAt:now()}
  ]};
}
export function dispatch(db, uid, method, url, input={}, emit=()=>{}) {
  const user=id=>db.users.find(u=>u.id===id);
  const id=()=>++db.seq;
  if(url==='/auth/login'){
    const who=user(Number(input.email));
    test(who);
    return {user:who,token:'profile-'+who.id};
  }
  const me=user(uid);
  test(me);
  const [,part,ref,action]=url.split('/');
  const num=Number(ref), own=s=>s.userId===uid;
  const skills=(u,type)=>[...new Map(db.skills.filter(s=>s.userId===u&&s.type===type)
    .map(s=>[s.skillName.trim().toLowerCase(),s.skillName])).entries()];
  const matches=()=>db.users.filter(u=>u.id!==uid).map(u=>{
    const combine=(a,b)=>skills(a,'offer').filter(([k])=>skills(b,'want').some(([n])=>k===n)).map(([,v])=>v);
    const offer=combine(uid,u.id), want=combine(u.id,uid);
    const total=new Set(db.skills.filter(s=>[u.id,uid].includes(s.userId)).map(s=>s.skillName.trim().toLowerCase())).size;
    const pair=peerKey(uid,u.id), overlap=offer.length+want.length;
    return {id:pair, user1Id:Math.min(uid,u.id),user2Id:Math.max(uid,u.id),matchedUser:u,matchedSkills:{offer,want},
      status:db.active.includes(pair)?'active':'pending',compatibilityScore:overlap?Math.min(99,Math.round(50+50*overlap/total)):0};
  }).filter(m=>m.compatibilityScore || m.status==='active').sort((a,b)=>b.compatibilityScore-a.compatibilityScore);
  const mine=s=>s.requesterId===uid||s.participantId===uid;
  const format=s=>({...s,participant:user(s.requesterId===uid?s.participantId:s.requesterId)});
  const thread=peer=>db.messages.filter(m=>(m.senderId===peer&&m.receiverId===uid)||(m.senderId===uid&&m.receiverId===peer));
  switch(part) {
    case 'auth':
      for(const field of ['name','bio','location','avatar']) if(input[field]!=null)me[field]=input[field];
      return me;
    case 'skills':
      if(method==='get')return db.skills.filter(own);
      if(method==='delete'){db.skills=db.skills.filter(s=>s.id!==num||!own(s));return {};}
      {const skill={...input,id:id(),userId:uid}; db.skills.push(skill);return skill;}
    case 'matches':
      if(method==='get')return matches();
      test(matches().some(m=>m.id===num));
      db.active=db.active.filter(v=>v!==num);
      if(input.status==='active')db.active.push(num);
      return {};
    case 'messages':
      if(ref==='conversations')return db.users.filter(u=>u.id!==uid && thread(u.id).length).map(u=>{
        const list=thread(u.id), last=list.at(-1);
        return {id:u.id,participant:u,lastMessage:last.message,lastMessageAt:last.createdAt,
          unreadCount:list.filter(m=>m.receiverId===uid&&!m.read).length};
      }).sort((a,b)=>b.lastMessageAt.localeCompare(a.lastMessageAt));
      if(method==='get')return thread(num);
      if(action==='read'){
        const list=thread(num).filter(m=>m.receiverId===uid && !m.read && m.id<=input.through);
        list.forEach(m=>m.read=true);
        if(list.length)emit('inbox:read',{},[uid]);
        return {updated:list.length};
      }
      {test(user(input.receiverId)&&input.receiverId!==uid&&input.message.trim());
       const row={...input,id:id(),senderId:uid,createdAt:now()};
       db.messages.push(row); emit('message:receive',row,[uid,row.receiverId]); return row;}
    case 'sessions':
      if(method==='get')return db.sessions.filter(mine).map(format);
      if(method==='post'){
        test(Date.parse(input.date)>Date.now(), 'Select a start time in the future.');
        test(input.topic?.trim() && input.topic.length<=150, 'Enter a topic of up to 150 characters.');
        const match=matches().find(m=>m.id===input.matchId&&m.status==='active');
        test(match,'Connect first in Matches.');
        const s={...input,id:id(),requesterId:uid,participantId:match.matchedUser.id,status:'pending'};
        db.sessions.unshift(s);
        emit('sessions:changed',{id:s.id},[uid,s.participantId]);
        return format(s);
      }
      {const s=db.sessions.find(x=>x.id===num&&mine(x));
       test(s&&((s.status==='pending'&&s.participantId===uid&&['accepted','rejected'].includes(input.status))||
         (s.status==='accepted'&&input.status==='completed')));
       s.status=input.status;
       emit('sessions:changed',{id:s.id},[s.requesterId,s.participantId]);
       if(s.status==='completed'){user(s.requesterId).totalSessions++;user(s.participantId).totalSessions++;}
       return format(s);}
    case 'ratings':
      if(method==='get')return db.ratings.filter(r=>r.fromUser.id===uid||r.toUserId===uid);
      {const to=input.toUserId;
       test(to!==uid&&db.sessions.some(s=>mine(s)&&[s.requesterId,s.participantId].includes(to)&&s.status==='completed'));
       test(!db.ratings.some(r=>r.toUserId===to&&r.fromUser.id===uid),'You already rated this peer.');
       const row={...input,id:id(),createdAt:now(),fromUser:me};db.ratings.unshift(row);
       const all=db.ratings.filter(r=>r.toUserId===to);
       user(to).rating=all.reduce((sum,r)=>sum+r.rating,0)/all.length; return row;}
    case 'leaderboard':
      return db.users.map(u=>({...u,skillCount:db.skills.filter(s=>s.userId===u.id).length,score:Math.round(u.rating*20+u.totalSessions)})).sort((a,b)=>b.score-a.score);
    case 'collabs': {
      if(ref==='mine')return db.posts.filter(p=>p.author.id===uid);
      if(!ref){
        if(method==='get')return db.posts;
        const post={...input,id:id(),author:me,createdAt:now(),status:'open'};
        db.posts.unshift(post);return post;
      }
      if(ref==='requests'){
        const r=db.requests.find(v=>v.id===Number(action));
        test(r&&db.posts.some(p=>p.id===r.postId&&p.author.id===uid&&p.status==='open')&&r.status==='pending');
        r.status=input.status;return r;
      }
      const post=db.posts.find(p=>p.id===num);
      test(post);
      if(action==='requests'&&method==='post'){
        test(post.author.id!==uid&&post.status==='open');
        test(!db.requests.some(r=>r.postId===num&&r.requester.id===uid),'You already sent a request.');
        const row={...input,id:id(),postId:num,status:'pending',requester:me,createdAt:now()};
        db.requests.unshift(row);return row;
      }
      test(post.author.id===uid);
      if(action==='requests')return db.requests.filter(r=>r.postId===num);
      if(method==='delete'){db.posts=db.posts.filter(p=>p.id!==num);db.requests=db.requests.filter(r=>r.postId!==num);}
      else post.status=input.status;
      return {};
    }
    case 'assistant':return {source:'local'};
    default: throw Error('Unsupported showcase action');
  }
}

let current;
export function channel(uid) {
  const bus = typeof BroadcastChannel==='function'?new BroadcastChannel('sb-room-v1'):null;
  const peers=new Map(),listeners=new Map(), tab=crypto.randomUUID();
  const fire=(event,data)=>{ for(const handler of listeners.get(event)||[])handler(data); };
  const presence=()=>fire('presence:update',[...new Set([uid,...Array.from(peers.values(),p=>p.uid)])]);
  const signal=(event,data,targets=[])=>bus?.postMessage({event,data,targets,tab,uid});
  function accept(packet){
    const {event,data,targets}=packet;
    if(event==='leave'){peers.delete(packet.tab);presence();return;}
    if(['join','pulse'].includes(event)){
      peers.set(packet.tab,{uid:packet.uid,seen:Date.now()});
      if(event==='join')signal('pulse');
      presence();return;
    }
    if(targets.includes(uid))fire(event,data);
  }
  if(bus)bus.onmessage=e=>accept(e.data);
  const leave=()=>signal('leave');
  window.addEventListener('pagehide',leave);
  signal('join');queueMicrotask(presence);
  const tick=setInterval(()=>{
    for(const [name,p] of peers)if(p.seen<Date.now()-30000)peers.delete(name);
    signal('pulse');presence();
  },7000);
  current={
    connected:true,
    get volatile(){return this;},
    emit(event,data){signal(event,{senderId:uid},[data.receiverId]);},
    notify(event,data,targets){signal(event,data,targets);if(targets.includes(uid))fire(event,data);},
    on(event,fn){if(!listeners.has(event))listeners.set(event,new Set());listeners.get(event).add(fn);return this;},
    off(event,fn){listeners.get(event)?.delete(fn);return this;},
    disconnect(){this.connected=false;clearInterval(tick);window.removeEventListener('pagehide',leave);leave();bus?.close();listeners.clear();current=null;}
  };
  return current;
}

export async function localAdapter(config) {
  const act=()=>{
    const uid=Number(String(config.headers.Authorization||'').split('profile-')[1]);
    const db=JSON.parse(localStorage.getItem(key)||'null') || seed(), events=[];
    const data=dispatch(db,uid,config.method,config.url,JSON.parse(config.data||'{}'),(...e)=>events.push(e));
    if(config.method!=='get')localStorage.setItem(key,JSON.stringify(db));
    for(const event of events)current?.notify(...event);
    return {data,status:200,statusText:'OK',headers:{},config};
  };
  return navigator.locks ? navigator.locks.request(key,act) : act();
}
