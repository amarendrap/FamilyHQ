// Shared trip arithmetic. Amounts are integer cents, with a fixed rate per purchase.
const jtCurrencies=['CAD','USD','INR','GBP','EUR','AUD','MXN','JPY','CHF','SGD','HKD','CNY'];
const jtDocs=['Passport','Visa or entry permit','Travel insurance','Health card','Driving licence','Other'];
const jtNorm=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
const jtDays=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000);
function jtConvert(amount,rate){
 if(!Number.isSafeInteger(amount)||amount<=0||!/^\d{1,6}(\.\d{1,8})?$/.test(String(rate))||+rate<=0)return null;
 const fixed=BigInt(Math.round(Number(rate)*1e8));
 const result=Number((BigInt(amount)*fixed+50000000n)/100000000n);
 return result>0&&result<=999999999999?result:null
}
// Subtract three calendar months, clamping the 29th–31st to a shorter month's end.
function jtLead(day){
 const d=new Date(day+'T12:00:00Z'),n=d.getUTCDate();
 d.setUTCMonth(d.getUTCMonth()-2,0);
 d.setUTCDate(Math.min(n,d.getUTCDate()));
 return d.toISOString().slice(0,10)
}
function jtFare(x,at,departure){
 const opens=x.threeMonths&&departure?jtLead(departure):'';
 const waiting=!!x.threeMonths&&(!departure||at<opens);
 const first=x.quotes[0].amount,last=x.quotes.at(-1),drop=100*(first-last.amount)/first;
 const target=last.amount<=x.target,hit=(first-last.amount)*100>=first*x.percent;
 const remaining=x.interval-jtDays(last.date,at);
 return {last,drop,target,hit,remaining,lowest:Math.min(...x.quotes.map(q=>q.amount)),...(waiting?{waiting,opens}:{}),due:!waiting&&!x.paused&&(remaining<=0||((target||hit)&&!x.seen))}
}
function jtReview(x,r,at){
 const end=r.end||r.start||r.due||at;
 const expiry=x.expiry&&x.expiry<end;
 const buffer=x.extraDays>0?(!x.expiry?'Add expiry date':!r.end?'Add return date':jtDays(end,x.expiry)<x.extraDays?'Below your buffer':''):'';
 const label=expiry?'Ends before return':buffer|| (x.ready?'Checked':x.due<at?'Overdue':x.due===at?'Review today':'Pending');
 return {label,due:!!expiry||!!buffer||(!x.ready&&x.due<=at)}
}
// Remainder cents go to the first names entered. Transfers change balances only.
function jtBalances(items){
 const people=new Map(),credit=(name,cents)=>{
  const key=jtNorm(name);
  if(!people.has(key))people.set(key,{name,net:0});
  people.get(key).net+=cents
 };
 let spent=0;
 for(const x of items){
  if(x.kind==='expense'){
   spent+=x.total;credit(x.paidBy,x.total);
   const n=x.split.length;
   x.split.forEach((name,i)=>credit(name,-Math.floor(x.total/n)-Number(i<x.total%n)))
  }
  if(x.kind==='settlement'){credit(x.from,x.total);credit(x.to,-x.total)}
 }
 const balances=[...people.values()],ordered=balances.map(x=>({...x})).sort((a,b)=>a.net-b.net||a.name.localeCompare(b.name));
 const transfers=[];
 for(let a=0,b=ordered.length-1;a<b;){
  const debtor=ordered[a],owed=ordered[b];
  if(!debtor.net||!owed.net)break;
  const total=Math.min(-debtor.net,owed.net);
  transfers.push({from:debtor.name,to:owed.name,total});
  debtor.net+=total;owed.net-=total;
  if(!debtor.net)a++;
  if(!owed.net)b--
 }
 return {spent,balances,transfers}
}
function jtPlanDays(stops,start,end,duration,gap){
 const planned=[],skipped=[];
 const blocks=stops.filter(x=>x.time).map(x=>({day:x.date,start:tmin(x.time),end:tmin(x.time)+(x.duration||duration)}));
 for(const x of stops.filter(x=>!x.done&&!x.time)){
  // Leave out a meal if it would only fit outside its usual window.
  const meal=/\bbreakfast\b/i.test(x.title)?[360,660]:/\b(lunch|brunch)\b/i.test(x.title)?[690,900]:/\b(dinner|supper)\b/i.test(x.title)?[1020,1320]:[0,1440];
  let cursor=Math.max(start,meal[0]);
  const len=x.duration||duration;
  for(const b of blocks.filter(y=>y.day===x.date).sort((a,b)=>a.start-b.start)){
   if(cursor+len+gap<=b.start)break;
   cursor=Math.max(cursor,b.end+gap)
  }
  if(cursor+len>Math.min(end,meal[1])){skipped.push(x.title);continue}
  planned.push({...x,time:clock(cursor),duration:len});
  blocks.push({day:x.date,start:cursor,end:cursor+len})
 }
 return {planned,skipped}
}
// Breaks are route-distance estimates, never assertions about actual charging stations.
function jtDrive(v,summary=null){
 const {km,speed,breakEvery,pause,battery,usage,charge,reserve,target,power}=Object.fromEntries(Object.entries(v).map(([k,n])=>[k,Number(n)]));
 const ev=v.mode==='EV';
 if(![km,speed,breakEvery,pause,...(ev?[battery,usage,charge,reserve,target,power]:[])].every(x=>x>0&&Number.isFinite(x))||ev&&(charge<=reserve||target<=reserve||Math.max(target,charge)>100))throw Error('Check drive settings. Both charge levels must exceed the reserve.');
 let distance=0,minutes=tmin(v.time),energy=battery*charge/100,untilRest=speed*breakEvery/60;
 const stops=[],free=battery*reserve/100,energyByStop=[];
 let addedKwh=0;
 while(distance<km-1e-6){
  const range=ev?Math.max(0,(energy-free)*100/usage):Infinity;
  const leg=Math.min(km-distance,untilRest,range);
  distance+=leg;minutes+=leg/speed*60;
  if(ev)energy-=leg*usage/100;
  const arrived=distance>=km-1e-6,plug=!arrived&&range<=leg+1e-6;
  if(stops.length>=60||Math.round(minutes)>=1440)throw Error('Split this route into shorter days or start earlier. This drive extends beyond one day.');
  const added=plug?battery*target/100-energy:0,delay=arrived?0:Math.max(pause,Math.ceil(added/power*60));
  const marker='km '+Math.round(distance);
  stops.push({kind:'stop',category:plug?'Charging':'Travel',date:v.date,time:clock(Math.round(minutes)),duration:delay||1,
   title:arrived?'Arrive · '+marker:plug?'Find a charger by '+marker:'Driving break · '+marker,
   notes:(ev?Math.round(energy*100/battery)+'% estimated on arrival. ':'')+(plug?'Add about '+added.toFixed(1)+' kWh. Confirm a working charger before this point.':arrived?'Estimated arrival.':'Rest stop. Choose a safe place to pull over.')});
  minutes+=delay;energy+=added;addedKwh+=added;energyByStop.push(added);
  if(ev&&!plug&&!arrived&&(energy-free)*100/usage<Math.min(speed/6,km-distance)-1e-6){
   // Combine a break with charging if the next charge is less than ten minutes away.
   const top=battery*target/100-energy;
   if(top>0){
    const last=stops.at(-1);
    last.title='Charge and rest · '+marker;last.category='Charging';
    last.notes='Add about '+top.toFixed(1)+' kWh. Confirm a working charger here.';
    last.duration=Math.max(pause,Math.ceil(top/power*60));minutes+=last.duration-pause;energy+=top;addedKwh+=top;energyByStop[energyByStop.length-1]=top
   }
  }
 }
 if(summary)Object.assign(summary,{energyByStop,arrival:stops.at(-1).time,minutes:Math.round(minutes-tmin(v.time)),charges:stops.filter(s=>s.category==='Charging').length,added:ev?addedKwh:0,consumed:ev?km*usage/100:0,arrivalPct:ev?energy*100/battery:null});
 return stops
}

