// A plan and its checklist are a single versioned household record.
const familyModules=['education','schedule','celebrations','trips'];
const planDate=x=>!!x&&typeof x==='string'&&validDay(x);
function planRows(input,limit,parse){
 ensure(Array.isArray(input)&&input.length<=limit,'Use at most '+limit+' entries.',400);
 const ids=new Set();
 return input.map(x=>{
  ensure(x&&typeof x==='object','Check each line.',400);
  const id=x.id||uuid();
  ensure(typeof id==='string'&&/^[0-9a-f-]{36}$/.test(id)&&!ids.has(id),'Check the item identifier.',400);
  ids.add(id);return {...parse(x),id}
 })
}
function familyPatch(c,mod,d,v){
 ensure(familyModules.includes(mod)&&v&&typeof v==='object'&&!Array.isArray(v),'Choose a family plan.',400);
 if('planSteps' in v)d.planSteps=planRows(v.planSteps,60,x=>{
  const title=shortText(x.title,160),due=x.due||'',time=x.time||'',duration=Number(x.duration||0);
  ensure(title&&(!due||planDate(due))&&(!time||due&&typeof time==='string'&&planTime(time)),'Check the step, date and time.',400);
  ensure(Number.isInteger(duration)&&duration>=0&&duration<=1440,'Check the length in minutes.',400);
  return {title,due,time,duration,assignee:shortText(x.assignee,80),done:x.done===true}
 });
 if('driver' in v||'pickup' in v){
  ensure(mod==='schedule','Only activities have a pickup.',400);
  const pickup=v.pickup||'';
  ensure(typeof pickup==='string'&&planTime(pickup),'Check the pickup time.',400);
  d.driver=shortText(v.driver,80);d.pickup=pickup
 }
 if(['estimates','budget','guests','rsvpBy'].some(key=>key in v)){
  ensure(trusted(c),'Only adults can manage guest lists or budgets.');
  ensure(['celebrations','trips'].includes(mod),'Choose a celebration or trip.',400);
  if('budget' in v)d.budget=v.budget===''?'':(cents(v.budget)/100).toFixed(2);
  if('estimates' in v)d.estimates=planRows(v.estimates,50,x=>{
   const title=shortText(x.title,100),amount=cents(x.amount);
   ensure(title&&amount>0&&amount<=999999999,'Enter an item and a positive estimate.',400);
   return {title,amount:(amount/100).toFixed(2)}
  });
  if('guests' in v||'rsvpBy' in v){
   ensure(mod==='celebrations','Guest lists are for celebrations.',400);
   if('rsvpBy' in v)d.rsvpBy=v.rsvpBy||'';
   if('guests' in v){
    const names=new Set();
    d.guests=planRows(v.guests,120,x=>{
     const name=shortText(x.name,80),key=name.toLowerCase().replace(/\s+/g,' '),count=Number(x.count),response=x.response;
     ensure(name&&!names.has(key),'Give each invitation a unique name.',400);names.add(key);
     ensure(Number.isInteger(count)&&count>0&&count<=100&&['Awaiting reply','Going','Maybe','Declined'].includes(response),'Check party size and RSVP status.',400);
     return {name,count,response}
    })
   }
  }
 }
}
function familyRollover(mod,d,previous){
 const delta=Date.parse(d.due)-Date.parse(previous);
 const move=s=>s?new Date(Date.parse(s)+delta).toISOString().slice(0,10):'';
 if(d.planSteps)d.planSteps=d.planSteps.map(x=>({...x,done:false,due:move(x.due)}));
 if(mod==='celebrations'){
  if(d.guests)d.guests=d.guests.map(x=>({...x,response:'Awaiting reply'}));
  if(d.rsvpBy)d.rsvpBy=move(d.rsvpBy)
 }
}
function familyDates(mod,d){
 if(d.rsvpBy)ensure(planDate(d.rsvpBy)&&d.due&&d.rsvpBy<=d.due,'Set the RSVP deadline on or before the celebration.',400);
 if(mod==='schedule'&&d.pickup)ensure(d.due&&(!d.time||d.pickup>=d.time),'Set a date and choose pickup on or after the start time.',400)
}
