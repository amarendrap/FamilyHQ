// Private custom habits are encrypted per authenticated user; existing My Day check-ins remain in their original weeks.
const htKey=(c,revision)=>'habit-profile:'+c.uid+':'+revision;
const htShift=(date,n)=>{const d=new Date(date+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
async function htRead(c){
 const row=await stmt(c.db,'SELECT * FROM habit_profiles WHERE owner_id=?',c.uid).first();
 if(!row)return {revision:0,habits:[],checks:{}};
 const bytes=Uint8Array.from(atob(row.body),s=>s.charCodeAt(0));
 const data=JSON.parse(dec.decode(await crypt(c,htKey(c,row.revision),bytes,true)));
 return {revision:row.revision,...data}
}
function htScheduled(h,date){
 if(date<h.start||h.archived&&date>=h.archived)return false;
 const rule=h.rules.filter(r=>r.from<=date).at(-1);
 return !!rule&&rule.days.includes(new Date(date+'T12:00Z').getUTCDay())
}
function htUpdate(s,b,at){
 const check=(x,msg='Check your entry.')=>ensure(x,msg,400);
 const text=(v,len,required=false)=>{check(typeof v==='string'&&v.trim().length<=len&&(!required||v.trim()),'Check the habit name or category.');return v.trim()};
 const days=v=>{check(Array.isArray(v)&&v.length>=1&&v.length<=7&&new Set(v).size===v.length&&v.every(x=>Number.isInteger(x)&&x>=0&&x<=6),'Choose at least one valid weekday.');return v.slice().sort((a,b)=>a-b)};
 const h=s.habits.find(x=>x.id===b.id);
 if(b.action==='add'){
  check(s.habits.length<60&&s.habits.filter(x=>!x.archived||x.archived>at).length<20,'Limit: 20 active and 60 total habits.');
  const id=uuid();s.habits.push({id,title:text(b.title,60,true),category:text(b.category,40)||'Personal',start:at,rules:[{from:at,days:days(b.days)}]});return
 }
 ensure(h,'Habit not found.',404);
 if(b.action==='edit'){
  check(!h.archived,'Archived habits cannot be edited.');
  const updated=days(b.days),effective=htShift(at,1),last=h.rules.at(-1);
  h.title=text(b.title,60,true);h.category=text(b.category,40)||'Personal';
  if(JSON.stringify(last.days)!==JSON.stringify(updated)){
   if(last.from===effective)last.days=updated;
   else{check(h.rules.length<104,'Schedule history limit reached. Start a new habit to change the schedule.');h.rules.push({from:effective,days:updated})}
  }
  return
 }
 if(b.action==='archive'){
  check(!h.archived,'Already archived.');h.archived=htShift(at,1);return
 }
 if(b.action==='check'){
  check(typeof b.date==='string'&&validDay(b.date)&&b.date<=at&&htScheduled(h,b.date),'Choose a scheduled day on or before today.');
  check(typeof b.checked==='boolean','Choose a check-in state.');
  const log=s.checks[h.id]||{};
  if(b.checked&&!log[b.date]){
   check(Object.values(s.checks).reduce((n,v)=>n+Object.keys(v).length,0)<12000,'Check-in capacity reached. Existing records have been preserved.');
   log[b.date]=true;
  }else if(!b.checked)delete log[b.date];
  s.checks[h.id]=log;return
 }
 check(false,'Unknown habit action.')
}
async function htApi(c,u){
 ensure(['admin','adult','member'].includes(c.role),'Private habits require planning access.');
 const s=await htRead(c),at=day(c);
 if(c.req.method==='GET'){
  const week=u.searchParams.get('week')||pdMonday(at);
  ensure(validDay(week)&&pdMonday(week)===week&&week<=pdMonday(at)&&week>=htShift(pdMonday(at),-7*104),'Choose a week in the past two years.',400);
  const weeks=[];
  for(let i=3;i>=0;i--){
   const d=htShift(week,-7*i),book=await pdRead(c,d);
   // Only habit-facing fields are returned, not private notes, task details, or mood.
   weeks.push({week:d,revision:book.revision,config:{cups:book.config.cups,habits:book.config.habits,care:book.config.care},days:Object.fromEntries(Object.entries(book.days||{}).map(([date,v])=>[date,{water:v.water||0,habit:v.habit||0,care:v.care||0}]))})
  }
  return json({...s,at,week,weeks})
 }
 ensure(c.req.method==='POST','Invalid method.',405);
 ensure(c.req.headers.get('X-HQ-Version')===String(s.revision),'Your habits changed on another device. Refresh and try again.',409);
 htUpdate(s,await c.req.json(),at);
 const revision=s.revision+1,body=pack64(await crypt(c,htKey(c,revision),enc.encode(JSON.stringify({habits:s.habits,checks:s.checks}))));
 await guarded(c,'EXISTS(SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?) AND coalesce((SELECT revision FROM habit_profiles WHERE owner_id=?),0)=?',[c.uid,c.role,c.member.created_at,c.uid,s.revision],[
  stmt(c.db,'INSERT INTO habit_profiles(owner_id,revision,body) VALUES(?,?,?) ON CONFLICT(owner_id) DO UPDATE SET revision=excluded.revision,body=excluded.body',c.uid,revision,body)
 ]);
 return json({ok:true,revision})
}
