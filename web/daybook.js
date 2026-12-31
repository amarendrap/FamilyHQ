// My day combines the member's encrypted week with their authorized family agenda.
let pdWeek=null,pdSelected='',pdError='',pdReads=0;
const pdAllowed=()=>['admin','adult','member'].includes(state.member.role);
const pdLanding=()=>pdAllowed()&&state.reminders?.home?.start==='life-os'?'life-os':pdAllowed()&&(!state.reminders?.home?.start||state.reminders.home.start==='myday')?'myday':dyStart();
const pdDate=()=>pdSelected||today();
const pdPath=date=>'my-day/'+pdMonday(date);
const pdOwn=(task,date)=>'m|'+task.id+'|'+date;
function pdLeave(){pdWeek=null;pdError='';pdSelected='';pdReads++}
async function pdLoad(render=true){
 if(!pdAllowed()||page!=='myday')return;
 const seq=++pdReads,week=pdMonday(pdDate());
 try{
  const data=await api('my-day/'+week);
  if(seq!==pdReads||page!=='myday'||week!==pdMonday(pdDate()))return;
  pdWeek=data;pdError=''
 }catch(e){
  if(seq!==pdReads)return;
  pdWeek=null;pdError=e.message
 }
 if(render&&!modal.innerHTML)draw()
}
function pdChoose(day){
 pdSelected=day===today()?'':day;
 pdError='';
 if(pdMonday(day)!==pdWeek?.week){pdWeek=null;pdLoad()}
 draw()
}
function pdRows(date,src){
 const mine=(pdWeek.days[date]?.tasks||[]).map(t=>({...t,ref:pdOwn(t,date),mine:true}));
 const shared=[];
 for(const s of src){
  const finished=s.status==='Done'&&s.due===date||s.completedDates?.includes(date);
  const r=finished?{...s,due:date}:dyOccurrence(s,date);
  if(!r)continue;
  const row=dyRow(r);
  shared.push({...row,done:!!finished,minutes:Number(r.duration||r.minutes)||0,
   checkable:!finished&&!r.projected&&!r.readOnly&&writable(r.module)&&['routines','schedule','education','meals','smart','vehicles','home'].includes(r.module)&&row.source==='record'})
 }
 return [...shared,...mine].sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'))
}
function pdModel(){
 const date=pdDate(),at=today(),{week,days,config}=pdWeek,entry=days[date]||{};
 const src=dySources().concat(state.records.filter(r=>r.status==='Done'&&!r.privateEvent&&!noShare(r.module)&&!isBill(r.module)&&r.module!=='groceries'&&allowed(r.module)));
 const schedule=Array.from({length:7},(_,i)=>{
  const day=dayPlus(week,i);
  return {day,items:pdRows(day,src),log:days[day]||{}}
 });
 const list=schedule.find(x=>x.day===date).items;
 const pinned=entry.top??state.reminders?.priorities?.find(x=>x.date===date)?.refs??[];
 const top=pinned.map(ref=>list.find(x=>x.ref===ref)).filter(Boolean);
 const total=list.reduce((sum,x)=>sum+x.minutes,0);
 const complete=list.filter(x=>x.done),minutes=complete.reduce((sum,x)=>sum+x.minutes,0);
 const progress=total?minutes/total:list.length?complete.length/list.length:0;
 return {date,at,entry,config,schedule,list,top,total,minutes,progress,count:complete.length,past:date<at,future:date>at}
}
async function pdSave(change,date=pdDate(),revision=pdWeek?.revision){
 if(!pdAllowed()||page!=='myday'||!pdWeek||pdWeek.week!==pdMonday(date))return;
 const ver=++pdReads;
 let next;
 try{next=await api(pdPath(date),'POST',{...change,date},String(revision))}
 catch(e){
  if(ver===pdReads)await pdLoad();
  throw e
 }
 if(page!=='myday'||pdWeek?.week!==next.week)return;
 pdReads++;reading++;pdWeek=next;pdError='';
 modal.stopListening?.();modal.stopListening=null;modal.innerHTML='';draw();
 if(change.action==='task'){
  const id=change.id||next.days[date].tasks.at(-1).id;
  app.querySelector('.pd-task-name[data-key="m|'+id+'|'+date+'"]')?.scrollIntoView({block:'nearest'})
 }
}
function pdForm(title,key,fields,submit='Save',extra=''){
 modalOpen(title,`<form class="form-grid planform pd-form" id="pd-${key}" data-date="${pdDate()}" data-revision="${pdWeek.revision}">
 ${fields}<div class="span2 pd-foot">${extra}<div class="inline">${button('Cancel','close')+submitBtn(submit)}</div></div></form>`)
}
function pdTaskForm(x,pin=false){
 const key=x?.id||'';
 pdForm(key?'Edit personal task':pin?'Add a priority':'Add a task','task',
 (pin?'<input type="hidden" name="pin" value="yes">':'')+
 '<input type="hidden" name="taskId" value="'+esc(key)+'">'+
 pfield('title','Task',x?.title||'','text','maxlength="120" required placeholder="What needs doing?"',true)+
 pfield('time','Start time (optional)',x?.time||'','time')+
 pfield('minutes','Planned minutes',x?.minutes??30,'number','min="0" max="1440" step="1" required')+
 '<p class="span2 pd-help">Only you can see this task. '+esc(dyAt(pdDate()))+'.</p>',
 key?'Save task':pin?'Add priority':'Add task',key?pdBtn('Delete','remove',key,'btn danger'):pdBtn('Add a shared routine','shared','','btn subtle'))
}
function pdEdit(key,d){
 const {entry,config,top,list}=d;
 if(key==='goal')return pdForm('My goal','goal',pfield('text','What matters most?',entry.goal||'','text','maxlength="120" placeholder="One thing to focus on"',true)+
 '<p class="span2 pd-help">The progress bar totals the planned minutes of completed tasks. If all durations are blank or zero, it counts tasks.</p>');
 if(key==='note')return pdForm('Notes','note',parea('text','Private note for '+dyAt(d.date),entry.note,6,'maxlength="1500" placeholder="Write a thought or reminder…"'));
 if(key==='config')return pdForm('My trackers','config',
 '<p class="span2 pd-help">These settings apply across the selected week and carry forward to new weeks. Renaming a row keeps its checkmarks. Glasses are tracked here separately from the mL readings in My health.</p>'+
 pfield('cups','Daily water goal in glasses',config.cups,'number','min="1" max="12" step="1" required',true)+
 config.habits.map((t,i)=>pfield('habit','Habit '+(i+1),t,'text','required maxlength="42"')).join('')+
 config.care.map((t,i)=>pfield('care','Self-care '+(i+1),t,'text','required maxlength="42"')).join(''),'Save trackers');
 if(key==='top'){
  if(!list.length)return pdTaskForm(null,true);
  const options=i=>list.map(x=>'<option value="'+esc(x.ref)+'" '+(x===top[i]?'selected':'')+'>'+esc((x.time?twelve(x.time)+' · ':'')+x.title)+'</option>').join('');
  return pdForm('My top 3','top',[0,1,2].map(i=>`<label class="labelled span2"><span>Priority ${i+1}</span><select name="ref"><option value="">Choose a task</option>${options(i)}</select></label>`).join('')+
   '<p class="span2 pd-help">Personal picks for this dashboard. Until you choose your own, matching stars from Today appear here.</p>','Save priorities',entry.top?pdBtn('Use Today stars','reset','','btn subtle'):'')
 }
}
async function pdSubmit(form,v,fd){
 const action=form.id.slice(3),date=form.dataset.date,revision=form.dataset.revision;
 let change;
 if(action==='water')change={action,value:Number(v.value)};
 else if(action==='task')change={action,id:v.taskId,pin:v.pin==='yes',title:v.title,time:v.time,minutes:Number(v.minutes)};
 else if(action==='note'||action==='goal')change={action,text:v.text};
 else if(action==='config')change={action,cups:Number(v.cups),habits:fd.getAll('habit'),care:fd.getAll('care')};
 else if(action==='top'){
  const refs=fd.getAll('ref').filter(Boolean);
  if(new Set(refs).size!==refs.length)throw Error('Choose different tasks for your priorities.');
  change={action:'priorities',refs}
 }else return;
 await pdSave(change,date,revision)
}
async function pdAct(action,el){
 if(page!=='myday'||!pdAllowed()||saving)return;
 const key=el.dataset.key||'';
 if(action==='reload')return pdLoad();
 if(action==='home')return dyCustomize();
 if(action==='search'){navigate('search');document.getElementById('global-search')?.focus();return}
 if(!pdWeek||pdWeek.week!==pdMonday(pdDate()))return pdLoad();
 const d=pdModel(),x=d.list.find(t=>t.ref===key);
 if(action==='day'){pdChoose(key);window.scrollTo(0,0);return}
 if(action==='week'){weekDay=d.date;whoWeek='';return navigate('week')}
 if(action==='add')return pdTaskForm();
 if(action==='suggest'){const [title,minutes]=pdSuggestions[Number(key)];return pdTaskForm({title,minutes})}
 if(action==='water-day'){
  if(key>d.at)return;
  pdForm('Water · '+dyAt(key),'water',pfield('value','Glasses of water',pdWeek.days[key]?.water||0,'number','required min="0" step="1" max="'+d.config.cups+'"',true));
  document.getElementById('pd-water').dataset.date=key;return
 }
 if(action==='shared')return editForm('routines',null,{due:d.date,duration:'30'});
 if(action==='edit')return pdEdit(key,d);
 if(action==='open'){
  if(!x)return;
  if(x.mine)return pdTaskForm(x);
  if(x.done){const original=state.records.find(r=>r.id===x.id);if(original)return editForm(original.module,original);return}
  return dyInspect(x,d)
 }
 if(action==='check'&&x&&!x.mine){
  if(!x.checkable||d.future||x.done)return;
  if(x.repeat&&x.repeat!=='None'&&!confirm('Complete this shared occurrence and schedule the next one?'))return;
  return act('complete',{dataset:{id:x.id}})
 }
 if(action==='starter'&&d.list.length)return;
 if(action==='remove'&&!confirm('Delete this personal task?'))return;
 const change={action};
 let date=d.date;
 switch(action){
  case 'habit':{
   const [which,day]=key.split('|');change.index=Number(which);date=day;break
  }
  case 'care':change.index=Number(key);break;
  case 'mood':change.value=d.entry.mood===key?'':key;break;
  case 'water':change.value=Number(key)===d.entry.water?Number(key)-1:Number(key);break;
  case 'check':if(!x?.mine)return;change.id=x.id;break;
  case 'starter':break;
  case 'remove':change.id=key;break;
  case 'reset':change.action='priorities';change.reset=true;break;
  case 'star':{
   if(!x)return;
   const pins=d.top.map(t=>t.ref);
   if(!pins.includes(key)&&pins.length===3)return pdEdit('top',d);
   change.action='priorities';change.refs=pins.includes(key)?pins.filter(t=>t!==key):[...pins,key];break
  }
  default:return
 }
 const focus=el.matches(':focus-visible');
 saving=true;
 try{
  await pdSave(change,date,el.closest('form')?.dataset.revision??pdWeek.revision);
  if(focus)Array.from(app.querySelectorAll('[data-action="pd-'+action+'"]')).find(b=>b.dataset.key===key)?.focus({preventScroll:true})
 }finally{saving=false}
}
document.addEventListener('change',e=>{
 if(e.target.id==='pd-date'&&page==='myday'&&e.target.value&&e.target.validity.valid)pdChoose(e.target.value)
});
