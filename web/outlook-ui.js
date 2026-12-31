let olTab='Summary',olPoint=0;
const olSections=['Summary','Forecast','Accounts','Bills & cover','Calculators','Import'];
const olBtn=(label,a,k='',css='')=>button(label,'ol-'+a,'data-key="'+esc(k)+'"',css);
const olGo=(label,k,css='')=>olBtn(label,'section',k,css);
const olAdd=(kind,label,css='')=>olBtn(label,'form',kind,css);
const olEdit=(x,label='Edit')=>olAdd(x.id,label);
const olTag=(s,cls='')=>'<span class="ol-tag '+cls+'">'+esc(s)+'</span>';
const olStat=(s,n)=>n==null?'<div class="fm-num"><span>'+esc(s)+'</span><b>—</b></div>':fmStat(s,n,n<0?'fm-red':'');
const olPair=(a,b)=>'<div class="fm-pair">'+a+b+'</div>';
const olLine=(s,value)=>'<div class="fm-sum"><span>'+esc(s)+'</span><b>'+esc(value)+'</b></div>';
const olDetail=(s,n)=>olLine(s,finAmt(n));
const olCard=(title,body,tools='',cls='')=>'<section class="card '+cls+'">'+fmHead(title,tools)+body+'</section>';
const olGrid=(a,b)=>'<div class="fm-grid">'+a+b+'</div>';
function olPage(){
 const body=olTab==='Forecast'?olProjection():olTab==='Accounts'?olAccounts():olTab==='Bills & cover'?olContracts():olTab==='Calculators'?olCalculators():olTab==='Import'?olImportPage():olSummary();
 return '<div class="ol" id="ol-root"><nav class="ol-nav" aria-label="Planning sections">'+olSections.map((s,i)=>'<button type="button" data-action="ol-section" data-key="'+s+'" aria-pressed="'+(s===olTab)+'">'+lineIcon(['dashboard','reports','finance','utilities','savings','note'][i],17)+s+'</button>').join('')+'</nav>'+body+'</div>'
}
function olSummary(){
 const w=olWorth(),f=olForecast(),ready=w.count>0;
 const hero='<section class="card fm-cash ol-worth"><div class="fm-head"><h2>Household net worth</h2><span class="fm-currency">'+esc(finCur())+'</span></div>'+
 '<div class="fm-hero-num">'+(ready?finAmt(w.net):'Add a balance')+'</div><p>'+(ready?'From your latest saved balances':'Start with cash, property or a debt.')+'</p>'+
 (ready?olPair(fmStat('Assets',w.plus),fmStat('Debts',w.minus))+'<div class="ol-ratio"><i style="width:'+fmPercent(w.plus,w.plus+w.minus)+'%"></i></div>':'')+
 '<div class="inline">'+olAdd('account',ready?'Add account':'Add first account')+olGo('View accounts','Accounts')+'</div></section>';
 const preview=olCard('12-month outlook',olTag('Estimate')+olPair(olStat('Change after savings',f.net),olStat(f.start==null?'Lowest cumulative change':'Lowest closing cash',f.low.running))+
 fmHint('Lowest point in '+finLabel(f.low.period)+'. '+(f.start==null?'Add opening cash for a closing balance.':'Includes this month’s opening cash.'))+
 olChart(f.months)+(!f.months.some(r=>r.expected||r.addIn)?fmHint('No future income included. Add paydays or an income estimate.'):''),
 olGo('Explore forecast','Forecast','subtle'));
 const shortcuts=[['buy','Plan a purchase','Vehicle, education or travel','vehicles'],['retire','Compare retirement ages','Test income and savings','savings'],['mortgage','Track a mortgage','See the effect of extra payments','home']];
 const quick='<div class="ol-shortcuts">'+shortcuts.map(([k,t,d,i])=>'<button type="button" data-action="ol-form" data-key="'+k+'">'+fmBubble(i)+'<span><b>'+t+'</b><small>'+d+'</small></span></button>').join('')+'</div>';
 const {compared,flags}=olFlags(),x=olOne('reserve'),g=x&&olFund(x);
 const reserve=olCard('Emergency fund',g?'<div class="ol-em"><b>'+g.months.toFixed(1)+'</b> of '+x.months+' months covered</div>'+fmBar(g.balance,g.needed)+
 olDetail(g.g?g.g.title:'Set aside',g.balance)+olDetail('Monthly essentials',x.essential)+olDetail('Target',g.needed)+fmHint(g.gap?finAmt(g.gap)+' to reach your target.':'Your balance covers the target.'):
 fmEmpty('How long could your savings last?','Link a savings goal or enter a reserve and monthly essentials.',olAdd('reserve','Set up emergency fund')),x?olEdit(x):'');
 const unusual=olCard('Unusual spending',olTag(finLabel(olCurrent(),'short'))+
 (flags.map(x=>fmRow(x.name,finAmt(x.spent)+' paid vs '+finAmt(x.mean)+' typical · '+x.months+' months','+'+finAmt(x.delta),'','fm-red')).join('')||
 fmHint(compared?'No large increases across '+compared+' comparable categories.':'Needs payments in the same category in at least two of the last three completed months.'))+
 fmHint('Flags spending at least 25% and '+finAmt(2500)+' above the average of months with payments.'),olGo('Import activity','Import','subtle'));
 const subs=olList('subscription'),due=olRenewals().sort((a,b)=>a.due.localeCompare(b.due));
 const recurring=olCard('Bills & insurance',olPair(olStat('Annual subscriptions',subs.reduce((n,x)=>n+olAnnual(x),0)),olStat('Flagged for review',subs.filter(x=>x.decision!=='Keep').reduce((n,x)=>n+olAnnual(x),0)))+
 (due.slice(0,3).map(x=>fmRow(x.title,x.due<today()?'Review overdue':'Next review',formatDate(x.due),olAdd(x.id,'Open','subtle'))).join('')||fmHint('Track policy renewals and compare recurring fees.')),olGo('Manage','Bills & cover','subtle'));
 const goals=olCard('Family goals',(olList('goal').filter(x=>!x.paused).slice(0,4).map(x=>{
  const s=goalStatus(x);
  return olLine(x.title,finAmt(s.balance)+' of '+finAmt(x.target))+fmBar(s.balance,x.target)+fmHint(!s.remaining?'Target reached':s.pace?finAmt(s.pace)+' per month through '+formatDate(x.due):finAmt(s.remaining)+' left')
 }).join('')||fmHint('Choose a starting point and enter your own figures.'))+
 '<div class="inline ol-templates">'+olTemplates.map((t,i)=>olBtn(t,'template',i)).join('')+'</div>',fgo('Manage','Savings','subtle'));
 return olGrid(hero,preview)+quick+olGrid(reserve,unusual)+olGrid(recurring,goals)
}
const olTemplates=['Vehicle','Education','International trip','Parents’ visit','Home repairs','Annual savings'];
function olRenewals(){
 return ['subscription','mortgage','policy'].flatMap(olList).map(x=>({id:x.id,due:x.renew||x.due,title:x.title+' · '+(x.mode==='Quote'?'Quote expiry':x.kind==='subscription'?'Subscription review':'Renewal'),module:'finance',remind:x.kind==='subscription'?3:30}))
}
function olChart(rows,interactive=false){
 const max=Math.max(1,...rows.map(x=>Math.abs(x.net)));
 return '<div class="ol-plot '+(interactive?'ol-interactive':'')+'">'+rows.map((r,i)=>{
  const s=finLabel(r.period)+' · '+finAmt(r.net),attrs=' title="'+esc(s)+'" aria-label="'+esc(s)+'"';
  const bar='<i class="'+(r.net<0?'ol-down':'')+'" style="height:'+Math.abs(r.net)/max*47+'%"></i>';
  const label='<small>'+new Date(r.period+'-01T12:00Z').toLocaleString('en',{month:interactive?'short':'narrow',timeZone:'UTC'})+'</small>';
  return (interactive?'<button type="button" data-action="ol-point" data-key="'+i+'" aria-pressed="'+(olPoint===i)+'"'+attrs+'>':'<span'+attrs+'>')+'<span>'+bar+'</span>'+label+(interactive?'</button>':'</span>')
 }).join('')+'</div>'
}
function olProjection(){
 const f=olForecast(),x=f.months[olPoint],p=olOne('forecast'),cash=f.start!=null,label=cash?'Closing cash':'Cumulative change';
 const noIncome=!f.months.some(r=>r.expected||r.addIn),gap=f.months.find(r=>r.running<0);
 const chart=olCard('12-month cash flow',olTag('Estimate · '+finLabel(olCurrent(),'short')+' – '+finLabel(f.months[11].period,'short'))+
 '<div class="ol-metrics">'+olStat('Opening cash',f.start)+olStat('Change over 12 months',f.net)+olStat(label,f.months[11].running)+'</div>'+
 olChart(f.months,true)+fmHint('Select a month to inspect it. Green is a surplus after savings. Red is a shortfall.')+
 (noIncome?'<div class="fm-status warn">Future income is missing. '+fmPlan('payday')+'</div>':'')+
 (gap&&cash?'<div class="fm-status warn">First negative closing balance in '+finLabel(gap.period)+' · '+finAmt(gap.running)+'</div>':''),
 olBtn('Export CSV','csv')+olAdd('forecast',p?'Edit assumptions':'Set assumptions','primary'));
 const selected=olCard(finLabel(x.period),olDetail('Recorded income',x.postedIn)+olDetail('Payments recorded',x.postedOut)+olDetail('Net savings recorded',x.postedSaved)+
 '<hr>'+olDetail('Scheduled income',x.expected)+olDetail('Scheduled payments',x.bills)+olDetail('Additional contracts',finSum(x.contracts))+olDetail('Other income estimate',x.addIn)+olDetail('Other spending estimate',x.addOut)+olDetail('Planned savings',x.addSave)+
 '<div class="ol-total">'+olDetail('Monthly change',x.net)+olDetail(label,x.running)+'</div>'+
 (x.matches.length?fmHint(x.matches.length+' matching contract charges left out. Same name, amount and day as an existing bill or payment.'):'')+
 '<details><summary>Scheduled items ('+(x.planned.length+x.contracts.length)+')</summary>'+[...x.planned,...x.contracts].map(r=>fmRow(r.title,formatDate(r.date),(r.incoming?'+':'−')+finAmt(r.amount))).join('')+'</details>',olBtn('View month','month',x.period,'subtle'));
 const info=olCard('What’s included',fmHint('This month includes posted transactions and open items due this month. Older overdue items are excluded. Future months use your schedules plus the estimates you enter.')+
 fmHint('Category limits and past spending are not assumed to repeat. Add estimates for groceries and variable costs. Only contracts you opt in are included.')+
 (p?olDetail('Monthly extra income',p.otherIn)+olDetail('Monthly extra costs',p.otherOut)+olDetail('Monthly extra savings',p.save)+fmHint('From next month. '+(p.goals?'Dated goals are spread over the months left, including this one.':'Goal estimates are off.'))+((p.oneIn||p.oneOut)&&p.month>=olCurrent()?olDetail('One-time net · '+finLabel(p.month),p.oneIn-p.oneOut):''):'')+
 (f.months[0].earlier.length?fmHint(f.months[0].earlier.length+' older overdue items excluded. Review Cash flow.'):'')+
 (cash?'':fmHint('Without opening cash the chart shows changes from zero.'))+
 '<div class="inline">'+olBtn('Edit opening cash','opening')+olGo('Review contracts','Bills & cover')+'</div>');
 return chart+olGrid(selected,info)+olCard('Month by month','<div class="ol-table"><table><thead><tr><th>Month</th><th>In</th><th>Out</th><th>Savings</th><th>Change</th><th>'+label+'</th></tr></thead><tbody>'+
 f.months.map((r,i)=>'<tr class="'+(i===olPoint?'ol-picked':'')+'"><th>'+esc(finLabel(r.period,'short'))+'</th>'+[r.income,r.out,r.savings,r.net,r.running].map(n=>'<td class="'+(n<0?'fm-red':'')+'">'+finAmt(n)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>')
}
const olManage=x=>olEdit(x)+olBtn('Archive','archive',x.id,'subtle');
const olIncluded=x=>x.include?'In forecast':'Excluded from forecast';
function olArchive(kinds){
 const list=finItems().filter(x=>kinds.includes(x.kind)&&x.archived);
 return list.length?'<details class="card"><summary>Archived ('+list.length+')</summary>'+list.map(x=>fmRow(x.title,olNames[x.kind],'',olBtn('Restore','archive',x.id))).join('')+'</details>':''
}
function olAccounts(){
 const w=olWorth(),registered=w.assets.filter(x=>olReg.includes(x.type));
 const column=(title,list,total)=>olCard(title,olTag(finAmt(total))+(list.map(x=>fmRow(x.title,(x.type||'Mortgage')+' · '+formatDate(x.date),finAmt(x.amount),olManage(x))).join('')||fmHint('No balances entered yet.')));
 return '<div class="fm-callout"><div><b>Net worth · '+(w.count?finAmt(w.net):'No balances yet')+'</b><p>Use the latest statement for each account. Mortgages appear under debts automatically. Include savings balances once, even when linked to a goal.</p></div><div class="inline">'+olAdd('mortgage','Add mortgage')+olAdd('account','Add account','primary')+'</div></div>'+
 olGrid(column('Assets',w.assets,w.plus),column('Debts',w.debts,w.minus))+
 olCard('Registered savings',fmHint('Track TFSA, RRSP, FHSA and RESP balances against personal contribution targets. Confirm available room and eligibility separately. Account balances and year-to-date contributions are independent.')+
 (registered.map(x=>'<div class="fm-cat">'+fmRow(x.title,x.type+' · '+x.year+' contributions',finAmt(x.contributed),olEdit(x,'Update'))+(x.target==null?fmHint('No target set'):fmBar(x.contributed,x.target)+fmHint(fmLabel(x.target-x.contributed,'to your target','above your target')))+
 (String(x.year)!==today().slice(0,4)?fmHint('Update the contribution year and totals together.'):'')+'</div>').join('')||fmEmpty('Start with an account','Enter a nickname and balance only. Leave out account numbers and login details.')),olBtn('Add registered account','registered'))+
 olCard('Mortgage tracker',olList('mortgage').map(x=>'<div class="ol-contract">'+fmRow(x.title,'Renewal '+formatDate(x.renew)+' · '+olIncluded(x),finAmt(x.amount),olManage(x))+olMortgageResults(x)+'</div>').join('')||fmHint('Compare normal payments with an optional extra principal payment.'),olAdd('mortgage','Calculate mortgage'))+olArchive(['account','mortgage'])
}
function olMortgageResults(x){
 const regular=olLoan(x.amount,x.rate,x.months,0,true),loan=x.extra?olLoan(x.amount,x.rate,x.months,x.extra,true):regular;
 const d=finDiff(x.due,x.renew),byRenewal=Math.max(0,d+(+x.renew.slice(-2)>=Math.min(+x.due.slice(-2),+finEnd(x.renew.slice(0,7)).slice(-2))?1:0));
 const balance=byRenewal?loan.rows[Math.min(byRenewal,loan.rows.length)-1].balance:x.amount;
 return olPair(olStat('First monthly payment',loan.rows[0].paid),olStat('Balance at renewal',balance))+
 olDetail('Regular payment',regular.payment)+olDetail('Projected interest',loan.interest)+olLine('Estimated payoff',loan.rows.length+' months')+
 (x.extra?'<div class="ol-total">'+olDetail('Interest saved with extra payments',regular.interest-loan.interest)+olLine('Time saved',(regular.rows.length-loan.rows.length)+' months')+'</div>':'')+
 '<details><summary>Annual principal and interest</summary>'+loan.rows.map((r,i)=>i%12===0?fmRow('Year '+(i/12+1),'Interest '+finAmt(loan.rows.slice(i,i+12).reduce((n,j)=>n+j.cost,0)),finAmt((i?loan.rows[i-1].balance:x.amount)-loan.rows[Math.min(i+11,loan.rows.length-1)].balance)+' principal'):'').join('')+'</details>'+
 fmHint('Assumes a fixed nominal rate compounded semi-annually through payoff, monthly payments and no fees. Check renewal terms and prepayment privileges.')
}
function olContracts(){
 const services=olList('subscription').sort((a,b)=>olAnnual(b)-olAnnual(a)),policies=olList('policy');
 const annual=services.reduce((a,x)=>a+olAnnual(x),0),cut=services.filter(x=>x.decision==='Consider cancelling').reduce((a,x)=>a+olAnnual(x),0);
 const subs=olCard('Subscriptions',olPair(olStat('Annual cost',annual),olStat('Possible annual reduction',cut))+
 fmHint('The reduction includes only items marked “Consider cancelling”. Weekly costs use 52 weeks. Nothing is cancelled here.')+
 (services.map(x=>fmRow(x.title,x.decision+' · '+finAmt(x.amount)+' '+x.cycle.toLowerCase()+' · Next '+formatDate(x.due)+' · '+olIncluded(x),finAmt(olAnnual(x))+' / yr',olManage(x))).join('')||fmEmpty('Review recurring costs','Add a streaming plan, membership or subscription to see its annual cost.')),
 olAdd('subscription','Add subscription','primary'));
 const ins=olCard('Insurance comparison',fmHint('Compare premiums alongside limits, deductibles and exclusions. Quotes stay outside the forecast. Review coverage before switching.')+
 [...new Set(policies.map(x=>x.group))].map(group=>{
  const rows=policies.filter(x=>x.group===group).sort((a,b)=>olAnnual(a)-olAnnual(b)),base=rows.filter(x=>x.mode==='Active');
  return '<h3>'+esc(group)+'</h3>'+rows.map(x=>{
   const compare=x.mode==='Quote'&&base.length===1?olAnnual(x)-olAnnual(base[0]):null;
   return '<div class="ol-contract">'+fmRow(x.title,x.mode+' · '+(x.mode==='Quote'?'Expires ':'Renews ')+formatDate(x.renew)+' · '+olIncluded(x),finAmt(olAnnual(x))+' / yr',olManage(x))+
   olDetail('Coverage',x.coverage)+olDetail('Deductible',x.deductible)+(x.note?fmHint(x.note):'')+
   (compare==null?'':fmHint(finAmt(Math.abs(compare))+(compare<0?' less':compare>0?' more':' difference')+' per year vs '+base[0].title+(base[0].coverage!==x.coverage||base[0].deductible!==x.deductible?'. Coverage or deductible differs.':'')))+'</div>'
  }).join('')
 }).join('')+(policies.length?'':fmEmpty('Add two options to compare','Start with an active policy and a quote of the same type.')),olAdd('policy','Add policy or quote','primary'));
 return subs+ins+olArchive(['subscription','policy'])
}
function olRetireResults(x){
 const ages=[...new Set([55,60,65,x.target])].filter(a=>a>=x.age&&a<x.end).sort((a,b)=>a-b);
 return fmHint('In today’s money, through age '+x.end+'. Your selected age is highlighted.')+
 '<div class="ol-scenarios">'+ages.map(age=>{
  const r=olRetirement(x,age);
  return '<div class="'+(age===x.target?'ol-picked':'')+'"><h3>Age '+age+'</h3>'+olDetail('Projected fund',r.fund)+olDetail('Fund needed',r.need)+
  '<strong class="'+(r.short>0?'fm-red':'fm-green')+'">'+finAmt(Math.abs(r.short))+(r.short>0?' gap':' surplus')+'</strong>'+
  (r.short>0&&r.more!=null?fmHint('Extra monthly saving to close this gap · '+finAmt(r.more)):'')+'</div>'
 }).join('')+'</div>'+fmHint('Uses a constant return after fees and inflation-adjusted monthly savings, spending and pension income. Pension offsets spending from the later of retirement or your pension start. Excludes taxes, market volatility and benefits you have not entered.')
}
function olBuyResults(x){
 const {loan,monthly,left,total}=olBuy(x);
 return olPair(olStat('Loan payment',loan.payment),olStat('Monthly cost',monthly))+
 olDetail('Amount financed',x.price-x.down)+olDetail('Interest over term',loan.interest)+olDetail('Total including running costs',total)+
 '<div class="fm-status '+(left<0?'warn':'')+'"><strong>'+esc(fmLabel(left,'left each month','over your monthly limit'))+'</strong></div>'+
 fmHint('Assumes a fixed annual rate divided by 12. Total includes the down payment and '+x.months+' months of running costs. Compare with your cash-flow forecast.')
}
function olCalculators(){
 const r=olOne('retire'),x=olOne('buy');
 return olCard('Retirement scenarios',r?olRetireResults(r):fmEmpty('Compare retirement ages','Enter assumptions to compare retirement at 55, 60, 65 and your preferred age when applicable.',olAdd('retire','Simulate retirement','primary')),r?olEdit(r,'Change assumptions'):'')+
 olCard('Purchase affordability',x?'<h3>'+esc(x.title)+'</h3>'+olBuyResults(x):fmEmpty('What would fit each month?','Test an all-in price, down payment, rate and running costs.',olAdd('buy','Calculate purchase','primary')),
 (x?olEdit(x,'Adjust purchase'):'')+(finCur()==='CAD'?olBtn('Try a $60,000 vehicle','vehicle'):'') )+
 olCard('Mortgage payments',fmHint('Add a mortgage to track the balance in Accounts or preview a payment without saving.'),olAdd('mortgage','Calculate mortgage')+olGo('View accounts','Accounts','subtle'))+
 fmHint('Illustrations only. Check rates and other assumptions against current statements. Saving a scenario does not create expenses or change account balances.')
}
const olLabels={title:'Name',type:'Account type',amount:'Current balance',date:'Balance as of',year:'Contribution year',contributed:'Contributed this year',target:'Personal target (optional)',rate:'Annual rate (%)',months:'Remaining months',extra:'Extra per month',due:'Next payment',renew:'Renewal date',cycle:'Frequency',decision:'Review decision',mode:'Status',group:'Policy type',coverage:'Coverage limit',deductible:'Deductible',note:'Coverage notes (optional)',cash:'Emergency savings',essential:'Essential spending per month',otherIn:'Other monthly income',otherOut:'Other monthly spending',save:'Monthly savings',oneIn:'One-time extra income',oneOut:'One-time extra cost',month:'One-time adjustment month',age:'Current age',end:'Plan through age',capital:'Invested savings today',spend:'Monthly spending in retirement',pension:'Monthly pension income',pensionAge:'Pension start age',growth:'Annual return after fees (%)',inflation:'Annual inflation (%)',price:'All-in purchase price',down:'Down payment',running:'Monthly running costs',room:'Monthly limit for this purchase'};
const olHints={
 account:'Use a nickname only. Enter debts as positive amounts. Keep mortgages in the separate tracker. Annual contribution targets are your own, independent of government limits.',
 mortgage:'Use unpaid principal and remaining amortization as of your balance date. Try values before adding a debt to net worth.',
 subscription:'Use the next unpaid date. Update this when billed. Marking a subscription for review makes no changes with the provider.',
 policy:'Enter a descriptive name without policy numbers. For a quote, enter its expiry date. Compare similar coverage.',
 reserve:'Use a savings goal or a separate saved balance. This target does not add an asset to net worth.',
 forecast:'Monthly extras start next month. Use only amounts missing from your schedules. The one-time adjustment can cover this month. Enter zero to exclude a value.',
 retire:'All amounts use today’s purchasing power. Enter your own estimates. Leave out benefits you do not expect to receive.',
 buy:'Include sales tax and fees in the price. Enter the monthly amount left for this purchase after commitments and savings.'
};
function olField(kind,key,spec,x){
 const defaults={extra:0,save:0,pension:0,down:0,running:0,otherIn:0,otherOut:0,oneIn:0,oneOut:0,contributed:0,pensionAge:65,year:+today().slice(0,4),date:today(),month:olCurrent()};
 const name=({retire:{target:'Preferred retirement age'},reserve:{months:'Target months'},mortgage:{amount:'Mortgage principal'},subscription:{amount:'Charge per period'},policy:{amount:'Premium per period',renew:'Renewal or quote expiry'},buy:{months:'Loan term in months'}}[kind]||{})[key]||olLabels[key];
 const v=x[key]??defaults[key]??'';
 if(Array.isArray(spec))return typeof spec[0]==='number'?pfield(key,name,v,'number','required min="'+spec[0]+'" max="'+spec[1]+'" step="'+(spec[2]||'.0001')+'"'):pselect(key,name,spec,v||spec[0]);
 if(spec==='bool')return '<div class="span2 ol-check">'+rmCheck(key,key==='include'?'Include in forecast as an additional cost':'Include savings needed for dated goals, starting this month',!!v)+fmHint(key==='include'?'Leave off if already entered as a bill. Only affects estimates.':'Leave off if your other estimates already include these goals.')+'</div>';
 if(spec==='link')return '<label class="labelled span2"><span>Source</span><select name="linked"><option value="">Enter saved balance</option>'+olList('goal').map(g=>'<option value="'+esc(g.id)+'" '+(g.id===v?'selected':'')+'>'+esc(g.title)+' · '+finAmt(goalStatus(g).balance)+'</option>').join('')+'</select></label>';
 if(spec==='text')return ftext(key,name,v,'autocomplete="off"');
 if(spec==='note')return pfield(key,name,v,'text','maxlength="240"',true);
 if(spec==='past'||spec==='date')return fdate(key,name,v,spec==='past');
 if(spec==='month')return pfield(key,name,v,'month','required min="'+olCurrent()+'" max="'+finMonthStep(olCurrent(),11)+'"');
 return pfield(key,name,v===''?'':finDec(v),'number','step=".01" inputmode="decimal" min="'+(spec==='positive'?'0.01':'0')+'" max="9999999999.99" '+(spec==='optional'?'':'required'))
}
function olForm(kind,initial={}){
 const old=olSingle.includes(kind)?olOne(kind):null,x={...old,...initial};
 if(kind==='forecast'&&x.month&&(x.month<olCurrent()||x.month>finMonthStep(olCurrent(),11)))Object.assign(x,{month:olCurrent(),oneIn:0,oneOut:0});
 const schema=olFields(kind,'TFSA');
 const fields=Object.keys(schema).map(key=>olField(kind,key,schema[key],x)).join('');
 const preview=['buy','mortgage','retire'].includes(kind);
 moneyForm(olNames[kind],'outlook','<input type="hidden" name="kind" value="'+kind+'">'+fmsg(olHints[kind])+fields+
 (preview?'<div class="ol-preview span2 finance" aria-live="polite" id="ol-result"></div>'+fmsg('Close without saving to discard this estimate.'+(old?' Saving replaces the current scenario.':'')):''),
 'Save '+({retire:'scenario',buy:'scenario',forecast:'assumptions',reserve:'target',account:'balance',subscription:'subscription',policy:'policy',mortgage:'mortgage'}[kind]),x.id||'');
 olUpdate(document.getElementById('money-form'))
}
function olUpdate(form){
 if(form?.dataset.command!=='outlook')return;
 const el=k=>form.elements.namedItem(k),kind=el('kind').value;
 function toggle(k,show){
  const node=el(k),label=node.closest('.labelled,.ol-check');label.style.display=show?'':'none';node.disabled=!show
 }
 if(kind==='account')for(const k of ['year','contributed','target'])toggle(k,olReg.includes(el('type').value));
 if(kind==='policy'){const active=el('mode').value==='Active';toggle('include',active);toggle('due',active)}
 if(kind==='reserve')toggle('cash',!el('linked').value);
 const box=form.querySelector('#ol-result');if(!box)return;
 const data=Object.fromEntries(new FormData(form));
 if(![...form.elements].every(n=>!n.willValidate||n.validity.valid)){box.innerHTML=fmHint('Complete the fields to see a live estimate before saving.');return}
 for(const [k,v] of Object.entries(olSchemas[kind])){
  if(['cash','positive'].includes(v))data[k]=Math.round(+data[k]*100);
  if(Array.isArray(v)&&typeof v[0]==='number')data[k]=+data[k]
 }
 box.innerHTML=kind==='retire'?(data.age>data.target||data.target>=data.end?fmHint('Check the order of the ages.'):olRetireResults(data)):kind==='buy'?(data.down>data.price?fmHint('Check the down payment.'):olBuyResults(data)):data.renew<data.date||data.due<data.date?fmHint('Check the balance and renewal dates.'):olMortgageResults(data)
}
for(const event of ['input','change'])document.addEventListener(event,e=>olUpdate(e.target.closest('#money-form')));
function olJump(tab='Summary'){
 if(!state.finance)return;
 olTab=olSections.includes(tab)?tab:'Summary';finTab='Planning';finPeriod='';
 if(page!=='finance')navigate('finance');else{draw();document.getElementById('ol-root')?.scrollIntoView({block:'start'})}
}
async function olAction(action,el){
 if(!state.finance)return;
 const k=el.dataset.key,x=finItems().find(r=>r.id===k);
 switch(action){
 case 'section':return olJump(k);
 case 'point':olPoint=Number(k);draw();document.querySelector('.ol-plot button[aria-pressed=true]')?.focus({preventScroll:true});return;
 case 'form':return olForm(x?.kind||k,x||{});
 case 'registered':return olForm('account',{type:'TFSA'});
 case 'vehicle':return olForm('buy',{title:'Vehicle',price:6000000,months:60});
 case 'csv':return olCSV();
 case 'month':finPeriod=k;finTab='Cash flow';finFilter='All';finQuery='';navigate('finance');return;
 case 'opening':finPeriod='';return fmBudgetForm(false);
 case 'archive':if(x&&(x.archived||confirm('Archive '+x.title+'? It will leave totals, forecasts and reminders. You can restore it later.')))await sendFinance({action:'archivePlan',id:k},state.finance.version);return;
 case 'template':{
  const car=k==='0'&&finCur()==='CAD',due=car&&today()<='2028-11-30'?'2028-11-30':'';
  return moneyForm('New savings goal','goal',ftext('title','Goal name',olTemplates[+k])+amountField('target','Target amount',car?'60000':'')+pfield('due','Target date',due,'date','max="2099-12-31"')+amountField('initial','Already saved',0,true)+fmsg('Adjust this template to match your plans. This does not transfer funds.'),'Save goal')
 }
 default:return olInputAction(action,el)
 }
}
