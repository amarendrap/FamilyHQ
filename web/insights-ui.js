const miTabs=['Overview','Recurring costs','Forecast','Savings plan'];
const miBtn=(s,a,key='',cls='')=>button(s,'mi-'+a,'data-key="'+esc(key)+'"',cls);
const miGo=(s,t,cls='')=>miBtn(s,'tab',t,cls);
const miText=s=>'<p class="mi-copy">'+esc(s)+'</p>';
const miTag=(s,c='')=>'<span class="mi-tag '+c+'">'+esc(s)+'</span>';
const miCard=(title,content,tools='',c='')=>'<section class="card mi-card '+c+'">'+fmHead(title,tools)+content+'</section>';
const miPair=(label,value)=>'<div class="mi-pair"><span>'+esc(label)+'</span><b>'+esc(value)+'</b></div>';
const miRow=(title,note,action='',badge='')=>'<div class="mi-line"><div><b>'+esc(title)+'</b>'+badge+miText(note)+'</div>'+(action?'<div class="inline">'+action+'</div>':'')+'</div>';
const miMetric=(label,value,note,icon,c='')=>'<div class="mi-metric '+c+'"><span>'+lineIcon(icon,19)+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></div>';
const miDifference=n=>n==null?'No baseline':!n?'No change':finAmt(Math.abs(n))+(n>0?' higher':' lower');
const miDateRange=(a,b)=>formatDate(a)+' – '+formatDate(b);
const miMonthName=m=>new Date(m+'-01T12:00Z').toLocaleDateString('en-CA',{month:'short',timeZone:'UTC'});
const miLabel=x=>x.incoming?'Payday':({bill:'Bill',policy:'Insurance',mortgage:'Mortgage',subscription:'Subscription',allowance:'Allowance'}[x.source]||'Expense');
const miChip=(label,a,key,on)=>button(label,'mi-'+a,'aria-pressed="'+on+'" data-key="'+esc(key)+'"');
const miAlert=(text,other='')=>'<div class="mi-alert"><span>'+esc(text)+'</span>'+other+'</div>';
function miJump(t='Overview'){
 if(!miAccess())return;
 miTab=miTabs.includes(t)?t:'Overview';miFilter='All';miSearch='';miLimit=16;miDay='';finTab='Insights';finPeriod='';
 if(page!=='finance')navigate('finance');else{draw();window.scrollTo(0,0)}
}
function miPage(){
 if(!miAccess())return '';
 const b=miOverviewData(),f=b.f;
 const header=intro('Money insights','Household spending in '+finCur()+' · Admins and adults only',fgo('Family finances','Overview')+(typeof wlGo==='function'?wlGo('Family wealth','Overview'):'')+fb('Record expense','expense','','primary'));
 const nav='<nav class="mi-tabs" aria-label="Money insights">'+miTabs.map(t=>miChip(t,'tab',t,t===miTab)).join('')+'</nav>';
 const view=miTab==='Overview'?miSummary(b):miTab==='Recurring costs'?miRecurring(b):miTab==='Forecast'?miForecast(b):miScenarios(b);
 return `<div class="finance mi-root">${header}${nav}${view}
 <div class="fm-foot">${miText('Based on entries in Family HQ. No money is moved and no services are changed.')}
 <div class="inline">${miBtn('Export forecast CSV','csv')+button('Print','print')}</div></div></div>`
}
function miTrend(b){
 const h=b.history,top=Math.max(1,...h.months.map(x=>x.paid)),at=h.now.paid;
 const compare=h.baseline==null?'Add history from at least two of the last three months to compare.':(at===h.baseline?'Level with':miDifference(at-h.baseline)+' than')+' the recent average through this day of the month ('+finAmt(h.baseline)+').';
 const bars=h.months.map((x,i)=>{
  const value=x.rows.length?finAmt(x.paid):'No payments';
  return `<button class="mi-column ${i===6?'current':''}" data-action="mi-month" data-key="${x.key}" aria-label="${esc(finLabel(x.key)+' · '+value)}" title="${esc(value)}">
  <span><i style="height:${x.paid/top*100}%"></i></span><small>${esc(miMonthName(x.key))}</small></button>`
 }).join('');
 return `<section class="card mi-trend"><div class="mi-head"><h2>Paid in ${esc(finLabel(h.now.key))}</h2>${miTag('Through '+formatDate(today()))}</div>
 <strong>${esc(finAmt(at))}</strong><p>${esc(compare)}</p>
 <div class="mi-chart">${bars}</div><small>Six full months and this month so far. Select a month for payments.</small></section>`
}
function miCategories(b){
 const h=b.history,max=Math.max(1,...h.categories.flatMap(x=>[x.present,x.usual||0]));
 const content=h.categories.map((x,i)=>`<button data-action="mi-category" data-key="${i}" class="mi-category">
 <div><b>${esc(x.name)}</b><b>${esc(finAmt(x.present))}</b></div>
 <span class="mi-track"><i style="width:${x.present/max*100}%"></i>${x.usual==null?'':'<em style="left:'+x.usual/max*100+'%"></em>'}</span>
 <small>${esc(x.usual==null?'Open payments':miDifference(x.change)+' · Average '+finAmt(x.usual))}</small></button>`).join('');
 return miCard('Spending by category',content?miText(h.baseline==null?'Green shows this month. Record payments in at least two of the last three months to see a comparison.':'Green shows this month. Each marker shows the average through the same day across '+h.active.length+' recent months with payments.')+content:fmEmpty('No payments to compare','Record expenses or review a statement import to build your history.',olGo('Import','Import')),fgo('Budget','Budget','subtle'))
}
function miSummary(b){
 const {f,history:h}=b,limit=finLimit(h.now.key),affected=b.patterns.filter(x=>!x.schedule);
 const next=b.services[0],higher=b.patterns.filter(x=>x.delta>0);
 const lower=limit==null?null:limit-h.now.paid;
 const month=miCard('This month',miPair('Recorded income',finAmt(b.forecast.actual.income))+miPair('Savings transfers',finAmt(b.forecast.actual.saved))+
 miPair('After spending and savings',finAmt(b.forecast.actual.available))+
 (limit==null?miText('Set a monthly spending limit to see what remains.'):fmBar(h.now.paid,limit)+miText(fmLabel(lower,'left','over')+' against a '+finAmt(limit)+' budget.'))+
 '<div class="inline">'+fgo('Cash flow','Cash flow')+fgo('Monthly budget','Budget')+'</div>');
 const signals=[];
 if(f.below)signals.push(miRow('Below your cash floor',formatDate(f.below.date)+' · Projected '+finAmt(f.below.balance),miGo('Forecast','Forecast'),miTag('Review','coral')));
 if(f.earlier.length)signals.push(miRow('Past due',f.earlier.length+' outside this outlook.',miBtn('Check dates','earlier')));
 if(h.largest)signals.push(miRow(h.largest.name,finAmt(h.largest.change)+' above the recent same-period average.',miBtn('Details','category',h.categories.indexOf(h.largest))));
 if(higher.length)signals.push(miRow('A repeated charge increased',higher[0].title+' · '+finAmt(higher[0].delta)+' above its earlier median.',miBtn('Check','pattern',higher[0].id)));
 if(affected.length)signals.push(miRow('Possible recurring charges',affected.length+' payment patterns to review.',miGo('See patterns','Recurring costs')));
 if(next)signals.push(miRow('Next subscription',next.title+' · '+formatDate(next.next)+' · '+finAmt(next.amount),olEdit(next,'Review')));
 const short=miCard('Worth a look',signals.join('')||fmEmpty('No changes flagged','Scheduled bills and repeat payments will appear here.',olAdd('subscription','Add subscription')));
 const cards=miMetric('Upcoming outflow',finAmt(f.out),'Next '+f.count+' days'+(b.settings.monthly==null?' · Scheduled only':''),'calendar','mint')+
 miMetric('Subscription costs',finAmt(b.annual),b.services.length+' tracked · Annualized','utilities','blue')+
 miMetric('Potential savings',finAmt(f.saved),'Next '+f.count+' days · What-if plan','savings','gold');
 return '<div class="mi-grid">'+miTrend(b)+month+'</div><div class="mi-metrics">'+cards+'</div><div class="mi-grid">'+miCategories(b)+'<div>'+short+
 miCard('Try a savings plan',miText('Compare upcoming cash flow with lower everyday spending or fewer renewals.'),miGo('Try it','Savings plan','subtle'))+'</div></div>'
}
function miRecurring(b){
 const review=b.services.filter(x=>x.decision!=='Keep'),increase=b.patterns.filter(x=>x.delta>0);
 const stats=miMetric('Annual subscriptions',finAmt(b.annual),'Weekly charges use 52 weeks','utilities','mint')+
 miMetric('Marked for review',review.length,finAmt(miSum(review,'annual'))+' annual cost','note','blue')+
 miMetric('Higher charges',increase.length,'Compared with the earlier median','reports','gold');
 const subs=b.services.map(x=>miRow(x.title,finAmt(x.amount)+' '+x.cycle.toLowerCase()+' · Next '+formatDate(x.next)+' · '+finAmt(x.annual)+' / yr · '+olIncluded(x),olEdit(x),miTag(x.decision,x.decision==='Keep'?'':'sand'))).join('');
 const panel=miCard('Subscription register',subs||fmEmpty('No subscriptions yet','Track renewal dates and mark services to review.'),olAdd('subscription','Add subscription','primary'));
 const filters=`<div class="mi-filters"><input type="search" id="mi-search" aria-label="Find recurring charges" placeholder="Find a charge" value="${esc(miSearch)}"><select id="mi-filter" aria-label="Pattern filter">${options(['All','Untracked','Higher amount','Tracked'],miFilter)}</select></div>`;
 const rows=miCard('Repeated payments',miText('At least three payments with the same name and category at regular intervals. A pattern may be an ordinary purchase. Only saved schedules enter projections.')+filters+'<div id="mi-patterns">'+miPatternRows(b.patterns)+'</div>');
 const related=miCard('Renewal decisions',miText('“Consider cancelling” marks a service for review. Use Savings plan to test the effect on your cash flow.')+
 '<div class="inline">'+miGo('Compare savings','Savings plan','subtle')+olGo('Manage contracts','Bills & cover')+'</div>');
 return '<div class="mi-metrics">'+stats+'</div><div class="mi-grid">'+rows+'<div>'+panel+related+'</div></div>'
}
function miPatternRows(patterns){
 const rows=patterns.filter(x=>finKey(x.title+' '+x.category).includes(finKey(miSearch))&&
  (miFilter==='All'||miFilter==='Untracked'&&!x.schedule||miFilter==='Tracked'&&x.schedule||miFilter==='Higher amount'&&x.delta>0));
 return rows.slice(0,miLimit).map(x=>miRow(x.title,x.cycle+' · '+x.rows.length+' payments · Latest '+finAmt(x.amount)+' · '+miDifference(x.delta),miBtn('Details','pattern',x.id),miTag(x.schedule?'Tracked':'Possible',x.schedule?'':'sand'))).join('')+
 (rows.length>miLimit?miBtn('Show more','more'):'')+(rows.length?'':miText('No matching patterns. Entries with irregular dates stay in payment history.'))
}
function miPaymentList(lines){
 return lines.map(x=>miRow(x.title,formatDate(x.date)+' · '+finAmt(x.amount)+(x.adjusted?' · Adjusted':''),button('Review','review-payment','data-id="'+esc(x.id)+'"'))).join('')||miText('No payments recorded in this period.')
}
function miPatternDetails(x){
 if(!x)throw Error('This pattern changed. Refresh and try again.');
 const action=x.canTrack?miBtn('Track subscription','track',x.id,'primary'):x.schedule?.kind==='subscription'?olEdit(x.schedule,'Edit subscription'):x.schedule?button('Open bill','edit','data-id="'+esc(x.schedule.id)+'"'):'';
 modalOpen(x.title,miText('Possible '+x.cycle.toLowerCase()+' charge · '+x.category)+miPair('Latest payment',finAmt(x.amount))+miPair('Previous median',finAmt(x.typical))+
 miPair('Estimated next date',formatDate(x.due))+miText('This is a timing estimate. Check the name, amount and next date before adding any schedule. A higher charge may reflect usage or a one-time fee.')+
 action+miPaymentList(x.rows))
}
function miDetail(b,cmd,key){
 if(cmd==='month'){
  const m=b.history.months.find(x=>x.key===key);
  if(m)modalOpen(finLabel(key),miPair('Recorded payments',finAmt(m.paid))+miPaymentList(m.rows));return
 }
 if(cmd==='category'){
  const x=b.history.categories[+key];if(!x)return;
  const breakdown=b.history.active.map(m=>miPair(miDateRange(m.key+'-01',m.last),finAmt(x.amounts[b.history.months.indexOf(m)]))).join('');
  modalOpen(x.name,miPair('This month so far',finAmt(x.present))+breakdown+miText('Current payments include any corrections, grouped by the original payment date.')+miPaymentList(b.history.now.rows.filter(r=>finKey(r.category)===x.key)));return
 }
 if(cmd==='pattern')return miPatternDetails(b.patterns.find(x=>x.id===key));
 if(cmd==='track'){
  const x=b.patterns.find(y=>y.id===key);
  if(!x?.canTrack)throw Error('Review the latest pattern before tracking.');
  return olForm('subscription',{title:x.title,amount:x.amount,cycle:x.cycle,due:x.due,decision:'Review',include:false})
 }
}

