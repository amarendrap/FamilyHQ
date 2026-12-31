// Each view is derived from the current signed-in member's authorized records.
// Personal choices hold opaque occurrence references, never copies of plan details.
let dyDate='',dyWho='',dyFilter='All',dyLimit=12;
const dyLabels={week:'Family week',board:'Family board',kitchen:'Kitchen',journey:'Travel planner',family:'Family plans',assistant:'Assistant',automations:'Automations',calendar:'Calendar',reports:'Reports',chores:'Chore chart',groceries:'Grocery list',meals:'Meal planner',education:'Education',schedule:'Family calendar',routines:'Daily routines',finance:'Family finances',care:'Home & garage',health:'My health',drafts:'My drafts'};
const dyAllowed=k=>Object.hasOwn(dyLabels,k)&&state.member.role!=='teen'&&(
 ['finance','health','care'].includes(k)?!!state[k]&&['admin','adult'].includes(state.member.role):
 k==='journey'?!!state.travel:k==='drafts'?writable('routines'):true);
const dyShortcuts=()=>[...new Set(state.reminders?.home?.shortcuts||['week','kitchen','board','journey'])].filter(dyAllowed).slice(0,4);
const dyStart=()=>state.reminders?.home?.start==='dashboard'?'dashboard':'today';
const dyDays=()=>Array.from({length:7},(_,i)=>dateOffset(i));
const dyRef=x=>[x.board?'b':x.step?'s':x.trip?'t':x.parent?'p':'r',x.parent||x.id,...(x.step?[x.step]:x.trip?[x.id]:[]),x.due].join('|');
const dyType=x=>x.board?x.category||'Family board':x.step?'Plan step':x.trip?'Trip stop':x.parent?'Pickup':({education:'School',schedule:'Calendar',celebrations:'Celebration',meals:x.category||'Meal',routines:'Routine',vehicles:'Vehicle',trips:'Trip',home:'Maintenance'})[x.module]||md(x.module)[1];
const dyMinutes=x=>Number(x.duration||x.minutes)||30;
const dyScope=x=>!x.privateEvent&&!noShare(x.module)&&!done(x)&&x.due&&!isBill(x.module)&&x.module!=='groceries'&&(x.board||allowed(x.module));
const dyShared=['routines','schedule','education','meals','celebrations'];
const dyPrintable=x=>dyShared.includes(x.module)&&!x.privateEvent&&!x.board&&!x.projected&&!x.trip&&!x.step&&x.status!=='In review';
function dySources(){
 if(state.member.role==='teen')return [];
 const records=state.records.filter(x=>!x.privateEvent&&!noShare(x.module)&&allowed(x.module));
 return [...records,...fpEvents(records),...bdEvents()].filter(dyScope)
}
function dyOccurrence(x,date){
 if(x.board)return x.due===date?x:null;
 return projection(x,date)
}
function dyRow(x){
 const ref=dyRef(x),time=x.time||'',who=fpPerson(x.assignee);
 return {ref,title:x.title,due:x.due,time,who,name:x.assignee?.trim()||'',label:dyType(x),
  start:time?tmin(time):null,minutes:dyMinutes(x),preview:!!x.projected,
  module:x.module,review:x.status==='In review',clash:false,printable:dyPrintable(x),
  source:x.board?'board':x.step?'step':x.trip?'trip':x.parent?'pickup':'record',
  id:x.id,parent:x.parent||'',step:x.step||'',repeat:x.repeat||'None',readonly:!!x.readOnly}
}
function dyRows(sources,date){
 return sorted(sources.map(x=>dyOccurrence(x,date)).filter(Boolean)).map(dyRow)
}
function dyBuild(date,who='',now=fpCurrentMinutes()){
 const dates=dyDays(),first=dates[0],day=dates.includes(date)?date:first,at=dates.indexOf(day);
 const sources=dySources(),week=dates.map(d=>dyRows(sources,d));
 const late=sorted(sources.filter(x=>x.due<first&&x.status!=='In review')).map(dyRow);
 const people=new Map();
 for(const x of week.flat().concat(late))if(x.who&&!people.has(x.who))people.set(x.who,x.name);
 const person=people.has(who)||who==='*'?who:'';
 const matches=x=>!person||(person==='*'?!x.who:x.who===person);
 const rows=week[at],before=at?week[at-1]:dyRows(sources,dayPlus(first,-1));
 // Only compare assigned, timed commitments. A prior-day overnight event
 // can overlap today even though it is not displayed again.
 const last=new Map();
 for(const [list,shift] of [[before,-1440],[rows,0]]){
  for(const x of list){
   if(!x.who||!x.time||x.review)continue;
   const start=x.start+shift,finish=start+x.minutes,prev=last.get(x.who);
   if(prev&&prev.finish>start){x.clash=true;prev.row.clash=true}
   if(!prev||finish>prev.finish)last.set(x.who,{row:x,finish})
  }
 }
 const all=rows.concat(at?[]:late),visible=rows.filter(matches),overdue=late.filter(matches);
 const priorities=(state.reminders?.priorities||[]).find(p=>p.date===day)?.refs||[];
 const focus=priorities.map(ref=>all.find(x=>x.ref===ref)).filter(Boolean);
 const timed=visible.filter(x=>x.time),todo=visible.filter(x=>!x.time),clashes=visible.filter(x=>x.clash);
 const tabs={All:visible,Timed:timed,'To-dos':todo,...(at?{}:{Overdue:overdue})};
 const next=timed.find(x=>!x.review&&(at>0||x.start+x.minutes>now));
 return {day,first,dates,at,person,people,now,all,visible,overdue,focus,tabs,next,clashes,
  counts:week.map(list=>list.filter(matches).length)}
}
// Availability uses the previous night, shared commitments and the signed-in
// person's private busy intervals. Only free start/end times leave this helper.
function dySlots({date,person='',length,from,until,exclude=''},now=fpCurrentMinutes()){
 const mins=Number(length),first=today();
 if(!dyDays().includes(date)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(from)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(until)||!Number.isInteger(mins)||mins<5||mins>720||until<=from)return [];
 const start=Math.max(tmin(from),date===first?Math.ceil(now/5)*5:0),end=tmin(until);
 if(start+mins>end)return [];
 const busy=[];
 const personal=(state.health?.busy||[]).map(x=>({due:x.date,time:x.time,duration:x.duration,privateEvent:true}));
 const hidden=state.records.filter(x=>noShare(x.module)||x.privateEvent);
 const sources=dySources().concat(hidden,personal);
 for(const i of [-1,0]){
  const d=dayPlus(date,i);
  for(const s of sources){
   if(!s.time||s.status==='In review')continue;
   const x=dyOccurrence(s,d);
   if(!x||exclude&&dyRef(x)===exclude)continue;
   if(!x.privateEvent&&!noShare(x.module)&&person&&x.assignee&&fpPerson(x.assignee)!==person)continue;
   const t=tmin(x.time)+1440*i;
   busy.push({start:t,finish:t+dyMinutes(x)})
  }
 }
 const ranges=asOpenRanges(busy.sort((a,b)=>a.start-b.start),start,end,mins);
 return ranges.map(g=>({start:clock(g.start),end:clock(g.start+mins),until:clock(g.end)}))
}
function dySheetText(rows,names=false){
 const lines=[];let day='';
 for(const x of rows.filter(x=>x.printable&&dyPrintable(x)&&x.source!=='step'&&!x.preview)){
  if(day!==x.due){day=x.due;lines.push(dateLabel(day))}
  lines.push('□  '+[x.time?twelve(x.time):'Anytime',x.title,names?x.name:''].filter(Boolean).map(s=>String(s).replace(/[\r\n\t]+/g,' ')).join('  ·  '))
 }
 return lines.join('\n')
}
function dyMovable(x){
 return x.source==='record'&&!x.preview&&!x.readonly&&writable(x.module)&&x.repeat==='None'&&['routines','schedule','education'].includes(x.module)&&
  !state.records.find(r=>r.id===x.id)?.calendarKey
}
