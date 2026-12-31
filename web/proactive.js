// On-device analysis. Personal events reserve time without contributing
// titles, notes or assignees to the shared agenda or ChatGPT requests.
const paBtn=(label,action,key='',css='')=>button(label,'pa-'+action,'data-key="'+esc(key)+'"',css);
const paCount=(n,unit)=>n+' '+unit+(n===1?'':'s');
const paLength=n=>n<60?n+' min':Math.floor(n/60)+'h'+(n%60?' '+n%60+'m':'');
const paWhen=x=>[dateLabel(x.due),x.time&&twelve(x.time),x.assignee].filter(Boolean).join(' · ');
const paMin=x=>Number(x.duration||x.minutes)||(x.time?30:0);

function paSchedule(minute=fpCurrentMinutes(),dates=asPeriod('week')){
 const first=dates[0],work=[],blocked=[],people=new Map(),pairs=[];
 const board=bdEvents().filter(x=>x.status!=='In review');
 const records=state.records.filter(x=>!done(x)&&x.due&&!isBill(x.module)&&(x.module!=='documents'||unlocked()));
 const reservations=(state.health?.busy||[]).map(x=>({...x,due:x.date,privateEvent:true,module:'wellness'}));
 const source=[...records,...fpEvents(),...board,...reservations];
 const now=minute+Math.round((Date.parse(today())-Date.parse(first))/86400000)*1440;
 for(let i=-1;i<dates.length;i++){
  const date=dayPlus(first,i);
  for(const rec of source){
   // The board generates its next duty on approval. Do not project its rotation.
   const x=rec.board?(rec.due===date?rec:null):projection(rec,date);
   if(!x)continue;
   const hidden=noShare(x.module)||x.privateEvent,len=paMin(x),start=x.time?i*1440+tmin(x.time):null;
   const row={...x,clash:false,len,start,finish:start==null?null:start+len,who:fpPerson(x.assignee)};
   if(start!=null&&start+len>now)blocked.push(hidden?{start,finish:start+len,hidden:true}:row);
   if(i<0||hidden)continue;
   work.push(row);
   if(!row.who)continue;
   if(!people.has(row.who))people.set(row.who,{name:x.assignee.trim(),total:0,unknown:0,items:[]});
   const p=people.get(row.who);
   p.total+=len;p.unknown+=Number(!len);p.items.push(row)
  }
 }
 blocked.sort((a,b)=>a.start-b.start);
 let more=false;
 for(let i=0;i<blocked.length&&!more;i++){
  const a=blocked[i];if(!a.who)continue;
  for(let j=i+1;j<blocked.length&&blocked[j].start<a.finish;j++){
   const b=blocked[j];if(b.who!==a.who)continue;
   if(pairs.length>=40){more=true;break}
   pairs.push({a,b,minutes:Math.min(a.finish,b.finish)-b.start})
  }
 }
 function free(day,len=30,from=540,to=1200){
  const i=dates.indexOf(day);if(i<0||day<today())return [];
  const base=i*1440;
  return asOpenRanges(blocked,Math.max(base+from,Math.ceil(now/15)*15),base+to,len)
   .map(x=>({due:day,time:clock(x.start-base),available:x.end-x.start}))
 }
 const sortedWork=sorted(work);
 const late=sorted(source.filter(x=>x.due&&x.due<first&&!x.privateEvent&&!noShare(x.module)&&!done(x)));
 for(const {a,b} of pairs){a.clash=b.clash=true}
 return {dates,work:sortedWork,late,pairs,more,free,people:[...people.values()].sort((a,b)=>b.total-a.total||b.items.length-a.items.length),
  tomorrow:sortedWork.filter(x=>x.due===dates[1]),unassigned:sortedWork.filter(x=>!x.who)}
}
function paIdeas(s){
 const planned=new Set(s.work.map(x=>fpPerson(x.title)));
 const ideas=[];
 for(const d of s.dates.filter(d=>asDow(d)>=5)){
  for(const i of [0,2,1,4,3]){
   const [title,,duration]=fpIdeas[i];
   if(planned.has(fpPerson(title)))continue;
   const slot=s.free(d,duration,i===4?1020:540,i===4||i===3?1200:960)[0];
   if(slot){ideas.push({...slot,duration,title,i});planned.add(fpPerson(title));break}
  }
 }
 return ideas
}
function paStudy(s){
 const task=s.work.find(x=>x.due>today()&&(x.module==='education'||x.board&&['Homework','Exam'].includes(x.category))&&!x.projected&&!/^Study · /.test(x.title));
 if(!task)return [];
 const title=('Study · '+task.title).slice(0,160);
 const existing=s.work.filter(x=>x.title===title&&x.who===task.who&&x.due<task.due).length;
 if(existing>=3)return [];
 const dates=s.dates.filter(d=>d<task.due&&!s.work.some(x=>x.due===d&&x.title===title&&x.who===task.who));
 const rows=[];
 for(const d of dates){
  const gap=s.free(d,25,asDow(d)<5?960:600,1200)[0];
  if(gap)rows.push({title,module:'schedule',due:d,time:gap.time,duration:25,assignee:task.assignee||'',description:['Review the material. Write down one question.','Practise a few examples without notes.','Check your work and explain one idea out loud.'][rows.length+existing]});
  if(rows.length+existing===3)break
 }
 return rows
}
function paPrep(s){
 const seen=new Set([...s.late,...s.work].map(x=>fpPerson(x.title))),rows=[];
 for(const x of s.tomorrow){
  if((x.projected&&x.module==='routines')||/^(Prep|Study) · /.test(x.title))continue;
  let tip='Check the time, what to bring and who is going.';
  if(x.module==='trips')tip='Review the route, packing list and departure time.';
  else if(x.module==='meals')tip='Check the ingredients and set aside what you need.';
  else if(x.module==='education'||['Homework','Exam'].includes(x.category))tip='Pack the materials and check the school instructions.';
  else if(x.module==='celebrations')tip='Check replies, timing and anything to bring.';
  else if(x.module==='groceries')tip='Check what’s already at home and update the shopping list.';
  else if(x.category==='Pickup'||x.driver)tip='Confirm the pickup location, time and driver.';
  const title=('Prep · '+x.title).slice(0,160);
  if(seen.has(fpPerson(title)))continue;
  seen.add(fpPerson(title));
  rows.push({title,module:'routines',due:today(),assignee:x.assignee||'',description:paWhen(x)+' · '+tip})
 }
 return rows
}
function paMoney(){
 if(!cashAccess()||!state.finance)return null;
 const end=today(),m=end.slice(0,7),f=finSummary(m),prev=finMonthStep(m,-1);
 const day=Math.min(+end.slice(-2),+finEnd(prev).slice(-2)),suffix='-'+String(day).padStart(2,'0');
 const old=finTotals(prev+'-01',prev+suffix),current=finTotals(m+'-01',m+suffix);
 const changes=new Map();
 for(const [period,which] of [[old,'last'],[current,'paid']])for(const x of period.lines){
  if(x.kind!=='Expense'||x.voided)continue;
  const k=finKey(x.category);
  if(!changes.has(k))changes.set(k,{category:x.category,last:0,paid:0});
  changes.get(k)[which]+=x.amount
 }
 const trend=[...changes.values()].map(x=>({...x,diff:x.paid-x.last})).sort((a,b)=>b.diff-a.diff);
 const comparable=old.lines.some(x=>x.kind==='Expense')&&current.lines.some(x=>x.kind==='Expense');
 const projected=f.paid+f.futureOut,room=f.limit==null?null:f.limit-projected;
 const over=f.categories.filter(x=>x.limit!=null&&x.spent+x.pending>x.limit);
 const left=Number(finEnd(m).slice(-2))-Number(end.slice(-2))+1;
 return {f,day,projected,room,over,left,trend,comparable,delta:current.paid-old.paid}
}
function paSavings(){
 const m=paMoney();if(!m)return asNote('Household adults can review private spending here.');
 const {f,projected,room,over,trend,left,comparable,day,delta}=m;
 let html=asHead('Spending check',finLabel(f.m)+' · '+finCur()+' · Adults only')+
 asNums(asNum(finAmt(f.paid),'Recorded'),asNum(finAmt(f.futureOut),'Planned outflows'),asNum(finAmt(projected),'Combined'));
 if(room!=null)html+=asLine(finAmt(Math.abs(room))+(room<0?' over the monthly plan':' left in the monthly plan'),room<0?'Review optional purchases and upcoming bills before committing more.':'That works out to '+finAmt(Math.floor(room/left))+' a day across the remaining '+paCount(left,'day')+', including today.',paBtn('Budget','budget'),room<0?'as-warn':'');
 else html+=asLine('No monthly limit yet','Set a limit to compare payments and planned expenses with your budget.',paBtn('Set budget','budget'));
 html+=asNote('Includes scheduled bills and allowances this month. Excludes older unpaid items, savings transfers and any costs you haven’t entered. This is a budget estimate, not an account balance.');
 if(f.earlier.some(x=>!x.incoming))html+=asLine('Check earlier obligations',finAmt(finSum(f.earlier.filter(x=>!x.incoming)))+' still open before this month.',asBtn('Reminders','alerts'));
 if(over.length)html+='<h3>Above category limits</h3>'+over.map(x=>asLine(x.name,finAmt(x.spent)+' recorded and '+finAmt(x.pending)+' planned against '+finAmt(x.limit),'<b>'+esc(finAmt(x.spent+x.pending-x.limit))+' over</b>','as-warn')).join('');
 html+='<h3>Changes since last month</h3>';
 if(comparable){
  html+=asNote('Comparing days 1–'+day+' of both months. Recorded payments are '+(delta?finAmt(Math.abs(delta))+(delta>0?' higher.':' lower.'):'unchanged.'));
  html+=trend.filter(x=>x.diff).slice(0,6).map(x=>asLine(x.category,finAmt(x.last)+' last month · '+finAmt(x.paid)+' this month','<b>'+esc((x.diff>0?'+':'−')+finAmt(Math.abs(x.diff)))+'</b>')).join('');
  const up=trend[0];
  if(up?.diff>0)html+=asLine('Review '+up.category.toLowerCase()+' first','The increase is '+finAmt(up.diff)+'. Check for a one-time purchase or an earlier bill date before changing the budget.',asTopic('money','Payments'))
 }else html+=asNote('Add payments for both months to compare the same days. Missing records are left out.');
 const boundary=dateOffset(7);
 if(boundary.slice(0,7)!==f.m){
  const crossing=finPending(boundary.slice(0,7)).planned.filter(x=>!x.incoming&&x.date<=boundary);
  if(crossing.length)html+=asLine('Early next month',finAmt(finSum(crossing))+' planned through '+formatDate(boundary)+'. Excluded from this month’s total.',olBtn('View','month',boundary.slice(0,7)))
 }
 const renew=olRenewals().filter(x=>x.due<=dateOffset(30));
 if(renew.length)html+=asLine('Check renewals and subscriptions',paCount(renew.length,'renewal')+' within 30 days or overdue. Check the dates and any cancellation terms.',olGo('Review','Bills & cover'));
 return html+asActions(asTopic('meals','Plan low-cost meals'),asTopic('money','Spending'),paPromptBtn('savings'))
}
function paStrip(){
 const s=paSchedule(),n=s.work.filter(x=>x.due===today()).length;
 const stats=[paCount(n,'plan')+' today',(s.more?'40+ overlaps':paCount(s.pairs.length,'overlap'))+' in 7 days',s.tomorrow.length+' tomorrow'];
 return '<section class="pa-strip"><span class="pa-icon">'+lineIcon('assistant',23)+'</span><div><b>Daily brief</b><div>'+esc(stats.join(' · '))+'</div></div><div class="inline">'+(asEdit()?paBtn('Capture','capture'):'')+paBtn('Open brief','brief','','primary')+'</div></section>'
}
function paSignal(icon,title,line,action='',color=''){
 return '<div class="pa-signal"><span class="pa-icon '+color+'">'+lineIcon(icon,20)+'</span><div><b>'+esc(title)+'</b><p>'+esc(line)+'</p></div>'+action+'</div>'
}
function paBrief(){
 const s=paSchedule(),m=paMoney(),todayRows=s.work.filter(x=>x.due===today()),n=s.pairs.length;
 const now=fpCurrentMinutes();
 const up=todayRows.find(x=>x.time&&x.start>=now)||todayRows.find(x=>!x.time);
 const issues=[];
 if(state.health?.due.length)issues.push(paSignal('health','Private reminders',state.health.due.length+' to review in My health.',pnav('Review','health')));
 if(n){
  const {a,b,minutes}=s.pairs[0];
  issues.push(paSignal('calendar',a.assignee+' has overlapping plans',dateLabel(b.due)+' · '+a.title+' and '+b.title+' overlap by '+paLength(minutes)+'.',asTopic('balance','Find a time'),'warm'))
 }
 if(s.late.length)issues.push(paSignal('routines',s.late.length+' past due',s.late[0].title+' · '+paWhen(s.late[0]),asJump(s.late[0]),'warm'));
 if(up)issues.push(paSignal('calendar',up.title,up.time?'Up next at '+twelve(up.time)+(up.assignee?' · '+up.assignee:''):'Due today'+(up.assignee?' · '+up.assignee:''),asJump(up)));
 const review=bdEvents().filter(x=>x.status==='In review');
 if(review.length)issues.push(paSignal('chores',paCount(review.length,'task')+' ready for review',review[0].title+' · '+bdName(review[0]),asJump(review[0])));
 const care=hgEvents().filter(x=>x.due<=dateOffset(Math.max(7,Number(x.remind)||0)));
 if(care.length)issues.push(paSignal('home',care[0].title,dateLabel(care[0].due)+' · Home & garage'+(care.length>1?' · '+(care.length-1)+' more':''),asJump(care[0]),'sand'));
 const stock=kExpiring(),fresh=stock.filter(kFresh),past=stock.length-fresh.length;
 if(past)issues.push(paSignal('groceries',past+' past the listed date','Check '+stock.filter(x=>!kFresh(x)).slice(0,3).map(x=>x.name).join(', ')+'. Excluded from meal ideas.',kOpen('Pantry','Check stock'),'warm'));
 if(fresh.length){
  const keys=new Set(fresh.map(pantryKey));
  const rec=kitchenBook().filter(r=>r.lines.some(l=>keys.has(pantryKey(l)))).sort((a,b)=>a.mins-b.mins)[0];
  issues.push(paSignal('meals','Use soon · '+fresh.slice(0,3).map(x=>x.name).join(', '),rec?'Try '+rec.name+' ('+rec.mins+' min) with '+rec.lines.filter(l=>keys.has(pantryKey(l))).map(x=>x.name).join(', ')+'.':'Check these items within three days when you plan meals.',rec?kBtn('Recipe','view',rec.id??rec.index):kOpen('Pantry','Pantry'),'sand'))
 }
 if(m){
  const through=dateOffset(7);
  const nextMonth=through.slice(0,7)===m.f.m?[]:finPending(through.slice(0,7)).planned;
  const bills=m.f.planned.concat(m.f.earlier,nextMonth).filter(x=>!x.incoming&&x.date<=through);
  const change=m.comparable&&m.delta!==0?finAmt(Math.abs(m.delta))+(m.delta>0?' more':' less')+' paid than days 1–'+m.day+' last month.':'';
  if(m.room<0||m.over.length||bills.length||change)issues.push(paSignal('finance',m.room<0?finAmt(-m.room)+' over plan with scheduled costs':m.over.length?m.over.length+' above category limits':'Spending check',[change,bills.length?finAmt(finSum(bills))+' open through '+formatDate(through)+'.':''].filter(Boolean).join(' ')||'Compare recorded payments and upcoming costs with your limits.',asTopic('savings','Review costs'),m.room<0||m.over.length?'warm':''))
 }
 if(allowed('documents')){
  const docs=unlocked()?state.records.filter(x=>x.module==='documents'&&!done(x)&&x.due&&x.due<=dateOffset(90)):null;
  if(docs?.length)issues.push(paSignal('documents',paCount(docs.length,'document')+' to check','Past due or due within 90 days. Open renewals to see details.',asTopic('renew','Renewals'),'sand'));
 }
 const prep=paPrep(s),study=paStudy(s),idea=paIdeas(s)[0];
 let next='';
 if(s.tomorrow.length)next+=paSignal('note','Get ready for tomorrow',s.tomorrow.slice(0,3).map(x=>(x.time?twelve(x.time)+' · ':'')+x.title).join(' / '),prep.length&&asEdit()?paBtn('Prep list','prep'):asTopic('tomorrow','Tomorrow'));
 if(study.length)next+=paSignal('education','Make time for '+study[0].title.slice(8),paCount(study.length,'study block')+' of 25 minutes before the deadline. First option is '+paWhen(study[0])+'.',asEdit()?paBtn('Study blocks','study'):asTopic('school','Study plan'),'lilac');
 if(idea)next+=paSignal('family',idea.title,paWhen(idea)+' · '+idea.duration+' min free on the current schedule.',asEdit()?asBtn('Plan outing','gap',[idea.due,idea.time,idea.i].join('|')):asTopic('weekend','Weekend'),'sand');
 if(!issues.length)issues.push(paSignal('check','No urgent flags','Check the day’s schedule or bring in a new notice.',asTopic('today','View today')));
 const header='<div class="pa-metrics">'+[[todayRows.length,'Today','today'],[n+(s.more?'+':''),'Overlaps · 7 days','balance'],[s.tomorrow.length,'Tomorrow','tomorrow']].map(([value,title,key])=>'<button type="button" data-action="as-topic" data-key="'+key+'"><strong>'+esc(value)+'</strong>'+title+'</button>').join('')+'</div>';
 return asHead('Your daily brief',dateLabel(today())+' · '+(state.settings.timezone||'America/Toronto'))+header+'<h3>Check first</h3>'+issues.join('')+
 (next?'<h3>Plan ahead</h3>'+next:'')+asActions(asTopic('focus','Priority assistant'),asTopic('balance','Compare workloads'),asTopic('meeting','Meeting agenda'),m?asTopic('savings','Budget details'):'',paPromptBtn('brief'))+
 asNote('Updates here from your visible Family HQ records. Time suggestions allow 30 minutes for missing durations. Check untimed plans and other calendars first.')+
 (allowed('documents')&&!unlocked()?asActions(asTopic('renew','Unlock to check renewals')):'')
}
function paBalance(){
 const s=paSchedule(),max=Math.max(1,...s.people.map(x=>x.total));
 let html=asHead('Week balance',dateLabel(s.dates[0])+' – '+dateLabel(s.dates[6]))+
 asNums(asNum(s.work.length,'Plans'),asNum(s.unassigned.length,'Unassigned'),asNum(s.pairs.length+(s.more?'+':''),'Overlaps'));
 html+='<h3>Timing conflicts</h3>';
 html+=s.pairs.map(({a,b,minutes})=>{
  const alt=s.free(b.due,b.len).sort((x,y)=>Math.abs(tmin(x.time)-tmin(b.time))-Math.abs(tmin(y.time)-tmin(b.time)))[0];
  const detail=a.title+' ('+twelve(a.time)+') and '+b.title+' ('+twelve(b.time)+') overlap by '+paLength(minutes)+'.';
  const move=alt&&asEdit()&&!b.parent&&!b.projected&&!b.board&&(!b.repeat||b.repeat==='None')&&['schedule','routines'].includes(b.module)&&writable(b.module);
  return '<div class="pa-pair"><b>'+esc(a.assignee+' · '+dateLabel(b.due))+'</b><p>'+esc(detail)+'</p><p>'+esc(alt?'Possible start for '+b.title+' · '+twelve(alt.time)+' for '+paLength(b.len)+'.':'No separate opening between 9 am and 8 pm. Check another day.')+'</p>'+asActions(asJump(b),move?paBtn('Preview move','move',b.id+'|'+alt.time):'')+'</div>'
 }).join('')||asNote('No upcoming overlaps for the same assigned name.');
 html+='<h3>Time by person</h3>'+s.people.map(x=>'<details class="pa-person"><summary>'+esc(x.name)+' · '+esc(paLength(x.total))+' · '+paCount(x.items.length,'plan')+(x.unknown?' ('+x.unknown+' without length)':'')+'<span><i style="width:'+Math.round(100*x.total/max)+'%"></i></span></summary>'+x.items.map(y=>asLine(y.title,paWhen(y)+(y.len?' · '+paLength(y.len):''),asJump(y))).join('')+'</details>').join('');
 if(!s.people.length)html+=asNote('Assign plans by name to see the time split.');
 if(s.unassigned.length)html+='<details class="pa-person"><summary>Unassigned · '+s.unassigned.length+'</summary>'+s.unassigned.map(x=>asLine(x.title,paWhen(x),asJump(x))).join('')+'</details>';
 return html+asNote('Totals add planned minutes, including overlaps. Timed entries without a duration count as 30 minutes. Names are matched without regard to case. Private events block openings but stay out of totals. Only current board assignments count.')+asActions(asTopic('meeting','Meeting agenda'),paPromptBtn('balance'))
}
function paAgenda(s){
 const a=s.pairs[0],busy=s.people[0],first=s.unassigned[0],idea=paIdeas(s)[0];
 return [
 ['2 min · Start with a win','What went well this week? Let everyone name one thing.'],
 ['4 min · Sort out the calendar',a?'Can we move '+a.b.title+' on '+dateLabel(a.b.due)+' or arrange cover for '+a.a.assignee+'?':'Confirm pickups, rides and any appointments missing from the calendar.'],
 ['3 min · Share the work',[busy?.total?busy.name+' has '+paLength(busy.total)+' planned. Which task could someone take?':'Who needs help this week?',first?'Choose an owner for '+first.title+' ('+dateLabel(first.due)+').':''].filter(Boolean).join(' ')],
 ['3 min · Pick dinners',kExpiring().some(kFresh)?'Choose a meal using '+kExpiring().filter(kFresh).slice(0,3).map(x=>x.name).join(', ')+'.':'Pick two easy dinners and agree on a shopping day.'],
 ['3 min · Choose time together',idea?idea.title+' on '+paWhen(idea)+'? Agree on who will prepare.':'Choose an activity everyone can join. Confirm owners and due dates.']
 ]
}
function paMeeting(){
 const agenda=paAgenda(paSchedule());
 return asHead('Family meeting','15 minutes · A suggested agenda for the next seven days')+agenda.map(([t,p])=>asLine(t,p)).join('')+asActions(asEdit()?paBtn('Edit agenda','agenda','','primary'):'',asEdit()?paBtn('Schedule meeting','book'):'',paPromptBtn('meeting'))+asNote('Check the agenda before sharing. Drafts stay private until you choose to send or share them.')
}
const paPromptBtn=mode=>asEdit()?paBtn('Plan with ChatGPT','prompt',mode):'';
function paPrompt(mode){
 const s=paSchedule();
 const intro='Help us plan the next seven days. Ask for any details you need. Do not invent names, costs or commitments. ';
 if(mode==='savings')return 'Help identify optional household costs to review. Ask for broad categories and a spending goal. Suggest three practical changes without assuming any savings or requesting account details.';
 if(mode==='meeting')return asSamples.review+' Use short questions and end with owners and due dates.';
 const loads=s.people.map((x,i)=>'Person '+(i+1)+' · '+x.items.length+' plans, '+x.total+' estimated minutes').join('\n');
 return (intro+'We have '+s.pairs.length+(s.more?'+':'')+' upcoming same-person overlaps and '+s.unassigned.length+' unassigned plans. '+(mode==='balance'?'Suggest a fairer division of work.':'Suggest three priorities, tomorrow’s prep and a no-cost family activity.')+'\n'+loads).slice(0,4900)
}
