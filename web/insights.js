// Money insights operate only on the already authorized adult ledger.
// Currency stays in integer cents, including adjustments on their original date.
let miTab='Overview',miDays=0,miFilter='All',miSearch='',miLimit=16,miDay='';
const miAccess=()=>!!state.finance&&['admin','adult'].includes(state.member.role);
const miSum=(rows,field)=>rows.reduce((n,x)=>n+(x[field]||0),0);
const miMedian=values=>{
 if(!values.length)return null;
 const a=values.slice().sort((x,y)=>x-y),middle=Math.floor(a.length/2);
 return a.length%2?a[middle]:Math.round((a[middle-1]+a[middle])/2)
};
const miSaved=()=>olOne('insights')||{days:30,monthly:null,floor:null,reduce:0,exclude:[]};
const miSource=(asOf=today())=>ledgerRows().filter(g=>g.parent.paid_on<=asOf).map(g=>({
 title:g.parent.title,id:g.parent.id,record:g.parent.record_id,category:g.parent.category||(g.parent.module==='utilities'?'Utilities':'Other'),
 date:g.parent.paid_on,amount:g.total,adjusted:g.adjustments.length>0
})).filter(x=>x.amount>0);
const miSpan=(m,day)=>[m+'-'+day,finEnd(m)].sort()[0];
function miHistory(lines){
 const month=olCurrent(),date=today(),categories=new Map(),day=date.slice(-2);
 const months=Array.from({length:7},(_,i)=>{
  const key=finMonthStep(month,i-6),last=miSpan(key,day);
  const rows=lines.filter(x=>x.date.slice(0,7)===key);
  for(const x of rows){
   const cat=finKey(x.category);
   if(!categories.has(cat))categories.set(cat,{name:x.category,key:cat,amounts:Array(7).fill(0)});
   if(x.date<=last)categories.get(cat).amounts[i]+=x.amount
  }
  return {key,last,rows,paid:finSum(rows),similar:finSum(rows.filter(x=>x.date<=last))}
 });
 const active=months.slice(3,6).filter(x=>x.rows.length);
 const average=values=>values.length>=2?Math.round(values.reduce((a,b)=>a+b,0)/values.length):null;
 const baseline=average(active.map(x=>x.similar));
 const sorted=[...categories.values()].map(x=>{
  const present=x.amounts[6],usual=average(active.map(m=>x.amounts[months.indexOf(m)]));
  return {...x,present,usual,change:usual===null?null:present-usual}
 }).filter(x=>x.present||x.usual).sort((a,b)=>b.present-a.present||a.name.localeCompare(b.name));
 return {months,active,baseline,now:months[6],categories:sorted,largest:sorted.filter(x=>x.change>0).sort((a,b)=>b.change-a.change)[0]}
}
const miIntervals=[['Weekly',7,1],['Every two weeks',14,2],['Monthly',30,4],['Quarterly',91,5],['Yearly',365,7]];
function miExpected(date,cycle,anchor){
 if(cycle==='Weekly'||cycle==='Every two weeks')return dayPlus(date,cycle==='Weekly'?7:14);
 const month=finMonthStep(date.slice(0,7),cycle==='Yearly'?12:cycle==='Quarterly'?3:1);
 return miSpan(month,String(anchor||Number(date.slice(-2))).padStart(2,'0'))
}
function miPatterns(lines){
 const groups=new Map(),out=[],cutoff=dateOffset(-1120);
 const schedules=[...olList('subscription'),...state.records.filter(r=>isBill(r.module)&&!done(r)&&r.repeat&&r.repeat!=='None')];
 const allowance=new Set(finItems().filter(x=>x.kind==='payout').map(x=>x.payment));
 for(const x of lines){
  if(!x.amount||x.date<cutoff||allowance.has(x.id))continue;
  const key=JSON.stringify([finKey(x.title),finKey(x.category)]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(x)
 }
 for(const group of groups.values()){
  if(group.length<3)continue;
  const sorted=group.slice().sort((a,b)=>b.date.localeCompare(a.date)),latest=sorted[0];
  const days=(a,b)=>Math.round((Date.parse(a.date)-Date.parse(b.date))/86400000);
  const found=miIntervals.find(([,span,tolerance])=>[0,1].every(i=>Math.abs(days(sorted[i],sorted[i+1])-span)<=tolerance));
  if(!found)continue;
  const [cycle,span,tolerance]=found;
  if(latest.date<dateOffset(-span-tolerance))continue;
  const rows=[latest];
  for(let i=1;i<sorted.length&&Math.abs(days(sorted[i-1],sorted[i])-span)<=tolerance;i++)rows.push(sorted[i]);
  const typical=miMedian(rows.slice(1).map(x=>x.amount)),delta=latest.amount-typical;
  const anchor=miMedian(rows.map(x=>Number(x.date.slice(-2))));
  const due=miExpected(latest.date,cycle,anchor);
  const schedule=schedules.find(x=>finKey(x.title)===finKey(latest.title));
  out.push({...latest,rows,typical,delta,cycle,due,schedule,
   canTrack:!schedule&&['Weekly','Monthly','Yearly'].includes(cycle)&&latest.title.length<=100&&due<='2099-12-31'})
 }
 return out.sort((a,b)=>b.delta-a.delta||a.due.localeCompare(b.due))
}
// A reference for everyday costs, calculated only when all three previous
// months have ledger activity. It is never silently added to the forecast.
function miVariable(history,patterns){
 const known=new Set([...patterns,...olList('subscription'),...olList('policy').filter(x=>x.mode==='Active'),...olList('mortgage'),
  ...state.records.filter(x=>isBill(x.module)&&x.repeat&&x.repeat!=='None')].map(x=>finKey(x.title)));
 const amounts=history.active.map(m=>finSum(m.rows.filter(x=>finKey(x.category)!=='allowance'&&!known.has(finKey(x.title)))));
 return amounts.length===3?miMedian(amounts):null
}
function miNext(x){
 const current=olCurrent();
 for(let n=0;n<=12;n++){
  const dates=finDates({...x,repeat:x.cycle},finMonthStep(current,n));
  const next=dates.find(d=>d>=today());if(next)return next
 }
 return x.due>=today()?x.due:''
}
function miBase(lines=miSource()){
 const history=miHistory(lines),patterns=miPatterns(lines);
 const services=olList('subscription').map(x=>({...x,next:miNext(x),annual:olAnnual(x)})).sort((x,y)=>x.next.localeCompare(y.next)||x.title.localeCompare(y.title));
 const annual=miSum(services,'annual');
 const variable=miVariable(history,patterns);
 const forecast=olForecast({});
 const start=forecast.start===null?null:forecast.start+forecast.actual.available;
 return {lines,history,patterns,services,annual,variable,start,forecast}
}
// Distribute the reduction over actual forecast cents. Independent rounding
// of two monthly amounts could make a cheaper plan cost more on one day.
function miProrate(monthly,date,reduce=0){
 if(!monthly)return 0;
 const d=Number(date.slice(-2)),n=Number(finEnd(date.slice(0,7)).slice(-2));
 const through=day=>{
  const cents=Math.round(monthly*day/n);
  return cents-Math.round(cents/monthly*reduce)
 };
 return through(d)-through(d-1)
}
function miFlow(base,prefs=miSaved(),count=miDays||prefs.days){
 const first=today(),end=dayPlus(first,count-1),rows=[],matches=[];
 const selected=new Set(base.services.filter(x=>x.include&&prefs.exclude.includes(x.id)).map(x=>x.id));
 const within=x=>x.date>=first&&x.date<=end;
 const earlier=[...base.forecast.months[0].earlier,...base.forecast.months[0].planned.filter(x=>x.date<first&&!x.preview)];
 for(const m of base.forecast.months){
  if(m.period>end.slice(0,7))break;
  for(const x of [...m.planned,...m.contracts].filter(within))rows.push({...x,skipped:x.source==='subscription'&&selected.has(x.id)});
  matches.push(...m.matches.filter(within))
 }
 rows.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
 let balance=base.start??0,alternate=balance;
 const byDay=new Map();
 for(const row of rows){
  if(!byDay.has(row.date))byDay.set(row.date,[]);
  byDay.get(row.date).push(row)
 }
 const days=Array.from({length:count},(_,i)=>{
  const date=dayPlus(first,i),items=byDay.get(date)||[];
  const income=finSum(items.filter(x=>x.incoming)),due=finSum(items.filter(x=>!x.incoming));
  const variable=miProrate(prefs.monthly||0,date),adjusted=miProrate(prefs.monthly||0,date,prefs.reduce);
  const avoided=finSum(items.filter(x=>x.skipped)),out=due+variable,net=income-out;
  balance+=net;alternate+=income-(due-avoided)-adjusted;
  return {date,items,income,due,variable,adjusted,avoided,out,net,balance,alternate}
 });
 const weeks=[];
 for(let i=0;i<count;i+=7){
  const part=days.slice(i,i+7);
  weeks.push({first:part[0].date,end:part.at(-1).date,days:part,income:miSum(part,'income'),out:miSum(part,'out'),net:miSum(part,'net'),close:part.at(-1).balance})
 }
 const lowest=key=>days.reduce((a,x)=>x[key]<a[key]?x:a);
 const income=miSum(days,'income'),out=miSum(days,'out'),avoided=miSum(days,'avoided'),variable=miSum(days,'variable'),reduced=variable-miSum(days,'adjusted');
 const threshold=base.start===null?null:prefs.floor??0;
 const missing=rows.filter(x=>x.source==='bill'&&x.amount===0).length;
 return {first,end,count,days,weeks,items:rows,earlier,matches,income,out,variable,reduced,avoided,net:income-out,low:lowest('balance'),altLow:lowest('alternate'),
  threshold,below:threshold==null?null:days.find(x=>x.balance<threshold),closing:balance,alternate,saved:alternate-balance,missing}
}
function miOverviewData(){
 if(!miAccess())return null;
 const b=miBase(),settings=miSaved();
 return {...b,settings,f:miFlow(b,settings)}
}
