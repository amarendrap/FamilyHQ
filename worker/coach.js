// Owner-specific encrypted daily action plans; source summaries are read-only.
const coKey=(c,revision)=>'coach-profile:'+c.uid+':'+revision;
async function coRead(c){
 const row=await stmt(c.db,'SELECT * FROM coach_profiles WHERE owner_id=?',c.uid).first();
 if(!row)return {revision:0,actions:[]};
 const bytes=Uint8Array.from(atob(row.body),s=>s.charCodeAt(0));
 return {revision:row.revision,...JSON.parse(dec.decode(await crypt(c,coKey(c,row.revision),bytes,true)))};
}
async function coSnapshot(c,at){
 const start=coShift(at,-14),week=pdMonday(at),horizon=coShift(at,30),books=[];
 // Read a bounded set of private My Day weeks and only project the relevant task fields.
 for(let d=pdMonday(start);d<=week;d=coShift(d,7))books.push(await pdRead(c,d));
 const tasks=books.flatMap(book=>Object.entries(book.days||{}).filter(([date])=>date>=start&&date<=at).flatMap(([date,d])=>(d.tasks||[]).map(t=>({id:t.id,title:t.title,date,minutes:t.minutes||0,done:!!t.done,priority:t.priority||'Normal',phase:t.phase||'Planned',time:t.time||''}))));
 const todayTasks=tasks.filter(t=>t.date===at);
 const overdue=tasks.filter(t=>t.date<at&&!t.done),active=tasks.filter(t=>!t.done&&t.phase!=='Waiting');
 const [habits,career,life]=await Promise.all([htRead(c),crRead(c),lgRead(c)]);
 const dueHabits=habits.habits.filter(h=>htScheduled(h,at)),unchecked=dueHabits.filter(h=>!habits.checks[h.id]?.[at]);
 const careerOpen=career.goals.filter(g=>!['Completed','Paused'].includes(g.status));
 const careerDue=careerOpen.filter(g=>g.due&&g.due<=horizon).sort((a,b)=>a.due.localeCompare(b.due));
 const studyMinutes=career.sessions.filter(t=>t.date>=week&&t.date<=at).reduce((n,t)=>n+t.minutes,0);
 const annualOpen=life.goals.filter(g=>!['Completed','Paused'].includes(g.status)),year=Number(at.slice(0,4)),month=Number(at.slice(5,7));
 // At year-end use the following year if the current year has no open plan.
 const goalYear=month===12&&!annualOpen.some(g=>g.year===year)?year+1:year;
 const annual=annualOpen.filter(g=>g.year===goalYear),quarter=goalYear===year?Math.ceil(month/3):1;
 const goalDue=annual.filter(g=>g.due&&g.due<=horizon).sort((a,b)=>a.due.localeCompare(b.due));
 const milestones=annual.flatMap(g=>g.milestones.filter(m=>m.quarter===quarter&&!m.done).map(m=>({goal:g,milestone:m})));
 const signals={tasksToday:todayTasks.filter(t=>!t.done).length,tasksDone:todayTasks.filter(t=>t.done).length,overdueTasks:overdue.length,taskMinutes:todayTasks.reduce((n,t)=>n+t.minutes,0),habitsDue:dueHabits.length,habitsDone:dueHabits.length-unchecked.length,studyMinutes,studyTarget:career.weeklyMinutes,careerDue:careerDue.length,careerOpen:careerOpen.length,goalYear,quarter,goalActive:annual.length,goalDue:goalDue.length,milestonesOpen:milestones.length};
 const candidates=[];
 const add=(source,title,reason,minutes,weight,key)=>candidates.push({source,title,reason,minutes,weight,key});
 const ordered=active.slice().sort((a,b)=>(a.priority==='High'?0:1)-(b.priority==='High'?0:1)||a.date.localeCompare(b.date)||(a.time||'99').localeCompare(b.time||'99'));
 for(const t of ordered.slice(0,3))add('tasks',t.title,t.date<at?'Unfinished personal task dated '+t.date:'Personal task scheduled today',Math.min(120,t.minutes||15),t.date<at?90:t.priority==='High'?95:80,'task:'+t.id+':'+t.date);
 if(!ordered.length&&overdue.length) add('tasks','Review waiting tasks','Unfinished tasks exist; review blockers before adding work.',10,65,'review-waiting');
 for(const g of careerDue.slice(0,2))add('career','Review '+g.title,'Career target '+g.due,25,g.due<at?87:67,'career:'+g.id);
 for(const g of goalDue.slice(0,2))add('goals','Review '+g.title,'Annual goal target '+g.due,20,g.due<at?86:66,'goal:'+g.id);
 if(studyMinutes<career.weeklyMinutes&&careerOpen.length)add('career','Schedule a short learning session',(career.weeklyMinutes-studyMinutes)+' study minutes remain to your weekly target.',Math.min(30,career.weeklyMinutes-studyMinutes),60,'study:'+week);
 for(const h of unchecked.slice(0,2))add('habits',h.title,'Custom habit scheduled today; no completed check-in recorded.',10,55,'habit:'+h.id+':'+at);
 if(milestones.length)add('goals','Work on '+milestones[0].milestone.title,'Open Q'+quarter+' milestone in '+goalYear+' life plan.',25,58,'milestone:'+milestones[0].milestone.id);
 if(!annual.length)add('goals','Choose one annual priority','No open goals in the focus year '+goalYear+'.',10,20,'goal-start:'+goalYear);
 if(!careerOpen.length)add('career','Choose one learning goal','No open career goals recorded.',10,15,'career-start');
 if(!dueHabits.length)add('habits','Review your habit schedule','No custom habits scheduled today; this may be a rest day.',5,10,'habit-start');
 add('personal','Pause and plan the next step','A short planning break is optional; avoid overloading the day.',5,5,'reflect:'+at);
 return {signals,candidates:candidates.sort((a,b)=>b.weight-a.weight).slice(0,12).map(({weight,...r})=>r)};
}
function coUpdate(s,b,at,snapshot){
 const check=(v,msg='Check your entry.')=>ensure(v,msg,400);
 const text=(v,n,required=false)=>{check(typeof v==='string'&&v.trim().length<=n&&(!required||v.trim()),'Check the text length.');return v.trim()};
 const a=s.actions.find(x=>x.id===b.id);
 if(b.action==='add'||b.action==='edit'){
  if(b.action==='add')check(s.actions.length<1000,'Action history limit reached.');else ensure(a,'Action not found.',404);
  check(typeof b.date==='string'&&validDay(b.date)&&b.date<=coShift(at,30)&&b.date>=(b.action==='edit'?coShift(at,-90):at),'Choose today or a date within the next 30 days. Past actions can be edited for 90 days.');
  check(Number.isInteger(b.minutes)&&b.minutes>=1&&b.minutes<=240,'Enter 1–240 minutes.');
  check(s.actions.filter(x=>x.date===b.date&&(b.action==='add'||x.id!==a.id)).length<3,'Choose no more than three focus actions per day.');
  const title=text(b.title,150,true);
  check(!s.actions.some(x=>x.date===b.date&&(b.action==='add'||x.id!==a.id)&&x.title.toLowerCase()===title.toLowerCase()),'This action already exists on that day.');
  const suggestion=b.action==='add'&&b.key?snapshot.candidates.find(x=>x.key===b.key):null;
  if(b.action==='add'&&b.key)check(suggestion,'This suggestion changed. Refresh the coach and try again.');
  if(b.action==='add'&&suggestion)check(!s.actions.some(x=>x.date===b.date&&x.key===suggestion.key),'This suggestion already exists on that day.');
  if(b.action==='edit'){
   check(!a.done||b.date<=at,'A completed action cannot be moved to a future day.');
   Object.assign(a,{title,date:b.date,minutes:b.minutes});
  }else s.actions.push({id:uuid(),title,date:b.date,minutes:b.minutes,source:suggestion?.source||'personal',key:suggestion?.key||'',done:false,created:at});
  return;
 }
 ensure(a,'Action not found.',404);
 if(b.action==='toggle'){check(a.date<=at,'Complete an action on or after its planned day.');check(typeof b.done==='boolean','Choose a completion state.');a.done=b.done;return}
 if(b.action==='remove'){s.actions=s.actions.filter(x=>x.id!==a.id);return}
 check(false,'Unknown action.');
}
async function coApi(c){
 ensure(['admin','adult','member'].includes(c.role),'Personal coaching requires planning access.');
 const at=day(c),s=await coRead(c);
 if(c.req.method==='GET')return json({...s,at,...await coSnapshot(c,at)});
 ensure(c.req.method==='POST','Invalid method.',405);
 ensure(c.req.headers.get('X-HQ-Version')===String(s.revision),'Your action plan changed on another device. Refresh and try again.',409);
 const b=await c.req.json(),snapshot=(b.action==='add'&&b.key||b.action==='batch')?await coSnapshot(c,at):{candidates:[]};
 if(b.action==='batch')coBatch(s,b,at,snapshot);
 else coUpdate(s,b,at,snapshot);
 const revision=s.revision+1,body=pack64(await crypt(c,coKey(c,revision),enc.encode(JSON.stringify({actions:s.actions}))));
 await guarded(c,'EXISTS(SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?) AND coalesce((SELECT revision FROM coach_profiles WHERE owner_id=?),0)=?',[c.uid,c.role,c.member.created_at,c.uid,s.revision],[
  stmt(c.db,'INSERT INTO coach_profiles(owner_id,revision,body) VALUES(?,?,?) ON CONFLICT(owner_id) DO UPDATE SET revision=excluded.revision,body=excluded.body',c.uid,revision,body)
 ]);
 return json({ok:true,revision});
}