// Estimate links are trip-local. A partial payment reduces the open amount,
// while a final payment releases any unused amount for that estimate.
function tbLines(r){
 const lines=[];
 for(const s of r.tripItems||[]){
  if(s.kind!=='stop'||!(Number(r.costs?.[s.id])>0))continue;
  lines.push({id:'stop-'+s.id,title:s.title,date:s.date,estimate:Math.round(Number(r.costs[s.id])*100)})
 }
 for(const e of r.estimates||[])if(e.amount>0)lines.push({id:'item-'+e.id,title:e.title,date:'',estimate:Math.round(Number(e.amount)*100)});
 return lines
}
function tbBudget(r,items,at){
 const lines=tbLines(r).map(l=>({...l,paid:0,closed:false})),map=new Map(lines.map(l=>[l.id,l]));
 const unlinked=[];
 let paid=0,remaining=0,planned=0,missing=0;
 for(const x of items){
  if(x.trip!==r.id||x.kind!=='expense')continue;
  paid+=x.total;
  const line=map.get(x.against);
  if(!line){unlinked.push(x);if(x.against)missing++;continue}
  line.paid+=x.total;if(x.finalBill)line.closed=true
 }
 for(const l of lines){
  l.remaining=l.closed?0:Math.max(0,l.estimate-l.paid);
  planned+=l.estimate;remaining+=l.remaining
 }
 const budget=r.budget==null||r.budget===''?null:Math.round(Number(r.budget)*100);
 const forecast=paid+remaining,free=budget===null?null:budget-forecast;
 const start=r.start||r.due,days=r.end&&start?Math.max(0,1+jtDays(at>start?at:start,r.end)):null;
 const daily=days&&free!=null?Math.floor(Math.max(0,free)/days):null;
 return {lines,paid,remaining,planned,missing,unlinked,budget,forecast,free,days,daily}
}
// Keep the batch bounded and skip checks the household has already created.
function tbCheckList(names,types,existing){
 if(!Array.isArray(names)||!names.length||names.length>15||!Array.isArray(types)||!types.length||types.length>jtDocs.length||types.some(t=>!jtDocs.includes(t)))throw Error('Choose 1 to 15 travellers and at least one document type.');
 const unique=new Set(existing.map(x=>JSON.stringify([jtNorm(x.person),x.type])));
 const output=[];
 for(const raw of names){
  if(typeof raw!=='string'||!raw.trim()||raw.length>60||/[,\u0000-\u001f]/.test(raw))throw Error('Use a short nickname for each traveller.');
  const person=raw.trim().replace(/\s+/g,' ');
  for(const type of types){
   const key=JSON.stringify([jtNorm(person),type]);
   if(!unique.has(key)){unique.add(key);output.push({person,type})}
  }
 }
 if(!output.length)throw Error('These checks already exist for this trip.');
 if(output.length>36)throw Error('Choose up to 36 new checks at once.');
 return output
}
