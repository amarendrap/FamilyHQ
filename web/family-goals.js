// The hub uses existing family board posts; personal plans are never read here.
let fgFilterStatus='All',fgFilterArea='All';
const fgItems=()=>state.board?.items||[];
const fgManage=()=>!!state.board?.parent;
const fgCanContribute=x=>state.member.role!=='viewer'&&!x.closed&&!x.archived&&x.due>=today();
const fgBtn=(label,action,id='',key='',cls='')=>button(label,'fg-'+action,'data-id="'+esc(id)+'" data-key="'+esc(key)+'" data-version="'+esc(state.board?.version||'0')+'"',cls);
const fgTemplates=[
 ['Family connection','Enjoy family outings',12,'outings'],
 ['Home & organization','Finish home organizing projects',6,'projects'],
 ['Learning & creativity','Learn and create together',10,'sessions'],
 ['Community & contribution','Volunteer together',5,'activities'],
 ['Travel & experiences','Explore new places as a family',8,'visits']
];
const fgArea=x=>fgAreas.includes(x.area)?x.area:'Other';
function fgOpen(){if(!state.board)return;bdTab='Goals & performance';bdWho='';navigate('board')}
function fgProgressBar(n,label){return lgBar(n,label)}
function fgGoalCard(x,at){
 const s=fgStatus(x,at),p=fgPercent(x),ms=x.milestones||[],done=ms.filter(m=>m.done).length;
 return '<article class="card fg-goal"><div class="fg-card-head"><div><span class="small">'+esc(fgArea(x)+' · '+x.kind)+'</span><h3>'+esc(x.title)+'</h3></div><span class="fg-tag '+(s==='Overdue'?'late':s==='Reached target'?'good':'')+'">'+esc(s)+'</span></div>'+
 '<div class="fg-goal-value"><strong>'+esc(x.total??0)+' / '+esc(x.target)+'</strong><span>'+esc(x.unit)+'</span></div>'+fgProgressBar(p,x.title+' target progress')+
 '<div class="fg-meta"><span>'+esc(formatDate(x.due))+' target</span><b>'+p+'%</b></div>'+
 (ms.length?'<p class="small">'+done+' / '+ms.length+' milestones complete</p>':'<p class="small">No milestones yet</p>')+
 '<div class="inline fg-actions">'+fgBtn('View goal','view',x.id,'','primary')+(fgCanContribute(x)?bdButton('Update my contribution','progress',x.id):'')+'</div></article>';
}
function fgSummary(m){
 return '<div class="fg-metrics">'+[
 ['Active goals',m.open,'Unclosed goals and challenges'],
 ['Targets reached',m.reached,'Includes closed goals'],
 ['Average active progress',m.average===null?'—':m.average+'%','Equal weight per goal'],
 ['Needs review',m.overdue,m.due+' more due within 30 days'],
 ['Milestones',m.milestones.done+' / '+m.milestones.total,m.milestones.overdue+' overdue'],
 ['Closed goals',m.closed,'Kept in shared history']
 ].map(([l,n,d])=>'<div class="card fg-metric"><span>'+esc(l)+'</span><strong>'+esc(n)+'</strong><small>'+esc(d)+'</small></div>').join('')+'</div>'
}
function fgAreaPanel(m){
 return '<section class="card fg-panel"><h2>Progress by area</h2><p class="small">Average of current active goal percentages, capped at 100% per goal.</p>'+m.areas.map(a=>'<div class="fg-area"><div><b>'+esc(a.area)+'</b><span>'+esc(a.progress===null?'Not planned':a.progress+'%')+'</span></div>'+fgProgressBar(a.progress,a.area+' progress')+'<small>'+a.count+' active · '+a.reached+' reached</small></div>').join('')+'</section>';
}
function fgWorkPanel(at){
 if(!fgManage())return '';
 const all=fgItems().filter(x=>x.kind==='work'&&!x.archived),active=all.filter(x=>x.status!=='Approved'),awaiting=active.filter(x=>x.status==='In review').length,late=active.filter(x=>x.due<at&&x.status!=='In review').length;
 const weeks=fgBoardWeeks(all,at),max=Math.max(1,...weeks.map(w=>w.approved));
 return '<section class="card fg-panel"><h2>Household responsibility activity</h2><p class="small">Adult-only aggregate · approved board work in the last four completed weeks.</p><div class="fg-micro"><div><b>'+active.length+'</b><span>Open</span></div><div><b>'+awaiting+'</b><span>In review</span></div><div><b>'+late+'</b><span>Overdue</span></div></div><div class="fg-week-bars">'+weeks.map(w=>'<div><span>'+esc(formatDate(w.from)+' – '+formatDate(w.to))+'</span><div class="fg-count-bar"><i style="width:'+Math.round(w.approved/max*100)+'%"></i></div><b>'+w.approved+'</b></div>').join('')+'</div><p class="small">Counts of retained approved board entries, not a completion rate or individual ranking. Non-board tasks are not counted.</p>'+bdButton('Review responsibilities','tab','Responsibilities')+'</section>';
}
function fgHub(){
 const at=today(),m=fgMetrics(fgItems(),at),list=fgFilter(fgItems(),fgFilterStatus,fgFilterArea,at);
 const due=fgItems().filter(x=>fgIsGoal(x)&&!x.archived&&!x.closed).flatMap(x=>(x.milestones||[]).filter(z=>!z.done).map(z=>({g:x,m:z}))).sort((a,b)=>a.m.due.localeCompare(b.m.due)).slice(0,6);
 return '<div class="fg-root"><div class="fg-hero"><div><h2>Family goals & performance</h2><p>Set shared objectives, celebrate milestones and review progress together.</p>'+(fgManage()?fgBtn('New shared goal','new','','','primary'):'')+'</div><div class="fg-hero-note"><strong>'+m.reached+' target'+(m.reached===1?'':'s')+' reached</strong><span>'+m.count+' shared goal'+(m.count===1?'':'s')+' across your board</span></div></div>'+
 fgSummary(m)+'<div class="fg-analytics '+(fgManage()?'':'fg-single')+'">'+fgAreaPanel(m)+(fgWorkPanel(at))+'</div><section class="card fg-panel"><h2>Upcoming milestones</h2>'+(due.length?due.map(({g,m})=>'<div class="fg-milestone"><div><b>'+esc(m.title)+'</b><p class="small">'+esc(g.title+' · '+formatDate(m.due))+'</p></div>'+fgBtn('Goal','view',g.id)+'</div>').join(''):'<p class="muted">No open shared milestones.</p>')+'</section>'+
 '<section class="card fg-filter"><div class="fg-card-head"><h2>Shared goal portfolio</h2><span class="small">'+list.length+' shown</span></div><div class="ht-tabs">'+fgStatuses.map(v=>fgBtn(esc(v),'filter','',v,fgFilterStatus===v?'active':'')).join('')+'</div><label class="labelled"><span>Goal area</span><select id="fg-area">'+options(['All',...fgAreas],fgFilterArea)+'</select></label></section>'+
 (list.length?'<div class="fg-grid">'+list.map(x=>fgGoalCard(x,at)).join('')+'</div>':'<section class="card"><p class="muted">No shared goals match this view. '+(fgManage()?'Add a goal or choose a template.':'An adult can set shared goals.')+'</p></section>')+
 (fgManage()?'<section class="card"><h2>Goal templates</h2><div class="fg-templates">'+fgTemplates.map((t,i)=>fgBtn(esc(t[1]),'template','',String(i))).join('')+'</div></section>':'')+
 '<p class="small fg-foot">Shared goals use self-reported cumulative contributions. Household members see aggregate totals and their own contribution only. Private life goals, finances, health, personal notes and individual scores are not included.</p></div>';
}
function fgDetails(x){
 const ms=x.milestones||[],history=(x.progressHistory||[]).slice(-8),p=fgPercent(x),edit=fgManage()&&!x.closed&&!x.archived;
 modalOpen(x.title,'<div class="fg-detail"><p class="small">'+esc(fgArea(x)+' · '+x.kind+' · '+fgStatus(x,today()))+'</p><h3>'+esc(x.total??0)+' / '+esc(x.target)+' '+esc(x.unit)+'</h3>'+fgProgressBar(p,x.title+' progress')+'<p class="small">Target date: '+esc(formatDate(x.due))+(x.closedDate?' · Closed '+esc(formatDate(x.closedDate)):'')+'</p>'+
 (x.note?'<p class="fg-note">'+esc(x.note)+'</p>':'')+(x.summary?'<p class="fg-note"><b>Recap:</b> '+esc(x.summary)+'</p>':'')+
 '<div class="inline">'+(fgCanContribute(x)?bdButton('Update my contribution · '+esc(x.mine??0),'progress',x.id,'primary'):'')+(edit?fgBtn('Edit goal','edit',x.id)+bdButton('Close & recap','close',x.id):'')+(fgManage()?bdButton('Archive','archive',x.id,'subtle'):'')+'</div>'+
 '<h3>Milestones</h3>'+(ms.length?[...ms].sort((a,b)=>a.due.localeCompare(b.due)).map(m=>'<div class="fg-milestone"><div><b>'+esc(m.title)+'</b><p class="small">'+esc(formatDate(m.due)+' · '+(m.done?'Completed':m.due<today()?'Overdue':'Open'))+'</p></div>'+(edit?'<div class="inline">'+fgBtn(m.done?'Undo':'Complete','toggle',x.id,m.id)+fgBtn('Edit','milestone-edit',x.id,m.id)+'</div>':'')+'</div>').join(''):'<p class="muted small">No milestones recorded.</p>')+
 (edit?fgBtn('Add milestone','milestone-add',x.id):'')+
 '<h3>Recorded progress history</h3>'+(history.length?'<div class="fg-history">'+history.map(h=>'<div><span>'+esc(formatDate(h.date))+'</span>'+fgProgressBar(Math.min(100,Math.round(h.total/x.target*100)),formatDate(h.date)+' aggregate progress')+'<b>'+esc(h.total)+' '+esc(x.unit)+'</b></div>').join('')+'</div><p class="small">Last '+history.length+' recorded dates, using the latest aggregate total for each day. Corrections may lower the total. No earlier data is reconstructed.</p>':'<p class="muted small">No recorded history yet. Future contribution updates will appear here.</p>')+'</div>');
}
function fgGoalForm(x=null,t=null){
 if(!fgManage())return;
 const locked=!!x&&(x.targetLocked||(x.progressHistory||[]).some(h=>h.total>0)||(x.total??0)>0);
 modalOpen(x?'Edit shared goal':'Create shared goal','<form id="fg-goal" class="form-grid" data-id="'+esc(x?.id||'')+'" data-version="'+esc(state.board.version)+'">'+
 '<p class="span2 small">This goal is visible to the whole Family Board, including teen and viewer accounts. Use non-sensitive shared objectives.</p>'+
 pfield('title','Goal',x?.title||t?.[1]||'','text','required maxlength="160"',true)+pselect('area','Area',fgAreas,x?fgArea(x):t?.[0]||fgAreas[0])+
 (x?'<input type="hidden" name="kind" value="'+esc(x.kind)+'">':pselect('kind','Type',['Goal','Challenge'],'Goal'))+
 pfield('target','Target',x?.target||t?.[2]||10,'number','min="1" max="100000" step="1" required '+(locked?'readonly':''))+
 pfield('unit','Unit',x?.unit||t?.[3]||'','text','required maxlength="30" '+(locked?'readonly':''))+
 pfield('due','Target date',x?.due||dateOffset(30),'date','required',true)+parea('note','Shared details',x?.note||'',3,'maxlength="900"')+
 (locked?'<p class="small span2">Target and unit stay fixed after progress is recorded, to keep history comparable.</p>':'')+
 '<div class="span2 inline">'+button('Cancel','close')+submitBtn(x?'Save goal':'Share goal')+'</div></form>');
}
function fgMilestoneForm(x,m=null){
 if(!fgManage()||x.closed)return;
 modalOpen(m?'Edit milestone':'Add milestone','<form id="fg-milestone" class="form-grid" data-id="'+esc(x.id)+'" data-key="'+esc(m?.id||'')+'" data-version="'+esc(state.board.version)+'"><p class="span2 small">'+esc(x.title)+'</p>'+
 pfield('title','Milestone',m?.title||'','text','required maxlength="120"',true)+pfield('due','Due date',m?.due||x.due,'date','required max="'+esc(x.due)+'"',true)+
 '<div class="span2 inline">'+button('Cancel','close')+submitBtn('Save milestone')+(m?fgBtn('Remove milestone','milestone-remove',x.id,m.id,'danger'):'')+'</div></form>');
}
async function fgSubmit(form,v){
 if(!fgManage())return;
 const {id,key,version}=form.dataset;
 if(form.id==='fg-goal'){await bdSend({...v,action:id?'goal-edit':'post',id},version);fgFilterStatus='All';fgFilterArea='All';draw();return}
 if(form.id==='fg-milestone')return bdSend({...v,action:key?'goal-edit-milestone':'goal-add-milestone',id,milestoneId:key},version)
}
async function fgAction(action,el){
 const {id,key,version}=el.dataset,x=fgItems().find(g=>g.id===id&&fgIsGoal(g)&&!g.archived);
 if(action==='open')return fgOpen();
 if(action==='filter'&&fgStatuses.includes(key)){fgFilterStatus=key;draw();return}
 if(action==='new')return fgGoalForm();
 if(action==='template')return fgGoalForm(null,fgTemplates[Number(key)]);
 if(!x)return;
 if(action==='view')return fgDetails(x);
 if(!fgManage()||x.closed)return;
 const m=(x.milestones||[]).find(z=>z.id===key);
 if(action==='edit')return fgGoalForm(x);
 if(action==='milestone-add')return fgMilestoneForm(x);
 if(action==='milestone-edit'&&m)return fgMilestoneForm(x,m);
 if(!m||saving||!['toggle','milestone-remove'].includes(action))return;
 if(action==='milestone-remove'&&!confirm('Remove this milestone from the shared goal? Contributions will stay unchanged.'))return;
 saving=true;try{await bdSend({action:action==='toggle'?'goal-toggle-milestone':'goal-remove-milestone',id,milestoneId:m.id,done:!m.done},version)}finally{saving=false}
}
document.addEventListener('change',e=>{if(e.target.id==='fg-area'&&['All',...fgAreas].includes(e.target.value)){fgFilterArea=e.target.value;draw()}});
function fgLifePanel(){
 const m=fgMetrics(fgItems(),today());
 return loSection('Shared family goals','<div class="fg-micro"><div><b>'+m.open+'</b><span>Active</span></div><div><b>'+m.reached+'</b><span>Targets reached</span></div><div><b>'+m.overdue+'</b><span>Overdue</span></div></div><p class="small">Goals and challenges from the Family Board, separate from your personal plan.</p>',loNav('family-goals','Family goal dashboard'));
}
