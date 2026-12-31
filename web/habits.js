// Daily check-in and consistency view, backed by user-owned encrypted habit data and My Day.
let htData=null,htWeek='',htError='',htReadSeq=0,htTab='Weekly check-in';
const htDayNames=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const htWeekdays=[1,2,3,4,5,6,0];
const htTemplates=[['Morning reset','Home',[0,1,2,3,4,5,6]],['Evening reset','Home',[0,1,2,3,4,5,6]],['Read a book','Personal',[1,2,3,4,5]],['Plan the day','Productivity',[1,2,3,4,5]],['Digital declutter','Digital',[5]],['Weekly family planning','Family',[0]],['Practice a new skill','Learning',[1,3,5]],['Write a reflection','Personal',[0,1,2,3,4,5,6]]];
function htDateShift(date,n){const d=new Date(date+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function htSelected(){return htWeek||pdMonday(today())}
function htLeave(){htData=null;htError='';htWeek='';htReadSeq++}
async function htLoad(render=true){
 if(page!=='habits'||!pdAllowed())return;
 const seq=++htReadSeq,w=htSelected();
 try{const data=await api('habits?week='+encodeURIComponent(w));if(seq!==htReadSeq||page!=='habits'||w!==htSelected())return;htData=data;htError=''}
 catch(e){if(seq!==htReadSeq||page!=='habits')return;htData=null;htError=e.message}
 if(render&&!modal.innerHTML)draw()
}
function htDue(h,date){
 if(date<h.start||h.archived&&date>=h.archived)return false;
 const rule=h.rules.filter(r=>r.from<=date).at(-1);
 return !!rule&&rule.days.includes(new Date(date+'T12:00Z').getUTCDay())
}
function htChecked(h,date,checks){return !!checks[h.id]?.[date]}
function htStreak(h,checks,at){
 // An incomplete current day is still in progress; a missed prior scheduled day ends the streak.
 let date=at,count=0,first=true;
 if(h.archived&&date>=h.archived){date=htDateShift(h.archived,-1);first=false}
 for(let n=0;n<3660&&date>=h.start;n++,date=htDateShift(date,-1)){
  if(!htDue(h,date))continue;
  if(htChecked(h,date,checks)){count++;first=false}
  else if(first&&date===at){first=false;continue}
  else break
 }
 return count
}
function htWeekStats(habits,checks,week,at){
 const dates=Array.from({length:7},(_,i)=>htDateShift(week,i));
 const per=habits.map(h=>{
  const scheduled=dates.filter(d=>htDue(h,d)),eligible=scheduled.filter(d=>d<=at),finished=eligible.filter(d=>htChecked(h,d,checks));
  return {habit:h,scheduled:scheduled.length,expected:eligible.length,done:finished.length}
 }).filter(x=>x.scheduled);
 const expected=per.reduce((n,x)=>n+x.expected,0),done=per.reduce((n,x)=>n+x.done,0);
 return {per,expected,done,percent:expected?Math.round(done/expected*100):null}
}
function htLegacyRows(book){
 return [{kind:'water',index:0,label:'Water goal',target:book.config.cups},...book.config.habits.map((label,index)=>({kind:'habit',index,label})),...book.config.care.map((label,index)=>({kind:'care',index,label}))];
}
function htLegacyOn(row,book,date){
 const d=book.days[date]||{};return row.kind==='water'?(d.water||0)>=row.target:!!(d[row.kind]&(1<<row.index))
}
function htLegacyStats(book,at){
 const days=Array.from({length:7},(_,i)=>htDateShift(book.week,i)).filter(d=>d<=at),rows=htLegacyRows(book);
 return {expected:days.length*rows.length,done:days.reduce((n,d)=>n+rows.filter(r=>htLegacyOn(r,book,d)).length,0)}
}
function htCell(checked,label,date,scheduled,action,extra){
 if(!scheduled)return '<span class="ht-cell ht-off" title="Not scheduled">–</span>';
 const future=date>today();
 return button(checked?'✓':future?'·':'','ht-'+action,extra+' aria-label="'+esc(label+' · '+date+(future?' · future':' '+(checked?'completed':'not completed')))+'" aria-pressed="'+checked+'" '+(future?'disabled':''),'ht-cell '+(checked?'ht-done':future?'ht-future':'ht-empty'))
}
function htView(){
 const w=htSelected(),at=today(),current=pdMonday(at);
 const navigation=button('Previous week','ht-week','data-offset="-7" '+(w<=htDateShift(current,-728)?'disabled':''))+button('This week','ht-current')+button('Next week','ht-week','data-offset="7" '+(w>=current?'disabled':''));
 const header=intro('Habits & routines','Build consistency with small daily actions, scheduled habits and weekly progress. Your personal check-ins stay private.',button('Add habit','ht-add','','primary'),'Personal planner');
 if(!htData||htData.week!==w)return header+'<div class="card">'+esc(htError||'Loading your habit dashboard…')+(htError?button('Retry','ht-reload'):'')+'</div>';
 const {habits,checks,weeks}=htData,book=weeks.at(-1),dates=Array.from({length:7},(_,i)=>htDateShift(w,i));
 const stats=htWeekStats(habits,checks,w,at),legacy=htLegacyStats(book,at),active=habits.filter(h=>!h.archived||h.archived>at);
 const streak=Math.max(0,...active.map(h=>htStreak(h,checks,at))),rec=state.records.filter(r=>r.module==='routines'&&r.repeat&&r.repeat!=='None'),ids=new Set(rec.map(r=>r.id));
 const routineCount=(state.activity||[]).filter(a=>a.action==='completed'&&ids.has(a.record_id)&&a.day>=w&&a.day<=dates[6]&&a.day<=at).length;
 const metrics=[['Custom consistency',stats.percent==null?'—':stats.percent+'%'],['Scheduled check-ins',stats.done+' / '+stats.expected],['Best current streak',streak+' days'],['My Day check-ins',legacy.done+' / '+legacy.expected],['Shared routine completions',routineCount]];
 const tabs=['Weekly check-in','Progress','Habit library','Shared routines'];
 let body=header+'<div class="ht-week"><div><strong>'+esc(formatDate(w))+' – '+esc(formatDate(dates[6]))+'</strong><p class="small">Mon–Sun · '+(w===current?'current week':'past week')+'</p></div><div class="inline">'+navigation+'</div></div><div class="ht-stats">'+metrics.map(([l,n])=>'<section class="card"><span class="small">'+l+'</span><strong>'+n+'</strong></section>').join('')+'</div><div class="ht-tabs">'+tabs.map((t,i)=>button(t,'ht-tab','data-index="'+i+'" aria-pressed="'+(htTab===t)+'"',htTab===t?'active':'')).join('')+'</div>';
 const heads='<div class="ht-table-head"><span>Habit</span>'+dates.map((d,i)=>'<span class="'+(d===at?'ht-today':'')+'">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]+'<small>'+Number(d.slice(8))+'</small></span>').join('')+'<span>Done</span></div>';
 if(htTab==='Weekly check-in'){
  body+='<section class="card ht-panel"><div class="card-head"><div><h2>Custom habits</h2><p class="small">Tap a scheduled day to log or undo a check-in. Future and rest days are not counted.</p></div>'+button('Add habit','ht-add','','primary')+'</div>';
  body+=stats.per.length?'<div class="ht-scroll"><div class="ht-table">'+heads+stats.per.map(({habit:h,done:n,scheduled,expected})=>'<div class="ht-table-row"><div><b>'+esc(h.title)+'</b><small>'+esc(h.category)+' · '+scheduled+' scheduled this week</small></div>'+dates.map(d=>htCell(htChecked(h,d,checks),h.title,d,htDue(h,d),'toggle','data-id="'+esc(h.id)+'" data-date="'+d+'"')).join('')+'<span>'+n+'/'+expected+'</span></div>').join('')+'</div></div>':'<div class="empty"><strong>No custom habits scheduled</strong><p>Add your own or choose from the habit library.</p>'+button('Browse habit library','ht-tab','data-index="2"')+'</div>';
  body+='</section><section class="card ht-panel"><div class="card-head"><div><h2>My Day trackers</h2><p class="small">Your existing habit, self-care and water check-ins. Changes sync with My Day.</p></div>'+pnav('Open My Day','myday')+'</div><div class="ht-scroll"><div class="ht-table">'+heads+htLegacyRows(book).map(r=>'<div class="ht-table-row"><div><b>'+esc(r.label)+'</b><small>'+esc(r.kind==='water'?'Water goal · '+r.target+' glasses':r.kind==='care'?'Self-care':'Daily habit')+'</small></div>'+dates.map(d=>htCell(htLegacyOn(r,book,d),r.label,d,true,r.kind==='water'?'water':'legacy','data-kind="'+r.kind+'" data-index="'+r.index+'" data-date="'+d+'"')).join('')+'<span>'+dates.filter(d=>d<=at&&htLegacyOn(r,book,d)).length+'/'+dates.filter(d=>d<=at).length+'</span></div>').join('')+'</div></div></section>'
 }else if(htTab==='Progress'){
  body+='<div class="ht-progress-grid"><section class="card"><h2>Custom consistency · 4 weeks</h2><p class="small">Completed divided by scheduled days elapsed.</p>'+weeks.map(b=>{const n=htWeekStats(habits,checks,b.week,at);return '<div class="ht-trend"><div><b>'+esc(formatDate(b.week))+'</b><span>'+n.done+' / '+n.expected+' · '+(n.percent==null?'No schedule':n.percent+'%')+'</span></div><div class="ht-bar"><i style="width:'+(n.percent||0)+'%"></i></div></div>'}).join('')+'</section><section class="card"><h2>My Day check-ins · 4 weeks</h2><p class="small">All nine existing tracker rows; unlogged days count as incomplete.</p>'+weeks.map(b=>{const n=htLegacyStats(b,at),p=n.expected?Math.round(n.done/n.expected*100):0;return '<div class="ht-trend"><div><b>'+esc(formatDate(b.week))+'</b><span>'+n.done+' / '+n.expected+' · '+p+'%</span></div><div class="ht-bar"><i style="width:'+p+'%"></i></div></div>'}).join('')+'</section></div>';
  body+='<section class="card ht-panel"><h2>Custom habits · current streaks</h2><p class="small">Consecutive scheduled check-ins; rest days do not break a streak. An unfinished today does not break it yet.</p>'+(active.length?active.map(h=>'<div class="ht-library-row"><div><b>'+esc(h.title)+'</b><p class="small">'+esc(h.category)+'</p></div><strong>'+htStreak(h,checks,at)+' scheduled days</strong></div>').join(''):'<p class="muted">Add a custom habit to start tracking your streak.</p>')+'</section>'
 }else if(htTab==='Habit library'){
  body+='<section class="card ht-panel"><div class="card-head"><h2>Your custom habits</h2>'+button('Add custom habit','ht-add','','primary')+'</div>'+(habits.length?habits.map(h=>'<div class="ht-library-row"><div><b>'+esc(h.title)+'</b><p class="small">'+esc(h.category)+' · '+esc(h.archived?'Archived from '+formatDate(h.archived):h.rules.at(-1).days.map(d=>htDayNames[d]).join(', '))+'</p></div>'+(!h.archived?button('Edit','ht-edit','data-id="'+esc(h.id)+'"')+button('Archive','ht-archive','data-id="'+esc(h.id)+'"','subtle'):'<span class="pill">Archived</span>')+'</div>').join(''):'<p class="muted">No personal custom habits yet.</p>')+'</section><section class="card ht-panel"><h2>Suggested habits</h2>'+htTemplates.map(([title,cat,days],i)=>'<div class="ht-library-row"><div><b>'+esc(title)+'</b><p class="small">'+esc(cat)+' · '+days.length+' scheduled days each week</p></div>'+button('Customize','ht-template','data-index="'+i+'"')+'</div>').join('')+'</section>'
 }else{
  const pending=sorted(rec.filter(r=>!done(r)));
  const history=(state.activity||[]).filter(a=>a.action==='completed'&&ids.has(a.record_id)&&a.day>=w&&a.day<=dates[6]&&a.day<=at);
  body+='<div class="ht-progress-grid"><section class="card"><div class="card-head"><h2>Repeating family routines</h2>'+pnav('Chore chart','chores')+'</div>'+(pending.length?pending.slice(0,20).map(task).join(''):'<p class="muted">Create a recurring routine to track it here.</p>')+pnav('Task center','task-center')+'</section><section class="card"><h2>Completed this selected week</h2><p class="small">Counts recorded completions, not projected repeats.</p>'+(history.length?history.map(a=>'<div class="ht-library-row"><div><b>'+esc(rec.find(r=>r.id===a.record_id).title)+'</b><p class="small">'+esc(formatDate(a.day))+'</p></div><span class="pill">Completed</span></div>').join(''):'<p class="muted">No completions recorded in this week.</p>')+'</section></div>'
 }
 return body+'<p class="small ht-foot">Custom habit schedules start on creation; schedule edits and archiving take effect tomorrow so past results remain intact. My Day and family records are not copied into the custom tracker.</p>'
}
function htForm(h=null,template=null){
 const title=h?.title||template?.[0]||'',category=h?.category||template?.[1]||'Personal',days=h?.rules.at(-1).days||template?.[2]||htWeekdays;
 modalOpen(h?'Edit custom habit':'Create custom habit','<form id="ht-habit-form" class="form-grid" data-id="'+esc(h?.id||'')+'" data-revision="'+htData.revision+'">'+pfield('title','Habit name',title,'text','required maxlength="60"',true)+pfield('category','Category',category,'text','maxlength="40"',true)+'<fieldset class="span2 ht-days"><legend>Scheduled weekdays</legend>'+htWeekdays.map(d=>'<label><input type="checkbox" name="weekday" value="'+d+'" '+(days.includes(d)?'checked':'')+'>'+htDayNames[d]+'</label>').join('')+'</fieldset><p class="span2 small">'+(h?'Changes to the schedule begin tomorrow.':'This habit begins today; unselected weekdays are rest days.')+'</p><div class="span2 modal-foot"><div></div><div>'+button('Cancel','close')+submitBtn('Save habit')+'</div></div></form>')
}
async function htWrite(change,version=htData.revision){
 await api('habits','POST',change,String(version));modal.innerHTML='';await htLoad();toast('Habit updated.')
}
async function htLegacyWrite(change,date,version){
 await api('my-day/'+pdMonday(date),'POST',{...change,date},String(version));modal.innerHTML='';await htLoad();toast('My Day check-in updated.')
}
async function htSubmit(form,v,fd){
 if(form.id==='ht-habit-form')return htWrite({action:form.dataset.id?'edit':'add',id:form.dataset.id,title:v.title,category:v.category,days:fd.getAll('weekday').map(Number)},form.dataset.revision);
 if(form.id==='ht-water-form')return htLegacyWrite({action:'water',value:Number(v.value)},form.dataset.date,form.dataset.revision)
}
async function htAction(action,el){
 if(page!=='habits'||!pdAllowed())return;
 if(action==='reload')return htLoad();
 if(action==='week'||action==='current'){htWeek=action==='current'?'':htDateShift(htSelected(),Number(el.dataset.offset));htData=null;draw();return htLoad()}
 if(!htData)return;
 if(action==='tab'){htTab=['Weekly check-in','Progress','Habit library','Shared routines'][Number(el.dataset.index)]||'Weekly check-in';draw();return}
 if(action==='add')return htForm();
 if(action==='template')return htForm(null,htTemplates[Number(el.dataset.index)]);
 const h=htData.habits.find(x=>x.id===el.dataset.id),date=el.dataset.date,book=htData.weeks.at(-1);
 if(action==='edit'&&h)return htForm(h);
 if(action==='archive'&&h&&!confirm('Archive this habit starting tomorrow? Its previous check-ins remain in your history.'))return;
 if(action==='water'){
  if(date>today())return;
  modalOpen('Water check-in · '+formatDate(date),'<form id="ht-water-form" class="form-grid" data-date="'+esc(date)+'" data-revision="'+book.revision+'">'+pfield('value','Glasses recorded',book.days[date]?.water||0,'number','required min="0" max="'+book.config.cups+'" step="1"',true)+'<div class="span2">'+submitBtn('Save check-in')+'</div></form>');return
 }
 if(saving)return;saving=true;
 try{
  if(action==='toggle'&&h&&date<=today()&&htDue(h,date))await htWrite({action:'check',id:h.id,date,checked:!htChecked(h,date,htData.checks)});
  if(action==='archive'&&h)await htWrite({action:'archive',id:h.id});
  if(action==='legacy'&&['habit','care'].includes(el.dataset.kind)&&date<=today())await htLegacyWrite({action:el.dataset.kind,index:Number(el.dataset.index)},date,book.revision)
 }finally{saving=false}
}
