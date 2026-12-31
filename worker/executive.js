// Read-only aggregate endpoint. No raw titles, notes, health readings, or source IDs.
async function exTaskRows(c,from,to){
 const list=await rows(c.db,'SELECT * FROM daybook_weeks WHERE owner_id=? AND week>=? AND week<=? ORDER BY week',c.uid,pdMonday(from),pdMonday(to));
 const result=[];
 for(const row of list){
  const bytes=Uint8Array.from(atob(row.body),s=>s.charCodeAt(0));
  const d=JSON.parse(dec.decode(await crypt(c,pdKey(c,row.week,row.revision),bytes,true)));
  for(const [date,entry] of Object.entries(d.days||{}))if(date>=from&&date<=to)for(const t of entry.tasks||[])result.push({date,done:!!t.done});
 }
 return result;
}
function exHabitPeriod(book,span){
 let done=0,total=0;
 for(let date=span.start;date<=span.end;date=exShift(date,1))for(const h of book.habits)if(htScheduled(h,date)){total++;if(book.checks[h.id]?.[date])done++}
 return {done,total};
}
function exStudyPeriod(book,span){
 const entries=book.sessions.filter(x=>x.date>=span.start&&x.date<=span.end);
 return {minutes:entries.reduce((n,x)=>n+x.minutes,0),sessions:entries.length};
}
function exHealthPeriod(logs,span){
 const days=new Set(),bp=new Set(),sleep=new Set(),steps=new Set(),activity=new Set();
 for(const l of logs){
  if(l.date<span.start||l.date>span.end)continue;
  if(Object.keys(whMetrics).some(k=>l[k]!=null))days.add(l.date);
  if(l.sys!=null&&l.dia!=null)bp.add(l.date);
  if(l.sleep!=null)sleep.add(l.date);
  if(l.steps!=null)steps.add(l.date);
  if(l.active!=null)activity.add(l.date);
 }
 return {days:days.size,bp:bp.size,sleep:sleep.size,steps:steps.size,activity:activity.size};
}
async function exHealth(c,span){
 if(!trusted(c))return null;
 const row=await stmt(c.db,'SELECT revision,body FROM health_profiles WHERE owner_id=?',c.uid).first();
 try{
  const data=row?await whUnseal(c,c.uid+':'+row.revision,row.body):whBlank();
  return {now:exHealthPeriod(data.logs,span),previous:exHealthPeriod(data.logs,span.previous)};
 }catch{return {unavailable:true}}
}
async function exApi(c,u){
 ensure(['admin','adult','member'].includes(c.role),'Personal executive dashboard requires planning access.');
 ensure(c.req.method==='GET','Read-only dashboard.',405);
 const days=Number(u.searchParams.get('days')||7),at=day(c),year=Number(u.searchParams.get('year')||Math.max(2027,Number(at.slice(0,4))));
 ensure([7,30].includes(days)&&Number.isInteger(year)&&year>=2026&&year<=2040,'Choose a 7- or 30-day period and a valid plan year.',400);
 const history=u.searchParams.get('review')==='1',reviewSpans=history?lrSpans(at):[],span=exSpan(at,days),week=exSpan(exShift(pdMonday(at),-1),7),past=exShift(at,-30),future=exShift(at,30),[tasks,habits,career,life,coach,health]=await Promise.all([exTaskRows(c,[span.previous.start,week.previous.start,past,...reviewSpans.map(s=>s.previous.start)].sort()[0],future),htRead(c),crRead(c),lgRead(c),coRead(c),exHealth(c,span)]);
 const period=s=>({tasks:exCountRows(tasks,s),focus:exCountRows(coach.actions,s),habits:exHabitPeriod(habits,s),study:exStudyPeriod(career,s)});
 const now=period(span),previous=period(span.previous),currentWeek={start:pdMonday(at),end:at};
 const currentCareer=career.goals.filter(g=>!['Completed','Paused'].includes(g.status));
 const goals=life.goals.filter(g=>g.year===year&&!['Completed','Paused'].includes(g.status));
 const due=records=>records.filter(g=>g.due&&g.due<=exShift(at,30)).length;
 const overdue=records=>records.filter(g=>g.due&&g.due<at).length;
 const annual=lgMetrics(life.goals,year);
 return json({at,span,year,now,previous,execution:exScore(now),previousExecution:exScore(previous),
  career:{active:currentCareer.length,certified:career.goals.filter(g=>g.kind==='Certification'&&g.status==='Completed').length,due:due(currentCareer),overdue:overdue(currentCareer),weekMinutes:exStudyPeriod(career,currentWeek).minutes,weekTarget:career.weeklyMinutes},
  annual:{...annual,due:due(goals),overdue:overdue(goals),reviews:life.reviews.filter(x=>x.year===year).length},
  weekly:{span:week,now:period(week),previous:period(week.previous)},
  ...(history?{reviewHistory:reviewSpans.map(s=>({span:s,now:period(s),previous:period(s.previous)}))}:{}),
  upcoming:{tasks:exDueBuckets(tasks.filter(t=>!t.done),at,past),focus:exDueBuckets(coach.actions.filter(t=>!t.done),at,past),career:exDueBuckets(currentCareer.map(g=>({date:g.due})),at),goals:exDueBuckets(goals.map(g=>({date:g.due})),at)},
  attention:{tasksOverdue:tasks.filter(t=>t.date>=span.start&&t.date<at&&!t.done).length,focusOverdue:coach.actions.filter(x=>x.date>=span.start&&x.date<at&&!x.done).length},
  health});
}
