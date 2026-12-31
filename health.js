// Shared data rules. The bounds constrain input formats, not medical ranges.
// Values other than blood pressure are daily totals or the latest daily reading.
const whMetrics={
 sys:['Systolic','mmHg',1,999,0],dia:['Diastolic','mmHg',1,999,0],
 sleep:['Sleep','h',0,24,2],quality:['Sleep quality','/5',1,5,0],
 steps:['Steps','steps',0,999999,0],active:['Active time','min',0,1440,0],
 pulse:['Resting heart rate','bpm',1,999,0],weight:['Weight','kg',0.01,2000,2],
 oxygen:['Blood oxygen','%',0,100,2],hrv:['Heart rate variability','ms',0,9999,2],
 water:['Water','mL',0,99999,0],mindful:['Mindfulness','min',0,1440,0],stress:['Stress','/5',1,5,0]
};
const whHabits=['steps','active','sleep','water','mindful'];
const whCareTypes=['Preventive care','Dental','Vision','Appointment','Screening','Vaccination','Other'];
const whRepeats=['Once','Monthly','Every 3 months','Every 6 months','Yearly'];
const whReadyList=['Emergency contacts','Meeting place and exit route','Water and shelf-stable food','First aid supplies','Flashlights and batteries','Chargers and power bank','Medication and supply list','Copies of important documents'];
const whSheetFields={name:'Name',contact:'Primary contact',phone:'Phone',second:'Alternate contact and phone',allergies:'Allergies',medications:'Medications to disclose',details:'Important information',instructions:'Emergency instructions'};
const whDatePlus=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const whSort=(a,b)=>(a.date+' '+(a.time||'')).localeCompare(b.date+' '+(b.time||''));
function whNumber(key,raw){
 if(!Object.hasOwn(whMetrics,key)||!['number','string'].includes(typeof raw)||!/^\d{1,7}(\.\d{1,2})?$/.test(String(raw).trim()))return null;
 const [,,min,max,dp]=whMetrics[key],n=Number(raw);
 return n>=min&&n<=max&&Number(n.toFixed(dp))===n?n:null
}
function whDays(logs){
 const m=new Map();
 for(const row of logs.slice().sort(whSort)){
  if(!m.has(row.date))m.set(row.date,{date:row.date,bpCount:0});
  const d=m.get(row.date);
  for(const k of Object.keys(whMetrics))if(row[k]!=null){
   if(k==='sys'||k==='dia')d[k]=((d[k]||0)*d.bpCount+row[k])/(d.bpCount+1);
   else d[k]=row[k]
  }
  if(row.sys!=null)d.bpCount++
 }
 return m
}
function whSeries(days,key,last,span){
 const points=Array.from({length:span},(_,i)=>{
  const date=whDatePlus(last,i+1-span);
  return {date,value:days.get(date)?.[key]??null}
 });
 const values=points.filter(x=>x.value!=null).map(x=>x.value);
 return {points,n:values.length,avg:values.length?values.reduce((n,x)=>n+x,0)/values.length:null}
}
function whNext(x){
 const months=[0,1,3,6,12][whRepeats.indexOf(x.repeat)];
 if(!months)return '';
 const d=new Date(x.date+'T12:00Z'),target=d.getUTCMonth()+months;
 const n=Math.min(x.anchor||d.getUTCDate(),new Date(Date.UTC(d.getUTCFullYear(),target+1,0)).getUTCDate());
 return new Date(Date.UTC(d.getUTCFullYear(),target,n)).toISOString().slice(0,10)
}
function whNotices(data,date,time){
 const due=[],busy=[];
 for(const x of data.meds){
  if(x.paused)continue;
  if(x.time&&x.start<=date&&!x.history[date]&&time>=x.time)due.push(x.id+'-daily');
  if(x.refill&&x.refill<=whDatePlus(date,x.lead))due.push(x.id+'-refill')
 }
 for(const x of data.visits){
  if(x.done)continue;
  if(x.date<=whDatePlus(date,x.lead))due.push(x.id+'-visit');
  if(x.time&&x.date>=whDatePlus(date,-1)&&x.date<=whDatePlus(date,14))busy.push({date:x.date,time:x.time,duration:x.duration})
 }
 return {due,busy}
}
