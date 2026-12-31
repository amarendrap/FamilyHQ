// Private professional development records, isolated from shared family state.
const crKey=(c,rev)=>'career-profile:'+c.uid+':'+rev;
async function crRead(c){
 const row=await stmt(c.db,'SELECT * FROM career_profiles WHERE owner_id=?',c.uid).first();
 if(!row)return {revision:0,goals:[],sessions:[],weeklyMinutes:180};
 const bytes=Uint8Array.from(atob(row.body),s=>s.charCodeAt(0));
 return {revision:row.revision,...JSON.parse(dec.decode(await crypt(c,crKey(c,row.revision),bytes,true)))};
}
function crUpdate(s,b,at){
 const check=(v,msg='Check your entry.')=>ensure(v,msg,400);
 const text=(v,max,required=false)=>{check(typeof v==='string'&&v.trim().length<=max&&(!required||v.trim()),'Check the text length.');return v.trim()};
 const integer=(v,min,max)=>{check(Number.isInteger(v)&&v>=min&&v<=max,'Enter a valid number.');return v};
 const date=v=>{check(typeof v==='string'&&(!v||validDay(v)),'Enter a valid date.');return v};
 const goal=s.goals.find(g=>g.id===b.id);
 if(b.action==='target'){s.weeklyMinutes=integer(b.minutes,15,2400);return}
 if(b.action==='add'||b.action==='edit'){
  if(b.action==='add')check(s.goals.length<100,'Maximum 100 goals.');else ensure(goal,'Goal not found.',404);
  check(['Certification','Leadership','Technical','Career'].includes(b.kind),'Choose a goal type.');
  check(['Planned','In progress','Exam booked','Completed','Paused'].includes(b.status),'Choose a valid status.');
  check(b.status!=='Exam booked'||b.kind==='Certification','Exam booked is for certifications.');
  const progress=integer(b.progress,0,100);
  check(b.status==='Completed'?progress===100:progress<100,'Completed goals require 100%; other goals must be under 100%.');
  const g={title:text(b.title,120,true),provider:text(b.provider,80),kind:b.kind,status:b.status,progress,due:date(b.due),notes:text(b.notes,1500)};
  if(b.action==='edit')Object.assign(goal,g);else s.goals.push({id:uuid(),created:at,...g});return
 }
 if(b.action==='log'){
  check(s.sessions.length<1500,'Study history limit reached. Existing entries are preserved.');
  const linked=s.goals.find(g=>g.id===b.goalId);
  check(!b.goalId||linked,'Choose an existing goal.');
  const d=date(b.date);check(d&&d<=at,'Study sessions must be dated today or earlier.');
  s.sessions.push({id:uuid(),goalId:linked?.id||'',date:d,minutes:integer(b.minutes,1,720),notes:text(b.notes,300)});return
 }
 if(b.action==='remove-session'){
  ensure(s.sessions.some(x=>x.id===b.id),'Session not found.',404);s.sessions=s.sessions.filter(x=>x.id!==b.id);return
 }
 check(false,'Unknown career action.');
}
async function crApi(c){
 ensure(['admin','adult','member'].includes(c.role),'Career planner requires personal planning access.');
 const s=await crRead(c);
 if(c.req.method==='GET')return json({...s,at:day(c)});
 ensure(c.req.method==='POST','Invalid method.',405);
 ensure(c.req.headers.get('X-HQ-Version')===String(s.revision),'Your career plan changed on another device. Refresh and try again.',409);
 crUpdate(s,await c.req.json(),day(c));
 const revision=s.revision+1,body=pack64(await crypt(c,crKey(c,revision),enc.encode(JSON.stringify({goals:s.goals,sessions:s.sessions,weeklyMinutes:s.weeklyMinutes}))));
 await guarded(c,'EXISTS(SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?) AND coalesce((SELECT revision FROM career_profiles WHERE owner_id=?),0)=?',[c.uid,c.role,c.member.created_at,c.uid,s.revision],[
  stmt(c.db,'INSERT INTO career_profiles(owner_id,revision,body) VALUES(?,?,?) ON CONFLICT(owner_id) DO UPDATE SET revision=excluded.revision,body=excluded.body',c.uid,revision,body)
 ]);
 return json({ok:true,revision});
}
