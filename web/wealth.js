// All inputs in cents. Planning never posts transactions or changes net worth.
let wlTab='Overview';
const wlTabs=['Overview','Education','Retirement','Mortgage','Goals & reserve'];
const wlRule=(area,source='',items=finItems())=>items.find(x=>x.kind==='wealth'&&x.area===area&&x.source===source);
const wlValue=n=>Number.isSafeInteger(Math.round(n))?Math.round(n):null;
const wlDue=n=>finMonthStep(olCurrent(),n);
const wlRatio=(n,total)=>total?Math.max(0,Math.min(100,100*n/total)):0;
const wlMonthly=rate=>Math.expm1(Math.log1p(rate/100)/12);
const wlSum=rows=>rows.reduce((n,x)=>n+x.monthly,0);
function wlStudy(x,items=finItems()){
 const account=items.find(i=>i.id===x.linked&&i.kind==='account'&&i.type==='RESP'&&!i.archived);
 const missing=!!x.linked&&!account;
 const capital=missing?null:account?.amount??x.cash;
 const periods=finDiff(olCurrent(),x.start),months=Math.max(0,periods);
 const i=wlMonthly(x.growth),factor=Math.pow(1+i,months);
 const annuity=i===0?months:Math.expm1(Math.log1p(i)*months)/i;
 const needed=wlValue(x.cost*(1+x.inflation/100)**(months/12));
 const future=missing?null:wlValue(capital*factor+x.monthly*annuity);
 const gap=needed===null||future===null?null:needed-future;
 const pace=gap===null||!months?null:wlValue(Math.max(0,Math.ceil((needed-capital*factor)/annuity-1e-7)));
 return {x,account,missing,capital,periods,months,needed,future,gap,pace,monthly:months?x.monthly:0}
}
function wlRetire(x,rule={}){
 const amount=x.target>x.age?rule.amount||0:0,shock=rule.shock??2;
 const alt={...x,save:x.save+amount},stress={...alt,growth:x.growth-shock};
 const scenario=(v,age=x.target)=>{
  const a=olRetirement(v,age);
  return [a.need,a.fund,a.short,a.more??0].every(Number.isSafeInteger)?a:null
 };
 const baseline=scenario(x),planned=scenario(alt),downside=scenario(stress);
 const ages=[x.target-2,x.target,x.target+2].filter(a=>a>=x.age&&a<x.end).map(age=>scenario(alt,age));
 return {x,amount,shock,baseline,planned,downside,ages,monthly:x.target>x.age?alt.save:0}
}
function wlPayoffDate(x,n){
 if(!n)return x.date;
 const month=finMonthStep(x.due.slice(0,7),n-1);
 return miSpan(month,x.due.slice(-2))
}
// Model the same scheduled payment for both paths, recalculated at a
// rate change on the original path. Additional amounts reduce principal.
function wlMortgage(x,rule={}){
 const lump=rule.lump||0,amount=rule.amount||0;
 if(lump>x.amount)return {x,invalid:true,lump,amount,monthly:0};
 const renewal=rule.renewal??x.rate;
 const initial=olLoan(x.amount,x.rate,x.months,0,true).payment;
 let pay=initial,renewAt=null,renewPay=null,rate=x.rate;
 const base={balance:x.amount,interest:0,months:0},alt={balance:x.amount-lump,interest:0,months:0};
 const rows=[];
 for(let n=1;n<=x.months&&base.balance>0;n++){
  const date=wlPayoffDate(x,n);
  if(!renewAt&&date>=x.renew){
   renewAt=date;
   if(rate!==renewal)pay=olLoan(base.balance,renewal,x.months-n+1,0,true).payment;
   rate=renewal;renewPay=pay
  }
  const i=Math.expm1(Math.log1p(rate/200)/6);
  const step=(loan,boost)=>{
   if(!loan.balance)return 0;
   const interest=Math.round(i*loan.balance);
   const due=loan.balance+interest;
   const paid=n===x.months?due:Math.min(due,pay+x.extra+boost);
   loan.interest+=interest;loan.balance=due-paid;loan.months=n;
   return paid
  };
  const regular=step(base,0),accelerated=step(alt,amount);
  rows.push({date,n,rate,regular,accelerated,base:base.balance,alt:alt.balance,interest:base.interest,alternativeInterest:alt.interest})
 }
 for(const path of [base,alt])path.finish=wlPayoffDate(x,path.months);
 return {x,base,alt,renewal,renewAt,renewPay,initial,lump,amount,rows,monthly:alt.months?amount:0,
  saved:base.interest-alt.interest,sooner:base.months-alt.months}
}
function wlGoal(x,rule={},reserve=false){
 const goal=reserve?olFund(x):goalStatus(x);
 const target=reserve?goal.needed:x.target,balance=goal.balance;
 const left=Math.max(0,target-balance),changed=reserve&&!!rule.source&&rule.linked!==x.linked;
 const monthly=left&&!changed?rule.amount||0:0;
 const periods=reserve||!x.due?null:finDiff(olCurrent(),x.due);
 const pace=periods>0?Math.ceil(left/periods):null;
 const gap=periods===null?null:Math.max(0,left-monthly*Math.max(0,periods));
 const months=!left?0:monthly?Math.ceil(left/monthly):null;
 const finish=months===null||months>1200?null:wlDue(months);
 return {x,target,balance,left,monthly,changed,periods,pace,gap,months,finish,reserve,goal}
}
function wlOverview(change=null){
 let items=finItems();
 if(change){
  const {prev,kind,values}=change;
  items=items.filter(i=>i!==prev).concat({...prev,...values,kind})
 }
 const list=kind=>items.filter(i=>i.kind===kind&&!i.archived);
 const rule=x=>wlRule(x.kind,x.id,items);
 const pool=wlRule('pool','',items)?.amount??null;
 const studies=list('study').map(x=>wlStudy(x,items)).sort((a,b)=>a.x.start.localeCompare(b.x.start));
 const retired=list('retire')[0],retire=retired&&wlRetire(retired,rule(retired));
 const saved=list('reserve')[0],reserve=saved&&wlGoal(saved,rule(saved),true);
 const goals=list('goal').filter(x=>!x.paused&&x.id!==saved?.linked).map(x=>wlGoal(x,rule(x))).sort((a,b)=>(a.x.due||'z').localeCompare(b.x.due||'z'));
 const loans=list('mortgage').map(x=>wlMortgage(x,rule(x)));
 const parts=[
  ['Emergency fund',reserve?.monthly||0,'Goals & reserve','forest'],
  ['Education',wlSum(studies),'Education','sky'],
  ['Retirement',retire?.monthly||0,'Retirement','violet'],
  ['Mortgage extras',wlSum(loans),'Mortgage','apricot'],
  ['Other goals',wlSum(goals),'Goals & reserve','ochre']
 ].map(([label,amount,tab,colour])=>({label,amount,tab,colour}));
 const total=finSum(parts),left=pool===null?null:pool-total;
 const lump=loans.reduce((n,m)=>n+(m.invalid?0:m.lump),0);
 return {pool,studies,retire,reserve,goals,loans,parts,total,left,lump}
}

// Dates are anchored to the plan's inputs. No reminder is created.
function wlMilestones(b){
 const rows=[],current=olCurrent();
 const add=(month,title,description,tab)=>{
  if(month&&month>=current)rows.push({month,title,description,tab})
 };
 for(const g of [b.reserve,...b.goals].filter(Boolean)){
  if(!g.left)continue;
  const name=g.reserve?'Emergency fund':g.x.title;
  if(g.finish)add(g.finish,name,'Estimated completion','Goals & reserve');
  else if(g.x.due)add(g.x.due.slice(0,7),name,'Target date','Goals & reserve')
 }
 for(const x of b.studies)add(x.x.start,x.x.title,'Start of studies','Education');
 for(const m of b.loans.filter(x=>!x.invalid)){
  if(m.renewAt&&m.x.renew>=today()&&m.alt.finish>=m.x.renew)add(m.x.renew.slice(0,7),m.x.title,'Renewal','Mortgage');
  if(m.alt.months)add(m.alt.finish.slice(0,7),m.x.title,'Estimated payoff','Mortgage')
 }
 return rows.sort((a,b)=>a.month.localeCompare(b.month))
}