function miWindow(f){
 return `<div class="mi-window"><b>${esc(miDateRange(f.first,f.end))}</b><div class="mi-switch" aria-label="Forecast duration">${[30,60,90].map(n=>miChip(n+' days','window',n,n===f.count)).join('')}</div></div>`
}
function miWatch(b){
 const {f,start}=b;
 const notices=[];
 if(!f.items.length&&b.settings.monthly==null)notices.push(miAlert('No scheduled entries in this period. Add expected income or bills to build a forecast.',fgo('Cash flow','Cash flow')));
 if(f.below)notices.push(miAlert('Projected cash first falls below '+finAmt(f.threshold)+' on '+formatDate(f.below.date)+'.',miGo('Compare options','Savings plan')));
 if(f.earlier.length)notices.push(miAlert(f.earlier.length+(f.earlier.length===1?' past-due entry is':' past-due entries are')+' outside the forecast.',miBtn('Past due','earlier')));
 if(f.matches.length)notices.push(miAlert(f.matches.length+(f.matches.length===1?' matching contract charge':' matching contract charges')+' left out to avoid double counting.',miBtn('Check matches','matches')));
 if(f.missing)notices.push(miAlert(f.missing+(f.missing===1?' bill has':' bills have')+' no positive estimate. Spending may be understated.'));
 if(start===null)notices.push(miAlert('Add this month’s opening cash to estimate your lowest balance.',olBtn('Set opening cash','opening')));
 return notices.join('')
}
function miWeekRows(f){
 const max=Math.max(1,...f.weeks.flatMap(w=>[w.income,w.out]));
 return `<div class="mi-key"><span>Income</span><span>Spending</span></div>${f.weeks.map((w,i)=>`<button class="mi-week" data-action="mi-week" data-key="${i}" aria-pressed="${miDay===w.first}" aria-label="${esc(miDateRange(w.first,w.end)+' · Income '+finAmt(w.income)+' · Outflow '+finAmt(w.out))}">
 <span>${esc(miDateRange(w.first,w.end))}</span>
 <span class="mi-bars"><i style="width:${100*w.income/max}%"></i><i style="width:${100*w.out/max}%"></i></span>
 <b class="${w.net<0?'mi-red':''}">${esc((w.net>0?'+':'')+finAmt(w.net))}</b></button>`).join('')}`
}
function miEvent(x){
 const tools=x.source==='bill'?button('View bill','edit','data-id="'+esc(x.id)+'"'):['payday','allowance'].includes(x.source)?fgo('Schedule','Cash flow'):olEdit(x,'Details');
 const note=formatDate(x.date)+' · '+miLabel(x)+' · '+(x.incoming?'+':'−')+finAmt(x.amount);
 return miRow(x.title,note,tools,x.skipped?miTag('In savings plan','sand'):'')
}
function miWeekDetail(b){
 const f=b.f,w=f.weeks.find(x=>x.first===miDay)||f.weeks[0],items=w.days.flatMap(d=>d.items);
 const txt=b.start==null?'Cumulative change':'Projected closing cash';
 return miCard(miDateRange(w.first,w.end),miPair('Expected income',finAmt(w.income))+miPair('Dated charges',finAmt(miSum(w.days,'due')))+
 miPair('Everyday costs',b.settings.monthly===null?'Not set':finAmt(miSum(w.days,'variable')))+miPair(txt,finAmt(w.close))+
 (items.map(miEvent).join('')||miText('No dated charges or deposits in this period.')))
}
function miForecast(b){
 const {f,start}=b;
 if(!f.weeks.some(w=>w.first===miDay))miDay=f.weeks[0].first;
 const real=start!==null;
 const cards=miMetric('Scheduled income',finAmt(f.income),f.items.some(x=>x.incoming)?'Expected paydays':'No paydays scheduled','finance','mint')+
 miMetric('Projected spending',finAmt(f.out),b.settings.monthly==null?'Scheduled only':finAmt(f.variable)+' for everyday costs','groceries','blue')+
 miMetric(real?'Lowest closing cash':'Lowest net change',finAmt(f.low.balance),formatDate(f.low.date),'reports',f.below?'peach':'gold');
 const chart=miCard('Weekly cash flow',miText('Select a week to see the entries. The amount on the right is the weekly change.')+miWeekRows(f),olGo('12-month view','Forecast','subtle'));
 const sum=miCard('How this adds up',(real?miPair('Estimated cash today',finAmt(start)):'')+miPair('Change over '+f.count+' days',finAmt(f.net))+(real?miPair('Closing cash',finAmt(f.closing)):'')+
 miText('Starts today after recorded income, payments and savings transfers. Includes dated paydays, bills, allowances and contracts you enabled. Undated costs, previous overdue amounts and 12-month assumptions stay out.')+
 miText('Everyday costs are spread over the actual days in each month. The final week may be shorter.')+
 '<div class="inline">'+miGo('Edit assumptions','Savings plan','subtle')+fgo('Cash flow','Cash flow')+'</div>');
 return miWindow(f)+'<div class="mi-metrics">'+cards+'</div>'+miWatch(b)+'<div class="mi-grid"><div>'+chart+sum+'</div><div class="mi-breakdown" id="mi-detail">'+miWeekDetail(b)+'</div></div>'
}
const miCashInput=(name,label,val,draft)=>pfield(name,label,draft?.elements[name].value??finDec(val),'number','min="0" max="9999999999.99" step=".01" inputmode="decimal" placeholder="Optional"');
function miScenarios(b){
 const {settings:p,f}=b,services=b.services.filter(x=>x.include);
 // Preserve unsaved fields when the duration changes or sync redraws the page.
 const current=document.getElementById('mi-plan'),draft=current?.dataset?.dirty==='true'?current:null;
 const stale=draft&&draft.dataset.version!==state.finance.version;
 const checks=draft?new FormData(draft).getAll('exclude'):p.exclude;
 const skipped=services.filter(x=>p.exclude.includes(x.id));
 const changed=p.exclude.length-skipped.length;
 const annual=miSum(skipped,'annual')+12*p.reduce;
 const cards=miMetric('Current outflow',finAmt(f.out),'Next '+f.count+' days','expenses','blue')+
 miMetric('With changes',finAmt(f.out-f.saved),'Same period','finance','mint')+
 miMetric('Potential reduction',finAmt(f.saved),finAmt(annual)+' annualized','savings','gold');
 const list=services.map(x=>`<label class="mi-option"><input type="checkbox" name="exclude" value="${esc(x.id)}" ${checks.includes(x.id)?'checked':''}><span><b>${esc(x.title)}</b><small>${esc(x.decision+' · '+finAmt(x.amount)+' '+x.cycle.toLowerCase()+' · '+finAmt(x.annual)+' / yr')}</small></span></label>`).join('');
 const sample=b.variable==null?miText('A typical spending estimate becomes available after three previous months with recorded payments.'):
 miText('Median everyday spending was '+finAmt(b.variable)+' over the last three months with recurring names and allowances removed. Check this estimate against your budget.')+miBtn('Use '+finAmt(b.variable),'median');
 const editor=miCard('Test a change',`<form class="form-grid planform" id="mi-plan" data-dirty="${!!draft}" data-version="${esc(draft?.dataset.version??state.finance.version)}" data-days="${f.count}">
 <div class="span2">${stale?miAlert('Finances changed while you were editing. Reload the latest plan before starting again.',miBtn('Reload plan','reload')):''}${miText('Set a monthly amount for everyday spending outside your schedules. Leave it blank to project dated charges only.')}</div>
 ${miCashInput('monthly','Everyday costs per month',p.monthly,draft)+miCashInput('reduce','Spend less per month',p.reduce,draft)}
 <div class="span2">${sample}</div>
 ${miCashInput('floor','Cash floor',p.floor,draft)}
 <div class="span2">${miText('An opening cash balance is needed to flag days below your cash floor. Leave the floor blank to check for a negative balance.')}<h3>Model skipping renewals</h3>
 ${miText('Select services to leave out of the comparison. Their actual schedules stay unchanged. Only subscriptions included in the forecast appear here.')}
 ${list||olGo('Manage subscriptions','Bills & cover','subtle')}
 ${changed?miText('Some saved services are no longer included. They are ignored in this comparison.'):''}</div>
 <div class="span2 inline">${submitBtn('Preview changes')+miBtn('Reset inputs','reset')}</div></form>`);
 const money=b.start!==null;
 const compare=miCard(p.id?'Saved comparison':'Baseline',miPair('Everyday reduction',finAmt(f.reduced))+miPair('Renewals skipped',finAmt(f.avoided))+
 miPair(money?'Baseline closing cash':'Baseline net change',finAmt(f.closing))+miPair(money?'New closing cash':'New net change',finAmt(f.alternate))+
 (money?miPair('New lowest cash',finAmt(f.altLow.alternate)):'')+
 miText('Annualized savings use the selected services’ full cost and 12 monthly spending reductions. The short-term estimate counts only upcoming renewals and omits exact matches with a bill or payment.')+
 miText('Only a confirmed plan updates your household’s insights. It cannot cancel services, transfer money or change your monthly budget.')+miGo('View forecast','Forecast','subtle'));
 const active=olList('goal').filter(x=>!x.paused).map(x=>({...x,...goalStatus(x)})).filter(x=>x.remaining>0);
 const goals=miCard('Savings goals',active.length?miText('How much of each remaining goal the same potential reduction could cover, considered separately.')+active.map(x=>miRow(x.title,finAmt(x.remaining)+' left · '+Math.floor(fmPercent(f.saved,x.remaining))+'% covered')).join(''):miText('Create a goal to compare it with potential savings.'),fgo('Goals','Savings','subtle'));
 return miWindow(f)+'<div class="mi-metrics">'+cards+'</div><div class="mi-grid">'+editor+'<div>'+compare+goals+'</div></div>'
}
function miPreview(form,fd,v){
 if(form.dataset.version!==state.finance.version)throw Error('Your finances changed. Reopen the plan first.');
 const asCents=n=>{
  if(n==='')return null;
  if(!/^\d{1,10}(\.\d\d?)?$/.test(n))throw Error('Enter a non-negative amount with at most two decimal places.');
  return Math.round(Number(n)*100)
 };
 const b=miBase(),prefs={days:Number(form.dataset.days),monthly:asCents(v.monthly),reduce:asCents(v.reduce)??0,floor:asCents(v.floor),exclude:fd.getAll('exclude')};
 if(prefs.reduce>(prefs.monthly||0))throw Error('The reduction cannot exceed everyday costs.');
 const f=miFlow(b,prefs,prefs.days);
 const services=b.services.filter(x=>prefs.exclude.includes(x.id));
 const cash=b.start!==null;
 const details=miText(miDateRange(f.first,f.end)+' · '+f.count+' days')+miPair('Monthly everyday costs',prefs.monthly==null?'Not set':finAmt(prefs.monthly))+miPair('Monthly reduction',finAmt(prefs.reduce))+
 miPair('Cash floor',prefs.floor==null?'Default':finAmt(prefs.floor))+miPair('Model skipping',services.map(x=>x.title).join(', ')||'None')+
 miPair('Projected outflow',finAmt(f.out))+miPair('With these changes',finAmt(f.out-f.saved))+miPair('Potential reduction',finAmt(f.saved))+
 miPair(cash?'Closing cash with changes':'Net change with plan',finAmt(f.alternate))+
 (cash?miPair('Lowest cash with plan',finAmt(f.altLow.alternate)+' · '+formatDate(f.altLow.date)):miText('There is no opening cash balance. Only the change can be projected.'))+
 (cash&&f.altLow.alternate<f.threshold?miAlert('Even with these changes, projected cash falls '+finAmt(f.threshold-f.altLow.alternate)+' below your floor of '+finAmt(f.threshold)+'.'):'')+
 (f.matches.length?miText('Exact bill or payment matches stay outside the subscription reduction.'):'')+
 miText('Saving replaces the household scenario for admins and adults. No new payments, transfers or cancellations will occur.');
 modalOpen('Compare your plan','<form id="mi-confirm">'+details+'<div class="inline pend">'+miBtn('Keep editing','back')+submitBtn('Save scenario')+'</div></form>');
 const confirm=document.getElementById('mi-confirm');
 confirm.payload={...prefs,action:'insights',monthly:finDec(prefs.monthly),floor:finDec(prefs.floor),reduce:finDec(prefs.reduce),confirmed:true};
 confirm.dataset.version=form.dataset.version
}
async function miSubmit(form,fd,v){
 if(!miAccess())return;
 if(form.id==='mi-plan')return miPreview(form,fd,v);
 if(form.id!=='mi-confirm'||!form.payload)return;
 await api('finance','POST',form.payload,form.dataset.version);
 miDays=0;miDay='';document.getElementById('mi-plan')?.removeAttribute('data-dirty');modal.innerHTML='';await refresh();window.scrollTo(0,0);toast('Household scenario saved.')
}
function miCSV(b){
 const f=b.f,cash=b.start!==null;
 const data=[['Family HQ','Spending outlook',finCur(),f.first,f.end],['Projected income',finDec(f.income)],['Projected spending',finDec(f.out)],['Potential reduction',finDec(f.saved)],['Opening estimate',finDec(b.start)],['Unpriced or zero bills',f.missing],
 ['Monthly everyday amount',finDec(b.settings.monthly)],['Monthly reduction',finDec(b.settings.reduce)],['Cash floor',finDec(b.settings.floor)],['Skipped in comparison',...b.services.filter(x=>x.include&&b.settings.exclude.includes(x.id)).map(x=>x.title)],
 [],['Date','Income','Scheduled charges','Everyday estimate','Skipped renewals','Reduced everyday estimate',cash?'Closing cash':'Cumulative change',cash?'Alternative cash':'Alternative change']];
 for(const d of f.days)data.push([d.date,...[d.income,d.due,d.variable,d.avoided,d.adjusted,d.balance,d.alternate].map(finDec)]);
 data.push([],['Date','Item','Type','Amount','Scenario']);
 for(const x of f.items)data.push([x.date,x.title,miLabel(x),finDec(x.amount),x.skipped?'Model skipping':'Included']);
 for(const x of f.matches)data.push([x.date,x.title,miLabel(x),finDec(x.amount),'Excluded match · '+x.reason]);
 downloadFile('Family-HQ-outlook-'+f.first+'-'+f.end+'.csv',data.map(r=>r.map(csvValue).join(',')).join('\r\n'),'text/csv')
}
function miAct(a,el){
 if(!miAccess())return;
 const key=el.dataset.key;
 switch(a){
  case 'tab':return miJump(key);
  case 'window':miDays=+key;miDay='';return draw();
  case 'week':{
   const b=miOverviewData(),week=b.f.weeks[+key];if(!week)return;
   miDay=week.first;draw();
   if(window.matchMedia('(max-width: 1050px)').matches)document.getElementById('mi-detail')?.scrollIntoView({block:'start'});
   else document.querySelector('.mi-week[aria-pressed="true"]')?.focus({preventScroll:true});
   return
  }
  case 'back':modal.innerHTML='';return;
  case 'reload':el.form.removeAttribute('data-dirty');return draw();
  case 'reset':{
   const f=el.form;f.dataset.dirty='true';f.elements.monthly.value='';f.elements.floor.value='';f.elements.reduce.value='0';
   for(const x of f.querySelectorAll('[name=exclude]'))x.checked=false;
   return
  }
  case 'median':el.form.dataset.dirty='true';el.form.elements.monthly.value=finDec(miBase().variable);return;
  case 'earlier':return modalOpen('Past due',miText('Review earlier dates before relying on the short-term outlook.')+miOverviewData().f.earlier.map(x=>miRow(x.title,formatDate(x.date)+' · '+miLabel(x)+' · '+finAmt(x.amount))).join('')+miBtn('Open cash flow','flow'));
  case 'flow':modal.innerHTML='';return moneyAction('open',{dataset:{key:'Cash flow'}});
  case 'matches':return modalOpen('Matching charges',miText('An included contract matches a payment or bill by name, date and amount. The contract copy is omitted. Verify both entries before changing a schedule.')+miOverviewData().f.matches.map(x=>miRow(x.title,formatDate(x.date)+' · '+finAmt(x.amount)+' · '+x.reason,olEdit(x))).join(''));
  case 'more':miLimit+=16;return miUpdatePatterns();
  case 'csv':return miCSV(miOverviewData())
 }
 return miDetail(miOverviewData(),a,key)
}
function miUpdatePatterns(){
 const box=document.getElementById('mi-patterns');
 if(box&&miAccess())box.innerHTML=miPatternRows(miPatterns(miSource()))
}
document.addEventListener('input',e=>{
 if(e.target.form?.id==='mi-plan')e.target.form.dataset.dirty='true';
 if(e.target.id==='mi-search'){miSearch=e.target.value;miLimit=16;miUpdatePatterns()}
});
document.addEventListener('change',e=>{
 if(e.target.id==='mi-filter'){miFilter=e.target.value;miLimit=16;miUpdatePatterns()}
});

