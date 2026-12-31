let coData=null,coError='',coSeq=0,coTab='Today',coWeek='';
const coTabs=['Today','Weekly action plan','Accountability','AI coaching','Action planner'];
function coLeave(){coData=null;coError='';coSeq++;coWeek='';apReset()}
async function coLoad(render=true){
 if(page!=='coach'||!pdAllowed())return;
 const seq=++coSeq;
 try{const d=await api('coach');if(seq!==coSeq||page!=='coach')return;coData=d;coError=''}
 catch(e){if(seq!==coSeq||page!=='coach')return;coData=null;coError=e.message}
 if(render&&!modal.innerHTML)draw()
}
function coModule(source){return {tasks:'task-center',habits:'habits',career:'career',goals:'life-goals'}[source]}
function coLink(source){const page=coModule(source);return page?pnav('Open '+coSources[source],page):''}
function coRow(a,at){
 const attr='data-id="'+esc(a.id)+'"';
 return '<div class="co-action"><button type="button" class="lg-check '+(a.done?'checked':'')+'" data-action="co-toggle" '+attr+' aria-pressed="'+a.done+'" aria-label="'+esc((a.done?'Undo ':'Complete ')+a.title)+'" '+(a.date>at?'disabled':'')+'>'+(a.done?'✓':'')+'</button><div><b class="'+(a.done?'lg-strike':'')+'">'+esc(a.title)+'</b><p class="small">'+esc(coSources[a.source]||'Personal action')+' · '+a.minutes+' min</p></div>'+button('Edit','co-edit',attr)+'</div>';
}
function coSuggestion(x,at,actions){
 const saved=actions.some(a=>a.date===at&&a.key===x.key);
 return '<article class="co-suggestion"><span class="small">'+esc(coSources[x.source])+'</span><h3>'+esc(x.title)+'</h3><p>'+esc(x.reason)+'</p><div class="co-suggestion-foot"><span class="small">'+x.minutes+' min suggested</span><div class="inline">'+coLink(x.source)+button(saved?'Added today':'Plan action','co-suggest','data-key="'+esc(x.key)+'" '+(saved?'disabled':''),'primary')+'</div></div></article>';
}
function coView(){
 const header=intro('Personal coach','Choose what matters today, turn suggestions into a manageable plan, and review your progress.',button('Add action','co-add','','primary')+button('Ask ChatGPT','co-ai'));
 if(!coData)return header+'<section class="card">'+esc(coError||'Loading your personal plan…')+(coError?button('Retry','co-reload'):'')+'</section>';
 const d=coData,s=d.signals,at=d.at,week=pdMonday(at),selected=coWeek||week,dayActions=d.actions.filter(x=>x.date===at),daily=coActionStats(d.actions,at,at,at),weekly=coActionStats(d.actions,week,coShift(week,6),at);
 const tabs=coTabs;
 let body=header+'<div class="co-metrics">'+[['Today’s focus actions',daily.done+' / '+daily.scheduled],['This week completed',weekly.done+' / '+weekly.elapsed],['Custom habits today',s.habitsDone+' / '+s.habitsDue],['Study time this week',crHours(s.studyMinutes)+' / '+crHours(s.studyTarget)]].map(([l,v])=>'<section class="card"><span class="small">'+l+'</span><strong>'+v+'</strong></section>').join('')+'</div><div class="ht-tabs">'+tabs.map((t,i)=>button(t,'co-tab','data-index="'+i+'" aria-pressed="'+(coTab===t)+'"',coTab===t?'active':'')).join('')+'</div>';
 if(coTab==='Today'){
  body+='<div class="co-grid"><section class="card"><div class="card-head"><div><h2>My three focus actions</h2><p class="small">'+esc(formatDate(at))+' · '+daily.minutes+' planned minutes</p></div>'+button('Add action','co-add',dayActions.length>=3?'disabled':'','primary')+'</div>'+lgBar(daily.percent,'Focus action completion')+(dayActions.length?dayActions.map(a=>coRow(a,at)).join(''):'<div class="empty"><b>Make room for what matters</b><p class="small">Add up to three small actions from the suggestions or write your own.</p></div>')+'<p class="small">Coach checkmarks track these personal commitments only; they do not change source tasks, habits or goals.</p></section><section class="card"><h2>Your planning signals</h2><div class="cr-list-row"><div><b>Personal tasks</b><p class="small">'+s.tasksToday+' open today · '+s.overdueTasks+' unfinished from the last 14 days</p><p class="small">'+s.taskMinutes+' known planned minutes today; shared events and unestimated work are not included.</p></div>'+coLink('tasks')+'</div><div class="cr-list-row"><div><b>Custom habits</b><p class="small">'+(s.habitsDue?s.habitsDone+' of '+s.habitsDue+' checked in':'No custom habits scheduled today')+'</p></div>'+coLink('habits')+'</div><div class="cr-list-row"><div><b>Career</b><p class="small">'+s.careerDue+' target dates due within 30 days or overdue</p></div>'+coLink('career')+'</div><div class="cr-list-row"><div><b>Annual goals · '+s.goalYear+'</b><p class="small">'+s.goalActive+' open goals · '+s.milestonesOpen+' open Q'+s.quarter+' milestones</p></div>'+coLink('goals')+'</div></section></div><section class="card"><h2>Recommended next actions</h2><p class="small">Rule-based suggestions from your records, prioritizing overdue tasks and upcoming deadlines. Review before adding; time estimates are not calendar availability.</p><div class="co-grid">'+d.candidates.map(x=>coSuggestion(x,at,d.actions)).join('')+'</div></section>';
 }else if(coTab==='Weekly action plan'){
  const days=Array.from({length:7},(_,i)=>coShift(selected,i)),stats=coActionStats(d.actions,selected,days[6],at);
  body+='<div class="lg-year"><div><b>'+esc(formatDate(selected))+' – '+esc(formatDate(days[6]))+'</b><p class="small">'+stats.done+' completed · '+stats.elapsed+' elapsed actions · '+stats.scheduled+' scheduled</p></div><div class="inline">'+button('Previous week','co-week','data-step="-7" '+(selected<=coShift(week,-84)?'disabled':''))+button('This week','co-week-current')+button('Next week','co-week','data-step="7" '+(selected>=coShift(week,28)?'disabled':''))+'</div></div><section class="card"><h2>Plan your week</h2><p class="small">Up to three focus actions each day. Future actions count in the plan but not completion until their date arrives.</p>'+days.map(date=>{const actions=d.actions.filter(a=>a.date===date);return '<div class="co-weekday"><div class="card-head"><div><h3>'+esc(formatDate(date))+(date===at?' · Today':'')+'</h3><p class="small">'+actions.filter(a=>a.done).length+' / '+actions.length+' · '+actions.reduce((n,a)=>n+a.minutes,0)+' planned minutes</p></div>'+button('Add action','co-add','data-date="'+date+'" '+(date<at||date>coShift(at,30)||actions.length>=3?'disabled':''))+'</div>'+(actions.length?actions.map(a=>coRow(a,at)).join(''):'<p class="small muted">No planned actions.</p>')+'</div>'}).join('')+'</section>';
 }else if(coTab==='Accountability'){
  body+='<div class="co-grid"><section class="card"><h2>Four-week focus consistency</h2><p class="small">Completed actions divided by planned actions on elapsed days. Empty weeks are not scored.</p>'+[3,2,1,0].map(i=>{const w=coShift(week,-7*i),n=coActionStats(d.actions,w,coShift(w,6),at);return '<div class="lg-area"><div class="cr-line"><b>'+esc(formatDate(w))+'</b><span>'+n.done+' / '+n.elapsed+' · '+(n.percent===null?'No plan':n.percent+'%')+'</span></div>'+lgBar(n.percent,'Consistency week '+w)+'</div>'}).join('')+'</section><section class="card"><h2>Unfinished focus actions</h2><p class="small">Past actions are not automatically rolled forward. Edit the date or remove an action if it no longer matters.</p>'+([...d.actions].filter(a=>a.date<at&&!a.done).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,20).map(a=>'<div class="co-review"><span class="small">'+esc(formatDate(a.date))+'</span>'+coRow(a,at)+'</div>').join('')||'<p class="muted">No unfinished past focus actions.</p>')+'</section></div><section class="card"><h2>Weekly reflection</h2><p>Review what was completed, choose one realistic adjustment, and decide which unfinished actions are still valuable. Record your longer reflections in your monthly life goals review.</p><div class="inline">'+pnav('Life goals','life-goals')+button('Ask ChatGPT for a review','co-ai')+'</div></section>';
 }else if(coTab==='Action planner'){
  body+=apView(d);
 }else{
  body+='<section class="card co-ai"><h2>Get an AI-assisted coaching plan</h2><p>Family HQ prepares a count-only summary of your productivity indicators. It never includes individual task or habit names, notes, health readings, financial amounts, employer information or family details automatically.</p><p>Review and edit the request before approving access for 15 minutes. Then open ChatGPT and use the existing Family HQ connector; the response returns as a private draft for your review.</p><label class="labelled"><span>Proposed request preview</span><textarea rows="10" readonly>'+esc(coPrompt(d))+'</textarea></label><div class="inline">'+button('Review ChatGPT request','co-ai','','primary')+pnav('My drafts','drafts')+'</div><p class="small">The immediate recommendations elsewhere in the coach are rule-based, not an embedded AI model. You can use the coach without sharing any request.</p></section>';
 }
 return body+'<p class="small cr-foot">Your focus actions are stored privately under your profile, separate from shared household records and existing trackers. No actions, notifications, or AI requests are created automatically.</p>';
}
function coForm(a=null,suggestion=null,date=''){
 const x=a||suggestion||{},at=coData.at,chosen=a?.date||date||at;
 modalOpen(a?'Edit focus action':'Plan a focus action','<form id="co-form" class="form-grid" data-id="'+esc(a?.id||'')+'" data-key="'+esc(suggestion?.key||'')+'" data-revision="'+coData.revision+'">'+pfield('title','Action',x.title||'','text','required maxlength="150"',true)+pfield('date','Plan date',chosen,'date','required min="'+(a?coShift(at,-90):at)+'" max="'+coShift(at,30)+'"')+pfield('minutes','Estimated minutes',x.minutes||15,'number','required min="1" max="240"')+'<p class="small span2">'+esc(suggestion?'Suggested by '+coSources[suggestion.source]+'. You can edit this action.':'Personal focus plan. Up to three actions per day.')+' Completing it does not change underlying source records.</p><div class="span2 modal-foot"><div>'+(a?button('Remove action','co-remove','data-id="'+esc(a.id)+'"','subtle'):'')+'</div><div>'+button('Cancel','close')+submitBtn('Save action')+'</div></div></form>');
}
async function coWrite(change,version=coData.revision){await api('coach','POST',change,String(version));modal.innerHTML='';await coLoad();toast('Focus plan updated.')}
async function coSubmit(form,v){if(form.id.startsWith('co-plan-'))return apSubmit(form,v);if(form.id==='co-form')return coWrite({action:form.dataset.id?'edit':'add',id:form.dataset.id,key:form.dataset.key,title:v.title,date:v.date,minutes:Number(v.minutes)},form.dataset.revision)}
async function coAction(action,el){
 if(action==='planner'){if(!pdAllowed())return;coTab='Action planner';if(page==='coach'){draw();return}return navigate('coach')}
 if(action==='reload')return coLoad();
 if(!coData)return;
 if(action==='tab'){coTab=coTabs[Number(el.dataset.index)]||'Today';draw();return}
 if(action.startsWith('plan-'))return apAction(action.slice(5));
 if(action==='week'||action==='week-current'){coWeek=action==='week-current'?'':coShift(coWeek||pdMonday(coData.at),Number(el.dataset.step));draw();return}
 if(action==='add')return coForm(null,null,el.dataset.date);
 if(action==='suggest'){const x=coData.candidates.find(x=>x.key===el.dataset.key);if(x)return coForm(null,x)}
 if(action==='ai'){await loadInbox();if(page==='coach'&&coData){if(asWaiting()){toast('An earlier ChatGPT request is pending. Finish or cancel it before creating a coaching request.');return asInstructions()}return asPrepare('custom',coPrompt(coData))}return}
 const a=coData.actions.find(a=>a.id===el.dataset.id);if(!a)return;
 if(action==='edit')return coForm(a);
 if(saving)return;
 if(action==='remove'&&!confirm('Remove this focus action from your personal plan?'))return;
 saving=true;
 try{const version=el.closest('form')?.dataset.revision||coData.revision;
  if(action==='remove')await coWrite({action:'remove',id:a.id},version);
  if(action==='toggle'&&a.date<=coData.at)await coWrite({action:'toggle',id:a.id,done:!a.done},version)
 }finally{saving=false}
}
