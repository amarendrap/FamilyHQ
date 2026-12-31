// Personal details live only in the active page, separate from shared search,
// exports, calendar, briefs and the assistant. Never persist them in the browser.
let whData=null,whSeq=0,whProblem='',whTab='Today',whSpan=7,whMetric='sleep',whLimit=12;
const whTabs=['Today','Trends','Medicines','Appointments','Goals','Emergency'];
const whBtn=(label,a,key='',css='')=>button(label,'wh-'+a,'data-key="'+esc(key)+'"',css);
const whTabBtn=(text,tab)=>whBtn(text,'tab',tab);
const whHint=s=>'<p class="wh-hint">'+esc(s)+'</p>';
const whCard=(title,body,actions='',cls='')=>'<section class="card wh-card '+cls+'"><div class="wh-head"><h2>'+esc(title)+'</h2><div class="inline">'+actions+'</div></div>'+body+'</section>';
const whLine=(title,sub,actions='')=>'<div class="wh-line"><div><b>'+esc(title)+'</b>'+whHint(sub)+'</div><div class="inline">'+actions+'</div></div>';
const whTag=(label,tone='')=>'<span class="wh-tag '+tone+'">'+esc(label)+'</span>';
const whWhen=x=>dateLabel(x.date)+(x.time?' · '+twelve(x.time):'');
const whFmt=(n,dp=1)=>n==null?'—':n.toLocaleString('en-CA',{maximumFractionDigits:dp});
const whUnit=k=>whMetrics[k][1];
const whLabel=k=>whMetrics[k][0];
const whValue=(x,k)=>x?.[k]==null?'—':k==='sys'?Math.round(x.sys)+'/'+Math.round(x.dia):whFmt(x[k],whMetrics[k][4]);
const whMap={log:'logs',med:'meds',goal:'goals',visit:'visits'};
const whList=kind=>whData[whMap[kind]];
const whGet=(kind,id)=>whList(kind).find(x=>x.id===id);
const whAdd=(text,kind,css='')=>whBtn(text,'form',kind,css);
const whEdit=(kind,x)=>whBtn('Edit','form',kind+'|'+x.id);
function whStrip(){
 if(state.health.unavailable)return '<div class="wh-strip"><b>Private reminders unavailable</b>'+pnav('My health','health')+'</div>';
 const n=state.health.due.length;
 return n?'<div class="wh-strip">'+lineIcon('health',22)+'<b>'+esc(paCount(n,'private reminder'))+'</b>'+pnav('My health','health')+'</div>':''
}
function whGo(tab){
 if(!state.health)return;
 whTab=whTabs.includes(tab)?tab:'Today';modal.innerHTML='';navigate('health')
}
function whLeave(){
 if(whData||whProblem){whData=null;whProblem='';whSeq++;whTab='Today';whLimit=12;whMetric='sleep';whSpan=7}
}
async function whLoad(render){
 const seq=++whSeq;
 whProblem='';
 try{
  const data=await api('health');
  if(seq!==whSeq||page!=='health'||!state.health||!render&&modal.innerHTML)return;
  whData=data
 }catch(e){if(seq!==whSeq||page!=='health')return;whData=null;whProblem=e.message}
 if(render)draw()
}
function whPage(){
 const top=intro('My health','Your personal readings, routines and emergency information.',whData?whBtn('Import data','import')+whAdd('Log readings','log','primary'):'','Private · '+memberName());
 if(!whData)return top+'<section class="card">'+(whProblem?whHint(whProblem)+whBtn('Try again','refresh'):'<p role="status">Opening your private journal…</p>')+'</section>';
 const nav=whTabs.map(t=>'<button type="button" data-action="wh-tab" data-key="'+t+'" aria-pressed="'+(t===whTab)+'">'+t+'</button>').join('');
 const days=whDays(whData.logs);
 const section=({Today:whToday,Trends:whTrends,Medicines:whMedicines,Appointments:whAppointments,Goals:whGoals,Emergency:whEmergency})[whTab];
 return '<div class="wh-root">'+top+'<nav aria-label="My health sections" class="wh-nav">'+nav+'</nav>'+section(days)+
 '<div class="wh-foot">'+lineIcon('documents',19)+'<div>'+whHint('Only your signed-in account can open these logs. They are encrypted in cloud storage and excluded from household backups, search and ChatGPT. Only a sheet you explicitly share is visible to another adult.')+'</div>'+whBtn('Refresh','refresh')+'</div></div>'
}
function whToday(days){
 const date=today(),now=rmMoment().time,latest=days.get(date);
 const daysLogged=Array.from({length:7},(_,i)=>whDatePlus(date,i-6)).filter(d=>days.has(d)).length;
 const tiles=['sys','sleep','steps','active'].map(k=>{
  const label=k==='sys'?'Blood pressure':whLabel(k);
  return '<button data-action="wh-metric" data-key="'+k+'"><span>'+esc(label)+'</span><b>'+esc(whValue(latest,k))+'</b><small>'+esc(whUnit(k)+(k==='sys'&&latest?.bpCount>1?' · average':''))+'</small></button>'
 }).join('');
 const head='<section class="wh-hero"><div class="wh-head"><div><div class="wh-date">'+esc(dateLabel(date))+'</div><h2>Today’s readings</h2></div><div class="wh-streak"><strong>'+daysLogged+' / 7</strong> days logged</div></div><div class="wh-metrics">'+tiles+'</div><div class="wh-tail">'+(latest?'Select a reading to see its trend.':'Add a reading to start your journal. A dash means no entry.')+'</div></section>';
 const reminders=[];
 if(whData.incoming.some(x=>x.expires>Date.now()))reminders.push({date,html:whLine('Emergency information','A household adult shared a sheet with you.',whTabBtn('View','Emergency'))});
 for(const med of whData.meds){
  if(med.paused)continue;
  if(med.time&&med.start<=date&&!med.history[date])reminders.push({date,time:med.time,html:whLine(med.name,(med.time<=now?'Scheduled for ':'Later today · ')+twelve(med.time),whBtn('Log status','dose',med.id))});
  if(med.refill&&med.refill<=dateOffset(med.lead))reminders.push({date:med.refill,html:whLine('Refill · '+med.name,dateLabel(med.refill),whEdit('med',med))})
 }
 for(const x of whData.visits)if(!x.done&&x.date<=dateOffset(Math.max(x.lead,7)))reminders.push({...x,html:whLine(x.name,x.type+' · '+whWhen(x),whEdit('visit',x))});
 const queue=whCard('Your schedule',reminders.sort(whSort).map(x=>x.html).join('')||whHint('No private reminders coming up. Add a medicine or your next appointment.'),whAdd('Add visit','visit'));
 const active=whData.goals.filter(x=>x.start<=date&&whDatePlus(x.start,x.span)>date);
 const goals=whCard('Daily goals',active.length?active.slice(0,3).map(x=>whProgress(x,days)).join(''):whHint('Choose a daily goal for movement, sleep, hydration or quiet time.'),active.length?whTabBtn('See goals','Goals'):whAdd('Set a goal','goal'));
 const ready=whCard('Emergency information',whHint((whData.sheet?'Your sheet was updated '+dateLabel(whData.sheet.updated)+'.':'Prepare a printable sheet for someone you trust.')+' '+whData.checks.length+' of '+whReadyList.length+' readiness items checked.')+(whData.incoming.length?whTag(paCount(whData.incoming.length,'sheet')+' shared with you'):''),
 whTabBtn('Open','Emergency'),'wh-sand');
 return head+'<div class="wh-grid"><div class="wh-stack">'+queue+whJournal(5)+'</div><div class="wh-stack">'+goals+ready+
 whCard('Household wellness',whHint('Older wellness records and appointments are shared with all household adults. They remain separate from your journal.'),pnav('Open shared','wellness'))+'</div></div>'
}
function whJournal(limit){
 const logs=whData.logs.slice().sort((a,b)=>whSort(b,a));
 const content=logs.slice(0,limit).map(r=>{
  const summary=Object.keys(whMetrics).filter(k=>r[k]!=null&&k!=='dia').map(k=>(k==='sys'?'BP':whLabel(k))+' '+whValue(r,k)+' '+whUnit(k));
  if(r.note)summary.push(r.note);
  return whLine(whWhen(r),summary.join(' · '),whEdit('log',r))
 }).join('');
 return whCard('Reading journal',content||whHint('Log blood pressure, sleep, activity, mood and other readings. Each entry can include a nutrition or wellness note.'),logs.length>limit?(whTab==='Today'?whTabBtn('All readings','Trends'):whBtn('Show more','more')):'')
}
function whChart(series,k){
 const n=series.n;
 if(!n)return '<div class="wh-empty">'+lineIcon('reports',30)+whHint('No '+whLabel(k).toLowerCase()+' entries during this period. Enter a reading or import your data.')+'</div>';
 const vals=series.points.map(x=>x.value).filter(v=>v!=null),lo=Math.min(...vals),hi=Math.max(...vals),span=hi-lo||1;
 let svg='<svg class="wh-chart" role="img" aria-label="'+esc(whLabel(k)+' over '+series.points.length+' days. Exact values in the table below.')+'" viewBox="0 0 560 144">';
 const ticks=hi===lo?[[72,hi]]:[[16,hi],[72,(hi+lo)/2],[128,lo]];
 for(const [y,value] of ticks)svg+='<text fill="#425d52" font-size="16" text-anchor="end" x="71" y="'+(y+5)+'">'+esc(whFmt(value,2))+'</text><path stroke="#d6e6de" d="M82 '+y+'H546"/>';
 let prev=null;
 series.points.forEach(({value},i)=>{
  const x=82+i*464/(series.points.length-1);
  if(value==null){prev=null;svg+='<path d="M'+(x-3)+' 138h6" stroke="#8ba49b" stroke-width="2"/>';return}
  const y=hi===lo?72:128-112*(value-lo)/span;
  if(prev)svg+='<path d="M'+prev+' L'+x+' '+y+'" stroke="#207960" fill="none" stroke-width="3.5"/>';
  svg+='<circle cx="'+x+'" cy="'+y+'" r="4.8" fill="#14644c" stroke="white" stroke-width="1.5"><title>'+esc(dateLabel(series.points[i].date)+' · '+whFmt(value,2)+' '+whUnit(k))+'</title></circle>';prev=x+' '+y
 });
 return svg+'</svg><div class="wh-axis"><span>'+esc(dateLabel(series.points[0].date))+'</span><span>'+esc(dateLabel(today()))+'</span></div>'+whHint('Range on recorded days · '+whFmt(lo,2)+(lo===hi?'':' to '+whFmt(hi,2))+' '+whUnit(k))
}
function whTrends(days){
 const k=whMetric,span=whSpan,current=whSeries(days,k,today(),span),previous=whSeries(days,k,dateOffset(-span),span);
 const delta=current.n&&previous.n?current.avg-previous.avg:null;
 const stat=(s,n,sub)=>'<div><span>'+s+'</span><b>'+esc(n)+'</b><small>'+esc(sub)+'</small></div>';
 const stats='<div class="wh-summary">'+stat('Daily average',whFmt(current.avg,2),whUnit(k)+' · '+current.n+'/'+span+' days')+stat('Previous '+span+' days',whFmt(previous.avg,2),previous.n+'/'+span+' days logged')+stat('Change',delta==null?'—':(delta>0?'+':'')+whFmt(delta,2),delta==null?'Need both periods':whUnit(k))+'</div>';
 const choices='<select id="wh-trend" aria-label="Measurement">'+Object.keys(whMetrics).map(key=>'<option value="'+key+'" '+(key===k?'selected':'')+'>'+esc(whLabel(key))+'</option>').join('')+'</select>';
 const history='<details class="wh-values"><summary>Daily values and missing days</summary>'+current.points.slice().reverse().map(x=>whLine(dateLabel(x.date),x.value==null?'No entry':whFmt(x.value,2)+' '+whUnit(k))).join('')+'</details>';
 return whCard('Trends',stats+whChart(current,k)+whHint('Includes today. Missing days are excluded. Blood pressure uses the daily mean. Other measures use the last value recorded each day.')+history,choices+[7,30].map(n=>whBtn(n+' days','span',n,span===n?'primary':'')).join(''))+whJournal(whLimit)
}
function whMedicines(){
 const rows=whData.meds.slice().sort((a,b)=>Number(a.paused)-Number(b.paused)||(a.time||'99').localeCompare(b.time||'99'));
 return whCard('Medicine log',whHint('Record your own schedule. Use one entry per daily time. Logging a status does not change your prescription.')+
 (rows.map(x=>{
  const h=Object.keys(x.history).sort().reverse();
  return '<article class="wh-block">'+whLine(x.name,[x.time?'Daily at '+twelve(x.time):'Manual log',x.details,x.refill?'Refill '+dateLabel(x.refill):''].filter(Boolean).join(' · '),whEdit('med',x))+
  '<div class="inline">'+whTag(x.paused?'Paused':x.start>today()?'Starts '+dateLabel(x.start):x.history[today()]||'No entry today')+(!x.paused&&x.start<=today()?whBtn('Log status','dose',x.id):'')+'</div>'+
  (h.length?'<details class="wh-values"><summary>History · '+h.length+'</summary>'+h.map(d=>whLine(dateLabel(d),x.history[d])).join('')+'</details>':'')+'</article>'
 }).join('')||whHint('No medicines saved. Add a schedule to track daily status and refill dates.')),whAdd('Add medicine','med','primary'))+whReminderNote()
}
function whReminderNote(){
 return whCard('Private reminders',whHint('Review due items in My health or the reminder centre. If device alerts are enabled, Family HQ sends a generic notification while open. Quiet hours apply. Times use '+rmZone()+'.'),rmNav('Alerts'))
}
function whAppointments(){
 const visits=whData.visits.slice().sort(whSort);
 const upcoming=visits.filter(x=>!x.done),past=visits.filter(x=>x.done).reverse();
 return whCard('Appointments',upcoming.map(x=>whLine(x.name,[x.type,whWhen(x),x.repeat,x.details].filter(Boolean).join(' · '),whEdit('visit',x)+(x.date<=today()?whBtn('Complete','complete',x.id):''))).join('')||whHint('Plan preventive, dental, vision and other visits. A repeat date is created when you mark a visit complete.'),whAdd('Add visit','visit','primary'))+
 (past.length?whCard('Completed visits',past.map(x=>whLine(x.name,whWhen(x),whBtn('Remove','remove','visit|'+x.id))).join('')):'')+whReminderNote()
}
function whProgress(x,days){
 const end=whDatePlus(x.start,x.span-1),n=Math.max(0,Math.min(x.span,Math.round((Date.parse(today())-Date.parse(x.start))/86400000)+1));
 const logged=Array.from({length:n},(_,i)=>days.get(whDatePlus(x.start,i))?.[x.metric]).filter(v=>v!=null),success=logged.filter(v=>v>=x.target).length;
 return '<div class="wh-progress">'+whLine(whLabel(x.metric)+' · '+whFmt(x.target,2)+(x.metric==='steps'?'':' '+whUnit(x.metric))+' daily',dateLabel(x.start)+' – '+dateLabel(end),whEdit('goal',x))+
 '<progress value="'+success+'" max="'+x.span+'" aria-label="Days meeting this goal"></progress>'+whHint(success+' of '+x.span+' days met · '+(n-logged.length)+' missing'+(end<today()?' · Ended':x.start<=today()?' · Today '+whValue(days.get(today()),x.metric):' · Upcoming'))+'</div>'
}
function whGoals(days){
 return whCard('Wellness goals',whHint('Choose your own daily targets. Progress comes from your journal, with unrecorded days shown separately.')+(whData.goals.map(x=>whProgress(x,days)).join('')||whHint('Start a goal for up to 90 days.')),whAdd('Set a goal','goal','primary'))
}
function whSheet(x){
 return '<section class="wh-sheet"><div class="wh-sheet-heading">'+lineIcon('health',32)+'<div><h2>Emergency information</h2><strong>'+esc(x.name)+'</strong></div></div>'+Object.entries(whSheetFields).filter(([key])=>key!=='name'&&x[key]).map(([k,label])=>'<div><b>'+esc(label)+'</b><p>'+esc(x[k])+'</p></div>').join('')+whHint('Self-reported · Updated '+dateLabel(x.updated))+'</section>'
}
function whEmergency(){
 const d=whData;
 const sheet=whCard('Emergency sheet',d.sheet?whSheet(d.sheet)+asActions(whBtn('Print sheet','print'),whBtn('Manage access','share','','primary')):whHint('Add emergency contacts and instructions. Choose exactly what appears here. Nothing is copied from your journal.'),whBtn(d.sheet?'Edit sheet':'Create sheet','sheet','','primary'));
 const received=d.incoming.filter(x=>x.expires>Date.now());
 const access=whCard('Trusted access',whHint('Only the sheet can be shared. Editing it cancels all previous access.')+
 (d.outgoing.filter(x=>x.expires>Date.now()).map(x=>whLine(x.name,'Until '+fmtLocal(x.expires),whBtn('Revoke','revoke',x.id,'danger'))).join('')||whHint('No one else has access.'))+
 received.map(x=>whLine('From '+x.name,'Until '+fmtLocal(x.expires),whBtn('View sheet','received',x.id))).join(''));
 const ready=whCard('Preparedness',whHint(d.checks.length+' of '+whReadyList.length+' ready')+'<div class="wh-ready">'+whReadyList.map((title,i)=>'<div>'+whTag(d.checks.includes(i)?'Ready':'To do',d.checks.includes(i)?'':'muted')+esc(title)+'</div>').join('')+'</div>',whBtn('Update list','checks'));
 return '<div class="wh-grid"><div>'+sheet+'</div><div class="wh-stack">'+access+ready+'</div></div>'
}
