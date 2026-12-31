// All shared panels derive from the already-authorized state; private aggregates are fetched separately.
let exData=null,exError='',exSeq=0,exDays=7,exYear=2027,exMode='Overview';
const exModes=['Overview','Personal performance','Household details','Weekly review & alerts'];
function exLeave(){exData=null;exError='';exSeq++}
async function exLoad(render=true){
 if(page!=='executive'||!pdAllowed())return;
 const seq=++exSeq,days=exDays,year=exYear;
 try{const data=await api('executive?days='+days+'&year='+year);if(seq!==exSeq||page!=='executive'||days!==exDays||year!==exYear)return;exData=data;exError=''}
 catch(e){if(seq!==exSeq||page!=='executive')return;exData=null;exError=e.message}
 if(render&&!modal.innerHTML)draw()
}
function exDateLabel(span){return formatDate(span.start)+' – '+formatDate(span.end)}
function exPercent(p){return p===null?'—':p+'%'}
function exPoints(a,b){return a===null||b===null?'No comparable baseline':a===b?'No change':(a-b>0?'+':'')+(a-b)+' pp vs prior'}
function exDelta(a,b,unit=''){return (a-b===0?'No change':(a-b>0?'+':'')+(a-b)+unit+' vs prior')}
function exFamily(span,at){
 const rec=state.records.filter(r=>allowed(r.module)&&!noShare(r.module)&&!isBill(r.module)&&!r.privateEvent);
 const ids=new Set(rec.map(r=>r.id)),open=rec.filter(r=>!done(r));
 const completed=s=>(state.activity||[]).filter(x=>x.action==='completed'&&ids.has(x.record_id)&&x.day>=s.start&&x.day<=s.end).length;
 const sources=dySources(),agenda=Array.from({length:7},(_,i)=>{const date=exShift(at,i);return {date,count:dyRows(sources,date).length}});
 return {open:open.length,overdue:open.filter(r=>r.due&&r.due<at).length,today:open.filter(r=>r.due===at).length,completed:completed(span),previous:completed(span.previous),agenda};
}
function exFin(at){
 if(!state.finance||!cashAccess()||!['admin','adult'].includes(state.member.role))return null;
 const month=at.slice(0,7),t=finTotals(month+'-01',at),posted=t.lines.filter(x=>!x.voided),income=posted.filter(x=>x.kind==='Income').length,expense=posted.filter(x=>x.kind==='Expense').length,limit=finLimit(month);
 const due=state.records.filter(r=>isBill(r.module)&&!done(r)&&r.due&&r.due<=at).length;
 return {month,income:t.income,paid:t.paid,net:t.net,incomeCount:income,expenseCount:expense,limit:limit>0?limit:null,due};
}
function exTravel(at){
 if(!state.travel)return null;
 const open=jtTrips().filter(r=>!done(r)&&(!(r.end||jtStart(r))||(r.end||jtStart(r))>=at));
 const next=open.filter(r=>jtStart(r)&&jtStart(r)>=at).sort((a,b)=>jtStart(a).localeCompare(jtStart(b)))[0];
 const pack=next?.tripItems?.filter(x=>x.kind==='pack')||[];
 const alertCount=cashAccess()&&['admin','adult'].includes(state.member.role)?jtAlerts().length:null;
 return {open:open.length,dated:open.filter(r=>jtStart(r)).length,next:next?{title:next.title,date:jtStart(next),days:Math.round((Date.parse(jtStart(next))-Date.parse(at))/864e5),packDone:pack.filter(x=>x.done).length,packTotal:pack.length}:null,alerts:alertCount};
}
function exHome(at){
 if(!state.care||!['admin','adult'].includes(state.member.role))return null;
 const all=hgAll().filter(x=>!x.archived),due=all.filter(x=>{const date=hgDue(x);return date&&date<=at}).length;
 return {items:all.length,due};
}
function exMetric(label,value,detail,delta='',tone=''){
 return '<div class="ex-metric '+tone+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small>'+(delta?'<small class="ex-delta">'+esc(delta)+'</small>':'')+'</div>';
}
function exSection(title,desc,content,nav=''){
 return '<section class="card ex-section"><div class="ex-section-head"><div><h2>'+esc(title)+'</h2>'+(desc?'<p class="small">'+esc(desc)+'</p>':'')+'</div>'+nav+'</div>'+content+'</section>';
}
function exRow(label,value){return '<div class="ex-row"><span>'+esc(label)+'</span><b>'+esc(value)+'</b></div>'}
function exCompRow(k,a,b){
 const p=exRatio(a.done,a.total),q=exRatio(b.done,b.total);
 const route={tasks:'task-center',focus:'coach',habits:'habits'}[k];
 return '<div class="ex-component"><div class="cr-line"><b>'+exLabels[k]+'</b><strong>'+exPercent(p)+'</strong></div>'+lgBar(p,exLabels[k]+' completion')+'<div class="ex-compare"><span>'+a.done+' / '+a.total+' · prior '+exPercent(q)+'</span><span>'+esc(exPoints(p,q))+'</span></div>'+pnav('Open source',route,'subtle')+'</div>';
}
function exHealthPanel(d,at){
 if(!d.health||!state.health||!['admin','adult'].includes(state.member.role))return '';
 if(d.health.unavailable||state.health.unavailable)return exSection('Health journal','Private · logging coverage only','<p class="muted">Health journal temporarily unavailable.</p>',pnav('My health','health'));
 const h=d.health.now,p=d.health.previous,n=d.span.days;
 return exSection('Health journal','Private · recorded days, not medical targets or a health score',
  '<div class="ex-lib-grid">'+exMetric('Days with readings',h.days+' / '+n,'Prior: '+p.days+' / '+n,exDelta(h.days,p.days,' days'))+exMetric('Private reminders',String(state.health.due?.length||0),'From your personal health module')+'</div>'+
  [['Blood pressure',h.bp],['Sleep',h.sleep],['Steps',h.steps],['Active time',h.activity]].map(([label,count])=>'<div class="ex-component"><div class="cr-line"><b>'+label+'</b><span>'+count+' / '+n+' days</span></div>'+lgBar(exRatio(count,n),label+' logging coverage')+'</div>').join('')+'<p class="small">Only the presence of a logged reading is counted; actual measurements and journal notes remain in My health.</p>',pnav('My health','health'));
}
function exFinancePanel(f){
 if(!f)return '';
 const has=f.incomeCount+f.expenseCount>0,spent=f.expenseCount?finAmt(f.paid):'No payments',income=f.incomeCount?finAmt(f.income):'No income entries';
 return exSection('Family finances','Month to date · recorded ledger, '+finCur(),
 '<div class="ex-lib-grid">'+exMetric('Recorded income',income,f.incomeCount+' entries')+exMetric('Recorded payments',spent,f.expenseCount+' entries')+'</div>'+exRow('Net recorded cash flow',has?finAmt(f.net):'No posted data')+exRow('Payments due today or overdue',String(f.due))+
 (f.limit===null?'<p class="small">No monthly budget set.</p>':'<div class="ex-component"><div class="cr-line"><b>Budget used</b><span>'+(f.expenseCount?Math.round(f.paid/f.limit*100)+'%':'Not recorded')+'</span></div>'+lgBar(f.expenseCount?Math.min(100,Math.round(f.paid/f.limit*100)):null,'Recorded budget used')+'<div class="ex-compare"><span>'+esc(finAmt(f.limit))+' budget</span><span>'+esc(f.expenseCount?finAmt(Math.abs(f.limit-f.paid))+(f.paid>f.limit?' over':' remaining'):'No recorded payments')+'</span></div></div>')+'<p class="small">Not a bank balance, forecast or investment assessment.</p>',pnav('Family finances','finance'));
}
function exTravelPanel(t){
 if(!t)return '';
 return exSection('Travel','Authorized trip records · current status',
 '<div class="ex-lib-grid">'+exMetric('Open trips',String(t.open),t.dated+' with dates')+exMetric('Travel checks',t.alerts===null?'—':String(t.alerts),t.alerts===null?'Restricted to adults':'Due document or fare checks')+'</div>'+
 (t.next?'<div class="ex-next-trip"><b>'+esc(t.next.title)+'</b><p>'+esc(formatDate(t.next.date))+' · '+(t.next.days===0?'Leaving today':t.next.days+' days to go')+'</p>'+exRow('Packing checklist',t.next.packTotal?t.next.packDone+' / '+t.next.packTotal:'Not set')+(t.next.packTotal?lgBar(exRatio(t.next.packDone,t.next.packTotal),'Packing checklist completion'):'')+'</div>':'<p class="small muted">No future-dated trip recorded.</p>'),pnav('Travel planner','journey'));
}
function exAnnualPanel(d){
 const a=d.annual;
 return exSection(d.year+' life goals','Current self-reported plan · not a historical period score',
 '<div class="ex-lib-grid">'+exMetric('Goal progress',exPercent(a.progress),a.completed+' / '+a.count+' non-paused goals completed')+exMetric('Monthly reviews',a.reviews+' / 12','Saved reflections')+'</div>'+a.areas.map(x=>'<div class="ex-component"><div class="cr-line"><b>'+esc(x.area)+'</b><span>'+exPercent(x.progress)+'</span></div>'+lgBar(x.progress,x.area+' progress')+'<small>'+x.completed+' / '+x.count+' goals'+(x.count?'':' · not planned')+'</small></div>').join('')+
 '<div class="ex-quarter">'+a.quarters.map(q=>'<div><b>Q'+q.quarter+'</b><strong>'+q.done+' / '+q.total+'</strong><span class="small">milestones</span></div>').join('')+'</div>',pnav('Life goals','life-goals'));
}
function exCareerPanel(d){
 const s=d.career,now=d.now.study,prev=d.previous.study;
 return exSection('Career & learning','Recorded study time · selected period; weekly target uses current week',
 '<div class="ex-lib-grid">'+exMetric('Study time',crHours(now.minutes),now.sessions+' logged sessions',exDelta(now.minutes,prev.minutes,' min'))+exMetric('Completed credentials',String(s.certified),'Self-reported career records')+'</div>'+exRow('Open career goals',String(s.active))+exRow('Targets due within 30 days / overdue',String(s.due))+
 '<div class="ex-component"><div class="cr-line"><b>Current weekly study target</b><span>'+crHours(s.weekMinutes)+' / '+crHours(s.weekTarget)+'</span></div>'+lgBar(Math.min(100,exRatio(s.weekMinutes,s.weekTarget)),'Weekly study target')+'</div>',pnav('Career & learning','career'));
}
function exFamilyPanel(f,d){
 const largest=Math.max(1,...f.agenda.map(x=>x.count));
 return exSection('Family & household','Shared records you can access, excluding documents, wellness and bills',
 '<div class="ex-lib-grid">'+exMetric('Open shared items',String(f.open),f.overdue+' overdue · '+f.today+' due today')+exMetric('Recorded completions',String(f.completed),'Events in selected period',exDelta(f.completed,f.previous))+'</div><h3>Next seven days · agenda items</h3><div class="ex-agenda">'+f.agenda.map(x=>'<div><span>'+esc(formatDate(x.date))+'</span><div class="ex-agenda-track"><i style="width:'+Math.round(100*x.count/largest)+'%"></i></div><b>'+x.count+'</b></div>').join('')+'</div><p class="small">Includes projected recurring occurrences, not confirmed availability.</p>',pnav('Family week','week'));
}
function exAttention(d,f,fin,travel,home){
 const items=[];
 const add=(n,title,detail,route)=>{if(n>0)items.push({n,title,detail,route})};
 add(d.attention.tasksOverdue,'Unfinished past personal tasks','Dated in the selected period','task-center');
 add(d.attention.focusOverdue,'Unfinished past focus actions','Dated in the selected period','coach');
 add(f.overdue,'Overdue shared items','Currently open household records','week');
 add(d.career.overdue,'Overdue career targets','Across current open career goals','career');
 add(d.annual.overdue,'Overdue annual targets','Open goals in '+d.year,'life-goals');
 if(d.health&&!d.health.unavailable&&state.health&&!state.health.unavailable&&['admin','adult'].includes(state.member.role))add(state.health.due?.length||0,'Private health reminders','Open My health for details','health');
 if(fin)add(fin.due,'Payments due or overdue','Recorded unpaid bills','finance');
 if(travel?.alerts!==null&&travel)add(travel.alerts,'Travel checks due','Document or fare watch review','journey');
 if(home)add(home.due,'Home & garage due items','Recorded maintenance or expiry dates','care');
 return exSection('Needs attention','Counts are separate across trackers; they may overlap. Review the source before acting.',
 items.length?items.map(x=>'<div class="ex-attention"><span class="ex-count">'+x.n+'</span><div><b>'+esc(x.title)+'</b><p class="small">'+esc(x.detail)+'</p></div>'+pnav('Review',x.route)+'</div>').join(''):'<p class="muted">No due or overdue items in the included indicators. Unrecorded items are not assessed.</p>');
}
function exView(){
 const header=intro('Executive dashboard','A consolidated view of your household and personal progress.',button('Refresh','ex-reload')+pnav('Personal coach','coach','primary'));
 const controls='<div class="ex-controls"><div class="ht-tabs">'+[7,30].map(n=>button('Last '+n+' days','ex-days','data-days="'+n+'" aria-pressed="'+(exDays===n)+'"',exDays===n?'active':'')).join('')+'</div><div class="ex-year"><span>Life goals year</span>'+button('Previous year','ex-year','data-step="-1" '+(exYear<=2026?'disabled':''))+'<b>'+exYear+'</b>'+button('Next year','ex-year','data-step="1" '+(exYear>=2040?'disabled':''))+'</div></div>';
 if(!exData)return header+controls+'<section class="card">'+esc(exError||'Loading executive scorecard…')+(exError?button('Retry','ex-reload'):'')+'</section>';
 const d=exData,at=d.at,s=d.execution,p=d.previousExecution,comparison=exComparable(s,p)?exPoints(s.score,p.score):'Comparable score unavailable';
 const f=exFamily(d.span,at),fin=exFin(at),travel=exTravel(at),home=exHome(at);
 const nav=exModes;
 let body=header+controls+'<p class="ex-period">Activity period: '+esc(exDateLabel(d.span))+' · Previous: '+esc(exDateLabel(d.span.previous))+'</p><div class="ex-hero"><div><span class="ex-hero-label">Personal execution score</span><div class="ex-hero-number">'+exPercent(s.score)+'</div><p>'+esc(comparison)+' · '+s.available.length+' of 3 components recorded</p><p class="ex-hero-note">Equal-weight average of task, focus-action and scheduled custom habit completion. At least two recorded components are required; health and finances are never scored.</p></div><div class="ex-hero-components">'+exKeys.map(k=>{const m=d.now[k];return '<div><span>'+exLabels[k]+'</span><b>'+exPercent(exRatio(m.done,m.total))+'</b><small>'+m.done+' / '+m.total+'</small></div>'}).join('')+'</div></div><div class="ht-tabs">'+nav.map((x,i)=>button(x,'ex-mode','data-index="'+i+'" aria-pressed="'+(exMode===x)+'"',exMode===x?'active':'')).join('')+'</div>';
 const performance=exSection('Personal performance','Selected period compared with the preceding equal-length period',exKeys.map(k=>exCompRow(k,d.now[k],d.previous[k])).join('')+'<p class="small">Tasks use current completion status for their assigned dates. Check-ins use recorded schedule history; empty denominators are unscored. Focus actions and source tasks may refer to similar work.</p>',pnav('Personal coach','coach'));
 const attention=exAttention(d,f,fin,travel,home);
 if(exMode==='Overview'){
  body+='<div class="ex-grid">'+performance+attention+exFamilyPanel(f,d)+exCareerPanel(d)+exAnnualPanel(d)+exHealthPanel(d,at)+exFinancePanel(fin)+exTravelPanel(travel)+(home?exSection('Home & garage','Current authorized inventory and maintenance',exRow('Active items',String(home.items))+exRow('Due items',String(home.due)),pnav('Home & garage','care')):'')+'</div>';
 }else if(exMode==='Personal performance'){
  body+='<div class="ex-grid">'+performance+exCareerPanel(d)+exAnnualPanel(d)+exHealthPanel(d,at)+'</div>';
 }else if(exMode==='Weekly review & alerts'){
  body+=erView(d);
 }else{
  body+='<div class="ex-grid">'+exFamilyPanel(f,d)+exFinancePanel(fin)+exTravelPanel(travel)+(home?exSection('Home & garage','Current authorized inventory and maintenance',exRow('Active items',String(home.items))+exRow('Due items',String(home.due)),pnav('Home & garage','care')):'')+attention+'</div>';
 }
 return body+'<section class="card ex-foot"><h2>About this scorecard</h2><p class="small">This is a read-only view of Family HQ records, not a life, medical or financial assessment. Activity uses the selected rolling period; goals, due dates, finances and travel retain their own clearly labeled timeframes. Private journal readings, account-level details and individual notes are not included in the executive aggregate. Missing plans are displayed as unscored. Refresh to load current records.</p><div class="inline">'+pnav('Reports','reports')+pnav('My day','myday')+pnav('Life goals','life-goals')+'</div></section>';
}
async function exAction(action,el){
 if(action==='reload'){if(!saving){saving=true;try{await refresh()}finally{saving=false}}return}
 if(action==='days'){const n=Number(el.dataset.days);if([7,30].includes(n)&&n!==exDays){exDays=n;exData=null;draw();await exLoad()}return}
 if(action==='year'){const n=exYear+Number(el.dataset.step);if(n>=2026&&n<=2040){exYear=n;exData=null;draw();await exLoad()}return}
 if(action==='review'){if(!pdAllowed())return;exMode=exModes[3];navigate('executive');return}
 if(action==='alert-filter'){const v=el.dataset.filter;if(erFilters.includes(v)){erFilter=v;draw()}return}
 if(action==='mode'){exMode=exModes[Number(el.dataset.index)]||'Overview';draw()}
}
