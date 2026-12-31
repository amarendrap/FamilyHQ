// Only member-owned templates are read/written through the encrypted reminder profile.
function wfClock(c,stamp){return new Intl.DateTimeFormat('sv-SE',{timeZone:c.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(stamp))}
async function wfUpdate(c,data,input,stamp){
 ensure(loRole(c.role),'Planning access required.',403);
 const all=data.workflows||[],old=all.find(w=>w.id===input.id),at=day(c,stamp);
 if(input.action==='save-workflow'){
  ensure(old||(!input.id&&all.length<20),'Workflow missing or 20-workflow limit reached.',400);
  const {title,frequency,start,time,notify,steps}=input;
  ensure(typeof title==='string'&&title.trim()&&title.length<=100&&wfFrequencies.includes(frequency)&&typeof notify==='boolean','Check the name and schedule.',400);
  ensure(typeof start==='string'&&validDay(start)&&start<=exShift(at,365)&&(start>=at||old?.start===start)&&validClock(time),'Choose a valid starting date and time.',400);
  ensure(frequency!=='Weekdays'||![0,6].includes(wfWeekday(start)),'Choose a weekday starting date.',400);
  ensure(Array.isArray(steps)&&steps.length>=1&&steps.length<=6,'Choose one to six steps.',400);
  const names=new Set((await rows(c.db,"SELECT name FROM members WHERE role<>'disabled'")).map(m=>m.name)),seen=new Set();
  const clean=steps.map(s=>{
   ensure(s&&typeof s.title==='string'&&s.title.trim()&&s.title.length<=150&&wfModules.includes(s.module)&&canWrite(c.role,s.module),'Check each step title and section.',400);
   ensure(Number.isInteger(s.offset)&&s.offset>=0&&s.offset<=6&&typeof s.time==='string'&&(!s.time||validClock(s.time))&&typeof s.assignee==='string'&&s.assignee.length<=100&&(!s.assignee||names.has(s.assignee))&&[0,1,3,7].includes(s.lead),'Check step dates, times, assignments and reminders.',400);
   const key=JSON.stringify([s.module,s.title.trim().toLowerCase(),s.offset,s.time,s.assignee]);ensure(!seen.has(key),'Remove duplicate steps.',400);seen.add(key);
   return {title:s.title.trim(),module:s.module,offset:s.offset,time:s.time,assignee:s.assignee,lead:s.lead}
  });
  const w={id:old?.id||uuid(),title:title.trim(),frequency,start,time,notify,steps:clean,enabled:old?.enabled??true,lastSlot:old?.lastSlot||'',history:old?.history||[]};
  data.workflows=[w,...all.filter(x=>x.id!==w.id)];return {}
 }
 ensure(old,'Workflow not found.',404);
 if(input.action==='pause-workflow'||input.action==='resume-workflow'){
  old.enabled=input.action==='resume-workflow';return {}
 }
 if(input.action==='remove-workflow'){data.workflows=all.filter(w=>w!==old);return {}}
 const status=wfStatus(old,at,wfClock(c,stamp));
 ensure(status.slot&&input.slot===status.slot&&input.base===at,'This workflow occurrence changed. Refresh and review again.',409);
 ensure(input.action==='run-workflow'||input.action==='skip-workflow','Unknown workflow action.',400);
 ensure(input.action!=='skip-workflow'||old.frequency!=='Manual','Manual workflows do not need skipping.',400);
 const entry={slot:status.slot,base:at,action:input.action==='run-workflow'?'Draft prepared':'Skipped',stamp};
 let ops=[],guard='',args=[];
 if(input.action==='run-workflow'){
  const items=cleanPlanItems(c,wfItems(old,at));
  const active=await stmt(c.db,'SELECT count(*) AS n FROM planner_drafts WHERE owner_id=? AND expires>?',c.uid,stamp).first();
  ensure(active.n<20,'Your private inbox is full. Review or discard a draft before preparing another.',409);
  const id=uuid(),body=pack64(await crypt(c,'draft:'+c.uid+':'+id,enc.encode(JSON.stringify({title:old.title,source:'Workflow',items,text:''}))));
  entry.draftId=id;
  ops=[stmt(c.db,'INSERT INTO planner_drafts VALUES (?,?,?,?,?)',id,c.uid,body,stamp,stamp+7*86400000)];
  guard=' AND (SELECT count(*) FROM planner_drafts WHERE owner_id=? AND expires>?)<20';args=[c.uid,stamp]
 }
 old.lastSlot=status.slot;old.history=[entry,...old.history].slice(0,12);
 return {ops,guard,args}
}
