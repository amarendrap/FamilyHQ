// Annual goals, quarter milestones and captured monthly reviews.
let lgData=null,lgError='',lgSeq=0,lgTab='Dashboard',lgYear=2027,lgArea='All';
const lgTemplates=[
 ['Health & wellbeing','Build a sustainable wellbeing routine','Choose a realistic routine and review consistency each month.'],
 ['Family & relationships','Make time for family connection','Plan meaningful family activities and a regular check-in.'],
 ['Career & learning','Build AI and QE leadership capability','Choose learning credentials and a practical quality engineering project.'],
 ['Finances','Review household financial priorities','Set a personal target and review progress against your own plan.'],
 ['Home & organization','Create a calmer, easier-to-manage home','Identify one zone at a time and track decluttering milestones.'],
 ['Personal growth','Develop a creative or personal skill','Choose a skill, schedule practice, and finish a project.'],
 ['Travel & experiences','Plan meaningful family experiences','Choose destinations or local experiences, set a plan and review progress.'],
 ['Community & contribution','Strengthen community involvement','Choose a volunteer or community project and record outcomes.']
];
function lgLeave(){lgData=null;lgError='';lgSeq++}
async function lgLoad(render=true){
 if(page!=='life-goals'||!pdAllowed())return;
 const seq=++lgSeq;
 try{const d=await api('life-goals');if(seq!==lgSeq||page!=='life-goals')return;lgData=d;lgError=''}
 catch(e){if(seq!==lgSeq||page!=='life-goals')return;lgData=null;lgError=e.message}
 if(render&&!modal.innerHTML)draw()
}
function lgBar(p,label){if(p===null)return '<div class="lg-bar" aria-hidden="true"></div>';return '<div class="lg-bar" role="progressbar" aria-label="'+esc(label)+'" aria-valuenow="'+(p??0)+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+(p??0)+'%"></i></div>'}
function lgStatus(g,at){return g.status==='Completed'?'complete':g.due&&g.due<at&&g.status!=='Paused'?'late':''}
function lgQuarterLabel(q){return ['Jan–Mar','Apr–Jun','Jul–Sep','Oct–Dec'][q-1]}
function lgMine(){return lgData.goals.filter(g=>g.year===lgYear)}
function lgMilestone(g,m,showGoal=false){
 const attr='data-id="'+esc(g.id)+'" data-mid="'+esc(m.id)+'"';
 return '<div class="lg-milestone"><button type="button" data-action="lg-toggle" '+attr+' class="lg-check '+(m.done?'checked':'')+'" aria-label="'+esc((m.done?'Undo ':'Complete ')+m.title)+'" aria-pressed="'+m.done+'">'+(m.done?'✓':'')+'</button><div><b class="'+(m.done?'lg-strike':'')+'">'+esc(m.title)+'</b><p class="small">'+(showGoal?esc(g.title)+' · ':'')+'Q'+m.quarter+(g.status==='Paused'?' · Paused goal':'')+'</p></div>'+button('Edit','lg-edit-milestone',attr)+'</div>';
}
function lgGoal(g,at){
 const mid=g.milestones.filter(m=>m.done).length;
 return '<article class="lg-goal"><div class="lg-card-head"><div><span class="small">'+esc(g.area)+'</span><h3>'+esc(g.title)+'</h3></div><span class="cr-tag '+lgStatus(g,at)+'">'+esc(g.status)+'</span></div><div class="cr-line"><span class="small">'+(g.due?'Target '+esc(formatDate(g.due)):'No target date')+'</span><b>'+g.progress+'%</b></div>'+lgBar(g.progress,g.title+' progress')+(g.measure?'<p class="lg-measure"><b>Success measure:</b> '+esc(g.measure)+'</p>':'')+(g.notes?'<p class="cr-notes">'+esc(g.notes)+'</p>':'')+'<div class="lg-subhead"><b>Quarterly milestones</b><span class="small">'+mid+' / '+g.milestones.length+'</span></div>'+(g.milestones.length?[...g.milestones].sort((a,b)=>a.quarter-b.quarter).map(m=>lgMilestone(g,m)).join(''):'<p class="small muted">No milestones yet.</p>')+'<div class="inline">'+button('Edit goal','lg-edit','data-id="'+esc(g.id)+'"')+button('Add milestone','lg-add-milestone','data-id="'+esc(g.id)+'"')+'</div></article>';
}
function lgView(){
 const header=intro('Life goals · '+lgYear,'Plan your year, track quarterly milestones and reflect on what matters.',button('Add goal','lg-add','','primary')+button('Export plan','lg-export',lgData?'':'disabled'));
 if(!lgData)return header+'<div class="card">'+esc(lgError||'Loading your personal plan…')+(lgError?button('Retry','lg-reload'):'')+'</div>';
 const goals=lgMine(),at=lgData.at||today(),stats=lgMetrics(lgData.goals,lgYear),reviews=lgData.reviews.filter(r=>r.year===lgYear),milestones=stats.quarters.reduce((a,q)=>a+q.total,0),finished=stats.quarters.reduce((a,q)=>a+q.done,0),tabs=['Dashboard','Annual goals','Quarterly milestones','Monthly reviews','Goal library'];
 let body=header+'<div class="lg-year"><div><b>Annual plan</b><p class="small">Your private workspace · '+lgYear+'</p></div><div class="inline">'+button('Previous year','lg-year','data-step="-1" '+(lgYear<=2026?'disabled':''))+button('Next year','lg-year','data-step="1" '+(lgYear>=2040?'disabled':''))+'</div></div><div class="lg-metrics">'+[['Annual progress',stats.progress===null?'—':stats.progress+'%'],['Goals completed',stats.completed+' / '+stats.count],['Milestones done',finished+' / '+milestones],['Monthly reviews',reviews.length+' / 12']].map(([l,v])=>'<div class="card"><span class="small">'+l+'</span><strong>'+v+'</strong></div>').join('')+'</div><div class="ht-tabs">'+tabs.map((t,i)=>button(t,'lg-tab','data-index="'+i+'" aria-pressed="'+(lgTab===t)+'"',lgTab===t?'active':'')).join('')+'</div>';
 if(lgTab==='Dashboard'){
  body+='<div class="lg-grid"><section class="card"><h2>Life areas</h2><p class="small">Average self-reported progress across non-paused goals. No goals is shown as not planned.</p>'+stats.areas.map(a=>'<div class="lg-area"><div class="cr-line"><b>'+esc(a.area)+'</b><span>'+ (a.progress===null?'Not planned':a.progress+'%')+'</span></div>'+lgBar(a.progress,a.area)+'<span class="small">'+a.completed+' of '+a.count+' goals complete</span></div>').join('')+'</section><div class="lg-stack"><section class="card"><h2>Quarterly milestones</h2><p class="small">Completed milestones, separate from goal progress.</p>'+stats.quarters.map(q=>'<div class="lg-area"><div class="cr-line"><b>Q'+q.quarter+' · '+lgQuarterLabel(q.quarter)+'</b><span>'+q.done+' / '+q.total+'</span></div>'+lgBar(q.total?Math.round(q.done/q.total*100):0,'Quarter '+q.quarter)+'</div>').join('')+button('Open milestones','lg-tab','data-index="2"')+'</section><section class="card"><h2>Target dates</h2><p class="small">Open goals with a target date, earliest first.</p>'+([...goals].filter(g=>g.due&&!['Completed','Paused'].includes(g.status)).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,8).map(g=>'<div class="cr-list-row"><div><b>'+esc(g.title)+'</b><p class="small '+(g.due<at?'cr-late':'')+'">'+(g.due<at?'Overdue · ':'')+esc(formatDate(g.due))+'</p></div>'+button('Edit','lg-edit','data-id="'+esc(g.id)+'"')+'</div>').join('')||'<p class="muted">No upcoming target dates.</p>')+'</section></div></div>';
  body+='<section class="card"><div class="card-head"><h2>Monthly reflection history</h2>'+button('Monthly reviews','lg-tab','data-index="3"')+'</div><p class="small">Review snapshots capture your plan at the time you save them, not reconstructed historical results.</p><div class="lg-month-strip">'+lgMonths.map((month,i)=>{const r=reviews.find(x=>x.month===i+1);return '<div class="lg-month '+(r?'reviewed':'')+'"><b>'+month.slice(0,3)+'</b><span>'+ (r?(r.snapshot.progress===null?'Saved':r.snapshot.progress+'%'):'—')+'</span></div>'}).join('')+'</div></section><section class="card lg-links"><h2>Related tools</h2><p class="small">Use existing trackers for your daily actions; annual goals do not duplicate their data.</p><div class="inline">'+pnav('Habits & routines','habits')+pnav('Career & learning','career')+(state.health?pnav('My health','health'):'')+(state.finance?pnav('Family finances','finance'):'')+fgBtn('Shared family goals','open')+pnav('Family plans','family')+'</div></section>';
 }else if(lgTab==='Annual goals'){
  const list=goals.filter(g=>lgArea==='All'||g.area===lgArea);
  body+='<section class="card"><div class="card-head"><h2>Annual goals</h2>'+button('Add goal','lg-add','','primary')+'</div><p class="small">Each goal has a success measure, target date, progress and optional milestones. Paused goals are excluded from summary metrics.</p><div class="ht-tabs">'+['All',...lgAreas].map((a,i)=>button(a,'lg-filter','data-index="'+i+'" aria-pressed="'+(lgArea===a)+'"',lgArea===a?'active':'')).join('')+'</div><div class="lg-grid">'+(list.length?list.map(g=>lgGoal(g,at)).join(''):'<p class="muted">No goals in this view. Add one or explore the goal library.</p>')+'</div></section>';
 }else if(lgTab==='Quarterly milestones'){
  body+='<section class="card"><h2>Quarterly roadmap</h2><p class="small">Mark milestones as completed when achieved. A checkmark does not change the goal’s own progress score.</p><div class="lg-grid">'+stats.quarters.map(q=>{const rows=goals.flatMap(g=>g.milestones.filter(m=>m.quarter===q.quarter).map(m=>[g,m]));return '<article class="lg-goal"><div class="lg-card-head"><div><h3>Q'+q.quarter+' · '+lgQuarterLabel(q.quarter)+'</h3><span class="small">'+q.done+' / '+q.total+' active milestones</span></div></div>'+lgBar(q.total?Math.round(q.done/q.total*100):0,'Quarter '+q.quarter)+(rows.length?rows.map(([g,m])=>lgMilestone(g,m,true)).join(''):'<p class="muted">No milestones in this quarter.</p>')+'</article>'}).join('')+'</div>'+button('Manage annual goals','lg-tab','data-index="1"')+'</section>';
 }else if(lgTab==='Monthly reviews'){
  body+='<section class="card"><h2>Monthly reviews</h2><p class="small">Reflect on your wins, obstacles and next steps. On each save, the review captures current goal progress. Future months unlock at the start of the month.</p><div class="lg-grid">'+lgMonths.map((month,i)=>{const r=reviews.find(x=>x.month===i+1),available=lgYear+'-'+String(i+1).padStart(2,'0')<=at.slice(0,7);return '<article class="lg-goal"><div class="lg-card-head"><h3>'+month+'</h3><span class="cr-tag '+(r?'complete':'')+'">'+(r?'Saved':available?'Ready':'Upcoming')+'</span></div>'+(r?'<p class="small">Snapshot saved '+esc(formatDate(r.saved))+' · '+(r.snapshot.progress===null?'No active goals':r.snapshot.progress+'% annual progress')+'</p>'+[['Wins',r.wins],['Challenges',r.challenges],['Next steps',r.next]].filter(x=>x[1]).map(([label,v])=>'<p class="cr-notes"><b>'+label+':</b> '+esc(v)+'</p>').join(''):'<p class="small muted">'+(available?'No reflection saved.':'Available in '+month+'.')+'</p>')+(available?button(r?'Edit review':'Write review','lg-review','data-month="'+(i+1)+'"'): '')+'</article>'}).join('')+'</div></section>';
 }else{
  body+='<section class="card"><h2>Goal library</h2><p>Start with a suggested objective and tailor the success measure, target date and milestones to your own priorities. Nothing is automatically added.</p><div class="lg-grid">'+lgTemplates.map(([area,title,measure],i)=>'<article class="lg-goal"><span class="small">'+esc(area)+'</span><h3>'+esc(title)+'</h3><p>'+esc(measure)+'</p>'+button('Customize goal','lg-template','data-index="'+i+'"','primary')+'</article>').join('')+'</div></section>';
 }
 return body+'<p class="small cr-foot">Goals and reviews are private to your profile. Progress is self-reported; paused goals ('+stats.paused+') are excluded from the aggregate. Use Export plan to keep a private copy; household backups do not include this planner.</p>';
}
function lgForm(g=null,template=null){
 const x=g||{},area=x.area||template?.[0]||lgAreas[0];
 modalOpen(g?'Edit annual goal':'Add annual goal','<form id="lg-goal-form" class="form-grid" data-year="'+lgYear+'" data-id="'+esc(g?.id||'')+'" data-revision="'+lgData.revision+'">'+pfield('title','Goal',x.title||template?.[1]||'','text','required maxlength="120"',true)+crSelect('area','Life area',lgAreas.map(a=>[a,a]),area)+crSelect('status','Status',lgStatuses.map(t=>[t,t]),x.status||'Not started')+pfield('due','Target date',x.due||'','date','min="'+lgYear+'-01-01" max="'+lgYear+'-12-31"')+pfield('progress','Progress (%)',x.progress||0,'number','required min="0" max="100" step="1"')+pfield('measure','Success measure',x.measure||template?.[2]||'','text','maxlength="240"',true)+'<label class="labelled span2"><span>Why it matters / next action</span><textarea name="notes" maxlength="1000" rows="3">'+esc(x.notes||'')+'</textarea></label><p class="small span2">Not started means 0%; Completed means 100%. Use milestones to break the goal down after saving.</p><div class="span2 modal-foot"><div>'+(g?button('Delete goal','lg-remove','data-id="'+esc(g.id)+'"','subtle'):'')+'</div><div>'+button('Cancel','close')+submitBtn('Save goal')+'</div></div></form>');
}
function lgMilestoneForm(g,m=null){
 modalOpen(m?'Edit milestone':'Add quarterly milestone','<form id="lg-milestone-form" class="form-grid" data-id="'+esc(g.id)+'" data-mid="'+esc(m?.id||'')+'" data-revision="'+lgData.revision+'"><p class="span2 small">'+esc(g.title)+'</p>'+pfield('title','Milestone',m?.title||'','text','required maxlength="120"',true)+crSelect('quarter','Quarter',[1,2,3,4].map(q=>[String(q),'Q'+q+' · '+lgQuarterLabel(q)]),String(m?.quarter||1))+'<div class="span2 modal-foot"><div>'+(m?button('Remove milestone','lg-remove-milestone','data-id="'+esc(g.id)+'" data-mid="'+esc(m.id)+'"','subtle'):'')+'</div><div>'+button('Cancel','close')+submitBtn('Save milestone')+'</div></div></form>');
}
function lgReviewForm(month){
 const r=lgData.reviews.find(x=>x.year===lgYear&&x.month===month);
 modalOpen(lgMonths[month-1]+' '+lgYear+' review','<form id="lg-review-form" class="form-grid" data-year="'+lgYear+'" data-month="'+month+'" data-revision="'+lgData.revision+'">'+[['wins','What worked / wins'],['challenges','What was challenging'],['next','Next month’s priorities']].map(([key,label])=>'<label class="labelled span2"><span>'+label+'</span><textarea name="'+key+'" maxlength="1200" rows="4">'+esc(r?.[key]||'')+'</textarea></label>').join('')+'<p class="small span2">Saving or editing this review captures your current annual goal metrics.</p><div class="span2 modal-foot"><div></div><div>'+button('Cancel','close')+submitBtn('Save review')+'</div></div></form>');
}
async function lgWrite(change,version=lgData.revision){await api('life-goals','POST',change,String(version));modal.innerHTML='';await lgLoad();toast('Life plan updated.')}
async function lgSubmit(form,v){
 if(form.id==='lg-goal-form'){lgTab='Annual goals';lgArea='All';return lgWrite({action:form.dataset.id?'edit':'add',id:form.dataset.id,year:Number(form.dataset.year),title:v.title,area:v.area,status:v.status,progress:Number(v.progress),due:v.due,measure:v.measure,notes:v.notes},form.dataset.revision)}
 if(form.id==='lg-milestone-form')return lgWrite({action:form.dataset.mid?'edit-milestone':'add-milestone',id:form.dataset.id,milestoneId:form.dataset.mid,title:v.title,quarter:Number(v.quarter)},form.dataset.revision);
 if(form.id==='lg-review-form')return lgWrite({action:'review',year:Number(form.dataset.year),month:Number(form.dataset.month),wins:v.wins,challenges:v.challenges,next:v.next},form.dataset.revision)
}
async function lgAction(action,el){
 if(action==='reload')return lgLoad();
 if(!lgData)return;
 if(action==='year'){lgYear=Math.max(2026,Math.min(2040,lgYear+Number(el.dataset.step)));lgArea='All';draw();return}
 if(action==='tab'){lgTab=['Dashboard','Annual goals','Quarterly milestones','Monthly reviews','Goal library'][Number(el.dataset.index)]||'Dashboard';draw();return}
 if(action==='filter'){lgArea=['All',...lgAreas][Number(el.dataset.index)]||'All';draw();return}
 if(action==='add')return lgForm();
 if(action==='template')return lgForm(null,lgTemplates[Number(el.dataset.index)]);
 if(action==='review'){const month=Number(el.dataset.month);if(month>=1&&month<=12&&lgYear+'-'+String(month).padStart(2,'0')<=lgData.at.slice(0,7))return lgReviewForm(month)}
 if(action==='export'){if(confirm('Download your '+lgYear+' personal goals and reviews as a plain-text JSON file? Keep the downloaded file private.'))downloadFile('Family-HQ-life-goals-'+lgYear+'.json',JSON.stringify({year:lgYear,goals:lgMine(),reviews:lgData.reviews.filter(r=>r.year===lgYear)},null,2),'application/json');return}
 const g=lgMine().find(g=>g.id===el.dataset.id);if(!g)return;
 const m=g.milestones.find(m=>m.id===el.dataset.mid);
 if(action==='edit')return lgForm(g);
 if(action==='add-milestone')return lgMilestoneForm(g);
 if(action==='edit-milestone'&&m)return lgMilestoneForm(g,m);
 if(saving)return;
 if(action==='remove'&&!confirm('Delete this goal and its milestones? Previously saved monthly snapshots remain.'))return;
 if(action==='remove-milestone'&&m&&!confirm('Remove this milestone?'))return;
 saving=true;
 try{const version=el.closest('form')?.dataset.revision||lgData.revision;
  if(action==='remove')await lgWrite({action:'remove',id:g.id},version);
  if(action==='remove-milestone'&&m)await lgWrite({action:'remove-milestone',id:g.id,milestoneId:m.id},version);
  if(action==='toggle'&&m)await lgWrite({action:'toggle-milestone',id:g.id,milestoneId:m.id,done:!m.done},version)
 }finally{saving=false}
}
