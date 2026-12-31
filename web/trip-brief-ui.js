const tbBtn=(label,a,key='',css='')=>button(label,'tb-'+a,'data-key="'+esc(key)+'"',css);
const tbTab=(label,tab)=>pbtn(label,'travel-tab',tab,'subtle');
const tbActions=(...list)=>'<div class="inline tb-actions">'+list.join('')+'</div>';
const tbTrack=(value,max)=>'<div class="tb-track"><i style="width:'+(max?Math.max(0,Math.min(100,value/max*100)):0)+'%"></i></div>';
const tbPair=(label,value)=>'<div class="tb-pair"><span>'+esc(label)+'</span><b>'+esc(value)+'</b></div>';
const tbMsg=(s,warn=false)=>'<div class="tb-notice'+(warn?' warn':'')+'">'+esc(s)+'</div>';
const tbChip=(label,n,note,tab,icon,colour='')=>'<button type="button" data-action="plan-travel-tab" data-key="'+esc(tab)+'" class="tb-chip '+colour+'"><span>'+lineIcon(icon,18)+esc(label)+'</span><b>'+esc(n)+'</b><small>'+esc(note)+'</small></button>';
function tbOpen(){
 if(!state.travel||state.member.role==='teen')return;
 const r=jtTrips().find(jtOpen);
 if(!r)return navigate('journey');
 openTrip=r.id;travelTab='Trip brief';tbTrip='';fpBag='';fpUnpacked=false;navigate('tour')
}
function tbDateStrip(s){
 const offset=Math.max(0,Math.min(s.index-2,s.days-5));
 const days=Array.from({length:Math.min(5,s.days)},(_,i)=>dayPlus(s.first,offset+i));
 return '<div class="tb-dates" aria-label="Select a trip day">'+days.map(d=>{
  const dt=new Date(d+'T12:00Z'),rows=s.stops.filter(x=>x.date===d),clash=rows.some(x=>s.conflict.has(x.id));
  const status=clash?'Overlap':rows.length+' stop'+(rows.length===1?'':'s');
  return '<button type="button" aria-pressed="'+(d===s.focus)+'" aria-label="'+esc(dateLabel(d)+' · '+status)+'" data-action="tb-day" data-key="'+d+'"><span>'+esc(dt.toLocaleDateString('en-CA',{weekday:'short',timeZone:'UTC'}))+'</span><b>'+dt.getUTCDate()+'</b><small class="'+(clash?'warn':'')+'">'+status+'</small></button>'
 }).join('')+'</div>'
}
function tbAgenda(r,s,edit){
 const picker='<label class="tb-picker">'+lineIcon('calendar',18)+esc(dateLabel(s.focus))+'<input type="date" aria-label="Choose trip date" id="tb-date" min="'+s.first+'" max="'+s.last+'" value="'+s.focus+'"></label>';
 const rows=s.rows.map(x=>{
  const clashes=s.conflict.get(x.id)||[];
  const end=x.time&&x.duration?tmin(x.time)+x.duration:null;
  const time=x.time?twelve(x.time):'Flexible';
  const who=[x.place,x.person,x.duration?x.duration+' min':''].filter(Boolean).join(' · ');
  const tools=edit?tbActions(!x.done&&(clashes.length||!x.time)?tbBtn('Find a time','slot',x.id,'subtle'):'',pbtn('Edit','part',x.id)):'';
  const tick=edit?button(x.done?lineIcon('check',18):'<span></span>','plan-tick-part','aria-label="'+esc((x.done?'Reopen ':'Complete ')+x.title)+'" aria-pressed="'+!!x.done+'" data-key="'+esc(x.id)+'"','tick'):'';
  return '<div class="tb-stop'+(x.done?' complete':'')+'"><div class="tb-when"><b>'+esc(time)+'</b>'+(end?'<small>'+esc(twelve(clock(end%1440))+(end>=1440?' +1 day':''))+'</small>':'')+'</div>'+
  '<div class="tb-stop-body"><div class="inline">'+tick+'<b>'+esc(x.title)+'</b></div>'+(who?'<small>'+esc(who)+'</small>':'')+
  (clashes.length?tbMsg('Overlaps '+clashes.map(y=>y.title+(y.event?' (family calendar)':'')).join(', '),true):'')+tools+'</div></div>'
 }).join('');
 const action=edit?tbBtn('Add stop','stop',s.focus,'primary'):'';
 const first=s.stops.find(x=>s.conflict.has(x.id));
 const flags=first?tbMsg(s.conflict.size+' trip '+(s.conflict.size===1?'stop overlaps':'stops overlap')+' another activity.',true)+(first.date!==s.focus?tbBtn('Show first overlap','day',first.date):''):'';
 const dayTitle=jtStart(r)||s.stops.length?'Day '+(s.index+1)+' of '+s.days:'Daily schedule';
 return jtCard(dayTitle,picker,((jtStart(r)||s.stops.length)?tbDateStrip(s):jtHint('Edit your trip to set the departure and return dates.'))+flags+
 (rows||jtHint('No stops for this day.'))+tbActions(action,tbTab('Full itinerary','Itinerary'),s.stops.length?tbBtn('Share schedule','share'):'')+
 jtHint('Times are as entered. Overlap checks use dated family events and stops for the same person or group. Missing lengths count as 30 minutes.'),'tb-agenda')
}
function tbForecast(b,full=false){
 const label=b.free===null?'Budget not set':fmLabel(b.free,'left after estimates','over budget');
 const lines=b.lines.map(l=>jtLine(l.title,[l.date&&formatDate(l.date),'Estimate '+finAmt(l.estimate),'Paid '+finAmt(l.paid),l.closed?'Final payment':finAmt(l.remaining)+' still planned'].filter(Boolean).join(' · '),
  l.remaining?tbBtn('Record payment','pay',l.id):'')).join('');
 return '<div class="tb-money"><span>Projected total · '+esc(finCur())+'</span><strong>'+esc(finAmt(b.forecast))+'</strong>'+
 (b.budget!==null?tbTrack(b.forecast,b.budget):'')+'<b class="'+(b.free<0?'tb-red':'')+'">'+esc(label)+'</b></div>'+
 tbPair('Already paid',finAmt(b.paid))+tbPair('Remaining estimates',finAmt(b.remaining))+
 (b.daily!==null?tbPair('Extra per day · '+b.days+(b.days===1?' day left':' days left'),finAmt(b.daily)):'')+
 (b.missing?tbMsg('An estimate was removed. Review its linked payments.',true):'')+
 (b.unlinked.length&&b.remaining?tbMsg('Unlinked purchases count separately. Match payments to their estimates to avoid counting a cost twice.',true):'')+
 (full?jtHint('The daily amount divides the remaining budget across travel days, including today when travelling. Repayments between travellers are excluded.')+
 (lines||jtHint('Add a cost estimate or a priced stop to forecast unpaid costs.'))+
 (b.unlinked.length?'<h3>Unlinked purchases</h3>'+b.unlinked.map(x=>jtLine(x.title,finAmt(x.total),jtB('Match or edit','expense',x.id))).join(''):''):'')
}
function tbReadiness(r,checks){
 const rows=checks.map(g=>{
  const open=g.rows.filter(x=>x.review.label!=='Checked').sort((a,b)=>Number(b.review.due)-Number(a.review.due)||a.item.due.localeCompare(b.item.due));
  return jtLine(g.name,g.checked+' of '+g.rows.length+' checked'+(open.length?' · '+open[0].item.type+' · '+open[0].review.label:''),open.length?jtB('Review','check',open[0].item.id):rmFlag('Checked'))
 }).join('');
 return jtCard('Traveller checks',tbBtn('Set up checks','bundle'),rows+jtHint('Only checks you add are tracked. Confirm entry requirements and coverage for each traveller.')+tbTab('All travel checks','Before you go'),'fp-private')
}
function tbPage(r){
 if(tbTrip!==r.id){tbTrip=r.id;tbDay=''}
 const edit=writable('trips'),adult=tbAdult(),s=tbSchedule(r,tbDay),packs=tbPacking(r);tbDay=s.focus;
 const bags=packs.flatMap(g=>g.rows),n=bags.filter(x=>x.done).length;
 const steps=r.planSteps||[],left=steps.filter(x=>!x.done).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
 const checks=adult?tbDocuments(r,state.travel.items):[],money=adult?tbBudget(r,state.travel.items,today()):null;
 const pending=checks.flatMap(g=>g.rows).filter(x=>x.review.label!=='Checked').length;
 const chips=tbChip('Itinerary',s.stops.length+(s.stops.length===1?' stop':' stops'),s.stops.filter(x=>!x.time&&!x.done).length+' flexible','Itinerary','calendar')+
 tbChip('Packing',bags.length?n+' / '+bags.length:'No list yet',bags.length?bags.length-n+' left to pack':'Start a checklist','Packing list','trips','blue')+
 tbChip('Home checklist',steps.length?left.length+' open':'No steps yet',steps.length?(steps.length-left.length)+' completed':'Plan before leaving','Before you go','home','gold')+
 (adult?tbChip('Documents',checks.length?pending+' pending':'No checks yet','Adults only','Before you go','documents','lilac fp-private'):'');
 const pack=packs.map(g=>'<div class="tb-pack">'+tbPair(g.name||'Shared',g.done+' / '+g.rows.length)+tbTrack(g.done,g.rows.length)+
 (g.rows.find(x=>!x.done)?jtHint('Next · '+g.rows.find(x=>!x.done).title):jtHint('Packed'))+'</div>').join('');
 const kit=jtCard('Packing by person',tbTab('Packing list','Packing list'),(pack||jtHint('Assign bags to individual travellers and keep shared items together.'))+
 (edit?tbActions(jtB('Tailor list','pack','',pack?'subtle':'primary'),tbBtn('Add item','bag')):''));
 const home=jtCard('Leaving home',tbTab('All steps','Before you go'),left.slice(0,3).map(x=>jtLine(x.title,[x.due?dateLabel(x.due):'No date',x.assignee].filter(Boolean).join(' · '),edit?fpB('Done','tick',r.id,x.id):'')).join('')+
 (steps.length?(!left.length?jtHint('All home steps completed.'):''):jtHint('Start with pet care, mail, lights and locks.')+(edit?jtB('Build checklist','home'):'')));
 const road=edit?jtCard('Road trip',jtB('Plan drive','drive','','subtle'),jtHint('Compare EV energy use and charging costs, or plan driving breaks. Review stops before adding them.')):'';
 return '<div class="tb-brief"><div class="tb-chips">'+chips+'</div><div class="tb-layout"><div>'+tbAgenda(r,s,edit)+road+home+
 '</div><div>'+kit+(adult?tbReadiness(r,checks)+jtCard('Trip forecast',tbTab('Trip money','Trip money'),tbForecast(money)+tbActions(jtB('Add expense','expense'),jtB('Budget calculator','budget')),'fp-private'):'')+'</div></div></div>'
}


