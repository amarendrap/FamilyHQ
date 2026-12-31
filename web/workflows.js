const wfAllowed=()=>loRole(state.member.role);
const wfList=()=>wfAllowed()?state.reminders?.workflows||[]:[];
const wfLabels={routines:'Routine',schedule:'Calendar',groceries:'Grocery',education:'Education'};
const wfBtn=(label,action,key='',cls='')=>rmBtn(label,'wf-'+action,key,cls);
const wfDue=(moment=rmMoment())=>wfList().map(w=>({w,s:wfStatus(w,moment.date,moment.time)})).filter(x=>['Due today','Overdue'].includes(x.s.status));
const wfPresets=[
 {title:'Sunday family reset',frequency:'Weekly',weekday:0,time:'18:00',steps:[['Review family calendar','schedule'],['Agree on chores and assignments','routines'],['Plan the weekly grocery list','routines']]},
 {title:'School morning',frequency:'Weekdays',time:'07:00',steps:[['Check school bags','routines'],['Prepare lunch','routines'],['Review assignments','education']]},
 {title:'Weekly meal planning',frequency:'Weekly',time:'17:00',steps:[['Review pantry and leftovers','routines'],['Plan family dinners','routines'],['Prepare grocery list','routines']]},
 {title:'Monthly home reset',frequency:'Monthly',time:'09:00',steps:[['Check household maintenance list','routines'],['Review supplies and restocking','routines']]},
 {title:'Trip preparation',frequency:'Manual',time:'09:00',steps:[['Review itinerary','routines'],['Check packing list','routines'],['Confirm departure timing','schedule']]}
];
function wfPreset(index){
 const p=wfPresets[index];if(!p)return null;
 let start=today();
 while(p.weekday!=null&&wfWeekday(start)!==p.weekday||p.frequency==='Weekdays'&&[0,6].includes(wfWeekday(start)))start=exShift(start,1);
 return {...p,start,steps:p.steps.map(([title,module])=>({title,module,offset:0,time:'',assignee:'',lead:0}))}
}
function wfStatusLabel(s){return ['Due today','Overdue'].includes(s.status)?'warm':s.status==='Paused'?'':'good'}
function wfDueNotice(){
 const n=wfDue().length;
 return n?'<div class="wf-notice"><div><b>'+n+' scheduled workflow'+(n===1?'':'s')+' ready to review</b><p class="small">Prepare a private draft or skip this occurrence.</p></div>'+rmNav('Open workflows','Workflows','primary')+'</div>':'';
}
function wfPage(){
 if(!wfAllowed())return '<section class="card"><p>Planning access is required.</p></section>';
 const list=wfList(),now=rmMoment(),due=wfDue(now).length,enabled=list.filter(x=>x.enabled).length;
 const cards=list.map(w=>{
  const s=wfStatus(w,now.date,now.time),next=s.slot&&w.frequency!=='Manual'?'Occurrence: '+formatDate(s.slot):s.next?'Next: '+formatDate(s.next)+' · '+twelve(w.time):w.frequency==='Manual'?'Run when needed':'No active schedule';
  return '<article class="card wf-card"><div class="wf-card-top"><div><h3>'+esc(w.title)+'</h3><p class="small">'+esc(w.frequency+(w.frequency==='Manual'?'':' · '+twelve(w.time))+' · '+w.steps.length+' steps')+'</p></div>'+rmFlag(s.status,wfStatusLabel(s))+'</div><p class="wf-next">'+esc(next)+'</p>'+
  '<div class="wf-step-summary">'+w.steps.map(x=>'<span>'+esc(x.title)+'</span>').join('')+'</div>'+
  '<div class="inline wf-actions">'+(s.slot?wfBtn('Preview draft','preview',w.id,'primary'):'')+(s.slot&&w.frequency!=='Manual'?wfBtn('Skip occurrence','skip',w.id):'')+wfBtn('Edit','edit',w.id)+wfBtn(w.enabled?'Pause':'Resume',w.enabled?'pause':'resume',w.id)+wfBtn('History','history',w.id)+(w.enabled&&w.frequency!=='Manual'?wfBtn('Calendar alarms','calendar',w.id):'')+'</div></article>';
 }).join('');
 return '<div class="wf-root"><div class="wf-hero"><div><h2>Family workflows</h2><p>Reusable plans for the responsibilities that come around again.</p>'+wfBtn('New workflow','new','','primary')+'</div><div class="wf-hero-stats"><div><strong>'+due+'</strong><span>Due for review</span></div><div><strong>'+enabled+'</strong><span>Enabled</span></div><div><strong>'+list.length+'</strong><span>Saved templates</span></div></div></div>'+
 '<section class="card wf-library"><div class="wf-section-head"><h2>Start from a template</h2></div><div class="wf-presets">'+wfPresets.map((p,i)=>wfBtn(esc(p.title),'preset',i)).join('')+'</div></section>'+
 '<div class="wf-section-head"><h2>My workflows</h2><span class="small">'+esc(rmZone())+' · '+list.length+' / 20</span></div>'+(cards?'<div class="wf-grid">'+cards+'</div>':'<section class="card"><p class="muted">No saved workflows yet. Start from a template or make your own.</p></section>')+
 '<section class="card"><h2>How it works</h2><p>Choose a trigger and up to six steps. Family HQ surfaces a due occurrence while the app is open. If a run is missed, only the latest occurrence is offered, with draft due dates starting today. Preview and prepare a private draft, then share selected steps from My drafts.</p><p class="small">Templates, run history and alert settings are private to your member profile. A prepared draft is not a completed or shared responsibility. Device alerts use existing permission and quiet hours. Calendar alarms can prompt you when the app is closed after you import them; they do not run the workflow.</p></section></div>';
}
function wfStepFields(s,i){
 const names=['',...new Set((state.members||[]).map(x=>x.name).filter(Boolean))];if(s.assignee&&!names.includes(s.assignee))names.push(s.assignee);
 return '<fieldset class="wf-fields" data-step="'+i+'"><legend>Step '+(i+1)+'</legend>'+pfield('title'+i,'Task or event',s.title||'','text','maxlength="150" placeholder="Leave blank to omit"',true)+
 '<label class="labelled"><span>Section</span><select name="module'+i+'">'+wfModules.map(m=>'<option value="'+m+'" '+(m===(s.module||'routines')?'selected':'')+'>'+wfLabels[m]+'</option>').join('')+'</select></label>'+
 pfield('offset'+i,'Days after run',s.offset??0,'number','min="0" max="6" step="1" required')+pfield('time'+i,'Time (optional)',s.time||'','time')+
 '<label class="labelled"><span>Assign to</span><select name="assignee'+i+'">'+names.map(n=>'<option value="'+esc(n)+'" '+(n===(s.assignee||'')?'selected':'')+'>'+esc(n||'Unassigned')+'</option>').join('')+'</select></label>'+
 pselect('lead'+i,'Reminder lead (days)',['0','1','3','7'],String(s.lead??0))+'</fieldset>';
}
function wfEdit(w={}){
 const steps=w.steps?.length?w.steps:[{},{}],id=w.id||'';
 modalOpen(id?'Edit workflow':'Create workflow',rmForm('wf-edit',pfield('title','Workflow name',w.title||'','text','required maxlength="100"',true)+
 pselect('frequency','Trigger',wfFrequencies,w.frequency||'Weekly')+pfield('start','First occurrence',w.start||today(),'date','required')+pfield('time','Trigger time',w.time||'09:00','time','required')+
 '<div class="span2">'+rmCheck('notify','Include due workflow in device alerts',!!w.notify)+rmTip('Manual workflows are available once per day and ignore the trigger date/time. Other triggers use household time. No background execution.')+'</div>'+
 '<div class="span2 wf-editor" id="wf-steps">'+steps.map(wfStepFields).join('')+'</div><div class="span2">'+(steps.length<6?wfBtn('Add another step','add-step'):'')+rmTip('Blank step titles are omitted. Each run prepares one-off steps; the workflow itself supplies the recurrence.')+'</div>',
 'Save workflow',id,id?wfBtn('Remove template','remove',id,'danger'):''));
}
function wfPreview(w,skip=false){
 const n=rmMoment(),s=wfStatus(w,n.date,n.time);if(!s.slot)return toast('No occurrence ready. Refresh the workflow.');
 const items=wfItems(w,n.date);
 modalOpen(skip?'Skip workflow occurrence':'Review workflow draft',rmForm(skip?'wf-skip':'wf-run',
 '<input type="hidden" name="slot" value="'+esc(s.slot)+'"><input type="hidden" name="base" value="'+esc(n.date)+'"><div class="span2"><h3>'+esc(w.title)+'</h3>'+rmTip('Occurrence: '+formatDate(s.slot)+(s.slot<n.date?' · Missed run, dates start today.':''))+
 (skip?rmTip('This occurrence will be marked skipped. No tasks or drafts will be created. The next scheduled occurrence remains available.'):'<div class="wf-preview">'+items.map(x=>'<div><b>'+esc(x.title)+'</b><span class="small">'+esc(wfLabels[x.module]+' · '+formatDate(x.due)+(x.time?' · '+twelve(x.time):'')+(x.assignee?' · '+x.assignee:' · Unassigned')+' · '+x.remind+'d reminder')+'</span></div>').join('')+'</div>'+rmTip('The inbox receives a private draft for seven days. Review and select items there before sharing.'))+'</div>',
 skip?'Confirm skip':'Prepare private draft',w.id,button('Cancel','close')));
}
function wfHistory(w){
 const list=w.history||[];
 modalOpen(w.title+' · Run history','<p class="small">Last 12 handled occurrences. A prepared draft does not mean shared tasks were saved.</p>'+(list.length?list.map(x=>'<div class="wf-history"><b>'+esc(formatDate(x.slot))+'</b><span>'+esc(x.action)+'</span><small>'+esc(fmtLocal(x.stamp))+'</small></div>').join(''):'<p class="muted">No runs recorded yet.</p>')+(list.some(x=>x.draftId)?pnav('Open My drafts','drafts'):''));
}
// Finite, DST-correct calendar exports. Never include task titles, assignees or notes by default.
function wfCalendarRows(list,range,moment=rmMoment(),zone=rmZone()){
 const events=[],skipped=[];const end=exShift(moment.date,range-1);
 for(const w of list)for(const date of wfOccurrences(w,moment.date,end)){
  if(date===moment.date&&w.time<=moment.time)continue;
  try{events.push({id:w.id,date,time:w.time,title:w.title,instant:calInstant(date,w.time,zone)})}catch{skipped.push({id:w.id,date})}
 }
 events.sort((a,b)=>a.instant-b.instant);
 return {events,skipped}
}
const wfEventTitle=(r,titles)=>titles?r.title:'Family HQ workflow review';
function wfCalendarFile(events,titles=false){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Family HQ//Workflow alarms//EN','CALSCALE:GREGORIAN','X-WR-CALNAME:Family HQ workflow alarms'];
 for(const r of events)lines.push('BEGIN:VEVENT','UID:wf-'+r.id+'-'+calDate(r.date)+'@familyhq','DTSTAMP:'+calStamp(Date.now()),'DTSTART:'+calStamp(r.instant),'DURATION:PT10M','CLASS:PRIVATE','SUMMARY:'+calSafe(wfEventTitle(r,titles)),'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0M','DESCRIPTION:Family HQ workflow review','END:VALARM','END:VEVENT');
 return lines.concat('END:VCALENDAR','').map(calFold).join('\r\n')
}
function wfCalendarPanel(id=''){
 if(!wfAllowed())return;
 const scheduled=wfList().filter(w=>w.enabled&&w.frequency!=='Manual'&&(!id||w.id===id));
 if(!scheduled.length)return toast('Enable a scheduled workflow first.');
 modalOpen('Workflow calendar alarms',rmForm('wf-calendar','<div class="span2">'+rmTip('Export future trigger times to Apple or Google Calendar with generic labels. These alarms are reminders to open Family HQ, not triggers that run a workflow.')+
 scheduled.map(w=>rmCheck('workflows',w.title,true,'value="'+esc(w.id)+'"')).join('')+'</div>'+pselect('range','Export window',['30 days','90 days'],'30 days',true)+
 '<div class="span2">'+rmCheck('titles','Include workflow names in the external calendar')+rmTip('Events are separate dated alarms, not live sync. Replace old imported copies after changing or pausing a workflow. No steps, assignees or notes are exported.')+'</div>','Preview export'));
}
let wfCalendarPreview=null;
function wfCalendarReview(ids,range,titles){
 const selected=wfList().filter(w=>ids.includes(w.id)&&w.enabled&&w.frequency!=='Manual');
 if(!selected.length)throw Error('Select at least one scheduled workflow.');
 const {events,skipped}=wfCalendarRows(selected,range);wfCalendarPreview={events,skipped,titles};
 modalOpen('Review calendar alarms','<p>'+events.length+' upcoming alarms · '+esc(rmZone())+'</p>'+rmTip((titles?'Workflow names are included.':'Only generic labels are included.')+(skipped.length?' '+skipped.length+' nonexistent local time(s) at daylight-saving changes were omitted.':'')+' Download and import into your chosen calendar, then verify notification settings.')+
 '<div class="wf-calendar-list">'+events.slice(0,12).map(r=>'<div><b>'+esc(wfEventTitle(r,titles))+'</b><span class="small">'+esc(formatDate(r.date)+' · '+twelve(r.time))+'</span></div>').join('')+(events.length>12?'<p class="small">And '+(events.length-12)+' more in the export.</p>':'')+'</div>'+
 (events.length?'<div class="inline">'+wfBtn('Download .ics','download','','primary')+wfBtn('Open first in Google Calendar','google')+'</div>':rmTip('No future alarms in this window.'))+
 '<p class="small">Calendar imports are not synchronized or automatically removed. The Google button opens only the first occurrence; confirm the calendar and alert there.</p>');
}
async function wfAction(a,el){
 if(!wfAllowed())return;const key=el.dataset.key,w=wfList().find(x=>x.id===key);
 if(a==='new')return wfEdit();if(a==='preset')return wfEdit(wfPreset(Number(key))||{});
 if(a==='add-step'){
  const box=document.getElementById('wf-steps'),n=box?.children.length||0;if(box&&n<6){box.insertAdjacentHTML('beforeend',wfStepFields({},n));if(n===5)el.disabled=true}return
 }
 if(a==='calendar')return wfCalendarPanel(key);
 if(a==='download'||a==='google'){
  const p=wfCalendarPreview;if(!p?.events.length)return;
  if(a==='download'){downloadFile('Family-HQ-workflow-alarms.ics',wfCalendarFile(p.events,p.titles),'text/calendar;charset=utf-8');return toast('Import the calendar file and confirm its alarms.')}
  const r=p.events[0],params=new URLSearchParams({action:'TEMPLATE',text:wfEventTitle(r,p.titles),dates:calStamp(r.instant)+'/'+calStamp(r.instant+600000),ctz:rmZone()});window.open('https://calendar.google.com/calendar/render?'+params.toString(),'_blank','noopener,noreferrer');return
 }
 if(!w)return;
 if(a==='edit')return wfEdit(w);if(a==='preview')return wfPreview(w);if(a==='skip')return wfPreview(w,true);if(a==='history')return wfHistory(w);
 if(!['pause','resume','remove'].includes(a)||saving)return;
 if(a==='remove'&&!confirm('Remove this template and its private run history? Existing drafts and shared tasks stay unchanged.'))return;
 saving=true;try{await rmWrite({action:a+'-workflow',id:key});toast(a==='remove'?'Workflow removed.':a==='pause'?'Workflow paused.':'Workflow resumed.')}finally{saving=false}
}
async function wfSubmit(form,fd,v){
 const id=form.dataset.id,version=form.dataset.version;
 if(form.id==='rm-wf-edit'){
  const steps=Array.from({length:6},(_,i)=>({title:v['title'+i]||'',module:v['module'+i],offset:Number(v['offset'+i]),time:v['time'+i]||'',assignee:v['assignee'+i]||'',lead:Number(v['lead'+i])})).filter(s=>s.title.trim());
  await rmWrite({action:'save-workflow',id,title:v.title,frequency:v.frequency,start:v.start,time:v.time,notify:fd.has('notify'),steps},version);toast('Private workflow saved.');return
 }
 if(form.id==='rm-wf-calendar')return wfCalendarReview(fd.getAll('workflows'),parseInt(v.range),fd.has('titles'));
 const skip=form.id==='rm-wf-skip';
 await rmWrite({action:skip?'skip-workflow':'run-workflow',id,slot:v.slot,base:v.base},version);
 if(skip)return toast('Occurrence skipped.');navigate('drafts');toast('Private workflow draft ready for review.');
}
