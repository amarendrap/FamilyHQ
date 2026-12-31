function dyForm(title,id,html){
 modalOpen(title,'<form id="dy-'+id+'" class="form-grid planform dy-form" data-version="'+esc(state.reminders?.revision||'new')+'">'+html+'</form>');
 return document.getElementById('dy-'+id)
}
function dyCustomize(){
 const chosen=dyShortcuts();
 const opts=Object.keys(dyLabels).filter(dyAllowed).map(k=>rmCheck('shortcuts',dyLabels[k],chosen.includes(k),'value="'+k+'"')).join('');
 const f=dyForm('Customize home','settings',pselect('start','Open Family HQ on',pdAllowed()?['Life OS','My day','Today','Overview']:['Today','Overview'],({'life-os':'Life OS',myday:'My day',today:'Today',dashboard:'Overview'})[pdLanding()],true)+
 '<div class="span2"><b>Today shortcuts</b><p class="dy-hint">Choose up to four. These settings sync to your devices and only affect you.</p><div class="dy-choices">'+opts+'</div></div><div class="span2 dy-head"><output aria-live="polite"></output>'+submitBtn('Save preferences')+'</div>');
 f.onchange=()=>{
  const n=new FormData(f).getAll('shortcuts').length;
  f.querySelector('output').textContent=n+' of 4 selected';
  for(const box of f.querySelectorAll('input[name=shortcuts]'))box.disabled=n>=4&&!box.checked
 };
 f.onchange()
}
function dySheet(d){
 const rows=d.visible.filter(x=>x.printable);
 if(!rows.length)return modalOpen('Day sheet','<p>There are no open, confirmed routines, events, meals, celebrations or school items in this selection. Switch people or choose another day.</p>');
 const list=rows.map((x,i)=>rmCheck('row',dyFmt(x)+' · '+x.title,true,'value="'+i+'"')).join('');
 const f=dyForm('Day sheet','sheet','<div class="span2"><b>'+esc(dyAt(d.day))+'</b>'+
 '<p class="dy-hint">Review titles before sharing. This sheet includes selected confirmed activities only. Private details, notes, locations, board tasks, trip records and costs stay out.</p>'+
 '<div class="dy-scroll">'+list+'</div>'+rmCheck('names','Include assigned names',false)+'</div>'+
 '<label class="span2 labelled"><span>Preview</span><textarea name="preview" readonly rows="7"></textarea></label>'+
 '<div class="span2 inline">'+dyB('Copy text','copy','','primary')+dyB('Print day sheet','print')+dyB('Save text','download')+'</div>');
 f.onchange=()=>{
  const data=new FormData(f),selected=new Set(data.getAll('row'));
  f.sheet=dySheetText(rows.filter((_,i)=>selected.has(String(i))),data.has('names'));
  f.elements.preview.value=f.sheet||'Choose at least one item.';
  for(const btn of f.querySelectorAll('button'))btn.disabled=!f.sheet
 };
 f.onchange()
}
function dyFind(d,x){
 const editable=writable('schedule'),current=x&&state.records.find(r=>r.id===x.id);
 const mins=x?.minutes||30;
 const options=dyDays().map(date=>'<option value="'+date+'" '+(d.day===date?'selected':'')+'>'+esc(dateLabel(date))+'</option>').join('');
 const f=dyForm(x?'Find time for this item':'Find family time','slots',
 (x?jtNote(x.title+' · Due '+dateLabel(x.due)+' · Only this item will move. Review the changes before saving.'):'')+
 '<label class="labelled"><span>Day</span><select name="date">'+options+'</select></label>'+
 '<label class="labelled"><span>Check availability</span><select name="person">'+dyPeople({...d,person:x?.who||d.person})+'</select></label>'+
 jtNum('duration','Minutes',Math.min(mins,720),5,720)+pfield('from','From','08:00','time','required')+pfield('until','Finish by','21:00','time','required')+
 jtNote('Checks timed plans, shared activities and your private busy periods. Missing lengths count as 30 minutes. A name limits the check to that person and shared commitments.')+
 (state.health?.unavailable?jtNote('Private busy times are unavailable. Double-check your calendar.'):'')+
 '<div class="span2"><b>Available times</b><div class="dy-results" aria-live="polite"></div></div>'+
 (editable?jtNote(x?'The assigned person stays the same.':'Choose a time to review a new calendar event. Nothing is saved until you confirm.'):jtNote('You have view-only access.')));
 f.current=current;f.item=x;f.people=d.people;
 if(x)f.elements.person.disabled=true;
 f.compute=()=>dySlots({date:f.elements.date.value,person:f.elements.person.value,length:f.elements.duration.value,from:f.elements.from.value,until:f.elements.until.value,exclude:x?.ref||''});
 f.oninput=()=>{
  const result=f.compute(),out=f.querySelector('.dy-results');
  out.innerHTML=result.map(slot=>{
   const label='<b>'+esc(twelve(slot.start)+' – '+twelve(slot.end))+'</b><small>Free until '+esc(twelve(slot.until))+'</small>';
   return editable?dyB(label,'use',slot.start,'dy-slot'):'<div class="dy-slot">'+label+'</div>'
  }).join('')||'<p>No opening fits. Try another day, shorter duration or wider time range.</p>'
 };
 f.oninput()
}
function dyUse(f,time){
 if(!writable('schedule')||!f.reportValidity())return;
 if(!f.compute().some(x=>x.start===time)){f.oninput();throw Error('This time is no longer available. Choose another opening.')}
 const date=f.elements.date.value;
 const preset={due:date,time,duration:f.elements.duration.value};
 if(f.item){
  const current=state.records.find(x=>x.id===f.item.id);
  if(!current||!dyMovable(f.item)||current.updatedAt!==f.current?.updatedAt)throw Error('This plan changed. Reopen it before saving.');
  return editForm(current.module,{...current,...preset})
 }
 editForm('schedule',null,{...preset,assignee:f.people.get(f.elements.person.value)||''})
}
function dyInspect(x,d){
 if(!x)throw Error('This item has changed. Reopen your day plan.');
 if(x.source==='board')return bdView(bdItem(x.id));
 const origin=state.records.find(r=>r.id===(x.parent||x.id));
 if(!origin)return;
 if(x.source==='trip'){openTrip=x.parent;travelTab='Trip brief';tbTrip=x.parent;tbDay=x.due;fpBag='';fpUnpacked=false;return navigate('tour')}
 const about=[dateLabel(x.due),x.time&&twelve(x.time),x.name,x.label].filter(Boolean).join(' · ');
 const tools=[button(writable(origin.module)&&!origin.readOnly?'Edit details':'View details','edit','data-id="'+esc(origin.id)+'"')];
 if(fpAreas[origin.module])tools.push(fpB('Open plan','open',origin.id));
 if(dyMovable(x))tools.push(dyB(dyIcon('clock',16)+'Find time','move',x.ref,'subtle'));
 if(!x.preview&&x.step&&writable(origin.module))tools.push(fpB('Complete step','tick',origin.id,x.step,'primary'));
 if(!x.preview&&x.source==='record'&&!x.readonly&&writable(origin.module)&&['routines','education','meals','schedule','smart','home','vehicles'].includes(x.module))tools.push(button('Complete','complete','data-id="'+esc(origin.id)+'"','primary'));
 modalOpen(x.title,'<p>'+esc(about)+'</p>'+
 (x.preview?'<p class="dy-alert">This is a repeat preview. Editing changes the original record due '+esc(dateLabel(origin.due))+'.</p>':'')+
 (x.clash?'<p class="dy-alert">This overlaps another commitment for '+esc(x.name)+'.</p>':'')+
 '<div class="inline dy-modal-tools">'+tools.join('')+'</div>')
}
async function dyAction(a,el){
 const key=el.dataset.key||'';
 if(state.member.role==='teen')return;
 if(a==='settings')return dyCustomize();
 if(a==='focus'){
  const box=document.getElementById('dy-focus');
  box.focus({preventScroll:true});box.scrollIntoView({block:'center'});return
 }
 if(a==='use')return dyUse(el.closest('form'),key);
 if(['print','copy','download'].includes(a)){
  const f=el.closest('form');
  if(!f.sheet)return;
  if(a==='download')return downloadFile('Family-HQ-day-sheet.txt',f.sheet);
  if(a==='copy'){
   try{await navigator.clipboard.writeText(f.sheet);toast('Day sheet copied.')}
   catch{f.elements.preview.select();toast('Text selected. Use Copy to continue.')}
   return
  }
  const paper=document.createElement('pre');
  paper.id='dy-paper';paper.textContent=f.sheet;
  document.body.append(paper);
  document.body.classList.add('dy-print-only');
  try{window.print()}finally{document.body.classList.remove('dy-print-only');paper.remove()}return
 }
 if(a==='date'){dyDate=key===today()?'':key;dyLimit=12;dyFilter='All';return draw()}
 if(a==='reset'){dyWho='';dyLimit=12;return draw()}
 if(a==='filter'){dyFilter=key;dyLimit=12;return draw()}
 if(a==='more'){dyLimit+=12;return draw()}
 if(a==='link'){
  const [to,id]=key.split('|');
  if(to==='meals'){kDay=id;return kVisit('Meals')}
  if(to==='groceries')return kVisit('Shopping');
  if(to==='india'&&iaAccess())return navigate('india');
  if(to==='tour'&&state.travel)return plannerAction('plan-trip',{dataset:{key:id}});
  if(dyAllowed(to))return navigate(to);
  return
 }
 const d=dyBuild(dyDate,dyWho),x=d.all.find(v=>v.ref===key);
 if(a==='time')return dyFind(d);
 if(a==='move'&&x&&dyMovable(x))return dyFind(d,x);
 if(a==='sheet')return dySheet(d);
 if(a==='open')return dyInspect(x,d);
 if(a==='routine'||a==='add'){
  const module=a==='routine'?'routines':'schedule';
  if(writable(module))editForm(module,null,{due:d.day,assignee:d.people.get(d.person)||''});
  return
 }
 if(a==='star'&&!saving){
  if(!x)throw Error('The plan changed. Refresh before starring it.');
  const keys=d.focus.map(y=>y.ref),remove=keys.includes(key);
  if(!remove&&keys.length>=3)throw Error('You have three priorities. Unstar one to make room.');
  if(remove!==el.matches('[aria-pressed="true"]'))throw Error('Your priorities changed. Open the latest plan.');
  saving=true;
  try{
   await rmWrite({action:'priorities',date:d.day,refs:remove?keys.filter(k=>k!==key):keys.concat(key)});
   toast(remove?'Removed from your top 3.':'Added to your top 3.')
  }finally{saving=false}
 }
}
async function dySubmit(f,fd){
 if(f.id==='dy-settings'){
  await rmWrite({action:'start-page',shortcuts:fd.getAll('shortcuts'),start:fd.get('start')==='Life OS'?'life-os':fd.get('start')==='My day'?'myday':fd.get('start')==='Today'?'today':'dashboard'},f.dataset.version);
  toast('Home preferences saved.')
 }
}
document.addEventListener('change',e=>{
 if(e.target.id==='dy-person'){dyWho=e.target.value;dyLimit=12;draw()}
})
