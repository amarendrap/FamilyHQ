// Deterministic household answers. These functions never call a model or a network.
const asTopics={
 write:['Write a message','note'],brief:['Daily brief','assistant'],focus:['Priority assistant','check'],balance:['Week balance','week'],meeting:['Family meeting','family'],savings:['Spending check','finance'],
 today:['Today','calendar'],week:['Plan my week','week'],weekend:['Weekend ideas','family'],meals:['Dinner ideas','meals'],school:['Study plan','education'],party:['Birthday plans','celebrations'],travel:['Road trip','trips'],review:['Sunday review','reports'],money:['Spending','finance'],renew:['Renewals','documents']
};
const asEdit=()=>writable('routines');
const asBtn=(label,action,key='',cls='')=>button(label,'as-'+action,`data-key="${esc(key)}"`,cls);
const asTopic=(k,label='')=>asBtn(label||asTopics[k][0],'topic',k);
const asNote=s=>`<p class="as-note">${esc(s)}</p>`;
const asHead=(title,sub='')=>`<div class="as-heading"><h2>${esc(title)}</h2>${sub?asNote(sub):''}</div>`;
const asLine=(s,t='',control='',emph='')=>`<div class="as-line ${emph}"><div><b>${esc(s)}</b>${t?`<small>${esc(t)}</small>`:''}</div>${control}</div>`;
const asNum=(n,s,more='')=>`<div><b>${esc(n)}</b><span>${esc(s)}</span>${more?`<small>${esc(more)}</small>`:''}</div>`;
const asNums=(...xs)=>`<div class="as-numbers">${xs.join('')}</div>`;
const asActions=(...items)=>`<div class="inline as-actions">${items.join('')}</div>`;
const asPlanBtn=(s,k)=>asEdit()?asBtn(s,'prepare',k,'subtle'):'';
const asDow=d=>(new Date(d+'T12:00:00Z').getUTCDay()+6)%7;
function asIntent(raw){
 const s=raw.toLowerCase().trim();
 if(/\b(priority assistant|focus dashboard|what should i focus on|priority review)\b/.test(s))return 'focus';
 if(/\b(brief|briefing|prioriti[sz]e|what needs attention|prep for tomorrow|prepare for tomorrow)\b/.test(s))return 'brief';
 if(/\b(conflicts?|overlaps?|who is busy|week balance|workload|double.booked|reschedule|busiest)\b/.test(s))return 'balance';
 if(/\b(agenda|family meeting|check.in together)\b/.test(s))return 'meeting';
 if(/\b(cut costs|save money|reduce spending|savings|budget check|over budget|spending trend[s]?)\b/.test(s))return 'savings';
 if(/\b(capture|receipt|scan notice|import notice)\b/.test(s))return 'capture';
 if(/\b(pantry|fridge|food)\b/.test(s)&&/\b(expir\w*|use soon)\b/.test(s))return 'brief';
 if(/\b(passport|visa|visas|passports|renewals?|documents?|vault|licen[cs]e|health card|expir\w*)\b/.test(s))return 'renew';
 if(/\b(reply|repl(y|ies)|respond|response|email|e-mail|teacher note|note to|text|message|write|wording|invitation|invite|decline|thank)\b/.test(s))return 'write';
 if(/\b(weekly review|week in review|sunday review|recap|reflection|review (our|my|the|this) week)\b/.test(s))return 'review';
 if(/\b(spent|spending|spend|paid|expenses?)\b/.test(s))return 'money';
 if(/\b(birthdays?|party|celebrations?|rsvp|anniversary)\b/.test(s))return 'party';
 if(/\b(trips?|packing|itinerary|travel|vacation|tour|roadtrip|pack)\b/.test(s))return 'travel';
 if(/\b(meals?|dinners?|lunch(es)?|breakfast|vegetarian|pantry|cook|recipes?|food|eat)\b/.test(s))return 'meals';
 if(/\b(expenses?|grocery spending|spend\w*|spent|bills?|budget|finances?|utilities|paid|money|payments?)\b/.test(s))return 'money';
 if(/\b(study|learn|exam\w*|homework|school|assignments?|quiz|test prep)\b/.test(s))return 'school';
 if(/\b(weekend|saturday|sunday)\b/.test(s))return 'weekend';
 if(/\btomorrow\b/.test(s))return 'tomorrow';
 if(/\b(next week|following week)\b/.test(s))return 'next';
 if(/\b(weekly|week|conflicts?|overlaps?|free time|schedule|calendar)\b/.test(s)&&!/\btoday\b/.test(s))return 'week';
 if(/\b(today|tonight|overdue|priorities|next|due|morning|day|reminders?)\b/.test(s))return 'today';
 return 'custom'
}
function asPeriod(mode,d=today()){
 const w=asDow(d),monday=dayPlus(d,-w);
 let start=d,n=1;
 if(mode==='weekend'){start=dayPlus(monday,5);n=2}
 if(mode==='next'){start=dayPlus(monday,7);n=7}
 if(mode==='week')n=7;
 if(mode==='review'){start=monday;n=7}
 if(mode==='tomorrow')start=dayPlus(d,1);
 return Array.from({length:n},(_,i)=>dayPlus(start,i))
}
function asDayRows(d){
 const rows=agendaFor(d,true).filter(x=>!x.privateEvent&&!noShare(x.module)).map(x=>({...x,clash:false}));
 const timed=rows.filter(r=>r.time);
 for(const [i,x] of timed.entries())for(const y of timed.slice(i+1))if(x.assignee?.trim()&&fpPerson(x.assignee)===fpPerson(y.assignee)&&tmin(y.time)<tmin(x.time)+Number(x.duration||30)){x.clash=true;y.clash=true}
 return sorted(rows)
}
// Sorted intervals can include the previous day's overnight commitments.
function asOpenRanges(blocked,cursor,end,len){
 const gaps=[];
 for(const x of [...blocked,{start:end,finish:end}]){
  if(x.finish<=cursor)continue;
  const stop=Math.min(x.start,end);
  if(stop-cursor>=len)gaps.push({start:cursor,end:stop});
  cursor=Math.max(cursor,Math.ceil(x.finish/5)*5);if(cursor>=end)break
 }
 return gaps
}
function asGaps(rows,date,minute=fpCurrentMinutes()){
 if(date<today())return [];
 const times=xs=>xs.filter(x=>x.time).map(x=>({start:tmin(x.time),finish:tmin(x.time)+Number(x.duration||30)}));
 const carry=times(asDayRows(dayPlus(date,-1))).filter(x=>x.finish>1440).map(x=>({start:0,finish:x.finish-1440}));
 const blocked=carry.concat(times(rows).sort((a,b)=>a.start-b.start));
 return asOpenRanges(blocked,date===today()?Math.max(540,Math.ceil(minute/15)*15):540,1200,60).map(x=>({...x,date}))
}
function asOpenRows(){
 return sorted(state.records.concat(fpEvents()).filter(x=>!done(x)&&x.due&&!noShare(x.module)&&!x.privateEvent&&!isBill(x.module)))
}
function asJump(x){
 if(x.board)return bdButton('Review','view',x.id);
 if(x.care)return hgView(x,'Review');
 if(x.trip)return fpB('Trip','trip',x.parent,'Itinerary');
 if(x.parent||fpAreas[x.module])return fpB('View plan','open',x.parent||x.id);
 return button('View','edit',`data-id="${esc(x.id)}"`)
}
function asEvent(x){
 return asLine(x.title,[dateLabel(x.due),x.time&&twelve(x.time),x.assignee,x.projected?'Repeat preview':'',x.clash?'Overlap':''].filter(Boolean).join(' · '),asJump(x),x.clash?'as-warn':'')
}
function asTimeline(mode){
 const days=asPeriod(mode),weekend=mode==='weekend',single=days.length===1;
 const schedule=paSchedule(fpCurrentMinutes(),days);
 const dates=days.map(date=>({date,rows:schedule.work.filter(x=>x.due===date),gaps:schedule.free(date,60).map(x=>({date,start:tmin(x.time),end:tmin(x.time)+x.available}))}));
 const rows=dates.flatMap(x=>x.rows),conflicts=rows.filter(x=>x.clash),overdue=mode==='today'?asOpenRows().filter(x=>x.due<today()):[];
 const gaps=dates.flatMap(x=>x.gaps).sort((a,b)=>(b.end-b.start)-(a.end-a.start));
 const limit=weekend?3:2;
 const planned=new Set(rows.map(x=>fpPerson(x.title)));
 const ideas=[0,2,4,3,1,5].filter(n=>!planned.has(fpPerson(fpIdeas[n][0])));
 const title=({today:'Today at home',tomorrow:'Tomorrow’s plans',week:'The next seven days',next:'Next week',weekend:'This weekend'})[mode];
 const parts=dates.map(x=>{
  return asLine(dateLabel(x.date),x.rows.length?x.rows.slice(0,2).map(y=>(y.time?twelve(y.time)+' · ':'')+y.title).join('  /  ')+(x.rows.length>2?' and '+(x.rows.length-2)+' more':''):'Nothing scheduled',paBtn(x.rows.length?x.rows.length+' planned':'View day','day',x.date),x.rows.some(y=>y.clash)?'as-warn':'')
 }).join('');
 let html=asHead(title,days.map(dateLabel).filter((x,i)=>i===0||i===days.length-1).join(' – '))+
 asNums(asNum(rows.length,'Planned'),asNum(conflicts.length,'Items overlapping'),mode==='today'?asNum(overdue.length,'Overdue'):asNum(gaps.length,'Open windows'));
 if(overdue.length)html+='<h3>Needs attention</h3>'+overdue.slice(0,3).map(asEvent).join('')+(overdue.length>3?asBtn('All reminders','alerts'):'');
 if(!single&&conflicts.length)html+='<h3>Check these times</h3>'+conflicts.slice(0,4).map(asEvent).join('');
 html+=(single?'<h3>On the schedule</h3>'+(rows.map(asEvent).join('')||asNote('No shared plans on the calendar for this day.')):'<h3>Day by day</h3>'+parts);
 if(gaps.length)html+='<h3>Time together</h3>'+gaps.slice(0,limit).map(x=>{
  const fits=n=>fpIdeas[n][2]<=x.end-x.start&&(n!==4||x.start>=17*60)&&(![0,1,2].includes(n)||x.start<16*60);
  const index=weekend?ideas.findIndex(fits):-1;
  const key=index<0?'':ideas.splice(index,1)[0],idea=fpIdeas[key];
  const t=[dateLabel(x.date),twelve(clock(x.start))+' – '+twelve(clock(idea?x.start+idea[2]:x.end))].join(' · ');
  return asLine(idea?idea[0]:t,idea?t:'At least one hour open',asEdit()?asBtn(idea?'Plan it':'Add event','gap',[x.date,clock(x.start),key].join('|')):'')
 }).join('');
 html+=asNote('Includes visible board assignments. Private appointments block time without showing details. Open windows use 9 am to 8 pm, allow 30 minutes for missing durations and exclude untimed tasks. Check other calendars before committing.');
 return html+asActions(paBtn('Open day','day',days[0]),asPlanBtn('Plan with ChatGPT',mode))
}
function asReview(){
 const days=asPeriod('review'),start=days[0],end=today(),next=dayPlus(days[6],1);
 const completed=state.activity.filter(x=>x.action==='completed'&&x.day>=start&&x.day<=end&&!noShare(x.module)&&!isBill(x.module));
 const open=asOpenRows(),late=open.filter(x=>x.due<=end),nextWeek=asPeriod('next').flatMap(asDayRows);
 const pressure=nextWeek.filter(x=>x.clash),school=nextWeek.filter(x=>x.module==='education');
 const group=new Map();for(const x of completed)group.set(x.module,(group.get(x.module)||0)+1);
 const highlights=[...group].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([key,n])=>md(key)[1]+' · '+n);
 return asHead('Sunday family review',dateLabel(start)+' – '+dateLabel(end)+(end===days[6]?'':' · Week so far'))+
 asNums(asNum(completed.length,'Completions'),asNum(late.length,'Due or overdue'),asNum(pressure.length,'Overlaps next week'))+
 '<h3>What got done</h3>'+asNote(highlights.join('   /   ')||'No shared tasks marked complete this week yet.')+
 '<h3>Carry forward</h3>'+(late.slice(0,4).map(asEvent).join('')||asNote('No outstanding shared tasks through today.'))+
 '<h3>Agree on next week</h3>'+asLine(pressure.length?'Resolve overlapping plans':'Review the week together',nextWeek.length+' scheduled items from '+dateLabel(next)+', including '+school.length+' school items.',asTopic('next','Review'))+
 asLine('Choose dinners and a shopping day',kLow().length+' foods low on stock · '+kExpiring().length+' batches to check',asTopic('meals','Meals'))+
 (cashAccess()?asLine('Review household spending','See the private adult summary separately.',asTopic('money','View')):'')+
 asNote('This review counts completed household records. It leaves out bills, health and vault details.')+
 asActions(typeof rvB==='function'?rvB('Open Sunday review','review','','primary'):'',pbtn('Print review','print'),asPlanBtn('Plan with ChatGPT','review'))
}
function asSpending(){
 if(!cashAccess()||!state.finance)return asNote('Spending summaries are available to household adults only.');
 const end=today(),m=end.slice(0,7),start=m+'-01',prev=finMonthStep(m,-1),priorEnd=prev+'-'+(end.slice(-2)<finEnd(prev).slice(-2)?end.slice(-2):finEnd(prev).slice(-2));
 const total=finTotals(start,end),last=finTotals(prev+'-01',priorEnd);
 const paid=total.paid,diff=paid-last.paid,limit=finLimit(m),gap=limit-paid;
 const categories=new Map();
 for(const x of total.lines.filter(x=>x.kind==='Expense'))categories.set(x.category,(categories.get(x.category)||0)+x.amount);
 const top=[...categories].sort((a,b)=>b[1]-a[1]).slice(0,5);
 const bills=sorted(state.records.filter(x=>isBill(x.module)&&!done(x)&&x.due&&x.due<=dateOffset(7)));
 return asHead('Spending this month',finLabel(m)+' · '+finCur()+' · Adults only')+
 asNums(asNum(finAmt(paid),'Paid to date'),asNum(limit==null?'—':finAmt(Math.abs(gap)),limit==null?'No budget set':gap<0?'Over budget':'Budget left'),asNum(bills.length,'Due through '+formatDate(dateOffset(7))))+
 asNote(last.lines.some(x=>x.kind==='Expense')?finAmt(Math.abs(diff))+(diff>0?' higher':diff<0?' lower':' difference')+' compared with recorded payments from '+formatDate(prev+'-01')+' to '+formatDate(priorEnd)+'.':'No payments logged for the same period last month. There is no comparison yet.')+
 '<h3>Largest categories</h3>'+(top.map(([s,n])=>asLine(s,paid?Math.round(n*100/paid)+'% of payments':'',`<b>${finAmt(n)}</b>`)).join('')||asNote('No payments logged this month.'))+
 '<h3>Bills to review</h3>'+(bills.slice(0,5).map(x=>asLine(x.title,dateLabel(x.due)+(x.due<end?' · Overdue':''),`<b>${x.amount?money(x.amount):'No amount'}</b>`)).join('')||asNote('No bills due through '+dateLabel(dateOffset(7))+'.'))+
 asNote('Uses recorded payments after corrections. Unpaid bills and shopping estimates stay separate. No financial action is taken.')+
 asActions(pnav('Family finances','finance','subtle'),pnav('Payment reports','reports'),typeof miGo==='function'&&miAccess()?miGo('Money insights','Overview'):'')
}
function asRenewals(days=90,term=''){
 if(!allowed('documents'))return asNote('This section is available to approved adults only.');
 const head=asHead('Document renewals','Only visible while your vault is unlocked. Results stay in Family HQ.');
 if(!unlocked())return head+asActions(pnav('Open document vault','documents','primary'));
 const docs=state.records.filter(x=>x.module==='documents'&&!done(x));
 const matching=docs.filter(x=>!term||[x.title,x.category].some(y=>String(y||'').toLowerCase().replace(/license/g,'licence').includes(term)));
 const due=sorted(matching.filter(x=>x.due&&(!days||x.due<=dateOffset(days))));
 return head+asActions(...[30,60,90,180,365,0].map(n=>asBtn(n?n+' days':'All dates','horizon',n,days===n?'primary':'')))+
 asNote((term?'Matching “'+term+'” · ':'')+due.length+(days?' due through '+dateLabel(dateOffset(days)):' with renewal dates')+' · '+matching.filter(x=>!x.due).length+' without a date')+
 (due.map(x=>asLine(x.title,dateLabel(x.due)+(x.due<today()?' · Past due':''),button('Review','edit',`data-id="${x.id}"`))).join('')||asNote('No matching renewals in this period.'))+
 asActions(pnav('All documents','documents'),button('Lock vault','vault-lock'))
}
function asMealPlan(q){
 const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
 q=q.toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g,w=>String(words.indexOf(w)));
 const n=Number(q.match(/\b(?:family of|for|serves?)\s+(\d{1,2})\b(?!\s+(?:days?|dinners?|lunches|meals?|breakfasts?))/i)?.[1]||4);
 const count=Number(q.match(/\b([1-7])\s+(?:(?:vegetarian|vegan|plant.based|simple|quick|family)\s+)*(?:days?|dinners?|lunches|meals?|breakfasts?)\b/i)?.[1]||(/tonight|today|tomorrow/i.test(q)?1:7));
 const moneyLimit=cashAccess()?q.match(/(?:\$|(?:CAD|budget of|under)\s*)\s*(\d{1,6}(?:\.\d{1,2})?)/i)?.[1]||'':'';
 const slot=/lunch/i.test(q)?'Lunch':/breakfast/i.test(q)?'Breakfast':'Dinner';
 const diet=/vegan|plant.based/i.test(q)?'Plant-based':/egg.free|no eggs/i.test(q)?'Egg-free vegetarian':'Vegetarian';
 const start=/tomorrow/i.test(q)?dateOffset(1):/next week/i.test(q)?asPeriod('next')[0]:today();
 const v={start,days:String(count),slot,servings:String(Math.max(1,Math.min(n,16))),diet,cap:moneyLimit,pantry:'',exclude:'',useStock:true};
 const m=buildMenu(v);
 for(const x of m.slots)x.off=state.records.some(r=>r.module==='meals'&&!done(r)&&r.due===x.date&&r.category?.toLowerCase()===slot.toLowerCase()&&!r.assignee);
 return m
}
function asMeals(q){
 const m=asMealPlan(q),v=m.v,list=groceryRows(m).filter(x=>!x.skip);
 return asHead(v.diet+' · '+v.slot.toLowerCase()+' ideas',v.servings+' servings · '+v.days+' day'+(v.days==='1'?'':'s')+' · Uses available pantry stock')+
 m.slots.map(x=>{const r=chosenMeal(m,x);return asLine(x.off?'Already planned':r.name,dateLabel(x.date)+(x.off?'':' · '+r.mins+' min'),x.off?'':kBtn('Recipe','view',r.id??r.index))}).join('')+
 (cashAccess()?`<div class="notice bar-label">${menuEstimate(m)}</div>`:'')+
 asNote((list.length?list.length+' ingredient'+(list.length>1?'s':'')+' to buy. ':'No missing ingredients for the selected meals. ')+(cashAccess()?'Prices are editable estimates. ':'')+'Check allergies and adjust any exclusions before saving. Nothing has been added.')+
 asActions(asEdit()?asBtn('Review menu & list','menu','','primary'):'',kOpen('Pantry','View pantry'),asEdit()&&typeof wpBtn==='function'?wpBtn('Week planner','open'):'',asPlanBtn('Ask ChatGPT','meals'))
}
