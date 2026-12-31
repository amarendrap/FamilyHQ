const fpAreas={
 education:{label:'Homework',noun:'assignment',subtitle:'Break schoolwork into manageable study sessions.',prompt:'Who’s studying what?',add:'Add assignment'},
 schedule:{label:'Activities',noun:'activity',subtitle:'Organize activities, rides and equipment.',prompt:'What’s happening next?',add:'Add activity'},
 celebrations:{label:'Celebrations',noun:'celebration',subtitle:'Track invitations, party costs and preparations.',prompt:'Who are we celebrating?',add:'Plan celebration'},
 trips:{label:'Trips',noun:'trip',subtitle:'Plan each day, pack by person and check travel costs.',prompt:'Where to next?',add:'Plan a trip'}
};
const fpKits={
 education:{
  'Project':[['Read the instructions and choose a topic',6],['Collect examples and sources',4],['Make a first draft',2],['Review the work and submit',1]],
  'Test preparation':[['Identify the topics to review',5],['Practise without notes',3],['Check mistakes and try again',1]],
  'Reading':[['Read and mark key passages',3],['Write the main idea and evidence',2],['Review your answers',1]],
  'Homework':[['Read the question and try it',1],['Check your work and hand it in',0]]
 },
 schedule:{
  'Sports practice':[['Check gear and fill a water bottle',0],['Confirm the ride home',0]],
  'Class or club':[['Prepare supplies',1],['Confirm pickup',0]],
  'At home':[['Gather games and supplies',0],['Set up and make space',0],['Put everything away',0]],
  'Family outing':[['Check opening times and book if needed',2],['Pack snacks, water and layers',0]]
 },
 celebrations:{
  'Birthday':[['Choose a venue and set a budget',21],['Prepare invitations',14],['Check replies and confirm numbers',7],['Plan food and cake',5],['Pick up decorations',2],['Set up for guests',0]],
  'Family gathering':[['Choose a place and time',14],['Invite family',10],['Confirm the headcount',5],['Arrange food and seating',2]],
  'Anniversary':[['Make a reservation',14],['Arrange a card or gift',5],['Confirm the plans',1]]
 },
 trips:{
  'Before departure':[['Review travel documents and entry requirements',45],['Confirm bookings and coverage',14],['Arrange mail, plants and home care',7],['Save offline maps and tickets',2],['Finish packing and check the house',1]],
  'EV road trip':[['Check charging stops and backups',5],['Check tyres and charging equipment',2],['Charge the vehicle and save the route',1]],
  'Flight prep':[['Review baggage and travel documents',21],['Arrange airport transport',5],['Check in when available',1]]
 }
};
const fpIdeas=[
 ['Bird photography walk','Family outing',60,'Pick a walking route. Pack a camera, a spare battery and water.'],
 ['Cricket practice','Sports practice',75,'Pack a bat, ball, protective gear and water.'],
 ['Library visit','Family outing',45,'Take library cards and books to return.'],
 ['Indoor scavenger hunt','At home',30,'Find something round, something soft and something that makes a sound. Take turns writing clues.'],
 ['Family game night','At home',60,'Let everyone pick a game. Decide who sets up and who puts it away.'],
 ['Art class','Class or club',45,'Check the materials list and prepare a pencil case.']
];
let fpTab='education',fpId='',fpFilter='Open',fpQuery='',fpWho='',fpDraft=null,fpBag='',fpUnpacked=false,fpGuestFilter='All';
const fpRec=id=>state.records.find(x=>x.id===id&&fpAreas[x.module]);
const fpB=(text,action,id='',key='',cls='')=>button(text,'fp-'+action,`data-id="${esc(id)}" data-key="${esc(key)}"`,cls);
const fpHint=s=>`<p class="fp-hint">${esc(s)}</p>`;
const fpHead=(s,tools='')=>`<div class="fp-head"><h2>${esc(s)}</h2><div class="inline">${tools}</div></div>`;
const fpDue=r=>r.module==='trips'?r.start||r.due:r.due;
const fpPerson=s=>String(s||'').trim().toLowerCase();
const fpNameList=r=>[r.assignee,r.driver,...(r.planSteps||[]).map(x=>x.assignee),...(r.tripItems||[]).map(x=>x.person)].filter(Boolean);
const fpSearchText=r=>[r.title,r.description,r.category,r.location,...fpNameList(r),...(r.planSteps||[]).map(x=>x.title),...(r.tripItems||[]).map(x=>[x.title,x.place,x.notes].join(' '))].join(' ').toLowerCase();
function fpVisit(tab,id=''){
 fpTab=tab;fpId=id;fpQuery='';fpFilter='Open';fpWho='';fpGuestFilter='All';
 modal.innerHTML='';navigate('family')
}
function fpForm(title,cmd,r,body,label,key='',extra=''){
 modalOpen(title,`<form id="family-form" class="form-grid planform" data-command="${cmd}" data-id="${esc(r.id)}" data-mod="${esc(r.module)}" data-version="${esc(r.updatedAt)}" data-key="${esc(key)}">${body}<div class="inline span2 pend">${extra}${submitBtn(label)}</div></form>`)
}
function fpNew(i){
 const m=fpTab;
 if(m==='trips')return tourForm();
 const idea=m==='schedule'&&i!==''?fpIdeas[Number(i)]:null;
 const edu=m==='education',activity=m==='schedule',party=m==='celebrations',area=fpAreas[m];
 const start=dateOffset(edu?7:party?21:1);
 fpForm(area.add,'new',{module:m},pfield('title',edu?'Assignment':party?'Occasion':'Activity',idea?.[0]||'','text','required maxlength="150"',true)+
 (edu?pfield('category','Subject','','text','maxlength="80" placeholder="Math, English…"'):pfield('location','Location','','text','maxlength="160"'))+
 personField('',edu?'Student':party?'Organizer':'Participant')+
 pfield('due',edu?'Due date':party?'Event date':'First day',start,'date','required')+
 pfield('time',edu?'Due time (optional)':'Start time',edu?'':activity?'17:00':'15:00','time',edu?'':'required')+
 (!edu?pfield('duration','Length in minutes',idea?.[2]||(party?120:60),'number','min="1" max="1440" required')+pselect('repeat','Repeat',activity?['None','Daily','Weekly','Monthly']:['None','Yearly'],'None'):'')+
 (activity?fpRideFields({}):'')+(party&&cashAccess()?pfield('budget','Budget ('+finCur()+')','','number','min="0" step=".01"')+pfield('rsvpBy','RSVP by (optional)','','date'):'')+
 pselect('kit',edu?'Study plan':'Preparation checklist',[...Object.keys(fpKits[m]),'None'],idea?.[1]||Object.keys(fpKits[m])[0])+
 pselect('remind','Days of notice',['0','1','2','3','7','14'],'1')+
 (edu?pfield('studyTime','Preferred study time','16:30','time','required')+pselect('studyLength','Minutes per session',['15','25','40','60'],'25'):'')+
 parea('description',edu?'Instructions or question':'Notes',idea?.[3]||'',2,'maxlength="1600"')+
 '<div class="span2">'+fpHint('The plan and its steps will be shared with your household. Guest lists and budgets are for adults only.')+'</div>',
 'Review plan')
}
function fpRideFields(r){
 return pfield('driver','Pickup person',r.driver,'text','maxlength="80" list="plan-people"')+pfield('pickup','Pickup time',r.pickup,'time')
}
function fpConflict(item,others,except=''){
 if(!item.assignee||!item.time||!item.due)return [];
 const a=tmin(item.time),b=a+Number(item.duration||1);
 return others.filter(x=>x.id!==except&&x.time&&x.due===item.due&&fpPerson(item.assignee)===fpPerson(x.assignee)&&a<tmin(x.time)+Number(x.duration||1)&&b>tmin(x.time))
}
function fpCurrentMinutes(){
 const time=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:state.settings.timezone||'America/Toronto'}).format(new Date());
 return tmin(time)
}
function fpGenerate(r,kit,preferred='16:30',length=25,nowMin=fpCurrentMinutes()){
 const items=fpKits[r.module][kit]||[],steps=[],edu=r.module==='education';
 const target=fpDue(r),first=today();
 for(const [title,lead] of items){
  let due=target?dayPlus(target,-lead):'';
  if(due&&due<first)due=target<first?target:first;
  const x={title,due,assignee:r.assignee||'',time:'',duration:0,done:false};
  if(edu&&due){
   const busy=agendaFor(due,true).concat(steps),minutes=Number(length);
   const start=Math.max(tmin(preferred),due===first?Math.ceil(nowMin/15)*15:0);
   const end=Math.min(1440,Math.max(21*60,tmin(preferred)+minutes));
   for(let n=start;due>=first&&n+minutes<=end;n+=15){
    if(due===target&&r.time&&n+minutes>tmin(r.time))break;
    if(steps.some(y=>y.due===due&&y.time&&tmin(y.time)+y.duration>n))continue;
    if(!fpConflict({...x,time:clock(n),duration:minutes},busy).length){x.time=clock(n);x.duration=minutes;break}
   }
  }
  steps.push(x)
 }
 return steps
}
function fpReview(m,v){
 if(v.rsvpBy&&v.rsvpBy>v.due)throw Error('Choose an RSVP date on or before the event.');
 if(v.pickup&&v.pickup<v.time)throw Error('Pickup must be on or after the activity starts.');
 const base={module:m,title:v.title.trim(),category:v.category||'',description:v.description,location:v.location||'',due:v.due,time:v.time,assignee:v.assignee.trim(),duration:v.duration||'',remind:v.remind,repeat:v.repeat||'None',status:'Planned'};
 if(!base.title)throw Error('Enter a title.');
 const family={planSteps:fpGenerate(base,v.kit,v.studyTime,v.studyLength)};
 if(m==='celebrations'&&cashAccess())Object.assign(family,{budget:v.budget,rsvpBy:v.rsvpBy});
 if(m==='schedule')Object.assign(family,{driver:v.driver,pickup:v.pickup});
 fpDraft={...base,family};
 const clashes=fpConflict(base,agendaFor(base.due,true));
 const ride=family.pickup?fpConflict({due:base.due,time:v.pickup,assignee:v.driver,duration:15},agendaFor(base.due,true)):[];
 fpForm('Review '+fpAreas[m].noun,'create',base,`<div class="span2 fp-review"><h2>${esc(base.title)}</h2>
 ${fpHint([dateLabel(base.due),base.time&&twelve(base.time),base.assignee,base.location,base.repeat!=='None'&&base.repeat].filter(Boolean).join(' · '))}
 ${family.pickup?fpHint('Pickup at '+twelve(family.pickup)+(family.driver?' with '+family.driver:'')):''}
 ${family.rsvpBy?fpHint('Replies due '+dateLabel(family.rsvpBy)):''}${family.budget?fpHint('Budget '+money(family.budget)):''}
 ${clashes.length||ride.length?`<div class="notice">Schedule overlap on the first day with ${esc([...clashes,...ride].map(x=>x.title).join(', '))}. Check times before saving.</div>`:''}
 ${family.planSteps.length?`<h3>${m==='education'?'Study sessions':'Preparation'}</h3>${fpHint(m==='education'?'Suggested times avoid other scheduled items for this student. Untimed steps need a time. Adjust any step after saving.':'Uncheck any steps you don’t need. You can change dates and assignments after saving.')}
 ${family.planSteps.map((x,i)=>`<label class="pick"><input type="checkbox" name="include" value="${i}" checked><span>${esc(x.title)}<small>${esc(dateLabel(x.due)+(x.time?' · '+twelve(x.time)+' · '+x.duration+' min':''))}</small></span></label>`).join('')}`:''}
 </div>`,'Save plan','',fpB('Change details','back-new'))
 fpDraft.form=v
}
function fpStepForm(r,key){
 const x=r.planSteps?.find(x=>x.id===key)||{assignee:r.assignee||'',due:fpDue(r)||today()};
 fpForm(key?'Edit step':'Add step','step',r,pfield('title','Step',x.title,'text','maxlength="160" required',true)+
 pfield('due','Date',x.due,'date')+personField(x.assignee)+pfield('time','Time',x.time,'time')+pfield('duration','Minutes',x.duration||'','number','min="1" max="1440"')+
 '<div class="span2">'+fpHint('Dated steps appear in Family week and Reminders. Undated steps stay on this checklist.')+'</div>','Save step',key,key?fpB('Remove step','remove',r.id,'planSteps','danger'):'')
}
function fpGuestForm(r,key){
 const g=r.guests?.find(x=>x.id===key)||{};
 fpForm(key?'Update invitation':'Add invitation','guest',r,pfield('name','Guest or group',g.name,'text','maxlength="80" required',true)+pfield('count','People',g.count||1,'number','min="1" max="100" required')+pselect('response','RSVP',['Awaiting reply','Going','Maybe','Declined'],g.response||'Awaiting reply')+
 '<div class="span2">'+fpHint('Adults can see the list. Use a first name or group name. No invitation will be sent.')+'</div>','Save guest',key,key?fpB('Remove guest','remove',r.id,'guests','danger'):'')
}
function fpCostForm(r,key){
 const x=r.estimates?.find(x=>x.id===key)||{};
 fpForm(key?'Edit estimate':'Add estimate','cost',r,pfield('title','Item',x.title,'text','maxlength="100" placeholder="Food, admission, hotel…" required')+pfield('amount','Estimate ('+finCur()+')',x.amount,'number','min="0.01" max="9999999.99" step=".01" required')+'<div class="span2">'+fpHint(r.module==='trips'?'Include additional costs only. Stop estimates are included automatically. This does not record a payment.':'Estimates help you plan. Record actual payments separately in Home expenses.')+'</div>','Save estimate',key,key?fpB('Remove estimate','remove',r.id,'estimates','danger'):'')
}
async function fpPatch(r,patch,version=r.updatedAt){
 await api('records/'+r.id+'/family','POST',patch,version);
 modal.innerHTML='';await refresh();toast('Plan updated.')
}
function fpRows(r,field,id,obj){
 const rows=r[field]||[];
 if(id&&!rows.some(x=>x.id===id))throw Error('This item has changed. Reopen it.');
 return id?rows.map(x=>x.id===id?{...x,...obj}:x):rows.concat(obj)
}
async function fpSubmit(form,fd,v){
 const {command:cmd,id,key,mod,version}=form.dataset;
 if(cmd==='new')return fpReview(mod,v);
 if(cmd==='create'){
  const {form:old,...record}=fpDraft;
  const family={...record.family,planSteps:fd.getAll('include').map(i=>record.family.planSteps[i])};
  const res=await api('records','POST',{...record,family});
  modal.innerHTML='';fpDraft=null;await refresh(false);fpVisit(mod,res.id);toast('Plan saved.');return
 }
 const r=fpRec(id);
 if(!r)throw Error('This plan is no longer available.');
 const update=p=>fpPatch(r,p,version);
 if(cmd==='step')return update({planSteps:fpRows(r,'planSteps',key,v)});
 if(cmd==='ride')return update({driver:v.driver,pickup:v.pickup});
 if(cmd==='guest'){fpGuestFilter='All';return update({guests:fpRows(r,'guests',key,v)})}
 if(cmd==='cost')return update({estimates:fpRows(r,'estimates',key,v)});
 if(cmd==='budget')return update({budget:v.budget});
 if(cmd==='deadline')return update({rsvpBy:v.rsvpBy});
 if(cmd==='template'){
  const isNew=x=>!(r.planSteps||[]).some(y=>fpPerson(x.title)===fpPerson(y.title));
  const additions=fpGenerate(r,v.kit).filter(isNew);
  if(!additions.length)throw Error('All these steps are already on your list.');
  return update({planSteps:(r.planSteps||[]).concat(additions)})
 }
}
async function fpAction(action,el,r){
 const {key,id}=el.dataset;
 switch(action){
 case 'tab':return fpVisit(key);
 case 'open':if(r)return fpVisit(r.module,r.id);break;
 case 'new':return fpNew(key);
 case 'back-new':{
  const v=fpDraft.form;fpNew('');
  const f=document.getElementById('family-form');
  for(const [name,value] of Object.entries(v))if(f.elements.namedItem(name))f.elements.namedItem(name).value=value;
  break
 }
 case 'reset':fpFilter='Open';fpQuery='';fpWho='';draw();break;
 case 'step':return fpStepForm(r,key);
 case 'guest':return fpGuestForm(r,key);
 case 'cost':return fpCostForm(r,key);
 case 'budget':return fpForm('Set budget','budget',r,pfield('budget','Budget ('+finCur()+')',r.budget,'number','min="0" step=".01"',true),'Save budget');
 case 'deadline':return fpForm('RSVP deadline','deadline',r,pfield('rsvpBy','Reply by',r.rsvpBy,'date',`max="${esc(r.due)}"`,true),'Save deadline');
 case 'ride':return fpForm('Pickup details','ride',r,fpRideFields(r)+'<div class="span2">'+fpHint('Leave the time blank to remove the pickup reminder.')+'</div>','Save pickup');
 case 'template':return fpForm('Add preparation steps','template',r,pselect('kit','Checklist',Object.keys(fpKits[r.module]),'',true)+'<div class="span2">'+fpHint('Add missing steps based on your plan date. You can edit each step after adding it.')+'</div>','Add checklist');
 case 'tick':case 'remove':{
  if(saving||!r)return;
  const del=action==='remove';
  if(del&&!confirm('Remove this item from your plan?'))return;
  saving=true;
  try{
   if(del)await fpPatch(r,{[key]:r[key].filter(x=>x.id!==el.form.dataset.key)},el.form.dataset.version);
   else await fpPatch(r,{planSteps:r.planSteps.map(x=>x.id===key?{...x,done:!x.done}:x)})
  }finally{saving=false}
  break
 }
 case 'teacher':return composeForm('School email',{title:r.title});
 case 'invite':{
  const g=r.guests?.find(x=>x.id===key);
  composeForm('Invitation',{...r,description:'',recipient:g?.name||''});break
 }
 case 'follow':{
  const g=r.guests?.find(x=>x.id===key);
  textPreview('RSVP · '+r.title,`Hi ${g.name},\n\nWe’d love to see you at ${r.title}${r.due?' on '+dateLabel(r.due):''}. Could you let us know ${r.rsvpBy&&r.rsvpBy>=today()?'by '+dateLabel(r.rsvpBy)+' ':''}whether you can join us and how many people to expect?\n\nThank you!\n${memberName()}`);break
 }
 case 'calendar':{
  const rows=[r,...fpEvents([r]).filter(x=>!x.privateEvent)];
  if(!rows.some(x=>!done(x)&&x.due))return toast('No upcoming dates to export.');
  return calendarFile(rows)
 }
 case 'trip':openTrip=id;travelTab=key||(state.travel?'Trip brief':'Itinerary');fpBag='';fpUnpacked=false;return navigate('tour');
 case 'guests':fpGuestFilter=key;draw();break
 }
}
document.addEventListener('input',e=>{
 if(e.target.id!=='fp-search')return;
 fpQuery=e.target.value;
 const active=fpFiltered().filter(x=>!done(x));
 document.getElementById('fp-banner').innerHTML=fpBanner(active);
 document.getElementById('fp-upcoming').innerHTML=fpUpcoming(active);
 document.getElementById('fp-results').innerHTML=fpResults()
});
document.addEventListener('change',e=>{
 const el=e.target;
 switch(el.id){
  case 'fp-who':fpWho=el.value;break;
  case 'fp-filter':fpFilter=el.value;break;
  case 'fp-bag':fpBag=el.value;break;
  case 'fp-unpacked':fpUnpacked=el.checked;break;
  default:return
 }
 draw()
});
function fpTask(r){
 return `<div class="task">${icon(r.module)}<div class="info"><button data-action="fp-open" data-id="${r.parent}">${esc(r.title)}</button><div class="meta">${esc([fpAreas[r.module].label,formatDate(r.due),r.time&&twelve(r.time),r.assignee].filter(Boolean).join(' · '))}</div></div>${badge(r)}</div>`
}
