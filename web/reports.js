// Household reports use the household's calendar day and the effective payment
// date. Current open work is intentionally separate from historical events.
let rvTab='Overview',rvShift=0,rvCustom=null,rvSection='',rvStatus='All',rvLimit=16;
const rvB=(label,a,key='',css='')=>button(label,'rv-'+a,'data-key="'+esc(key)+'"',css);
const rvHint=s=>'<p class="rv-hint">'+esc(s)+'</p>';
const rvCard=(title,body,actions='',cls='')=>'<section class="card rv-card '+cls+'">'+rmTitle(title,actions)+body+'</section>';
const rvRow=(title,caption,action='')=>'<div class="rv-row"><div><b>'+esc(title)+'</b>'+rvHint(caption)+'</div><div class="inline">'+action+'</div></div>';
const rvInside=(day,span)=>!!day&&day>=span.start&&day<=span.end;
const rvDayCount=s=>jtDays(s.start,s.end)+1;
const rvLabel=s=>s.start===s.end?formatDate(s.start):formatDate(s.start)+' – '+formatDate(s.end);
const rvMain=()=>modules.filter(([m])=>allowed(m)&&!isBill(m)&&!noShare(m));
function rvSpan(period=reportPeriod,shift=rvShift,custom=rvCustom,at=today()){
 if(period==='Monthly'){
  const m=finMonthStep(at.slice(0,7),shift);
  return {start:m+'-01',end:shift===0?at:finEnd(m)}
 }
 const anchor=period==='Custom'?custom:{start:period==='Weekly'?dayPlus(at,-6):at,end:at};
 const delta=shift*rvDayCount(anchor);
 return {start:dayPlus(anchor.start,delta),end:dayPlus(anchor.end,delta)}
}
function rvPrevious(span,period=reportPeriod){
 if(period==='Monthly'){
  const month=finMonthStep(span.start.slice(0,7),-1),stop=finEnd(month);
  const end=span.end===finEnd(span.start.slice(0,7))?stop:[month+span.end.slice(7),stop].sort()[0];
  return {start:month+'-01',end}
 }
 return {start:dayPlus(span.start,-rvDayCount(span)),end:dayPlus(span.start,-1)}
}
function rvCustomDates(start,end){
 const valid=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&d>='1900-01-01'&&d<=today()&&Number.isFinite(Date.parse(d))&&dayPlus(d,0)===d;
 if(!valid(start)||!valid(end)||start>end||jtDays(start,end)>365)throw Error('Choose up to 366 days, ending on or before today.');
 return {start,end}
}
function rvStats(span,section=''){
 const keys=new Set(rvMain().map(([m])=>m).filter(k=>!section||k===section));
 const events=state.activity.filter(e=>keys.has(e.module)&&rvInside(e.day,span));
 const open=state.records.filter(x=>keys.has(x.module)&&!done(x));
 const late=open.filter(x=>x.due&&x.due<today());
 const count=(action,mod)=>events.filter(x=>x.action===action&&(!mod||x.module===mod)).length;
 const areas=rvMain().filter(([k])=>keys.has(k)).map(([key,label])=>({key,label,created:count('created',key),completed:count('completed',key),open:open.filter(x=>x.module===key).length,late:late.filter(x=>x.module===key).length}));
 return {span,events,areas,created:count('created'),completed:count('completed'),open:sorted(open),late:sorted(late)}
}
function rvMoney(span){
 if(!cashAccess())return null;
 const t=finTotals(span.start,span.end);
 const payments=ledgerRows().filter(g=>rvInside(g.parent.paid_on,span));
 const group=new Map();
 for(const g of payments){
  const cat=g.parent.category||md(g.parent.module)[1];
  group.set(cat,(group.get(cat)||0)+g.total)
 }
 const bills=sorted(state.records.filter(r=>isBill(r.module)&&!done(r)&&rvInside(r.due,span)));
 return {...t,payments,groups:[...group.entries()].sort((a,b)=>b[1]-a[1]),bills,unpaid:bills.reduce((n,x)=>n+Math.round(Number(x.amount||0)*100),0)}
}
function rvChange(a,b,amount=false){
 const diff=a-b;
 return !diff?'Same as prior period':(amount?finAmt(Math.abs(diff)):Math.abs(diff))+(diff>0?' more':amount?' less':' fewer')+' than the previous period'
}
function rvMetric(label,value,note,icon,tone=''){
 return `<div class="rv-metric ${tone}"><div>${lineIcon(icon,19)} ${esc(label)}</div><strong>${esc(value)}</strong><small>${esc(note)}</small></div>`
}
function rvControls(span,prior){
 const names=['Daily','Weekly','Monthly','Custom'];
 const period=names.map(n=>button(n,'rv-period','data-key="'+n+'" aria-pressed="'+(n===reportPeriod)+'"',n===reportPeriod?'primary':'')).join('');
 const disabled=(name,dir,off)=>off?'<button class="btn" disabled>'+name+'</button>':rvB(name,'move',String(dir));
 return `<section class="card rv-control"><div class="rv-period inline">${period}</div><div class="rv-range"><div><b>${esc(rvLabel(span))}</b><small>Compared with ${esc(rvLabel(prior))}</small></div><div class="inline">${disabled('Previous',-1,rvSpan(reportPeriod,rvShift-1).start<'1900-01-01')}${rvShift?rvB(reportPeriod==='Custom'?'Reset':'Current','move','0'):''}${disabled('Next',1,rvShift===0)}</div></div></section>`
}
function rvBuckets(s,prev){
 const n=rvDayCount(s.span),step=Math.ceil(n/8),buckets=[];
 const daily=n===1;
 if(daily){
  const merged=s.areas.map(x=>({...x,prior:prev.areas.find(p=>p.key===x.key)?.completed||0}));
  for(const x of merged.filter(x=>x.completed||x.prior||x.created))buckets.push({label:x.label,amount:x.completed,prior:x.prior,key:x.key})
 }else{
  for(let i=0;i<n;i+=step){
   const range=span=>({start:dayPlus(span.start,i),end:i+step>=n?span.end:[dayPlus(span.start,i+step-1),span.end].sort()[0]});
   const sub=range(s.span),last=range(prev.span);
   const total=(v,w)=>v.events.filter(x=>x.action==='completed'&&rvInside(x.day,w)).length;
   const from=Number(sub.start.slice(-2)),to=Number(sub.end.slice(-2));
   const label=step===1?weekday(sub.start,'short'):from===to?String(from):from>to?formatDate(sub.start):from+'–'+to;
   buckets.push({label:n>31?formatDate(sub.start):label,amount:total(s,sub),prior:last.start>last.end?null:total(prev,last),key:sub.start+'|'+sub.end,dates:rvLabel(sub)})
  }
 }
 return buckets
}
function rvChart(s,prev){
 const buckets=rvBuckets(s,prev),high=Math.max(1,...buckets.flatMap(x=>[x.amount,x.prior||0]));
 const text=(v,p)=>v+' completed · '+(p==null?'No prior dates':p+' prior');
 const bar=(v,cls)=>`<i class="${cls}" style="height:${v==null?0:v/high*100}%"></i>`;
 if(!buckets.some(x=>x.amount||x.prior))return rvHint('No completions recorded in either period. Completed routines and household tasks will appear here.');
 if(rvDayCount(s.span)===1)return buckets.map(x=>rvRow(x.label,text(x.amount,x.prior),rvB('View activity','area',x.key))).join('');
 return `<div class="rv-key"><span>Selected</span><span>Previous</span></div><div class="rv-chart">${buckets.map(x=>{
  const detail=x.dates+' · '+text(x.amount,x.prior);
  return `<button class="rv-bar" data-action="rv-days" data-key="${x.key}" aria-label="${esc(detail)}" title="${esc(detail)}"><b>${x.amount}</b><span>${bar(x.amount,'now')+bar(x.prior,'before')}</span><small>${esc(x.label)}</small></button>`
 }).join('')}</div>${rvHint('Choose a bar to see activity for those dates.')}`
}
function rvByArea(s){
 const max=Math.max(1,...s.areas.map(a=>a.open));
 const parts=s.areas.filter(a=>a.open).sort((a,b)=>b.open-a.open||a.label.localeCompare(b.label));
 return parts.map(x=>`<button class="rv-area" data-action="rv-tasks" data-key="${esc(x.key)}"><span>${esc(x.label)}</span><b>${x.open}</b><i><i style="width:${x.open/max*100}%"></i></i>${x.late?'<small>'+x.late+' overdue</small>':''}</button>`).join('')||rvHint('No open items in your household sections.')
}
function rvOverview(s,prior){
 const period=rvMetric('Completed',s.completed,rvChange(s.completed,prior.completed),'check')+
 rvMetric('Added',s.created,rvChange(s.created,prior.created),'calendar','blue')+
 rvMetric('Open now',s.open.length,'Across household sections','routines','sand')+
 rvMetric('Overdue now',s.late.length,'Due before today','bell','coral');
 const tasks=s.open.filter(x=>x.due&&x.due<=dateOffset(7));
 return '<div class="rv-metrics">'+period+'</div><div class="rv-grid"><div>'+
 rvCard('Completions',rvChart(s,prior),rvB('All activity','tab','Activity'))+
 rvCard('Through the next 7 days',(tasks.slice(0,5).map(task).join('')||rvHint('Nothing due in the next seven days.')),rvB('All open items','tasks'))+
 '</div>'+rvCard('Open by section',rvByArea(s),rvB('Overdue only','late'))+'</div>'+
 rvHint('Completed and added counts use recorded events in '+state.settings.timezone+'. Open and overdue counts always reflect today. Each household record counts once per completion. Checklist steps, board items, bills, health and documents are excluded.')
}
let rvDays=null;
const rvEvents=s=>s.events.filter(x=>(!rvSection||x.module===rvSection)&&(!rvDays||rvInside(x.day,rvDays))&&(rvStatus==='All'||(rvStatus==='Other changes'?!['completed','created'].includes(x.action):x.action===rvStatus.toLowerCase())));
function rvActivity(s){
 const filters=rvMain().map(([key,label])=>'<option value="'+key+'" '+(rvSection===key?'selected':'')+'>'+esc(label)+'</option>').join('');
 const controls=`<div class="rv-filters"><select id="rv-area" aria-label="Report section"><option value="">All sections</option>${filters}</select><select id="rv-status" aria-label="Activity type">${options(['All','Created','Completed','Other changes'],rvStatus)}</select>${rvDays?rvB('Clear date filter','clear-days'):''}</div>`;
 const list=rvEvents(s);
 const records=new Map(state.records.map(x=>[x.id,x]));
 const content=list.slice(0,rvLimit).map(e=>{
  const record=records.get(e.record_id),item=record?.module===e.module?record:null;
  return rvRow(item?.title||md(e.module)[1],md(e.module)[1]+' · '+e.action+' · '+fmtLocal(e.occurred_at),item?button(writable(e.module)?'Open':'View','edit','data-id="'+esc(item.id)+'"'):'')
 }).join('');
 return rvCard('Activity · '+list.length,(rvDays?rvHint('Showing '+rvLabel(rvDays)):'')+controls+(content||rvHint('No events match these filters.'))+(list.length>rvLimit?rvB('Show more','more'):''))
}
function rvMoneyPanel(span,prior){
 const t=rvMoney(span),last=rvMoney(prior);
 if(!t)return '';
 const stats=rvMetric('Income',finAmt(t.income),rvChange(t.income,last.income,true),'finance')+
 rvMetric('Net paid',finAmt(t.paid),rvChange(t.paid,last.paid,true),'expenses','blue')+
 rvMetric('Savings transfers',finAmt(t.saved),rvChange(t.saved,last.saved,true),'savings','sand')+
 rvMetric('After savings',finAmt(t.available),rvChange(t.available,last.available,true),'finance','coral');
 const groups=new Map(t.groups),previous=new Map(last.groups);
 const categories=new Set([...groups.keys(),...previous.keys()]);
 const cats=[...categories].map(name=>rvRow(name,rvChange(groups.get(name)||0,previous.get(name)||0,true),'<b>'+esc(finAmt(groups.get(name)||0))+'</b>')).join('');
 const budget=reportPeriod==='Monthly'?finLimit(span.start.slice(0,7)):null;
 const prices=t.payments.map(({parent:p,total,adjustments})=>rvRow(p.title,formatDate(p.paid_on)+' · '+md(p.module)[1]+(adjustments.length?' · Adjusted':''),'<b>'+esc(finAmt(total))+'</b>'+button('Review','review-payment','data-id="'+esc(p.id)+'"'))).join('');
 return '<div class="rv-metrics">'+stats+'</div><div class="rv-grid"><div>'+
 rvCard('Spending by category',rvHint('Net cash flow '+finAmt(t.net)+' before savings.'+(budget==null?'':' '+finAmt(Math.abs(budget-t.paid))+(budget>=t.paid?' left in the monthly budget.':' over the monthly budget.')))+(cats||rvHint('No payments recorded.')),fgo('Finances','Cash flow')+(typeof miGo==='function'&&miAccess()?miGo('Money insights','Overview'):''))+
 rvCard('Unpaid bills',rvHint(finAmt(t.unpaid)+' still open with due dates in this period.')+t.bills.map(task).join(''))+'</div>'+
 rvCard('Payment history',rvHint('Adjustments are counted on the original payment date. Travel-only costs and estimates stay outside the ledger.')+(prices||rvHint('No payments for this period.')))+'</div>'
}
function reports(){
 const weekly=rvTab==='Sunday review',financial=rvTab==='Money'&&cashAccess();
 const tabs=['Overview','Activity',...(cashAccess()?['Money']:[]),'Sunday review'];
 const actions=weekly?(rvData?.current?.week===rvWeekOf()?rvB('Print recap','print','','subtle'):''):
  rvB(financial?'Export with amounts':'Export report CSV','export','','subtle')+rvB('Review this week','review','','primary');
 const header=intro(weekly?'Sunday family review':'Household reports',weekly?'Capture a win, agree on priorities and assign the next steps.':'Compare progress and decide what needs attention.',actions);
 const nav='<nav aria-label="Report views" class="rv-nav">'+tabs.map(x=>{
  const label=x==='Sunday review'?'<span class="rv-long">Sunday </span>Review':x;
  return button(label,'rv-tab','data-key="'+x+'" aria-label="'+x+'" aria-pressed="'+(rvTab===x)+'"',rvTab===x?'active':'')
 }).join('')+'</nav>';
 if(weekly)return '<div class="rv-root rv-family">'+header+nav+rvReview()+'</div>';
 const span=rvSpan(),prior=rvPrevious(span),s=rvStats(span);
 return '<div class="rv-root">'+header+nav+rvControls(span,prior)+(financial?rvMoneyPanel(span,prior):rvTab==='Activity'?rvActivity(s):rvOverview(s,rvStats(prior)))+'</div>'
}

