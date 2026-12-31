let loData=null,loError='',loReading=0,loMode='',loGroup=loGroups[0],loQuery='',loReview=false,loReviewWeek='';
const loAllowed=()=>loRole(state.member.role);
function loAvailable(){
 return loTools.filter(t=>loToolRole(t,state.member.role)&&(!['finance','care','health'].includes(t[0])||!!state[t[0]])&&(t[0]!=='journey'||!!state.travel)&&(t[0]!=='india'||iaAccess())&&(t[0]!=='security'||scAllowed()));
}
function loPrefs(){
 const p=state.reminders?.lifeOS||{},allowed=new Set(loAvailable().map(x=>x[0]));
 return {mode:loModes.includes(p.mode)?p.mode:'Today',pins:(Array.isArray(p.pins)?p.pins:loDefaultPins).filter(k=>allowed.has(k)).slice(0,6)};
}
function loLeave(){loData=null;loError='';loReading++;loMode='';loQuery='';loGroup=loGroups[0];loReview=false;loReviewWeek=''}
async function loLoad(render=true){
 if(!loAllowed()||page!=='life-os')return;
 const seq=++loReading,year=Math.max(2027,Number(today().slice(0,4)));
 try{const data=await api('executive?days=7&review=1&year='+year);if(seq!==loReading||page!=='life-os'||!loAllowed())return;loData=data;loError=''}
 catch(e){if(seq!==loReading||page!=='life-os')return;loData=null;loError=e.message}
 if(render&&!modal.innerHTML)draw()
}
const loBtn=(name,a,key='',cls='',extra='')=>button(name,'lo-'+a,'data-key="'+esc(key)+'" '+extra,cls);
const loNav=(id,label,cls='')=>loBtn(esc(label),'open',id,cls);
function loTool(t,pinned=false){
 return '<button type="button" class="lo-tool" data-action="lo-open" data-key="'+esc(t[0])+'"><span class="lo-tool-icon">'+lineIcon(t[4],23)+'</span><span><b>'+esc(t[1])+'</b>'+(pinned?'':'<small>'+esc(t[3])+'</small>')+'</span></button>';
}
function loMetric(label,value,detail,tool){
 return '<button class="lo-metric" type="button" data-action="lo-open" data-key="'+esc(tool)+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></button>';
}
function loSection(title,body,action=''){return '<section class="card lo-section"><div class="lo-head"><h2>'+esc(title)+'</h2>'+action+'</div>'+body+'</section>'}
function loAgenda(at){
 const source=dySources();
 return Array.from({length:7},(_,i)=>{const date=exShift(at,i);return {date,items:dyRows(source,date)}});
}
function loTodayPanel(agenda,at){
 const items=agenda[0].items,rows=items.slice(0,4);
 return loSection('Today’s shared agenda',rows.length?rows.map(x=>'<div class="lo-list"><div class="lo-time">'+esc(x.time?twelve(x.time):'Anytime')+'</div><div><b>'+esc(x.title)+'</b><p class="small">'+esc(x.label+(x.name?' · '+x.name:'')+(x.preview?' · projected':''))+'</p></div></div>').join('')+'<p class="small">'+items.length+' visible agenda occurrences today.</p>':'<p class="muted">No open dated shared agenda items today.</p>',loNav('today','Open agenda'));
}
function loWeekPanel(agenda){
 const max=Math.max(1,...agenda.map(x=>x.items.length));
 return loSection('Next seven days', '<div class="lo-week">'+agenda.map(x=>'<div><span>'+esc(formatDate(x.date))+'</span><div class="lo-track"><i style="width:'+Math.round(x.items.length/max*100)+'%"></i></div><b>'+x.items.length+'</b></div>').join('')+'</div><p class="small">Visible agenda occurrences include projected repeating plans. Other calendars may contain additional commitments.</p>',loNav('week','Family week'));
}
function loPriorityPanel(d,mode){
 const rows=loUniquePriorities(erObligations(d),mode);
 const detail=rows.map(x=>'<div class="lo-priority"><span class="lo-num '+(x.label==='Overdue'?'late':x.label==='Today'||x.label==='Review now'?'urgent':'')+'">'+x.count+'</span><div><b>'+esc(x.title)+'</b><p class="small">'+esc(x.label+' · '+x.scope)+'</p></div>'+pnav('Review',x.route)+'</div>').join('');
 return loSection('Review priorities',detail||'<p class="muted">No matching dated obligations in the included records.</p>'+'<p class="small">Add dates to tasks and goals to make them visible here.</p>',loNav('weekly-review','All alerts'))+'';
}
function loMetrics(d,mode,agenda){
 const ready=!!loData,at=d.at,missing='—',n=x=>ready?String(x??0):missing;
 if(mode==='Today')return [
  loMetric('Shared agenda',String(agenda[0].items.length),'Visible occurrences today','today'),
  loMetric('Personal tasks',n(d.upcoming?.tasks?.today),'Open today','task-center'),
  loMetric('Focus actions',n(d.upcoming?.focus?.today),'Open today','coach'),
  loMetric('Past 7-day execution',ready?exPercent(d.execution.score):missing,ready?(d.execution.score===null?'Not enough recorded components':'Task, focus and habit completion'):(loError?'Private indicators unavailable':'Loading private indicators'),'executive')
 ].join('');
 if(mode==='This week')return [
  loMetric('7-day agenda',String(agenda.reduce((n,x)=>n+x.items.length,0)),'Visible occurrences','week'),
  loMetric('Personal task dates',n(ready?d.upcoming.tasks.today+d.upcoming.tasks.next7:0),'Today through +7 days','task-center'),
  loMetric('Last week score',ready?exPercent(exScore(d.weekly.now).score):missing,'Last completed Monday–Sunday','weekly-review'),
  loMetric('Study time',ready?crHours(d.weekly.now.study.minutes):missing,'Last completed week','career')
 ].join('');
 return [
  loMetric('Open career goals',n(d.career?.active),'Current career plan','career'),
  loMetric('Annual goal progress',ready?exPercent(d.annual.progress):missing,String(d.year)+' plan','life-goals'),
  loMetric('Goal target dates',n(ready?Object.values(d.upcoming.goals).reduce((a,b)=>a+b,0):0),'Overdue through +30 days','life-goals'),
  loMetric('Career target dates',n(ready?Object.values(d.upcoming.career).reduce((a,b)=>a+b,0):0),'Overdue through +30 days','career')
 ].join('');
}
function loPlanPanel(mode){
 const steps=mode==='Today'?[['action-planner','Choose focus actions','Decide what fits your time budget.'],['myday','Review your daily plan','Confirm tasks and personal priorities.'],['assistant','Check the family brief','Review timing conflicts and preparations.']]:
 mode==='This week'?[['life-review','Review the last completed week','Compare progress and record one next step.'],['action-planner','Draft the next seven days','Choose and approve a manageable plan.'],['week','Confirm family dates','Check the shared agenda before making commitments.']]:
 [['life-goals','Review annual priorities','Choose a goal or milestone to focus on.'],['career','Plan career development','Review targets and study commitments.'],['executive','Review personal progress','Compare recorded performance over time.']];
 return loSection('Plan your next step',steps.map(([id,title,detail])=>'<div class="lo-list"><span class="lo-tool-icon">'+lineIcon('routines',20)+'</span><div><b>'+esc(title)+'</b><p class="small">'+esc(detail)+'</p></div>'+loNav(id,'Open')+'</div>').join(''));
}
function loDirectory(tools){
 const results=loFilterTools(tools,loGroup,loQuery),groups=['All',...loGroups];
 return loSection('Find a tool','<form id="lo-search" class="lo-search"><label class="sr-only" for="lo-query">Search tools</label><input id="lo-query" name="query" aria-label="Search tools" placeholder="Search tasks, meals, finance…" maxlength="100" value="'+esc(loQuery)+'">'+submitBtn('Search')+(loQuery?loBtn('Clear','clear'):'')+'</form>'+
 '<div class="ht-tabs lo-filters">'+groups.map(g=>loBtn(esc(g),'group',g,loGroup===g&&!loQuery?'active':'','aria-pressed="'+(loGroup===g&&!loQuery)+'"')).join('')+'</div>'+
 '<p class="small">'+results.length+' available tool'+(results.length===1?'':'s')+(loQuery?' matching your search':'')+'</p>'+
 (results.length?'<div class="lo-directory">'+results.map(t=>loTool(t)).join('')+'</div>':'<p class="muted">No matching tools. Try another term or category.</p>'));
}
function loView(){
 if(!loAllowed())return '';
 const prefs=loPrefs(),mode=loMode||prefs.mode,at=today(),tools=loAvailable(),d=loData||{at,year:Math.max(2027,Number(at.slice(0,4)))},agenda=loAgenda(at),pins=prefs.pins.map(k=>tools.find(t=>t[0]===k)).filter(Boolean);
 const status=loData?'':loError?'<div class="notice">Private indicators could not load. Shared agenda and tools are still available. '+loBtn('Retry','refresh')+'</div>':'<p class="small muted" role="status">Loading private indicators…</p>';
 const head='<div class="lo-hero"><div><p class="lo-date">'+esc(dyAt(at))+'</p><h1>Life OS</h1><p>Plan your day, review what matters, and make progress together.</p><div class="inline lo-hero-actions">'+loNav('action-planner','Build an action plan','primary')+loNav('myday','My day')+'</div></div><div class="lo-hero-side"><span>My workspace</span><strong>'+esc(memberName())+'</strong><div>'+loBtn('Customize','customize')+loBtn('Refresh','refresh')+'</div></div></div>';
 return '<div class="lo-root">'+head+'<div class="lo-tabs" role="group" aria-label="Planning horizon">'+loModes.map(m=>loBtn(m,'mode',m,!loReview&&mode===m?'active':'','aria-pressed="'+(!loReview&&mode===m)+'"')).join('')+loBtn('Weekly life review','review','',loReview?'active':'','aria-pressed="'+loReview+'"')+'</div>'+status+(loReview?lrView(d)+'</div>':
 '<div class="lo-metrics">'+loMetrics(d,mode,agenda)+'</div>'+
 '<div class="lo-grid">'+loPriorityPanel(d,mode)+(mode==='Long term'?fgLifePanel():'')+(mode==='Today'?loTodayPanel(agenda,at):loWeekPanel(agenda))+loPlanPanel(mode)+loSection('Pinned tools',pins.length?'<div class="lo-pins">'+pins.map(t=>loTool(t,true)).join('')+'</div>':'<p class="muted">No pinned tools. Choose shortcuts in Customize.</p>',loBtn('Edit pins','customize'))+'</div>'+
 loDirectory(tools)+'<p class="small lo-foot">Private performance indicators use your own records. Shared metrics reflect only authorized records; counts can overlap. No medical or financial assessment, automatic scheduling, or external sharing is performed.</p></div>');
}
function loCustomize(){
 const p=loPrefs(),tools=loAvailable(),home=state.reminders?.home?.start==='life-os';
 modalOpen('Customize Life OS','<form id="lo-preferences" data-version="'+esc(state.reminders?.revision||'new')+'" class="form-grid">'+
 pselect('mode','Default planning horizon',loModes,p.mode,true)+'<label class="span2 rm-check"><input type="checkbox" name="home" '+(home?'checked':'')+'><span>Open Life OS when I launch Family HQ</span></label><p class="small span2">If turned off after choosing Life OS, My Day becomes your start page. Other start-page choices remain unchanged.</p>'+
 '<div class="span2"><h3>Pin up to six tools</h3><div class="lo-pick">'+tools.map(t=>rmCheck('pins',t[1],p.pins.includes(t[0]),'value="'+esc(t[0])+'"')).join('')+'</div></div><div class="span2 inline pend"><output aria-live="polite"></output>'+submitBtn('Save preferences')+'</div></form>');
 const f=document.getElementById('lo-preferences');if(!f)return;
 f.onchange=()=>{const n=new FormData(f).getAll('pins').length;f.querySelector('output').textContent=n+' / 6 selected';for(const x of f.querySelectorAll('input[name=pins]'))x.disabled=n>=6&&!x.checked};f.onchange();
}
async function loSubmit(form,fd,v){
 if(!loAllowed())return;
 if(form.id==='lo-reflection'){await rmWrite({action:'life-review',week:form.dataset.week,focus:v.focus,win:v.win,obstacle:v.obstacle,step:v.step},form.dataset.version);toast('Private weekly reflection saved.');return}
 if(form.id==='lo-search'){loQuery=String(v.query||'').slice(0,100).trim();draw();return}
 if(form.id==='lo-preferences'){await rmWrite({action:'life-os',mode:v.mode,pins:fd.getAll('pins'),home:!!v.home},form.dataset.version);loMode='';draw();toast('Life OS preferences saved.')}
}
async function loAction(action,el){
 if(!loAllowed())return;const k=el.dataset.key;
 if(action==='review'){loReview=true;draw();return}
 if(action==='review-week'&&lrWeeks().some(w=>w.span.start===k)){loReviewWeek=k;draw();return}
 if(action==='reflect')return lrReflection(k);
 if(action==='remove-reflection'&&(state.reminders?.lifeReviews||[]).some(r=>r.week===k)){
  if(!saving&&confirm('Remove this private weekly reflection? Your source records will not change.')){saving=true;try{await rmWrite({action:'remove-life-review',week:k});toast('Reflection removed.')}finally{saving=false}}return
 }
 if(action==='customize')return loCustomize();
 if(action==='mode'&&loModes.includes(k)){loReview=false;loMode=k;draw();return}
 if(action==='group'&&['All',...loGroups].includes(k)){loGroup=k;loQuery='';draw();return}
 if(action==='clear'){loQuery='';draw();return}
 if(action==='refresh'){if(!saving){saving=true;try{await refresh()}finally{saving=false}}return}
 if(action!=='open'||!loAvailable().some(t=>t[0]===k))return;
 if(k==='life-review'){loReview=true;draw();window.scrollTo(0,0);return}
 if(k==='action-planner'){coTab='Action planner';return navigate('coach')}
 if(k==='weekly-review'){exMode='Weekly review & alerts';return navigate('executive')}
 if(k==='family-goals')return fgOpen();
 if(k==='workflows')return rmGo('Workflows');
 if(k==='automations')return rmGo();
 return navigate(k)
}
