// Integer cents throughout. Estimates never count as posted transactions.
let finPeriod='',finTab='Overview',finFilter='All',finQuery='';
const finItems=()=>state.finance?.items||[];
const finCur=()=>state.settings.currency||'CAD';
const finMonth=()=>finPeriod||today().slice(0,7);
const finAmt=c=>money(c/100);
const finDec=c=>c==null?'':(c/100).toFixed(2);
const finSum=xs=>xs.reduce((a,x)=>a+x.amount,0);
const finKey=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
const finLabel=(m,opt='long')=>new Date(m+'-01T12:00:00Z').toLocaleDateString('en-CA',{month:opt,year:'numeric',timeZone:'UTC'});
const finMonthStep=(m,n)=>new Date(Date.UTC(+m.slice(0,4),Number(m.slice(-2))-1+n,1)).toISOString().slice(0,7);
const finEnd=m=>dayPlus(finMonthStep(m,1)+'-01',-1);
const finDiff=(a,b)=>(Number(b.slice(0,4))-Number(a.slice(0,4)))*12+Number(b.slice(5,7))-Number(a.slice(5,7));
const finBudget=m=>finItems().find(x=>x.kind==='budget'&&x.month===m);
const finLimit=m=>finBudget(m)?.limit??(Number(state.settings.budget)>0?Math.round(Number(state.settings.budget)*100):null);
function finPosted(){
 const entries=ledgerRows().map(({parent:p,total})=>({kind:'Expense',date:p.paid_on,id:p.id,title:p.title,category:p.category||(p.module==='utilities'?'Utilities':'Other'),amount:total}));
 for(const x of finItems()){
  if(x.kind==='income'||x.kind==='move')entries.push({...x,kind:x.kind==='income'?'Income':'Savings',category:x.kind==='income'?'Income':x.amount<0?'Withdrawal':'Contribution'})
 }
 return entries.sort((a,b)=>b.date.localeCompare(a.date))
}
function finTotals(start,end,source=finPosted()){
 const lines=source.filter(x=>x.date>=start&&x.date<=end);
 const sumKind=k=>finSum(lines.filter(x=>!x.voided&&x.kind===k));
 const income=sumKind('Income'),paid=sumKind('Expense'),saved=sumKind('Savings');
 return {lines,income,paid,saved,net:income-paid,available:income-paid-saved}
}
function finDates(x,m){
 if(!x.due||x.paused)return [];
 const start=m+'-01',end=finEnd(m),list=[];
 if(x.due>end)return [];
 const step={Daily:1,Weekly:7,'Every two weeks':14}[x.repeat];
 if(step){
  const days=Math.round((Date.parse(start)-Date.parse(x.due))/86400000);
  for(let d=dayPlus(x.due,Math.max(0,Math.ceil(days/step))*step);d<=end;d=dayPlus(d,step))list.push(d)
 }else if(x.repeat==='Monthly'||(x.repeat==='Yearly'&&x.due.slice(5,7)===m.slice(5))){
  const d=m+'-'+String(Math.min(Number(end.slice(-2)),Number(x.anchor||x.due.slice(-2)))).padStart(2,'0');
  if(d>=x.due)list.push(d)
 }else if(x.due>=start)list.push(x.due);
 return list
}
function finPending(m){
 const list=[],earlier=[];
 for(const x of [...state.records.filter(r=>isBill(r.module)&&!done(r)),...finItems().filter(r=>['payday','allowance'].includes(r.kind)&&!r.paused)]){
  if(!x.due)continue;
  const amount=x.kind?x.amount:Math.round(Number(x.amount||0)*100);
  const title=x.kind==='allowance'?'Allowance · '+x.title:x.title;
  const source=x.kind||'bill',category=x.kind==='allowance'?'Allowance':x.kind==='payday'?'Income':x.category?.trim()||(x.module==='utilities'?'Utilities':'Other');
  const row={title,amount,source,category,id:x.id,incoming:x.kind==='payday',type:x.module};
  if(x.due<m+'-01'&&m===today().slice(0,7))earlier.push({...row,date:x.due});
  for(const date of finDates(x,m))list.push({...row,date,preview:date!==x.due})
 }
 const order=(a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title);
 return {planned:list.sort(order),earlier:earlier.sort(order)}
}
function finSummary(m){
 const {planned,earlier}=finPending(m),{income,paid,saved,net,available,lines}=finTotals(m+'-01',finEnd(m));
 const futureIn=finSum(planned.filter(x=>x.incoming)),futureOut=finSum(planned.filter(x=>!x.incoming));
 const plan=finBudget(m),limit=finLimit(m),byCat=new Map();
 function cat(name){
  const key=finKey(name);
  if(!byCat.has(key))byCat.set(key,{name,spent:0,pending:0,limit:null});
  return byCat.get(key)
 }
 for(const row of plan?.limits||[])cat(row.name).limit=row.amount;
 for(const x of lines)if(x.kind==='Expense')cat(x.category).spent+=x.amount;
 for(const x of planned)if(!x.incoming)cat(x.category).pending+=x.amount;
 const categories=[...byCat.values()].sort((a,b)=>b.spent-a.spent||b.pending-a.pending||a.name.localeCompare(b.name));
 const forecast=available+futureIn-futureOut;
 return {m,planned,earlier,income,paid,saved,net,available,lines,futureIn,futureOut,forecast,limit,plan,categories}
}
function goalStatus(goal){
 const balance=goal.initial+finSum(finItems().filter(x=>x.goal===goal.id&&!x.voided));
 const remaining=Math.max(0,goal.target-balance);
 const months=goal.due?finDiff(today(),goal.due)+1:0;
 const pace=months>0&&goal.due>=today()?Math.ceil(remaining/months):null;
 return {balance,remaining,pace}
}
function financeCSV(){
 const s=finSummary(finMonth()),row=(title,value)=>[title,finDec(value)];
 const csv=[['Family HQ',s.m,finCur()],row('Income received',s.income),row('Payments',s.paid),row('Net cash flow',s.net),row('Net savings transfers',s.saved),row('After savings',s.available),row('Scheduled income',s.futureIn),row('Scheduled expenses',s.futureOut),row('Projected net after savings',s.forecast),row('Opening cash',s.plan?.opening),row('Monthly budget',s.limit),[],['Category','Limit','Paid','Scheduled'],...s.categories.map(x=>[x.name,finDec(x.limit),finDec(x.spent),finDec(x.pending)]),[],['Date','Entry','Category','Name','Amount','Status']];
 for(const x of s.lines)csv.push([x.date,x.kind,x.category,x.title,finDec(x.amount),x.voided?'Reversed':'Recorded']);
 for(const x of s.planned)csv.push([x.date,x.incoming?'Income':'Expense',x.category,x.title,finDec(x.amount),x.preview?'Forecast':'Scheduled']);
 downloadFile('Family-HQ-finances-'+s.m+'.csv',csv.map(r=>r.map(csvValue).join(',')).join('\r\n'),'text/csv')
}
