
async function plannerAction(action,el,r){
 const key=el.dataset.key||'',t=tripRecord(),parts=t?.tripItems||[];
 switch(action.slice(5)){
 case 'print':window.print();break;
 case 'week':weekDay=key==='0'?today():dayPlus(weekDay,+key);draw();break;
 case 'day':weekDay=key;draw();break;
 case 'event':editForm('schedule',null,{due:key,time:'09:00',duration:30});break;
 case 'routine':routineForm();break;
 case 'menu':menuForm();break;
 case 'menu-back':menuForm(true);break;
 case 'inbox':modal.innerHTML='';navigate('drafts');break;
 case 'reload':await loadInbox();toast('Inbox refreshed.');break;
 case 'draft':viewDraft(key);break;
 case 'discard':
  if(confirm('Discard this private draft?')){await api('planner/drafts/'+key,'DELETE');modal.innerHTML='';await loadInbox();toast('Draft discarded.')}break;
 case 'clone-text':await saveText(document.getElementById('plan-subject')?.value||privateDrafts.find(x=>x.id===key).title,document.getElementById('plan-copy').value);break;
 case 'prompt':draftPrompt(key||'meals');break;
 case 'voice':voicePanel();break;
 case 'listen':listen();break;
 case 'alexa':{
  const f=document.getElementById('plan-routine');
  if(f){const data=Object.fromEntries(new FormData(f));alexaCard(data.routineType,data.steps,data.time)}
  else if(r)alexaCard(r.title,r.title,r.time);else alexaCard(key);
  break
 }
 case 'compose':composeForm('Polite reply');break;
 case 'teacher':composeForm('School email',r);break;
 case 'invite':composeForm('Invitation',r);break;
 case 'copy':{
  const box=document.getElementById('plan-copy');
  try{await navigator.clipboard.writeText(box.value);toast('Copied.')}catch{box.select();toast('Text selected. Choose Copy on your device.')}break
 }
 case 'mail':{
  const title=document.getElementById('plan-subject')?.value||privateDrafts.find(x=>x.id===activeDraft)?.title||'';
  const body=document.getElementById('plan-copy').value;
  location.href='mailto:?subject='+encodeURIComponent(title.replace(/[\r\n]+/g,' '))+'&body='+encodeURIComponent(body);break
 }
 case 'study':studyForm(r);break;
 case 'quiz-next':studyData.index=Math.min(2,studyData.index+1);practice();break;
 case 'quiz-reset':studyData.index=0;practice();break;
 case 'schedule-study':{
  const v=studyData.v;
  reviewPlan([{module:'education',category:v.topic,title:v.title||v.topic+' practice',due:v.due,time:v.time,assignee:v.assignee,duration:v.minutes,description:lessons[v.topic][2],remind:0}],'Study session','week','return-practice');break
 }
 case 'return-practice':practice();break;
 case 'tour':tourForm();break;
 case 'trip':fpBag='';fpUnpacked=false;openTrip=key;travelTab=state.travel?'Trip brief':'Itinerary';navigate('tour');break;
 case 'travel-tab':travelTab=key;draw();break;
 case 'part':partForm(key);break;
 case 'pack-template':modalOpen('Add a checklist',pform('packing',pselect('pack','Checklist',Object.keys(packs),'Every trip',true)+personField(fpBag,'Assign to')+'<p class="small span2">Items already listed for this person are skipped.</p>','Add to packing list'));break;
 case 'tick-part':
 case 'remove-part':{
  if(!t||saving)return;
  const del=action==='plan-remove-part';
  if(del&&!confirm('Remove this trip item?'))return;
  const next=del?parts.filter(x=>x.id!==key):parts.map(x=>x.id===key?{...x,done:!x.done}:x);
  saving=true;el.disabled=true;try{await saveTripParts(next,t.costs)}finally{el.disabled=false;saving=false}break
 }
 case 'stops-ics':{
  const stops=parts.filter(x=>x.kind==='stop'&&!x.done).map(x=>({id:x.id,module:'trips',due:x.date,time:x.time,title:x.title,description:x.place,duration:x.duration}));
  if(!stops.length)toast('No upcoming stops to export.');else calendarFile(stops);break
 }
 }
}
async function submitPlanner(type,form,fd,v){
 switch(type){
 case 'command':{
  const [cmd,title]=interpret(v.words);
  if(!cmd)throw Error('Try a command shown above.');
  if(title)editForm(cmd,null,{title,due:today()});
  else if(cmd==='menu')menuForm();
  else if(cmd==='study')studyForm();
  else{modal.innerHTML='';navigate(cmd)}
  break
 }
 case 'alexa':await saveText('Alexa · '+v.title,`Voice trigger\nAlexa, ${v.phrase}\n${v.time?'\nOr schedule for '+twelve(v.time)+'\n':''}\nAnnouncement\n${v.words}`);break;
 case 'meals':v.useStock=fd.has('useStock');menuData=buildMenu(v);showMenu();break;
 case 'menu-save':await commitPlan(menuItems(menuData,fd.has('shop')),'meals','',menuData.version);break;
 case 'routine':reviewPlan(routineRows(v),'Review routine','week','routine');break;
 case 'review':{
  const items=fd.getAll('selected').map(i=>planBlock.items[+i]);
  await commitPlan(items,planBlock.target,planBlock.draft);break
 }
 case 'compose':
  if(v.kind==='Invitation'&&v.rsvp>v.date)throw Error('RSVP date must be on or before the event.');
  textPreview(v.subject,renderLetter(v));break;
 case 'letter':await saveText(v.subject,v.body);break;
 case 'study':studyData={index:0,v};practice();break;
 case 'answer':{
  const [q,result,hint]=quiz(studyData.v.topic,studyData.index),ok=Number(v.answer)===result;
  const output=document.getElementById('quiz-result');output.className=ok?'notice':'error';output.textContent=ok?'Correct! Explain your reasoning before moving on.':'Try again. '+hint;break
 }
 case 'tour':{
  if(v.end<v.start)throw Error('Return date must be on or after departure.');
  const length=1+Math.round((Date.parse(v.end)-Date.parse(v.start))/86400000);
  const labels=v.stops.split('\n').map(s=>s.trim()).filter(Boolean);
  if(labels.length>30)throw Error('Start with 30 stops or fewer.');
  const tripItems=labels.map((title,i)=>({kind:'stop',title,date:dayPlus(v.start,Math.floor(i*length/labels.length)),time:''})).concat((packs[v.pack]||[]).map(title=>({kind:'pack',title})));
  await commitPlan([{module:'trips',title:v.title,location:v.location,start:v.start,end:v.end,due:v.start,budget:v.budget,tripItems}],'trips');break
 }
 case 'part':{
  const t=tripRecord(),id=v.key||crypto.randomUUID(),list=t.tripItems||[],prev=list.find(x=>x.id===id);
  const x={id,kind:v.kind,title:v.title,person:v.assignee,done:!!prev?.done,date:v.date,time:v.time,place:v.place,notes:v.notes,duration:v.duration,category:v.category,quantity:v.quantity};
  await saveTripParts(prev?list.map(a=>a.id===id?x:a):list.concat(x),{...t.costs,[id]:v.cost},v.version);break
 }
 case 'packing':{
  const t=tripRecord(),list=t.tripItems||[];
  const additions=packs[v.pack].filter(title=>!list.some(x=>x.kind==='pack'&&x.title.toLowerCase()===title.toLowerCase()&&x.person===v.assignee.trim())).map(title=>({kind:'pack',title,person:v.assignee}));
  if(!additions.length)throw Error('Those items are already on the packing list.');
  fpBag=v.assignee.trim();await saveTripParts(list.concat(additions),t.costs);toast(additions.length+' packing items added.');break
 }
 }
}
document.addEventListener('change',e=>{
 const el=e.target,m=menuData;
 if(el.id==='week-person'){whoWeek=el.value;draw()}
 if(el.name==='kind'&&el.closest('#plan-compose')){
  const form=el.form,d=Object.fromEntries(new FormData(form));composeForm(el.value,{title:d.subject,description:d.details,due:d.date,time:d.time,location:d.place});
  const f=document.getElementById('plan-compose');for(const k of ['to','from','tone','format'])f.elements.namedItem(k).value=d[k]
 }
 if(el.id==='which-prompt')draftPrompt(el.value);
 if(el.name==='routineType')routineForm(el.value);
 if(!m||!el.closest('#plan-menu-save'))return;
 const ds=el.dataset;
 if(el.name==='shop')m.shop=el.checked;
 if(ds.recipe!==undefined){m.slots[+ds.recipe].pick=+el.value;m.custom={};showMenu()}
 if(ds.pickday!==undefined){m.slots[+ds.pickday].off=!el.checked;m.custom={};showMenu()}
 if(ds.buy){
  m.staples.delete(foodKey(ds.food));
  if(el.checked)m.skip.delete(ds.buy);else m.skip.add(ds.buy);
  const node=document.getElementById('menu-total');if(node)node.innerHTML=menuEstimate(m)
 }
});
document.addEventListener('input',e=>{
 const key=e.target.dataset.price;
 if(!key||!menuData)return;
 menuData.custom[key]=e.target.value;document.getElementById('menu-total').innerHTML=menuEstimate(menuData)
});