function rvCSV(){
 const span=rvSpan(),prev=rvPrevious(span),selected=rvStats(span),old=rvStats(prev);
 const rows=[['Family HQ',rvTab,reportPeriod,span.start,span.end,state.settings.timezone],['Previous',prev.start,prev.end],['Excludes health and document records.']];
 if(rvTab==='Money'&&cashAccess()){
  const s=rvMoney(span),prior=rvMoney(prev);
  rows.push(['Currency',finCur()],['Measure','Selected','Previous']);
  for(const [name,key] of [['Net paid','paid'],['Income received','income'],['Net cash flow','net'],['Net savings transfers','saved'],['After savings','available'],['Still unpaid with due dates in range','unpaid']])rows.push([name,finDec(s[key]),finDec(prior[key])]);
  rows.push([],['Payment date','Section','Title','Original','Adjustments','Net paid','Category']);
  for(const {parent:p,total} of s.payments)rows.push([p.paid_on,md(p.module)[1],p.title,finDec(p.cents),finDec(total-p.cents),finDec(total),p.category]);
  rows.push([],['Section','Created','Completions','Open now','Overdue now','Net paid']);
  for(const mod of ['expenses','utilities']){
   const open=state.records.filter(r=>r.module===mod&&!done(r));
   const events=state.activity.filter(x=>x.module===mod&&rvInside(x.day,span));
   rows.push([md(mod)[1],events.filter(x=>x.action==='created').length,events.filter(x=>x.action==='completed').length,open.length,open.filter(x=>x.due&&x.due<today()).length,finDec(s.payments.filter(x=>x.parent.module===mod).reduce((n,x)=>n+x.total,0))])
  }
 }else if(rvTab==='Activity'){
  rows.push(['Dates shown',(rvDays||span).start,(rvDays||span).end],['Section',rvSection?md(rvSection)[1]:'All'],['Type',rvStatus],[],['Local date','Section','Event','Item']);
  for(const x of rvEvents(selected))rows.push([x.day,md(x.module)[1],x.action,state.records.find(r=>r.module===x.module&&r.id===x.record_id)?.title||''])
 }
 if(rvTab!=='Activity'){
  rows.push([],['Household section','Created','Completions','Previous created','Previous completions','Open now','Overdue now']);
  for(const x of selected.areas){
   const p=old.areas.find(y=>y.key===x.key);
   rows.push([x.label,x.created,x.completed,p.created,p.completed,x.open,x.late])
  }
  rows.push(['Total',selected.created,selected.completed,old.created,old.completed,selected.open.length,selected.late.length])
 }
 downloadFile('Family-HQ-'+rvTab+'-'+span.start+'-'+span.end+'.csv',rows.map(a=>a.map(csvValue).join(',')).join('\r\n'),'text/csv')
}
function rvResetFilters(){rvLimit=16;rvDays=null;rvSection='';rvStatus='All'}
document.addEventListener('change',e=>{
 const t=e.target;
 if(t.id==='rv-area'||t.id==='rv-status'){
  if(t.id==='rv-area')rvSection=t.value;else rvStatus=t.value;
  rvLimit=16;draw();document.getElementById(t.id)?.focus({preventScroll:true})
 }
 if(t.id==='rv-saved'&&t.value)rvChangeWeek(t.value)
})
function rvCustomForm(){
 const r=rvSpan();
 modalOpen('Custom date range',`<form class="form-grid" id="rv-range">${pfield('start','From',r.start,'date','min="1900-01-01" max="'+today()+'" required')+pfield('end','Through',r.end,'date','min="1900-01-01" max="'+today()+'" required')}
 <div class="span2">${rvHint('Select up to 366 days. The comparison covers the same number of days immediately before your selection.')}</div><div class="span2 inline pend">${submitBtn('Apply dates')}</div></form>`)
}
function rvTaskList(section,late=false){
 const s=rvStats(rvSpan(),section),items=late?s.late:s.open;
 modalOpen(late?'Overdue now':section?md(section)[1]:'All open items','<div class="rv-tasks">'+rvHint(items.length+' open today. Changes here update the original records.')+(items.map(task).join('')||rvHint('Nothing outstanding.'))+'</div>')
}
function rvAction(a,el){
 const k=el.dataset.key;
 switch(a){
  case 'period':
   if(k==='Custom')return rvCustomForm();
   reportPeriod=k;rvShift=0;rvResetFilters();break;
  case 'move':rvShift=k==='0'?0:Math.min(0,rvShift+Number(k));rvResetFilters();break;
  case 'tab':return rvOpen(k);
  case 'review':return rvOpen('Sunday review');
  case 'area':case 'days':
   window.scrollTo(0,0);rvResetFilters();rvTab='Activity';
   if(a==='days'){const [start,end]=k.split('|');rvDays={start,end}}else rvSection=k;
   break;
  case 'clear-days':rvDays=null;break;
  case 'more':rvLimit+=20;break;
  case 'tasks':case 'late':return rvTaskList(k,a==='late');
  case 'export':return rvCSV();
  case 'print':return window.print();
  case 'week':return rvChangeWeek(k);
  case 'calendar':weekDay=k;whoWeek='';return navigate('week');
  case 'write':return rvEditor();
  case 'add':return rvAddRow(el.closest('form'));
  case 'remove':return el.closest('.rv-new').remove();
  case 'back':return rvEditor(el.closest('form').proposal);
  case 'copy':return rvCopy()
 }
 draw()
}
