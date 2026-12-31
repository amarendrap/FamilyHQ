// Pure productivity calculations shared by the worker and UI.
const coSources={personal:'Personal action',tasks:'Task center',habits:'Habits & routines',career:'Career & learning',goals:'Life goals'};
function coShift(d,n){const x=new Date(d+'T12:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
function coActionStats(actions,from,to,at){
 const list=actions.filter(x=>x.date>=from&&x.date<=to),elapsed=list.filter(x=>x.date<=at);
 return {scheduled:list.length,done:elapsed.filter(x=>x.done).length,elapsed:elapsed.length,minutes:list.reduce((n,x)=>n+x.minutes,0),percent:elapsed.length?Math.round(elapsed.filter(x=>x.done).length*100/elapsed.length):null};
}
function coPrompt(data){
 const s=data.signals;
 return 'Help me create a realistic personal productivity plan for the next 7 days starting '+data.at+'. Use these aggregate indicators from my private Family HQ planner:\n'+
 'Personal tasks today: '+s.tasksToday+' open, '+s.tasksDone+' completed; overdue open tasks from last 14 days: '+s.overdueTasks+'. Known planned personal task minutes today: '+s.taskMinutes+'.\n'+
 'Custom habits today: '+s.habitsDone+' of '+s.habitsDue+' checked in; no check-ins should be invented.\n'+
 'Study minutes logged this Monday–Sunday week: '+s.studyMinutes+' of '+s.studyTarget+' target. Open career goals with targets due within 30 days (including overdue): '+s.careerDue+'.\n'+
 'Annual goals in focus year '+s.goalYear+': '+s.goalActive+' open; '+s.goalDue+' target dates due within 30 days including overdue; '+s.milestonesOpen+' open milestones in focus quarter.\n'+
 'My coach action plan today: '+data.actions.filter(a=>a.date===data.at).length+' of maximum 3 actions. Suggest at most three achievable daily priorities, realistic short study or focus blocks, one weekly review, and a way to handle unfinished actions without guilt. Ask for actual constraints if missing; do not assume calendar availability or infer medical, financial or workplace details. Provide an editable plan only. Do not mark anything complete or create commitments without my approval.';
}

// Generate a bounded preview from current suggestions. No calendar reservations or writes.
const apFocuses=['Balanced','Personal tasks','Habits','Career & learning','Life goals','Family planning'];
const apSource={tasks:'Personal tasks',habits:'Habits',career:'Career & learning',goals:'Life goals',family:'Family planning',personal:'Personal action'};
function apBuild(data,config,familyCount=0){
 const {days,budget,focus}=config,at=data.at,end=coShift(at,days-1);
 const buckets=Array.from({length:days},(_,i)=>{
  const date=coShift(at,i),existing=data.actions.filter(x=>x.date===date);
  return {date,existing:existing.length,existingMinutes:existing.reduce((n,x)=>n+x.minutes,0),items:[],free:Math.max(0,budget-existing.reduce((n,x)=>n+x.minutes,0))};
 });
 const already=new Set(data.actions.filter(x=>x.date>=at&&x.date<=end&&x.key).map(x=>x.key));
 const candidates=data.candidates.filter(x=>!already.has(x.key)).map(x=>({...x}));
 if(familyCount>0&&!data.actions.some(x=>x.date>=at&&x.date<=end&&x.title.toLowerCase()==='review household priorities'))candidates.push({source:'family',title:'Review household priorities',reason:familyCount+' authorized agenda occurrences in the selected window; review dates and owners.',minutes:15,key:''});
 const priority=source=>apSource[source]===focus?0:1;
 if(focus!=='Balanced')candidates.sort((a,b)=>priority(a.source)-priority(b.source));
 // Balanced uses the existing coach's priority ranking, cycling through each source before a second item.
 if(focus==='Balanced'){
  const seen=new Set(),first=[],rest=[];
  for(const x of candidates){if(seen.has(x.source))rest.push(x);else{seen.add(x.source);first.push(x)}}
  candidates.splice(0,candidates.length,...first,...rest);
 }
 for(const x of candidates){
  // Habit check-ins are suggested for today only; do not assume future schedules.
  const eligible=buckets.filter(b=>b.existing+b.items.length<3&&b.free>=x.minutes&&(x.source!=='habits'||b.date===at)&&
   !data.actions.some(a=>a.date===b.date&&a.title.toLowerCase()===x.title.toLowerCase())&&!b.items.some(a=>a.title.toLowerCase()===x.title.toLowerCase()));
  if(!eligible.length)continue;
  // Prefer earlier dates for overdue/today tasks; spread other work across lightly loaded days.
  const b=x.source==='tasks'||x.source==='habits'?eligible[0]:eligible.sort((a,b)=>(a.existing+a.items.length)-(b.existing+b.items.length)||b.free-a.free||a.date.localeCompare(b.date))[0];
  b.items.push({title:x.title,date:b.date,minutes:x.minutes,key:x.key,source:x.source,reason:x.reason});b.free-=x.minutes;
 }
 return buckets;
}
function apPrompt(data,config,buckets){
 const count=buckets.reduce((n,b)=>n+b.items.length,0),minutes=buckets.reduce((n,b)=>n+b.items.reduce((m,x)=>m+x.minutes,0),0);
 return 'Help me refine a private '+config.days+'-day action plan beginning '+data.at+'. My preferred focus: '+config.focus+'. My daily focus budget is '+config.budget+' minutes, not verified calendar availability. The preview has '+count+' suggested actions totaling '+minutes+' minutes. Suggest a realistic balance, no more than three actions per day, and ask me about missing commitments. Do not assume personal details, health needs or financial information. Return suggestions only; do not change any records.';
}
