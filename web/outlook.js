const olList=kind=>finItems().filter(x=>x.kind===kind&&!x.archived);
const olOne=kind=>olList(kind)[0];
const olCurrent=()=>today().slice(0,7);
const olAnnual=x=>x.amount*({Monthly:12,Weekly:52,Yearly:1}[x.cycle]||1);
function olWorth(){
 const assets=[],debts=olList('mortgage');
 for(const x of olList('account'))(olTypes.slice(-3).includes(x.type)?debts:assets).push(x);
 const plus=finSum(assets),minus=finSum(debts);
 return {assets,debts,plus,minus,net:plus-minus,count:assets.length+debts.length}
}
function olFund(x){
 const g=olList('goal').find(g=>g.id===x.linked),balance=g?goalStatus(g).balance:x.cash,needed=x.months*x.essential;
 return {balance,needed,months:balance/x.essential,gap:Math.max(0,needed-balance),g}
}
function olLoan(principal,rate,months,extra=0,mortgage=false){
 const i=mortgage?Math.expm1(Math.log1p(rate/200)/6):rate/1200;
 const payment=Math.round(i?principal*i/-Math.expm1(-months*Math.log1p(i)):principal/months);
 const rows=[];let balance=principal,interest=0;
 for(let n=1;n<=months&&balance>0;n++){
  const cost=Math.round(balance*i),paid=n===months?balance+cost:Math.min(balance+cost,payment+extra);
  balance-=paid-cost;interest+=cost;rows.push({cost,paid,balance})
 }
 return {payment,interest,total:principal+interest,rows}
}
function olBuy(x){
 const loan=olLoan(x.price-x.down,x.rate,x.months),monthly=loan.payment+x.running;
 return {loan,monthly,left:x.room-monthly,total:x.down+loan.total+x.running*x.months}
}
function olRetirement(x,age){
 // Convert nominal return to real monthly growth, then discount the pension
 // only during retirement months when that income is available.
 const r=Math.expm1((Math.log1p(x.growth/100)-Math.log1p(x.inflation/100))/12);
 const fv=n=>Math.abs(r)<1e-12?n:Math.expm1(n*Math.log1p(r))/r;
 const pv=n=>Math.abs(r)<1e-12?n:-Math.expm1(-n*Math.log1p(r))/r;
 const build=(age-x.age)*12,draw=(x.end-age)*12,delay=Math.max(0,Math.min(draw,(x.pensionAge-age)*12));
 const fund=x.capital*(1+r)**build+x.save*fv(build);
 const need=x.spend*pv(draw)-Math.min(x.pension,x.spend)*(pv(draw)-pv(delay));
 const gap=need-fund;
 return {age,fund:Math.round(fund),need:Math.round(need),short:Math.round(gap),more:build?Math.max(0,Math.ceil(gap/fv(build))):null}
}
function olFlags(lines=finPosted(),m=olCurrent()){
 const cats=new Map(),months=[0,1,2,3].map(i=>finMonthStep(m,-i));
 for(const x of lines){
  if(x.kind!=='Expense'||x.voided||x.amount<=0)continue;
  const j=months.indexOf(x.date.slice(0,7));if(j<0)continue;
  const key=finKey(x.category);
  if(!cats.has(key))cats.set(key,{name:x.category,values:[0,0,0,0]});
  cats.get(key).values[j]+=x.amount
 }
 const flags=[];let compared=0;
 for(const {name,values:[spent,...past]} of cats.values()){
  const active=past.filter(Boolean);if(active.length<2)continue;
  compared++;
  const mean=Math.round(active.reduce((a,b)=>a+b,0)/active.length);
  if(spent>=mean*1.25&&spent-mean>=2500)flags.push({name,spent,mean,months:active.length,delta:spent-mean})
 }
 return {compared,flags:flags.sort((a,b)=>b.delta-a.delta)}
}
function olForecast(p=olOne('forecast')||{}){
 const m=olCurrent(),start=finBudget(m)?.opening??null,actual=finTotals(m+'-01',today());
 const goals=olList('goal').filter(x=>!x.paused&&x.due>=today()).map(x=>({...goalStatus(x),due:x.due}));
 const extras=['mortgage','policy','subscription'].flatMap(olList).filter(x=>x.include&&x.mode!=='Quote');
 const amort=new Map(extras.filter(x=>x.kind==='mortgage').map(x=>[x.id,olLoan(x.amount,x.rate,x.months,x.extra,true).rows]));
 let running=start??0;
 const months=Array.from({length:12},(_,i)=>{
  const period=finMonthStep(m,i),{planned,earlier}=finPending(period);
  const postedIn=i?0:actual.income,postedOut=i?0:actual.paid,postedSaved=i?0:actual.saved;
  const expected=finSum(planned.filter(x=>x.incoming)),bills=finSum(planned.filter(x=>!x.incoming));
  // Prefer an existing bill or a posted payment over a matching reminder.
  // Do not collapse unrelated payments or bills into one another.
  const contracts=[],matches=[];
  const candidates=new Map();
  for(const x of [...planned.filter(x=>x.source==='bill'),...(i?[]:actual.lines.filter(x=>x.kind==='Expense'))]){
   const key=olKey(x.date,x.title,x.amount,'out');
   if(!candidates.has(key))candidates.set(key,[]);
   candidates.get(key).push(x)
  }
  for(const x of extras){
   for(const date of finDates({...x,repeat:x.cycle||'Monthly'},period)){
    const amount=x.kind==='mortgage'?amort.get(x.id)[finDiff(x.due,date)]?.paid:x.amount;
    if(!amount)continue;
    const entry={date,title:x.title,amount,id:x.id,source:x.kind};
    const key=olKey(date,x.title,amount,'out'),match=candidates.get(key)?.shift();
    if(match)matches.push({...entry,reason:match.source==='bill'?'Scheduled bill':'Recorded payment',billId:match.id});
    else contracts.push(entry)
   }
  }
  const goalSaving=p.goals?goals.reduce((n,g)=>n+(period<=g.due.slice(0,7)?Math.max(0,Math.min(g.pace,g.remaining-i*g.pace)):0),0):0;
  const addIn=(i?p.otherIn||0:0)+(p.month===period?p.oneIn||0:0);
  const addOut=(i?p.otherOut||0:0)+(p.month===period?p.oneOut||0:0);
  const addSave=(i?p.save||0:0)+goalSaving;
  const income=postedIn+expected+addIn,out=postedOut+bills+finSum(contracts)+addOut,savings=postedSaved+addSave;
  const net=income-out-savings;running+=net;
  return {period,postedIn,postedOut,postedSaved,expected,bills,contracts,matches,planned,earlier,addIn,addOut,addSave,income,out,savings,net,running}
 });
 return {months,start,actual,net:running-(start??0),low:months.reduce((a,b)=>a.running<=b.running?a:b)}
}
function olCSV(){
 const {months,start}=olForecast();
 const data=[['Family HQ estimate',finCur(),today()],['Month','Recorded income','Paid','Transfers','Scheduled income','Scheduled bills','Additional contracts','Other income','Other spending','Extra savings','Monthly change',start==null?'Cumulative change':'Closing cash'],
 ...months.map(r=>[r.period,...[r.postedIn,r.postedOut,r.postedSaved,r.expected,r.bills,finSum(r.contracts),r.addIn,r.addOut,r.addSave,r.net,r.running].map(finDec)])];
 downloadFile('Family-HQ-forecast-'+olCurrent()+'.csv',data.map(r=>r.map(csvValue).join(',')).join('\r\n'),'text/csv')
}