function tbMatchFields(r,x){
 const lines=tbLines(r);
 if(!lines.length&&!x.against)return '';
 return jtWide('<label>Apply to estimate<select name="against"><option value="">Separate purchase</option>'+
  lines.map(l=>'<option value="'+esc(l.id)+'" '+(l.id===x.against?'selected':'')+'>'+esc([l.title,l.date&&formatDate(l.date),finAmt(l.estimate)].filter(Boolean).join(' · '))+'</option>').join('')+'</select></label>')+
  jtWide(rmCheck('finalBill','Final payment for this estimate',x.finalBill))+
  jtNote('A deposit reduces the unpaid estimate. A final payment clears any remainder.')
}
function tbRoadOutput(f){
 const v=Object.fromEntries(new FormData(f)),box=f.querySelector('#tb-road');
 if(!v.km){box.innerHTML=jtHint('Enter a distance to see arrival time and estimated stops.');return}
 const summary=(label,x)=>{
  const stats=[twelve(x.arrival)+' arrival',Math.floor(x.minutes/60)+' h '+x.minutes%60+' min'];
  if(v.mode==='EV')stats.push(x.consumed.toFixed(1)+' kWh used',x.charges+' charging stop'+(x.charges===1?'':'s'),x.added.toFixed(1)+' kWh added',Math.round(x.arrivalPct)+'% on arrival',x.cost==null?'':finAmt(x.cost)+' en route');
  return '<div><b>'+esc(label)+'</b><br>'+esc(stats.filter(Boolean).join(' · '))+'</div>'
 };
 try{
  const {base,alternate,error}=tbRoad(v);
  box.innerHTML=summary(v.mode==='EV'?'Original · '+v.usage+' kWh/100 km':'Journey',base)+(alternate?summary('Higher · '+alternate.usage.toFixed(1)+' kWh/100 km',alternate):'')+(error?tbMsg(error,true):'')
 }catch(err){box.innerHTML=tbMsg(err.message,true)}
}
function tbFind(r,id,v){
 const s=tbStops(r).find(x=>x.id===id&&!x.done);
 if(!s||!v.after||!v.until||v.after>=v.until||!v.gap||+v.gap<0||+v.gap>180)return '';
 return tbSlot(s,tbSchedule(r,s.date).all,+v.gap,tmin(v.after),tmin(v.until))
}
function tbBundle(r){
 const start=jtStart(r),due=start&&start>dateOffset(45)?dayPlus(start,-45):today();
 const f=jtForm('Set up traveller checks','tb-bundle',
  jtWide(jtText('people','First names or nicknames, separated by commas','','Sam, Alex',914))+
  jtWide(jtDocs.map(k=>rmCheck('types',k,k==='Passport','value="'+esc(k)+'"')).join(''))+
  jtDate('due','Review by',due)+jtNum('extraDays','Passport buffer after return (days)',0,0,365)+
  jtNote('Only adults can see these checks. Verify destination rules separately. Keep ID numbers and scans out of this form. A buffer above zero needs a return date and passport expiry to pass.')+
  '<output class="span2 jt-output" aria-live="polite"></output>','Add checks');
 f.oninput=()=>{
  const fd=new FormData(f),out=f.querySelector('output');
  try{
   const rows=tbCheckList(fd.get('people').split(','),fd.getAll('types'),jtItems('check',r.id));
   out.textContent=rows.length+' new · '+rows.map(x=>x.person+' — '+x.type).join(' • ')
  }catch(e){out.textContent=fd.get('people')?e.message:'Existing checks will be skipped.'}
 };
 f.oninput()
}
function tbShare(r){
 const f=jtForm('Share schedule','tb-share',
  pselect('scope','Stops to include',['Selected day','Whole trip'],tbShared(r,tbDay).length?'Selected day':'Whole trip')+
  rmCheck('places','Include locations')+
  jtWide('<label>Review schedule<textarea rows="8" name="preview" readonly></textarea></label>')+
  jtNote('Review titles for private details. Completed stops, notes, traveller fields, payments and checks stay out. Times use local clock time. Flexible stops become all-day events. This is a one-time export.')+
  jtWide(tbActions(tbBtn('Copy text','copy','','primary'),tbBtn('Calendar file','ics'),tbBtn('Save text','text'))),'');
 f.onchange=()=>{
  const rows=tbShared(r,f.elements.scope.value==='Selected day'?tbDay:'',f.elements.places.checked);
  f.schedule=rows;f.elements.preview.value=tbMessage(rows)||'No unfinished stops in this selection.';
  for(const b of f.querySelectorAll('button'))b.disabled=!rows.length
 };
 f.onchange()
}
async function tbAction(a,el){
 const key=el.dataset.key,r=tripRecord();
 if(!state.travel||!r)return;
 if(a==='day'){tbDay=key;draw();return}
 if(a==='share')return tbShare(r);
 if(['copy','text','ics'].includes(a)){
  const f=el.closest('form'),rows=f.schedule;
  if(!rows?.length)return;
  if(a==='ics')return downloadFile('Family-HQ-itinerary.ics',tbCalendar(rows),'text/calendar;charset=utf-8');
  if(a==='text')return downloadFile('Family-HQ-itinerary.txt',tbMessage(rows));
  try{await navigator.clipboard.writeText(tbMessage(rows));toast('Schedule copied.')}
  catch{f.elements.preview.select();toast('Schedule selected. Use Copy to continue.')}
  return
 }
 if(!writable('trips'))return;
 if(a==='stop'||a==='bag')return partForm('',a==='stop'?'stop':'pack',key);
 if(a==='pay'&&tbAdult())return jtEditor('expense',{against:key,title:tbLines(r).find(l=>l.id===key)?.title||''});
 if(a==='bundle'&&tbAdult())return tbBundle(r);
 if(a==='slot'){
  const s=tbStops(r).find(x=>x.id===key&&!x.done);
  if(!s)return;
  const f=jtForm('Find a time','tb-slot',jtNote(s.title+' · '+dateLabel(s.date)+' · '+(s.time?twelve(s.time):'Flexible')+' · '+tbLen(s)+' min')+
   pfield('after','Start from','08:00','time','required')+pfield('until','Finish by','22:00','time','required')+jtNum('gap','Buffer (minutes)',15,0,180)+
   '<output class="span2 jt-output" aria-live="polite"></output>'+jtNote('Look for a free time at or after the current start. Breakfast, lunch and dinner stay in meal windows. Other stops stay fixed. Check travel times and opening hours.'),'Apply time',key);
  f.oninput=()=>{
   const time=tbFind(r,key,Object.fromEntries(new FormData(f)));
   f.querySelector('output').textContent=time?'Suggested · '+twelve(time)+' – '+twelve(clock(tmin(time)+tbLen(s))):'No time fits. Adjust the hours or buffer.';
   f.querySelector('[type=submit]').disabled=!time
  };
  f.oninput()
 }
}
async function tbSubmit(kind,f,fd,v,r){
 const {id,stamp,version,trip}=f.dataset;
 if(kind==='tb-bundle'&&tbAdult())return jtPost({action:'bundle',kind:'check',trip,people:v.people.split(','),types:fd.getAll('types'),due:v.due,extraDays:v.extraDays,stamp},version);
 if(kind==='tb-slot'&&writable('trips')){
  const time=tbFind(r,id,v);
  if(!time)throw Error('No time fits. Adjust the hours or buffer.');
  await saveTripParts(r.tripItems.map(s=>s.id===id?{...s,time,duration:tbLen(s)}:s),r.costs,stamp);
  toast('Stop moved to '+twelve(time)+'.')
 }
}
document.addEventListener('change',e=>{
 if(e.target.id==='tb-date'&&e.target.value&&e.target.validity.valid){tbDay=e.target.value;draw()}
})

