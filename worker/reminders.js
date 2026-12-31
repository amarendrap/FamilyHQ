// Personal settings and reminder decisions stay separate from shared records and backups.
const reminderOwner="EXISTS(SELECT 1 FROM members WHERE uid=? AND role=? AND role<>'disabled')";
const reminderKey=c=>'reminders:'+c.uid+':'+c.role;
async function reminderProfile(c){
 const p=await stmt(c.db,'SELECT * FROM reminder_profiles WHERE owner_id=? AND role=?',c.uid,c.role).first();
 const deviceKey=(await sign(c,'device-alert:'+c.uid)).slice(0,18);
 if(!p)return {revision:'new',prefs:{},marks:[],cards:[],deviceKey};
 const bytes=Uint8Array.from(atob(p.body),s=>s.charCodeAt(0));
 const data=JSON.parse(dec.decode(await crypt(c,reminderKey(c),bytes,true)));
 return {...data,revision:p.revision,deviceKey}
}
function validClock(t){return typeof t==='string'&&t.length===5&&planTime(t)}
function reminderPrefs(b){
 const o={};
 for(const k of ['morning','evening','start','end']){
  ensure(validClock(b[k]),'Choose a valid time.',400);o[k]=b[k]
 }
 ensure(o.morning<o.evening,'Morning must be earlier than evening.',400);
 for(const k of ['quiet','daily','nightly','sunday','personal'])o[k]=b[k]===true;
 ensure(!o.quiet||o.start!==o.end,'Choose different quiet hours.',400);
 ensure([0,15,30,60,120].includes(b.follow),'Select a follow-up interval.',400);
 o.follow=b.follow;
 return o
}
async function updateReminders(c){
 const input=await c.req.json();
 if(input.action==='calendar')return syncCalendar(c,input);
 if(['save-card','tested','remove-card'].includes(input.action))ensure(canWrite(c.role,'routines'),'Planning access required.');
 const {revision,...data}=await reminderProfile(c);
 ensure(input.version===revision,'Your reminders changed. Refresh before trying again.',409);
 const stamp=Date.now();let extra={};
 data.marks=data.marks.filter(x=>x.keep>stamp);
 switch(input.action){
 // The encrypted member profile owns these choices. Never persist labels,
 // notes, dollar amounts or assignees from the agenda in a priority.
 case 'save-workflow':case 'pause-workflow':case 'resume-workflow':case 'remove-workflow':case 'run-workflow':case 'skip-workflow':{
  extra=await wfUpdate(c,data,input,stamp);break
 }
 case 'start-page':{
  const {start,shortcuts}=input;
  const safe=['week','board','kitchen','journey','family','assistant','automations','calendar','reports','chores','groceries','meals','education','schedule','routines'];
  if(trusted(c))safe.push('finance','care','health');
  if(canWrite(c.role,'routines'))safe.push('drafts');
  ensure((['today','dashboard'].includes(start)||['myday','life-os'].includes(start)&&canWrite(c.role,'routines'))&&Array.isArray(shortcuts)&&shortcuts.length<=4&&new Set(shortcuts).size===shortcuts.length&&shortcuts.every(k=>safe.includes(k)),'Choose a start page and up to four different shortcuts.',400);
  data.home={start,shortcuts};break
 }
 case 'life-os':{
  ensure(loRole(c.role),'Planning access required.',403);
  const {mode,pins,home}=input,safe=loTools.filter(t=>loToolRole(t,c.role)).map(t=>t[0]);
  ensure(loModes.includes(mode)&&Array.isArray(pins)&&pins.length<=6&&new Set(pins).size===pins.length&&pins.every(k=>safe.includes(k))&&typeof home==='boolean','Choose a planning horizon and up to six available tools.',400);
  data.lifeOS={mode,pins};
  if(home||data.home?.start==='life-os')data.home={...(data.home||{shortcuts:['week','kitchen','board','journey']}),start:home?'life-os':'myday'};
  break
 }
 case 'life-review':{
  ensure(loRole(c.role),'Planning access required.',403);
  const {week,focus}=input,history=data.lifeReviews||[],old=history.find(x=>x.week===week);
  ensure(typeof week==='string'&&validDay(week)&&week===pdMonday(week)&&week<pdMonday(day(c))&&(old||lrSpans(day(c)).some(s=>s.start===week)),'Choose a completed review week.',400);
  ensure(lrFocus.includes(focus),'Choose a focus area.',400);
  const entry={week,focus};
  for(const [k,max] of [['win',300],['obstacle',300],['step',300]]){
   ensure(typeof input[k]==='string'&&input[k].length<=max,'Keep each reflection within 300 characters.',400);
   entry[k]=input[k].trim()
  }
  ensure(entry.step,'Enter one concrete next step.',400);
  ensure(old||history.length<52,'52 saved reviews: edit an existing review or remove one before adding another.',400);
  entry.savedAt=new Date(stamp).toISOString();
  data.lifeReviews=[entry,...history.filter(x=>x.week!==week)].sort((a,b)=>b.week.localeCompare(a.week));break
 }
 case 'remove-life-review':{
  ensure(loRole(c.role),'Planning access required.',403);
  ensure(typeof input.week==='string'&&(data.lifeReviews||[]).some(x=>x.week===input.week),'Saved review not found.',404);
  data.lifeReviews=data.lifeReviews.filter(x=>x.week!==input.week);break
 }
 case 'priorities':{
  const {date,refs}=input,first=day(c);
  const withinWeek=d=>typeof d==='string'&&validDay(d)&&d>=first&&Date.parse(d)-Date.parse(first)<7*86400000;
  ensure(withinWeek(date)&&Array.isArray(refs)&&refs.length<=3&&new Set(refs).size===refs.length,'Pick up to three different priorities for a day in the next week.',400);
  for(const ref of refs){
   ensure(typeof ref==='string'&&/^(?:[rbp]\|[a-f0-9-]{36}|[st]\|[a-f0-9-]{36}\|[a-f0-9-]{36})\|\d{4}-\d{2}-\d{2}$/.test(ref),'Invalid priority reference.',400);
   const due=ref.slice(-10);
   ensure(validDay(due)&&(due===date||date===first&&due<date),'Priority date has changed.',400)
  }
  const days=(data.priorities||[]).filter(x=>withinWeek(x.date)&&x.date!==date);
  if(refs.length)days.push({date,refs});
  data.priorities=days;break
 }
 case 'preferences':data.prefs=reminderPrefs(input);break;
 case 'ack':case 'restore':case 'snooze':{
  const {key,until,action}=input;
  ensure(typeof key==='string'&&/^[a-z0-9:._|-]{1,230}$/i.test(key),'Invalid reminder.',400);
  data.marks=data.marks.filter(x=>x.key!==key);
  if(action!=='restore'){
   if(action==='snooze')ensure(Number.isSafeInteger(until)&&until>stamp&&until<=stamp+31*86400000,'Pick a future time within 31 days.',400);
   data.marks.push({key,until:action==='ack'?0:until,keep:stamp+400*86400000})
  }
  data.marks=data.marks.slice(-1500);break
 }
 case 'save-card':{
  const id=input.id||uuid(),prev=data.cards.find(x=>x.id===id);
  ensure(prev||(!input.id&&data.cards.length<20),'Card missing or 20-card limit reached.',400);
  const card={id};
  for(const [k,max] of [['title',90],['phrase',120],['words',300]]){
   const s=input[k];ensure(typeof s==='string'&&s.trim()&&s.length<=max,'Check the routine name, phrase and announcement.',400);
   card[k]=s.trim()
  }
  ensure(['Voice','Daily','Weekdays','Weekends','Sunday'].includes(input.trigger),'Choose a trigger.',400);
  card.trigger=input.trigger;card.time=input.trigger==='Voice'?'':input.time;
  ensure(card.trigger==='Voice'||validClock(card.time),'Choose a trigger time.',400);
  card.tested=!!prev?.tested&&Object.keys(card).every(k=>card[k]===prev[k]);
  data.cards=[card,...data.cards.filter(x=>x.id!==id)];break
 }
 case 'tested':case 'remove-card':{
  const card=data.cards.find(x=>x.id===input.id);
  ensure(card,'Card missing.',404);
  if(input.action==='tested')card.tested=!card.tested;
  else data.cards=data.cards.filter(x=>x!==card);
  break
 }
 default:ensure(false,'Unknown reminder action.',400)
 }
 delete data.deviceKey;
 const token=uuid(),payload=pack64(await crypt(c,reminderKey(c),enc.encode(JSON.stringify(data))));
 const cond=revision==='new'?'NOT EXISTS(SELECT 1 FROM reminder_profiles WHERE owner_id=?)':'EXISTS(SELECT 1 FROM reminder_profiles WHERE owner_id=? AND revision=?)';
 await guarded(c,reminderOwner+' AND '+cond+(extra.guard||''),[c.uid,c.role,c.uid,...(revision==='new'?[]:[revision]),...(extra.args||[])],[...(extra.ops||[]),
  stmt(c.db,'INSERT INTO reminder_profiles VALUES (?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET role=excluded.role,revision=excluded.revision,body=excluded.body',c.uid,c.role,token,payload)
 ]);
 return json({...data,revision:token,deviceKey:(await sign(c,'device-alert:'+c.uid)).slice(0,18)})
}
// Calendar reconciliation is explicit. Never accept a target module, arbitrary record id or deletion from a file.
async function syncCalendar(c,b){
 ensure(canWrite(c.role,'schedule'),'Calendar editing access required.');
 ensure(Array.isArray(b.events)&&b.events.length>0&&b.events.length<=35,'Select 1–35 events.',400);
 const existing=await rows(c.db,"SELECT id,data,updated_at FROM records WHERE module='schedule'");
 const byKey=new Map(),slots=new Set(),ops=[],batch=new Set();
 for(const row of existing){
  const x=JSON.parse(row.data);
  if(x.calendarKey)byKey.set(x.calendarKey,{...row,x});
  if(!x.trashed&&!closed(x)&&x.status!=='Cancelled')slots.add(sameSlot('schedule',x))
 }
 let added=0,updated=0,skipped=0;
 for(const v of b.events){
  ensure(typeof v.key==='string'&&/^[a-f0-9]{64}$/.test(v.key)&&!batch.has(v.key),'Check calendar identifiers.',400);batch.add(v.key);
  const prior=byKey.get(v.key);
  ensure((prior?.updated_at||'')===v.version,'The calendar changed. Read the file again.',409);
  ensure(!prior||(!prior.x.trashed&&!closed(prior.x)&&prior.x.status!=='Cancelled'),'Closed activities cannot be changed by import.',409);
  const [eventData]=cleanPlanItems(c,[{module:'schedule',title:v.title,due:v.due,time:v.time||'',duration:v.duration,repeat:v.repeat}]);
  ensure(validDay(eventData.due),'A date is required.',400);
  const slot=sameSlot('schedule',{...eventData,assignee:prior?.x.assignee});
  if(slots.has(slot)&&(!prior||sameSlot('schedule',prior.x)!==slot)){skipped++;continue}
  slots.add(slot);
  const id=prior?.id||uuid(),stamp=new Date(Math.max(Date.now(),prior?Date.parse(prior.updated_at)+1:0)).toISOString();
  const d={...(prior?.x||{status:'Planned',remind:'0',category:'Calendar import'}),calendarKey:v.key,title:eventData.title,due:eventData.due,time:eventData.time||'',duration:eventData.duration||'',repeat:eventData.repeat||'None'};
  if(prior){
   if(d.due!==prior.x.due||d.repeat!==prior.x.repeat)delete d.anchor;
   ops.push(stmt(c.db,'UPDATE records SET data=?, updated_at=? WHERE id=?',JSON.stringify(d),stamp,id));updated++
  }else{ops.push(stmt(c.db,"INSERT INTO records VALUES (?,'schedule',?,?,?)",id,JSON.stringify(d),stamp,stamp));added++}
  ops.push(event(c,id,'schedule',prior?'updated':'created'))
 }
 if(ops.length){
  ops.push(change(c,'imported calendar','schedule'));
  const sig=existing.map(r=>[r.id,r.updated_at]).sort((a,b)=>a[0]<b[0]?-1:1);
  const check="(SELECT json_group_array(json_array(id,updated_at)) FROM (SELECT id,updated_at FROM records WHERE module='schedule' ORDER BY id))=?";
  await guarded(c,reminderOwner+' AND '+check,[c.uid,c.role,JSON.stringify(sig)],ops)
 }
 return json({added,updated,skipped})
}
