// Shared deterministic workflow schedule. Household-local dates, latest missed occurrence only.
const wfFrequencies=['Manual','Daily','Weekdays','Weekly','Monthly'];
const wfModules=['routines','schedule','groceries','education'];
const wfWeekday=d=>new Date(d+'T12:00Z').getUTCDay();
function wfMonth(anchor,index){
 const d=new Date(anchor+'T12:00Z'),n=d.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+index);
 const max=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
 d.setUTCDate(Math.min(n,max));return d.toISOString().slice(0,10)
}
function wfMonthIndex(a,b){return (Number(b.slice(0,4))-Number(a.slice(0,4)))*12+Number(b.slice(5,7))-Number(a.slice(5,7))}
function wfLatest(w,cutoff){
 if(cutoff<w.start)return '';
 if(w.frequency==='Monthly'){
  let n=wfMonthIndex(w.start,cutoff),x=wfMonth(w.start,n);
  if(x>cutoff)x=wfMonth(w.start,n-1);
  return x>=w.start?x:''
 }
 if(w.frequency==='Weekly')return exShift(w.start,7*Math.floor((Date.parse(cutoff)-Date.parse(w.start))/604800000));
 if(w.frequency==='Weekdays'){
  let d=cutoff;while([0,6].includes(wfWeekday(d)))d=exShift(d,-1);
  return d>=w.start?d:''
 }
 return cutoff
}
function wfAdvance(w,slot){
 if(!slot)return w.start;
 if(w.frequency==='Monthly')return wfMonth(w.start,wfMonthIndex(w.start,slot)+1);
 let d=exShift(slot,w.frequency==='Weekly'?7:1);
 if(w.frequency==='Weekdays')while([0,6].includes(wfWeekday(d)))d=exShift(d,1);
 return d
}
function wfStatus(w,date,time){
 if(!w.enabled)return {status:'Paused',slot:'',next:''};
 if(w.frequency==='Manual')return w.lastSlot>=date?{status:'Handled today',slot:'',next:''}:{status:'Ready on demand',slot:date,next:''};
 const cutoff=time>=w.time?date:exShift(date,-1),last=wfLatest(w,cutoff);
 if(last&&(!w.lastSlot||last>w.lastSlot))return {status:last===date?'Due today':'Overdue',slot:last,next:wfAdvance(w,last)};
 let next=wfAdvance(w,last);
 if(w.lastSlot&&next<=w.lastSlot)next=wfAdvance(w,wfLatest(w,w.lastSlot));
 return {status:'Upcoming',slot:'',next};
}
function wfItems(w,base){
 return w.steps.map(s=>({module:s.module,title:s.title,due:exShift(base,s.offset),time:s.time,assignee:s.assignee,remind:String(s.lead),repeat:'None'}))
}
function wfOccurrences(w,start,end){
 if(!w.enabled||w.frequency==='Manual')return [];
 const cutoff=exShift(start,-1),prev=wfLatest(w,cutoff),list=[];
 for(let date=wfAdvance(w,prev);date<=end;date=wfAdvance(w,date))if(date>=start&&(!w.lastSlot||date>w.lastSlot))list.push(date);
 return list
}