// Apply reviewed plans atomically using the same validation and version guard as a single action.
function coBatch(s,b,at,snapshot){
 ensure(b.approved===true,'Review and approve the selected plan before saving.',400);
 ensure([1,7].includes(b.days)&&Number.isInteger(b.budget)&&b.budget>=10&&b.budget<=180,'Choose a valid planning window and daily minute budget.',400);
 ensure(Array.isArray(b.items)&&b.items.length>=1&&b.items.length<=b.days*3,'Select one or more actions within the daily limits.',400);
 const end=coShift(at,b.days-1),dates=new Set(),keys=new Set();
 for(const item of b.items){
  ensure(item&&typeof item==='object'&&typeof item.date==='string'&&validDay(item.date)&&item.date>=at&&item.date<=end,'Choose a date within the reviewed window.',400);
  ensure(typeof item.key==='string'&&item.key.length<=300,'Invalid source reference.',400);
  if(item.key){
   ensure(!keys.has(item.key)&&!s.actions.some(x=>x.key===item.key&&x.date>=at&&x.date<=end),'A source suggestion is already planned in this window.',400);
   keys.add(item.key);
  }
  coUpdate(s,{action:'add',title:item.title,date:item.date,minutes:item.minutes,key:item.key},at,snapshot);
  dates.add(item.date);
 }
 for(const date of dates)ensure(s.actions.filter(a=>a.date===date).reduce((n,a)=>n+a.minutes,0)<=b.budget,'The reviewed day exceeds your chosen focus-minute budget.',400);
}
