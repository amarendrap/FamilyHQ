// Private dashboard data never enters the activity feed or shared backup.
const pdKey=(c,week,revision)=>'daybook:'+c.uid+':'+week+':'+revision;
async function pdRead(c,week){
 const row=await stmt(c.db,'SELECT * FROM daybook_weeks WHERE owner_id=? AND week<=? ORDER BY week DESC LIMIT 1',c.uid,week).first();
 if(!row)return {week,revision:0,days:{},config:pdDefaults()};
 const bytes=Uint8Array.from(atob(row.body),s=>s.charCodeAt(0));
 const data=JSON.parse(dec.decode(await crypt(c,pdKey(c,row.week,row.revision),bytes,true)));
 // Carry only preferences into an unstarted week.
 return row.week===week?{week,revision:row.revision,...data}:{week,revision:0,days:{},config:data.config}
}
function pdChange(s,b,at){
 const check=(v,msg='Check your entry.')=>ensure(v,msg,400);
 const str=(v,n,req=false)=>{
  check(typeof v==='string'&&v.trim().length<=n&&(!req||v.trim()),'Check the text and length.');
  return v.trim()
 };
 const int=(v,min,max)=>{check(Number.isInteger(v)&&v>=min&&v<=max,'Choose a value in range.');return v};
 const {date,action}=b;
 check(typeof date==='string'&&validDay(date)&&pdMonday(date)===s.week,'Check the day.');
 const d=s.days[date]||{},tasks=d.tasks||[];
 if(['water','mood','habit','care','check'].includes(action))check(date<=at,'Log progress on or after the day.');
 switch(action){
  case 'goal':d.goal=str(b.text,120);break;
  case 'note':d.note=str(b.text,1500);break;
  case 'mood':check(['Great','Good','Meh',''].includes(b.value));d.mood=b.value;break;
  case 'water':d.water=int(b.value,0,s.config.cups);break;
  case 'habit':case 'care':{
   const i=int(b.index,0,action==='habit'?4:2);
   d[action]=(d[action]||0)^(1<<i);break
  }
  case 'config':{
   const labels=(a,n)=>{check(Array.isArray(a)&&a.length===n);return a.map(x=>str(x,42,true))};
   const cups=int(b.cups,1,12);
   check(!Object.values(s.days).some(z=>z.water>cups),'Lower the recorded count first or choose a higher target.');
   s.config={cups,habits:labels(b.habits,5),care:labels(b.care,3)};break
  }
  case 'priorities':{
   if(b.reset===true){delete d.top;break}
   check(Array.isArray(b.refs)&&b.refs.length<=3&&new Set(b.refs).size===b.refs.length);
   for(const ref of b.refs){
    check(typeof ref==='string'&&/^(?:[mrpb]\|[a-f0-9-]{36}|[st]\|[a-f0-9-]{36}\|[a-f0-9-]{36})\|\d{4}-\d{2}-\d{2}$/.test(ref)&&ref.endsWith('|'+date));
    if(ref.startsWith('m|'))check(tasks.some(t=>t.id===ref.split('|')[1]))
   }
   d.top=b.refs;break
  }
  case 'starter':{
   check(!tasks.length,'This day already has personal tasks.');
   d.tasks=pdSuggestions.map(([title,minutes])=>({id:uuid(),title,minutes,time:'',done:false}));break
  }
  case 'task':case 'remove':case 'check':case 'task-status':{
   const old=tasks.find(t=>t.id===b.id);
   if(action!=='task'||b.id)ensure(old,'Task changed. Reopen the dashboard.',409);
   if(action==='check'){old.done=!old.done;break}
   if(action==='task-status'){
    check(['Planned','In progress','Waiting','Done'].includes(b.status),'Choose a valid status.');
    check(b.status!=='Done'||date<=at,'Complete this task on or after its date.');
    old.done=b.status==='Done';
    if(!old.done)old.phase=b.status;
    break
   }
   if(action==='remove'){
    d.tasks=tasks.filter(t=>t!==old);
    if(d.top)d.top=d.top.filter(ref=>ref!=='m|'+old.id+'|'+date);
    break
   }
   check(old||tasks.length<36,'You can add up to 36 personal tasks a day.');
   check(b.time===''||validClock(b.time),'Enter a valid time.');
   const item={title:str(b.title,120,true),minutes:int(b.minutes,0,1440),time:b.time};
   if('category' in b)item.category=str(b.category,60);
   if('priority' in b){check(['High','Normal','Low'].includes(b.priority),'Choose a valid priority.');item.priority=b.priority}
   if('status' in b){check(['Planned','In progress','Waiting','Done'].includes(b.status),'Choose a valid status.');check(b.status!=='Done'||date<=at,'Complete this task on or after its date.');item.done=b.status==='Done';if(!item.done)item.phase=b.status}
   if(old)Object.assign(old,item);
   else {
    const id=uuid();
    d.tasks=[...tasks,{id,done:false,...item}];
    if(b.pin===true&&tasks.length===0)d.top=['m|'+id+'|'+date]
   }
   break
  }
  default:check(false,'Unknown dashboard change.')
 }
 if(action!=='config')s.days[date]=d
}
async function pdApi(c,week){
 ensure(['admin','adult','member'].includes(c.role),'My day requires planning access.');
 ensure(validDay(week)&&week>='1900-01-01'&&week<='2100-12-31'&&pdMonday(week)===week,'Choose a valid week.',400);
 const s=await pdRead(c,week);
 if(c.req.method==='GET')return json(s);
 ensure(c.req.method==='POST','Invalid method.',405);
 ensure(c.req.headers.get('X-HQ-Version')===String(s.revision),'Your day changed on another device. Refresh and try again.',409);
 pdChange(s,await c.req.json(),day(c));
 const revision=s.revision+1;
 const body=pack64(await crypt(c,pdKey(c,week,revision),enc.encode(JSON.stringify({config:s.config,days:s.days}))));
 await guarded(c,'EXISTS(SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?) AND coalesce((SELECT revision FROM daybook_weeks WHERE owner_id=? AND week=?),0)=?',
  [c.uid,c.role,c.member.created_at,c.uid,week,s.revision],[
   stmt(c.db,'INSERT INTO daybook_weeks(owner_id,week,revision,body) VALUES(?,?,?,?) ON CONFLICT(owner_id,week) DO UPDATE SET revision=excluded.revision,body=excluded.body',c.uid,week,revision,body)
  ]);
 return json({...s,revision})
}
