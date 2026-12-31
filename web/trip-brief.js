// The brief uses the existing itinerary as the only source of shared stops.
let tbTrip='',tbDay='';
const tbAdult=()=>!!state.travel&&['adult','admin'].includes(state.member.role);
const tbStops=r=>(r.tripItems||[]).filter(s=>s.kind==='stop').sort((a,b)=>(a.date+(a.time||'99')).localeCompare(b.date+(b.time||'99')));
const tbLen=s=>Number(s.duration)||30;
const tbPerson=(a,b)=>!a.person||!b.person||jtNorm(a.person)===jtNorm(b.person);
const tbWindow=(s,date)=>jtDays(date,s.date)*1440+tmin(s.time);
function tbOverlaps(s,all){
 if(s.done||!s.time)return [];
 const time=tmin(s.time);
 return all.filter(x=>{
  if(x===s||x.done||!x.time||!tbPerson(s,x))return false;
  const at=tbWindow(x,s.date);
  return at<time+tbLen(s)&&time<at+tbLen(x)
 })
}
function tbSchedule(r,day,records=state.records){
 const stops=tbStops(r),events=records.filter(x=>x.module==='schedule'&&x.due&&x.time&&!done(x)).map(x=>({id:x.id,date:x.due,person:x.assignee,time:x.time,duration:x.duration,title:x.title,event:true}));
 const all=[...stops,...events].filter(x=>x.time&&!x.done);
 const start=r.start||r.due||stops[0]?.date||r.end||today();
 const first=[start,stops[0]?.date||start].sort()[0];
 const last=[first,r.end||first,stops.at(-1)?.date||first].sort().at(-1);
 const focus=day&&day>=first&&day<=last?day:[first,today(),last].sort()[1];
 const conflict=new Map();
 for(const s of stops){
  const peers=tbOverlaps(s,all);
  if(peers.length)conflict.set(s.id,peers)
 }
 const rows=stops.filter(x=>x.date===focus);
 return {all,first,last,focus,rows,stops,conflict,days:jtDays(first,last)+1,index:jtDays(first,focus)}
}
// Look for a later slot without moving any other appointment, including
// neighbouring days' overnight commitments. Meal windows match Fit stops.
function tbSlot(s,all,gap=15,after=480,until=1320){
 const meal=/\bbreakfast\b/i.test(s.title)?[360,660]:/\b(lunch|brunch)\b/i.test(s.title)?[690,900]:/\b(dinner|supper)\b/i.test(s.title)?[1020,1320]:[0,1440];
 let cursor=Math.max(after,meal[0],tmin(s.time));
 const blocks=all.filter(x=>!x.done&&x.time&&x.id!==s.id&&tbPerson(x,s)).map(x=>{
  const start=tbWindow(x,s.date);return {start,end:start+tbLen(x)}
 }).sort((a,b)=>a.start-b.start);
 for(const block of blocks){
  if(cursor+tbLen(s)+gap<=block.start)break;
  cursor=Math.max(cursor,block.end+gap)
 }
 return cursor+tbLen(s)<=Math.min(until,meal[1])?clock(cursor):''
}
function tbPacking(r){
 const groups=new Map();
 for(const item of r.tripItems||[]){
  if(item.kind!=='pack')continue;
  const key=jtNorm(item.person);
  if(!groups.has(key))groups.set(key,{name:item.person||'',rows:[],done:0});
  const row=groups.get(key);row.rows.push(item);if(item.done)row.done++
 }
 return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name))
}
function tbDocuments(r,items){
 const groups=new Map();
 for(const item of items.filter(i=>i.kind==='check'&&i.trip===r.id)){
  const key=jtNorm(item.person);
  if(!groups.has(key))groups.set(key,{name:item.person,rows:[],checked:0});
  const row=groups.get(key),review=jtReview(item,r,today());
  row.rows.push({item,review});if(review.label==='Checked')row.checked++
 }
 return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name))
}
function tbRoad(v){
 const run=usage=>{
  const summary={usage},stops=jtDrive({...v,usage},summary);
  const price=v.mode!=='EV'||v.price===''||v.price==null?null:Number(v.price);
  if(price!==null&&(!Number.isFinite(price)||price<0||price>100))throw Error('Check the price per kWh.');
  // Round cumulatively so the individual estimates always sum to the displayed total.
  let added=0,cost=0;
  if(price!==null)summary.energyByStop.forEach((energy,i)=>{
   if(!energy)return;
   added+=energy;
   const total=Math.round(added*price*100);
   stops[i].estimateCents=total-cost;cost=total
  });
  return {...summary,stops,cost:price===null?null:cost}
 };
 const base=run(+v.usage);
 let alternate=null,error='';
 if(v.mode==='EV'&&Number(v.margin)>0){
  try{alternate=run(Number(v.usage)*(1+Number(v.margin)/100))}catch(e){error=e.message}
 }
 return {base,alternate,error}
}
function tbDriveSelection(rows,existing,include,makeId=()=>crypto.randomUUID()){
 const costs={...existing};
 const stops=rows.map(({estimateCents,...stop})=>{
  if(include&&estimateCents>0&&stop.category==='Charging'){
   stop.id=makeId();costs[stop.id]=finDec(estimateCents)
  }
  return stop
 });
 return {stops,costs}
}
// Deliberately whitelist the fields a traveller can copy. Text and calendar
// share this projection. Private travel rows, notes and names are never read.
function tbShared(r,day,places=false){
 return tbStops(r).filter(x=>!x.done&&(!day||x.date===day)).map(x=>({
  id:x.id,title:x.title,date:x.date,time:x.time||'',duration:x.duration||0,place:places?x.place||'':''
 }))
}
function tbMessage(rows){
 const out=[];let date='';
 for(const x of rows){
  if(date!==x.date){date=x.date;if(out.length)out.push('');out.push(dateLabel(date))}
  out.push([x.time?twelve(x.time):'Flexible',x.title,x.duration?x.duration+' min':'',x.place].filter(Boolean).join(' · '))
 }
 return out.join('\n')
}
function tbCalendar(rows){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Family HQ//Trip schedule 5.0//EN','CALSCALE:GREGORIAN'];
 for(const x of rows){
  lines.push('BEGIN:VEVENT','UID:trip-'+calSafe(x.id)+'@familyhq','CLASS:PRIVATE','DTSTAMP:'+calStamp(Date.now()),'SUMMARY:'+calSafe(x.title));
  if(x.place)lines.push('LOCATION:'+calSafe(x.place));
  if(x.time){
   lines.push('DTSTART:'+calDate(x.date)+'T'+x.time.replace(':','')+'00');
   if(x.duration)lines.push('DURATION:PT'+x.duration+'M')
  }else lines.push('DTSTART;VALUE=DATE:'+calDate(x.date),'DTEND;VALUE=DATE:'+calDate(dayPlus(x.date,1)));
  lines.push('END:VEVENT')
 }
 return lines.concat('END:VCALENDAR','').map(calFold).join('\r\n')
}
