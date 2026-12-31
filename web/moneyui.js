const finTabs=['Overview','Planning','Cash flow','Budget','Savings','Allowance'];
const finNames=['Groceries','Utilities','Housing','Transport','Insurance','Education','Dining','Travel','Health','Allowance','Other'];
const fb=(label,action,key='',cls='')=>button(label,'fin-'+action,`data-key="${esc(key)}"`,cls);
const fgo=(s,t,cls='')=>fb(s,'open',t,cls);
const fmHead=(label,tools='')=>`<div class="fm-head"><h2>${esc(label)}</h2><div class="inline">${tools}</div></div>`;
const fmHint=s=>`<p class="fm-hint">${esc(s)}</p>`;
const fmStat=(label,n,cls='')=>`<div class="fm-num ${cls}"><span>${esc(label)}</span><b>${esc(finAmt(n))}</b></div>`;
const fmPercent=(n,d)=>d?Math.min(100,Math.max(0,100*n/d)):n>0?100:0;
const fmBar=(n,d,extra=0)=>`<div class="fm-track"><i class="${n>d?'fm-over':''}" style="width:${fmPercent(n,d)}%"></i><i class="fm-plan" style="width:${fmPercent(n+extra,d)-fmPercent(n,d)}%"></i></div>`;
const fmEmpty=(title,desc,cta='')=>`<div class="fm-empty"><strong>${esc(title)}</strong><p>${esc(desc)}</p>${cta}</div>`;
const fmRow=(title,detail,price,actions='',cls='',icon='')=>`<div class="fm-row">${icon}<div class="fm-copy"><b>${esc(title)}</b><small>${esc(detail)}</small></div>${price?`<strong class="fm-value ${cls}">${esc(price)}</strong>`:''}${actions?`<div class="inline">${actions}</div>`:''}</div>`;
const fmLabel=(n,under='left',over='over')=>finAmt(Math.abs(n))+' '+(n<0?over:under);
const fmSave=()=>fb('Add goal','goal','','primary');
const fmPlan=k=>fb(k==='allowance'?'Set allowance':'Schedule income','schedule',k,'primary');
const fmBubble=(glyph,cls='')=>`<span class="fm-bubble ${cls}">${lineIcon(glyph,20)}</span>`;
function fmStrip(){
 if(!state.finance)return '';
 const m=today().slice(0,7),s=finSummary(m);
 const due=finItems().filter(x=>['payday','allowance'].includes(x.kind)&&x.due&&!x.paused&&x.due<=today()).length;
 const info=s.limit==null?'Plan your monthly budget':fmLabel(s.limit-s.paid,'left in your budget','over budget');
 return `<button class="fm-strip" data-action="fin-open" data-key="Overview">${fmBubble('finance')}<span><b>Family finances</b><small>${esc(info)}${due?' · '+due+' to review':''}</small></span><span class="fm-strip-metric"><small>${esc(finLabel(m,'short'))} cash flow</small><b class="${s.net<0?'fm-red':''}">${finAmt(s.net)}</b></span>${s.limit!=null?fmBar(s.paid,s.limit):''}</button>`
}
function fmPeriod(s){
 return `<div class="fm-month">${fb('Previous','month','-1','subtle')}<label><span>${esc(finLabel(s.m))}</span><input type="month" id="fin-month" aria-label="Choose month" value="${s.m}" min="1900-01" max="2099-12"></label>${fb('Next','month','1','subtle')}${s.m!==today().slice(0,7)?fb('This month','month','0'):''}</div>`
}
function fmPage(){
 if(!state.finance)return dashboard();
 if(finTab==='Wealth'&&typeof wlPage==='function'&&miAccess())return wlPage();
 if(finTab==='Insights'&&typeof miPage==='function'&&miAccess())return miPage();
 const s=finSummary(finMonth()),tab=finTab,global=tab==='Savings'||tab==='Planning';
 let content;
 if(tab==='Planning')content=olPage();
 else if(tab==='Budget')content=fmBudgets(s);
 else if(tab==='Savings')content=fmGoals();
 else if(tab==='Allowance')content=fmAllowance(s);
 else if(tab==='Cash flow')content=fmFlow(s);
 else content=fmOverview(s);
 return `<div class="finance">${intro('Family finances','Track household money in '+finCur()+'. Only admins and adults can open this section.',(typeof wlGo==='function'&&miAccess()?wlGo('Family wealth','Overview','subtle'):'')+(typeof miGo==='function'&&miAccess()?miGo('Money insights','Overview','subtle'):'')+fb('Record expense','expense')+fb('Record income','income','','primary'))}
 <div class="fm-tools"><div class="fm-tabs">${finTabs.map(t=>`<button data-action="fin-tab" data-key="${t}" aria-pressed="${t===tab}">${t}</button>`).join('')}</div>${global?'':fmPeriod(s)}</div>
 ${content}
 <div class="fm-foot"><span class="fm-hint">Family HQ never moves money or connects to your bank.</span>${!global?fb('Export month CSV','export'):''}${button('Print','print')}</div></div>`
}
function fmCash(s){
 const opening=s.plan?.opening;
 return `<section class="card fm-cash"><div class="fm-head"><h2>Net cash flow</h2><span class="fm-currency">${esc(finCur())}</span></div>
 <div class="fm-hero-num">${finAmt(s.net)}</div><p>Income received less payments recorded</p>
 <div class="fm-pair">${fmStat('Income received',s.income)}${fmStat('Paid out',s.paid)}</div>
 <div class="fm-sum"><span>Net put into savings</span><b>${finAmt(s.saved)}</b></div>
 <div class="fm-sum"><span>After savings</span><b>${finAmt(s.available)}</b></div>
 ${opening!=null?`<div class="fm-sum"><span>Opening cash</span><b>${finAmt(opening)}</b></div>`:''}
 <div class="fm-final"><span>${opening==null?'Projected net after savings':'Projected closing cash'}</span><b>${finAmt(s.forecast+(opening||0))}</b></div>
 <p class="fm-capt">Includes ${finAmt(s.futureIn)} expected and ${finAmt(s.futureOut)} still to pay this month.</p></section>`
}
function fmRing(s){
 const limit=s.limit,cap=limit??Math.max(s.paid+s.futureOut,1),paid=fmPercent(s.paid,cap),scheduled=fmPercent(s.paid+s.futureOut,cap)-paid;
 const arc=(a,b,color)=>`<circle cx="62" cy="62" r="53" fill="none" pathLength="100" stroke="${color}" stroke-width="12" stroke-dasharray="${a} ${100-a}" stroke-dashoffset="${-b}" transform="rotate(-90 62 62)"/>`;
 const summary=limit==null?'No limit set':fmLabel(limit-s.paid,'remaining','over budget');
 const lines=[['Paid',s.paid,'#228463'],['Scheduled',s.futureOut,'#e7aa4c'],['Budget',limit,'#d8e6e0']];
 return `<section class="card fm-budget">${fmHead('Monthly budget',fb(limit==null?'Set budget':'Edit budget','budget'))}
 <div class="fm-ringgrid"><div class="fm-ring"><svg viewBox="0 0 124 124" aria-hidden="true">${arc(100,0,'#e9f0ec')}${arc(paid,0,limit!=null&&s.paid>limit?'#ba534a':'#228463')}${arc(scheduled,paid,'#e7aa4c')}</svg><div><b>${limit!=null&&limit>0?Math.round(s.paid*100/limit)+'%':lineIcon('finance',30)}</b><small>${limit>0?'spent':'Budget'}</small></div></div>
 <div class="fm-legend">${lines.map(([title,n,color])=>`<div class="fm-sum"><span><i style="background:${color}"></i>${title}</span><b>${n==null?'Unset':finAmt(n)}</b></div>`).join('')}</div></div>
 <div class="fm-status ${limit!=null&&s.paid+s.futureOut>limit?'warn':''}"><strong>${esc(summary)}</strong><p>${limit==null?'Set one overall limit and optional category limits.':esc(fmLabel(limit-s.paid-s.futureOut,'left','over budget')+' after scheduled expenses.')}</p></div>
 ${fgo('View categories','Budget','subtle')}</section>`
}
function fmComing(s,all=false){
 const rows=[...s.earlier,...s.planned],view=all?rows:rows.slice(0,5);
 return `<section class="card">${fmHead(all?'Scheduled transactions':'Coming up',all?fmPlan('payday'):fgo('See cash flow','Cash flow','subtle'))}
 ${s.earlier.length?fmHint('Older overdue items are shown for review and excluded from this month’s projections.'):''}
 ${view.map(x=>{
  const cta=x.preview?'':x.source==='bill'?button('Record payment','complete',`data-id="${esc(x.id)}"`):fb('Review','review',x.id);
  return fmRow(x.title,[dateLabel(x.date),x.preview?'Forecast':x.date<today()?'Overdue':x.incoming?'Expected':'Due'].join(' · '),(x.incoming?'+':'−')+finAmt(x.amount),cta,x.incoming?'fm-green':'')
 }).join('')||fmEmpty('Nothing scheduled this month','Add a payday, bill or allowance to see what’s next.',all?button('Add bill','add','data-module="utilities"'):fmPlan('payday'))}
 ${rows.length&&all?fmHint('Forecasts show future repeats. Record the earliest outstanding occurrence first.'):''}
 </section>`
}
function fmCategoryRows(s,full){
 const rows=s.categories,scale=Math.max(...rows.map(x=>x.spent+x.pending),1);
 return `${rows.slice(0,full?rows.length:5).map(x=>{
  const label=x.limit==null?full?'No category limit':'':fmLabel(x.limit-x.spent,'left','over');
  return `<div class="fm-cat"><div class="fm-sum"><b>${esc(x.name)}</b><span><b>${finAmt(x.spent)}</b>${x.limit!=null?' / '+finAmt(x.limit):''}</span></div>${fmBar(x.spent,x.limit??scale,x.pending)}
  <div class="fm-sum"><small>${x.pending?finAmt(x.pending)+' scheduled':''}</small><small class="${x.limit!=null&&x.spent>x.limit?'fm-red':''}">${esc(label)}</small></div></div>`
 }).join('')||fmEmpty('No categories yet','Add category limits or record an expense to get started.',fb('Set limits','budget'))}`
}
function fmOverview(s){
 const noIncome=!s.income&&!s.futureIn;
 return '<div class="fm-callout ol-callout"><div><b>Plan ahead</b><p>Explore net worth, cash forecasts and retirement scenarios.</p></div><div class="inline">'+olGo('Import','Import')+olGo('Open planning','Summary','primary')+'</div></div>'+`<div class="fm-grid">${fmCash(s)}${fmRing(s)}</div>
 ${noIncome?`<div class="fm-callout"><div><b>No income entered for ${esc(finLabel(s.m))}</b><p>Record a deposit or schedule a payday for a more complete forecast.</p></div>${fmPlan('payday')}</div>`:''}
 <div class="fm-grid">${fmComing(s)}<section class="card">${fmHead('Spending by category',fgo('Budget details','Budget','subtle'))}${fmCategoryRows(s,false)}</section></div>
 <div class="fm-grid">${fmMiniGoals()}${fmMiniAllowance(s)}</div>`
}
function fmBudgets(s){
 const limits=s.plan?.limits||[],assigned=finSum(limits),previous=finBudget(finMonthStep(s.m,-1));
 return `<div class="fm-grid">${fmRing(s)}<section class="card">${fmHead('Category limits',fb('Edit limits','budget'))}
 ${fmStat('Total allocated',assigned)}
 ${fmHint(s.limit==null?'Your overall limit is unset.':fmLabel(s.limit-assigned,'unallocated','above the monthly limit'))}
 ${fmHint('Category limits divide the household budget. Savings transfers are separate.')}
 ${previous?fb('Use last month’s limits','copy-budget'):''}
 ${fmHint('The default budget comes from Settings. Month-specific changes only apply to the selected month.')}</section></div>
 <section class="card">${fmHead('Spending by category',fb('Record expense','expense'))}
 <p class="fm-hint">Green shows payments, gold shows outstanding expenses and red marks overspending. Uncapped categories use the largest category as their scale.</p>
 ${fmCategoryRows(s,true)}</section>`
}
function fmHistoryLines(lines){
 const q=finKey(finQuery);
 const records=lines.filter(x=>(finFilter==='All'||finFilter===x.kind)&&finKey(x.title+' '+x.category+' '+x.date).includes(q));
 return records.map(x=>{
  const amount=x.kind==='Savings'?-x.amount:x.kind==='Income'?x.amount:-x.amount;
  const detail=[formatDate(x.date),x.category,x.voided?'Reversed · '+x.reason:''].filter(Boolean).join(' · ');
  return fmRow(x.title,detail,x.voided?'Reversed':(amount>0?'+':'')+finAmt(amount),x.voided?'':x.kind==='Expense'?button('Review','review-payment',`data-id="${esc(x.id)}"`):fb('Reverse','void',x.id),amount>0?'fm-green':'',fmBubble(x.kind==='Savings'?'savings':x.kind==='Income'?'finance':'expenses',x.kind==='Expense'?'gold':''))
 }).join('')||fmHint('No matching transactions for this month.')
}
function fmHistory(s){
 return `<section class="card">${fmHead('Transactions')}<div class="fm-filters"><input type="search" id="fin-query" aria-label="Find a transaction" placeholder="Search transactions" value="${esc(finQuery)}"><select id="fin-filter" aria-label="Transaction type">${options(['All','Income','Expense','Savings'],finFilter)}</select></div><div id="money-lines">${fmHistoryLines(s.lines)}</div></section>`
}
function fmScheduleRows(kind){
 const plans=finItems().filter(x=>x.kind===kind&&x.due).sort((a,b)=>Number(a.paused)-Number(b.paused)||a.due.localeCompare(b.due));
 return plans.map(x=>{
  const detail=x.repeat+' · '+(x.paused?'Paused':(x.due<today()?'Overdue ':'Next ')+formatDate(x.due));
  return fmRow(x.title,detail,finAmt(x.amount),(x.paused?'':fb('Review','review',x.id,'primary'))+fb('Edit','schedule',x.id)+fb(x.paused?'Resume':'Pause','pause',x.id,'subtle'))
 }).join('')||fmHint(kind==='payday'?'Set the next pay date and frequency. Confirm deposits when they arrive.':'Create a one-time or recurring allowance. You decide when to record each payout.')
}
function fmFlow(s){
 const periods=[];
 for(let d=s.m+'-01',end=finEnd(s.m);d<=end;d=dayPlus(d,7)){
  const last=dayPlus(d,6)>end?end:dayPlus(d,6);
  periods.push({label:Number(d.slice(-2))+'–'+Number(last.slice(-2)),...finTotals(d,last,s.lines)})
 }
 const max=Math.max(1,...periods.flatMap(x=>[x.income,x.paid]));
 return `<div class="fm-grid">${fmCash(s)}<div class="card">${fmHead('Income and spending')}
 <div class="fm-chart">${periods.map(x=>`<div><div class="fm-chartbars"><i style="height:${fmPercent(x.income,max)}%"></i><i style="height:${fmPercent(x.paid,max)}%"></i></div><small>${x.label}</small></div>`).join('')}</div>
 <div class="fm-hint">Days of ${esc(finLabel(s.m))} · recorded amounts</div>
 <div class="fm-sum"><span><i style="background:#228463"></i>Income</span><b>${finAmt(s.income)}</b></div><div class="fm-sum"><span><i style="background:#e7aa4c"></i>Payments</span><b>${finAmt(s.paid)}</b></div>
 <details><summary>Weekly amounts</summary>${periods.map(x=>fmRow('Days '+x.label,finAmt(x.income)+' in · '+finAmt(x.paid)+' out',finAmt(x.net))).join('')}</details></div></div>
 <section class="card">${fmHead('Income schedules',fmPlan('payday'))}${fmScheduleRows('payday')}</section>
 ${fmComing(s,true)}${fmHistory(s)}`
}
function fmMiniGoals(){
 const goals=finItems().filter(x=>x.kind==='goal'&&!x.paused);
 return `<section class="card">${fmHead('Savings goals',fgo('All goals','Savings','subtle'))}${goals.slice(0,3).map(g=>{
  const {balance}=goalStatus(g);return `<div class="fm-cat"><div class="fm-sum"><b>${esc(g.title)}</b><span>${finAmt(balance)} / ${finAmt(g.target)}</span></div>${fmBar(Math.min(balance,g.target),g.target)}</div>`
 }).join('')||fmEmpty('Save toward something','Set a target for a trip, school costs or a rainy day.',fmSave())}</section>`
}
function fmGoals(){
 const all=finItems(),goals=all.filter(x=>x.kind==='goal').sort((a,b)=>Number(a.paused)-Number(b.paused));
 return `<section class="card">${fmHead('Savings goals',fmSave())}${fmHint('Balances include all recorded transfers. Opening savings stay separate from income. Monthly amounts divide the remaining target over the months left, including this month.')}</section>
 <div class="fm-grid">${goals.map(g=>{
  const {balance,remaining,pace}=goalStatus(g);
  const history=all.filter(x=>x.goal===g.id).sort((a,b)=>b.date.localeCompare(a.date));
  const caption=!remaining?'Goal reached':pace!=null?finAmt(pace)+' per month to reach your target':g.due?'Target date passed':'No deadline';
  return `<section class="card fm-goal">${fmHead(g.title,fb('Edit','goal',g.id)+fb(g.paused?'Resume':'Pause','pause',g.id,'subtle'))}
  ${fmHint([g.paused?'Paused':'',g.due?'Target by '+formatDate(g.due):''].filter(Boolean).join(' · '))}
  <div class="fm-pair">${fmStat('Saved',balance)}${fmStat('Target',g.target)}</div>${fmBar(Math.min(balance,g.target),g.target)}
  <div class="fm-sum"><span>${finAmt(remaining)} left</span><b>${Math.floor(balance/g.target*100)}%</b></div>
  ${fmHint(caption)}${g.paused?'':`<div class="inline">${fb('Add savings','add',g.id,'primary')}${balance?fb('Withdraw','withdraw',g.id):''}</div>`}
  <details><summary>Transfer history</summary>${fmRow('Opening savings','Starting amount',finAmt(g.initial))}${history.map(x=>fmRow(x.amount>0?'Contribution':'Withdrawal',formatDate(x.date)+(x.voided?' · Reversed · '+x.reason:''),finAmt(Math.abs(x.amount)),x.voided?'':fb('Reverse','void',x.id))).join('')}</details></section>`
 }).join('')||fmEmpty('Create your first goal','Add a target, an optional deadline and anything already set aside.',fb('Create first goal','goal','','primary'))}</div>`
}
function fmPaid(s){
 const posted=new Map(s.lines.filter(x=>x.kind==='Expense').map(x=>[x.id,x]));
 const boardPaid=(state.board?.items||[]).filter(x=>x.payment).map(x=>({...x,kind:'payout',title:x.name,date:x.paidOn,scheduled:x.due}));
 return finItems().concat(boardPaid).filter(x=>x.kind==='payout'&&posted.has(x.payment)).map(x=>({...x,amount:posted.get(x.payment).amount})).sort((a,b)=>b.date.localeCompare(a.date))
}
function fmMiniAllowance(s){
 const allowance=finSum(s.planned.filter(x=>x.source==='allowance')),paid=finSum(fmPaid(s));
 return `<section class="card">${fmHead('Allowance',finTab==='Allowance'?fmPlan('allowance'):fgo('Manage','Allowance','subtle'))}<div class="fm-pair">${fmStat('Paid this month',paid)}${fmStat('Scheduled',allowance)}</div>${fmHint('Payouts are included once in expenses. Only a recorded payout changes spending.')}</section>`
}
function fmAllowance(s){
 const paid=fmPaid(s),items=finItems(),skips=items.filter(x=>x.kind==='skip'&&x.scheduled.startsWith(s.m)&&items.some(p=>p.id===x.plan&&p.kind==='allowance'));
 return `${fmMiniAllowance(s)}<section class="card">${fmHead('Current allowances',pnav('Chore chart','chores','subtle'))}
 ${fmScheduleRows('allowance')}${fmHint('Review each payment with your family. Completing a chore never triggers a payout.')}</section>
 <section class="card">${fmHead('Payout history')}<p class="fm-hint">${esc(finLabel(s.m))} · by payment date</p>
 ${paid.map(x=>fmRow(x.title,formatDate(x.date)+' · Scheduled '+formatDate(x.scheduled),finAmt(x.amount),button('Review','review-payment',`data-id="${esc(x.payment)}"`))).join('')||fmHint('No payouts recorded for this month.')}
 ${skips.map(x=>fmRow(x.title,formatDate(x.scheduled),'Skipped')).join('')}</section>`
}
function fmReport(){
 if(!state.finance)return '';
 const t=finTotals(startOf(reportPeriod),today());
 return `<section class="card rpanel finance">${fmHead('Cash flow',fgo('Family finances','Cash flow','subtle'))}<div class="fm-report">${fmStat('Income received',t.income)}${fmStat('Net cash flow',t.net)}${fmStat('Net savings transfers',t.saved)}${fmStat('After savings',t.available)}</div></section>`
}
function moneyForm(title,action,fields,label,id='',extra=''){
 modalOpen(title,`<form class="form-grid" id="money-form" data-command="${action}" data-key="${esc(id)}" data-version="${esc(state.finance.version)}">${fields}<div class="inline span2 pend">${extra}${submitBtn(label)}</div></form>`)
}
const amountField=(key,label,value='',optional=false)=>pfield(key,label,value,'number',`inputmode="decimal" step=".01" min="${optional?0:0.01}" max="9999999999.99" ${optional?'':'required'}`);
const fdate=(name,label,d,actual=false)=>pfield(name,label,d,'date',`required min="1900-01-01" max="${actual?today():'2099-12-31'}"`);
const ftext=(key,label,value='',attrs='')=>pfield(key,label,value,'text','maxlength="100" required '+attrs,true);
const fmsg=s=>`<p class="fm-hint span2">${esc(s)}</p>`;
const fdateDefault=()=>finMonth()===today().slice(0,7)||finMonth()>today().slice(0,7)?today():finMonth()+'-01';
const fdatePlan=()=>finMonth()>today().slice(0,7)?finMonth()+'-01':today();
function fmLineFields(row={}){
 return `<div class="fm-linerow">${pfield('category','Category',row.name||'','text','maxlength="80" list="money-categories"')}${amountField('cap','Limit',finDec(row.amount),true)}${button('×','fin-remove','aria-label="Remove category"','icon')}</div>`
}
function fmOptions(){
 const names=[...new Set([...finNames,...finSummary(finMonth()).categories.map(x=>x.name),...state.records.filter(x=>isBill(x.module)&&x.category).map(x=>x.category)])];
 return `<datalist id="money-categories">${names.map(s=>`<option value="${esc(s)}"></option>`).join('')}</datalist>`
}
function fmBudgetForm(copy){
 const m=finMonth(),original=finBudget(m),prior=copy?finBudget(finMonthStep(m,-1)):original;
 moneyForm('Budget for '+finLabel(m),'budget',`<input type="hidden" name="month" value="${m}">`+
 amountField('limit','Monthly spending limit',finDec(prior?.limit??(copy?finLimit(finMonthStep(m,-1)):finLimit(m))),true)+
 amountField('opening','Opening cash (optional)',finDec(original?.opening),true)+
 fmsg('Blank spending limit uses the default in Settings. Opening cash is the amount available at the start of this month, excluding savings.')+
 `<div class="span2"><h3>Category limits</h3>${fmOptions()}<div id="fm-lines">${prior?.limits.length?prior.limits.map(fmLineFields).join(''):fmLineFields()}</div>
 <div class="fm-sum">${fb('Add category','line')}<span id="fm-left" aria-live="polite"></span></div></div>`+
 fmsg(copy?'Review these limits from last month. Saving replaces the selected month’s limits.':'Use the same category names on your expenses. Utilities and allowance use their own categories by default.'),'Save budget');
 fmUpdateLeft()
}
function fmUpdateLeft(){
 const form=document.getElementById('money-form');
 if(!form||form.dataset.command!=='budget')return;
 const f=new FormData(form),limits=f.getAll('cap').reduce((n,x)=>n+Math.round(Number(x)*100),0);
 const total=f.get('limit')===''?(Number(state.settings.budget)>0?Math.round(Number(state.settings.budget)*100):null):Math.round(Number(f.get('limit'))*100);
 const node=document.getElementById('fm-left');
 node.textContent=total==null?finAmt(limits)+' allocated':fmLabel(total-limits,'unallocated','over budget');
 node.className=total!=null&&total<limits?'fm-red':'fm-hint'
}
function fmReview(x){
 const incoming=x.kind==='payday',related=incoming?[]:state.records.filter(r=>r.module==='routines'&&!done(r)&&finKey(r.assignee)===finKey(x.title)&&(!r.due||r.due<=today()));
 const hint=incoming?'Only record money you have received.':'Only record an allowance you have already paid. This adds one payment to Home expenses. No money will be sent.';
 moneyForm(incoming?'Review payday':'Review allowance','settle',`<input type="hidden" name="scheduled" value="${esc(x.due)}"><div class="span2"><h3>${esc(x.title)}</h3><p>${esc(dateLabel(x.due))} · ${esc(x.repeat)}</p></div>`+
 amountField('amount',incoming?'Amount received':'Amount paid',finDec(x.amount))+fdate('date',incoming?'Received on':'Paid on',x.due>today()?today():x.due,true)+
 (related.length?`<div class="span2 notice">${related.length} open routines for ${esc(x.title)}<p>${esc(related.slice(0,5).map(r=>r.title).join(', '))}</p></div>`:'')+
 fmsg(hint),incoming?'Record deposit':'Record payout',x.id,fb('Skip this date','skip',x.id))
}
async function moneyAction(a,el){
 if(!state.finance)return;
 const key=el.dataset.key||'',x=finItems().find(z=>z.id===key);
 switch(a){
 case 'open':finPeriod='';finTab=key;finQuery='';finFilter='All';navigate('finance');break;
 case 'tab':finTab=key;finQuery='';finFilter='All';draw();break;
 case 'month':{
  const m=key==='0'?today().slice(0,7):finMonthStep(finMonth(),+key);
  if(m>='1900-01'&&m<='2099-12'){finPeriod=m;draw()}
  break
 }
 case 'export':financeCSV();break;
 case 'income':moneyForm('Record income','income',ftext('title','Income source','','placeholder="Paycheque or other deposit"')+amountField('amount','Amount received')+fdate('date','Received on',fdateDefault(),true)+fmsg('Use the amount received, after deductions. Payments you expect later can be scheduled separately.'),'Save income');break;
 case 'expense':moneyForm('Record expense','expense',ftext('title','Expense name')+amountField('amount','Amount paid')+fdate('date','Paid on',fdateDefault(),true)+pfield('category','Category','','text','list="money-categories" placeholder="Other" maxlength="80"',true)+fmOptions()+fmsg('This records a new paid expense. For an existing bill, use Record payment beside that bill.'),'Save expense');break;
 case 'budget':case 'copy-budget':fmBudgetForm(a==='copy-budget');break;
 case 'line':{
  const list=document.getElementById('fm-lines');
  if(list.children.length>=40)throw Error('Use up to 40 categories.');
  list.insertAdjacentHTML('beforeend',fmLineFields());list.lastElementChild.querySelector('input').focus();break
 }
 case 'remove':el.closest('.fm-linerow').remove();fmUpdateLeft();break;
 case 'goal':moneyForm(x?'Edit savings goal':'Create savings goal','goal',ftext('title','Goal name',x?.title,'placeholder="Emergency fund or family trip"')+amountField('target','Target amount',finDec(x?.target))+pfield('due','Target date (optional)',x?.due,'date','min="1900-01-01" max="2099-12-31"')+(x?fmsg('Use Add savings or Withdraw to change your balance.'):amountField('initial','Already saved',0,true)+fmsg('This starting amount is excluded from monthly cash flow.')),'Save goal',x?.id);break;
 case 'withdraw':case 'add':moneyForm((a==='withdraw'?'Withdraw from ':'Add to ')+x.title,'transfer',`<input type="hidden" name="direction" value="${a}">`+amountField('amount','Amount')+fdate('date','Transfer date',today(),true)+fmsg('Current savings '+finAmt(goalStatus(x).balance)+'. This updates your plan only. No funds are transferred.'),'Record transfer',x.id);break;
 case 'schedule':{
  const kind=x?.kind||key,allow=kind==='allowance';
  moneyForm((x?'Edit ':allow?'Set ':'Schedule ')+(allow?'allowance':'income'),'schedule',`<input type="hidden" name="kind" value="${kind}">`+
  ftext('title',allow?'Family member':'Income source',x?.title,allow?'list="fm-family" placeholder="Name or nickname"':'placeholder="Paycheque"')+
  (allow?`<datalist id="fm-family">${state.members.map(y=>`<option value="${esc(y.name)}"></option>`).join('')}</datalist>`:'')+
  amountField('amount',allow?'Allowance amount':'Expected amount',finDec(x?.amount))+fdate('due','Next date',x?.due||fdatePlan())+
  pselect('repeat','Frequency',['Weekly','Every two weeks','Monthly','Once'],x?.repeat||(allow?'Weekly':'Every two weeks'),true)+
  fmsg('Review each date to record or skip it. Upcoming dates are estimates until confirmed. Saving this schedule does not move money.'),'Save schedule',x?.id);break
 }
 case 'pause':await sendFinance({action:'pause',id:x.id},state.finance.version);break;
 case 'review':fmReview(x);break;
 case 'skip':if(confirm('Skip '+x.title+' on '+dateLabel(x.due)+' without recording any money?'))await sendFinance({action:'skip',id:x.id,scheduled:x.due},el.form?.dataset.version||state.finance.version);break;
 case 'void':moneyForm('Reverse entry','void',fmsg(x.title+' · '+finAmt(Math.abs(x.amount))+' on '+formatDate(x.date))+ftext('reason','Reason for reversal')+fmsg('The original stays in history as reversed. This does not change the next scheduled date.'),'Confirm reversal',x.id);break
 }
}
async function sendFinance(payload,version){
 await api('finance','POST',payload,version);
 if(payload.date&&['income','settle'].includes(payload.action))finPeriod=payload.date.slice(0,7);
 modal.innerHTML='';await refresh();toast(({settle:'Transaction recorded.',skip:'Skipped this date.',void:'Entry reversed.'})[payload.action]||'Finances updated.')
}
async function moneySubmit(form,fd,v){
 const action=form.dataset.command,id=form.dataset.key;
 if(action==='budget'){
  const limits=fd.getAll('cap');
  v.lines=fd.getAll('category').map((name,i)=>({name:name.trim(),amount:limits[i]})).filter(x=>x.name||x.amount!=='');
  delete v.cap;delete v.category;
  if(v.lines.some(x=>!x.name||x.amount===''))throw Error('Each category needs a name and a limit.')
 }
 if(action==='expense'){
  await api('records','POST',{module:'expenses',status:'Paid',title:v.title,amount:v.amount,paidOn:v.date,due:v.date,category:v.category.trim()||'Other',repeat:'None'});
  finPeriod=v.date.slice(0,7);modal.innerHTML='';await refresh();toast('Expense recorded.');return
 }
 if(action==='outlook'){
  const to={account:'Accounts',mortgage:'Accounts',reserve:'Summary',forecast:'Forecast',policy:'Bills & cover',subscription:'Bills & cover',retire:'Calculators',buy:'Calculators'};
  await api('finance','POST',{...v,id,action},form.dataset.version);
  const wealth=finTab==='Wealth'&&typeof wlPage==='function';modal.innerHTML='';await refresh(false);if(wealth)draw();else olJump(to[v.kind]);toast('Plan saved. No money moved.');return
 }
 await sendFinance({...v,id,action},form.dataset.version)
}
document.addEventListener('input',e=>{
 if(e.target.id==='fin-query'){
  finQuery=e.target.value;
  document.getElementById('money-lines').innerHTML=fmHistoryLines(finSummary(finMonth()).lines)
 }
 if(e.target.closest('#money-form'))fmUpdateLeft()
});
document.addEventListener('change',e=>{
 if(e.target.id==='fin-month'&&/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(e.target.value)){finPeriod=e.target.value;draw()}
 if(e.target.id==='fin-filter'){finFilter=e.target.value;document.getElementById('money-lines').innerHTML=fmHistoryLines(finSummary(finMonth()).lines)}
});
