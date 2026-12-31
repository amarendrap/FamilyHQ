// Unified planning view: private tasks remain encrypted in My Day; shared tasks remain ordinary household records.
const tcModules=['routines','education','home','vehicles','smart'];
const tcStatuses=['Planned','In progress','Waiting','Done'];
let tcPrivate=[],tcReady=false,tcError='',tcSeq=0,tcFrom='',tcTo='',tcScope='All',tcStatus='Open',tcPriority='All',tcCategory='All',tcAssignee='All',tcQuery='',tcLayout='List';
function tcLeave(){tcPrivate=[];tcReady=false;tcError='';tcSeq++}
function tcDates(){return [tcFrom||dateOffset(-30),tcTo||dateOffset(60)]}
function tcRange(date,from,to){return !date||date>=from&&date<=to}
function tcRows(){
 const [from,to]=tcDates();
 const shared=state.records.filter(r=>tcModules.includes(r.module)&&allowed(r.module)&&r.status!=='Cancelled'&&tcRange(r.due,from,to)).map(r=>({id:r.id,title:r.title,due:r.due||'',time:r.time||'',minutes:Number(r.duration)||0,priority:r.priority||'Normal',status:done(r)?'Done':r.status||'Planned',category:r.category||md(r.module)[1],assignee:r.assignee||'Unassigned',scope:'Family',record:r}));
 const mine=pdAllowed()?tcPrivate.map(t=>({id:t.id,title:t.title,due:t.date,time:t.time||'',minutes:t.minutes,priority:t.priority,category:t.category||'Personal',status:t.done?'Done':t.phase||'Planned',assignee:'Me (private)',scope:'Personal',task:t})): [];
 return [...shared,...mine]
}
function tcMetrics(rows,day){
 const active=rows.filter(r=>r.status!=='Done'),next=new Date(day+'T12:00Z');next.setUTCDate(next.getUTCDate()+7);const end=next.toISOString().slice(0,10);
 return {total:rows.length,done:rows.length-active.length,open:active.length,overdue:active.filter(r=>r.due&&r.due<day).length,today:active.filter(r=>r.due===day).length,week:active.filter(r=>r.due>day&&r.due<=end).length,high:active.filter(r=>r.priority==='High').length,waiting:active.filter(r=>r.status==='Waiting').length}
}
function tcScopeRows(rows){return rows.filter(r=>tcScope==='All'||r.scope===tcScope)}
function tcVisible(rows,day){
 const q=tcQuery.trim().toLowerCase();
 return tcScopeRows(rows).filter(r=>(tcStatus==='All'||(tcStatus==='Open'?r.status!=='Done':tcStatus==='Overdue'?r.status!=='Done'&&r.due&&r.due<day:tcStatus==='Due today'?r.status!=='Done'&&r.due===day:r.status===tcStatus))&&(tcPriority==='All'||r.priority===tcPriority)&&(tcCategory==='All'||r.category===tcCategory)&&(tcAssignee==='All'||r.assignee===tcAssignee)&&(!q||[r.title,r.category,r.assignee].some(v=>String(v).toLowerCase().includes(q)))).sort((a,b)=>(a.status==='Done')-(b.status==='Done')||(a.due||'9999').localeCompare(b.due||'9999')||({High:0,Normal:1,Low:2}[a.priority]??1)-({High:0,Normal:1,Low:2}[b.priority]??1)||(a.time||'99').localeCompare(b.time||'99')||a.title.localeCompare(b.title))
}
async function tcLoad(render=true){
 if(page!=='task-center'||!allowed('routines'))return;
 const seq=++tcSeq,[from,to]=tcDates();
 if(!pdAllowed()){tcReady=true;tcPrivate=[];if(render)draw();return}
 try{
  const data=await api('task-center?from='+encodeURIComponent(from)+'&to='+encodeURIComponent(to));
  if(seq!==tcSeq||page!=='task-center')return;
  tcPrivate=data.tasks;tcReady=true;tcError=''
 }catch(e){if(seq!==tcSeq||page!=='task-center')return;tcPrivate=[];tcReady=false;tcError=e.message}
 if(render&&!modal.innerHTML)draw()
}
function tcStrip(){
 if(!allowed('routines'))return '';
 return '<section class="card tc-strip"><div><h2>Personal &amp; family tasks</h2><p class="small">Review priorities, deadlines and waiting work in one place.</p></div>'+pnav('Open task center','task-center')+'</section>'
}
function tcSelect(key,label,vals,value){
 return '<label class="labelled"><span>'+esc(label)+'</span><select id="tc-filter-'+key+'">'+vals.map(v=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'
}
function tcFilter(key,value){
 if(key==='status')tcStatus=value;
 if(key==='priority')tcPriority=value;
 if(key==='category')tcCategory=value;
 if(key==='assignee')tcAssignee=value;
}
function tcRow(r,compact=false){
 const late=r.status!=='Done'&&r.due&&r.due<today(),can=r.scope==='Personal'?pdAllowed():writable(r.record.module)&&!r.record.readOnly;
 const extra='data-id="'+esc(r.id)+'" data-scope="'+esc(r.scope)+'"'+(r.scope==='Personal'?' data-date="'+esc(r.due)+'"':'');
 const toggle=can&&(r.status!=='Done'||r.scope==='Personal')&&(!r.due||r.due<=today()||r.status==='Done')?button(r.status==='Done'?'↶':'✓','tc-toggle',extra+' aria-label="'+(r.status==='Done'?'Reopen ':'Complete ')+esc(r.title)+'"','tc-check'):'';
 return '<article class="tc-row'+(compact?' tc-compact':'')+'"><div class="tc-row-main">'+toggle+'<div class="tc-info"><button class="tc-name" data-action="tc-edit" '+extra+'>'+esc(r.title)+'</button><div class="small tc-meta">'+esc(r.scope==='Personal'?'Private · '+r.category:'Family · '+r.category)+' · '+esc(r.assignee)+'</div><div class="small">'+esc(formatDate(r.due))+(r.time?' · '+esc(twelve(r.time)):'')+(r.minutes?' · '+r.minutes+' min':'')+'</div></div></div><div class="tc-labels"><span class="pill '+(late?'red':r.status==='Waiting'?'gold':r.status==='In progress'?'blue':'')+'">'+esc(late?'Overdue · '+r.status:r.status)+'</span><span class="pill '+(r.priority==='High'?'red':'')+'">'+esc(r.priority)+'</span></div></article>'
}
function tcView(){
 const all=tcRows(),rows=tcScopeRows(all),m=tcMetrics(rows,today()),visible=tcVisible(all,today()),[from,to]=tcDates();
 const scopes=pdAllowed()?['All','Personal','Family']:['Family'];
 const cats=['All',...new Set(rows.map(r=>r.category).filter(v=>v!=='All'))],people=['All',...new Set(rows.map(r=>r.assignee).filter(v=>v!=='All'))];
 const actions=(pdAllowed()?button('New personal task','tc-new-personal','','primary'):'')+(writable('routines')?button('New family task','tc-new-shared','',''): '')+button('Date range','tc-range');
 const stats=[['Completion',m.total?Math.round(m.done/m.total*100)+'%':'0%'],['Open',m.open],['Overdue',m.overdue],['Due today',m.today],['Next 7 days',m.week],['High priority',m.high],['Waiting',m.waiting]];
 let content=intro('Task center','Manage private personal tasks and shared family responsibilities in one workspace.',actions,'Plan & organize');
 content+='<div class="tc-scope">'+scopes.map(x=>button(x,'tc-scope','data-scope="'+x+'" aria-pressed="'+(tcScope===x||!pdAllowed())+'"',tcScope===x||!pdAllowed()?'active':'')).join('')+'<span class="small">'+esc(formatDate(from))+' – '+esc(formatDate(to))+' · includes undated family tasks</span></div>';
 if(pdAllowed()&&!tcReady)content+='<div class="notice">'+esc(tcError?'Private tasks unavailable: '+tcError:'Loading your private tasks…')+' '+(tcError?button('Retry','tc-reload'):'')+'</div>';
 content+='<div class="tc-stats">'+stats.map(([label,n])=>'<section class="card"><span class="small">'+label+'</span><strong>'+n+'</strong></section>').join('')+'</div>';
 content+='<section class="card tc-filters"><label class="labelled tc-search"><span>Search tasks</span><input id="tc-search" value="'+esc(tcQuery)+'" placeholder="Search title, category or person"></label>'+tcSelect('status','Status',['Open','All','Planned','In progress','Waiting','Done','Overdue','Due today'],tcStatus)+tcSelect('priority','Priority',['All','High','Normal','Low'],tcPriority)+tcSelect('category','Category',cats,tcCategory)+tcSelect('assignee','Assigned to',people,tcAssignee)+'</section>';
 content+='<div class="tc-toolbar"><h2>'+visible.length+' matching task'+(visible.length===1?'':'s')+'</h2><div class="inline">'+['List','Board'].map(x=>button(x,'tc-layout','data-layout="'+x+'" aria-pressed="'+(tcLayout===x)+'"',tcLayout===x?'active':'')).join('')+button('Clear filters','tc-clear')+'</div></div>';
 if(!visible.length)content+='<section class="card empty"><strong>No matching tasks</strong><p>Add a private personal task or a shared family routine, or adjust your filters.</p></section>';
 else if(tcLayout==='Board')content+='<div class="tc-board">'+tcStatuses.map(status=>'<section class="card tc-column"><h3>'+status+' <span class="pill">'+visible.filter(r=>r.status===status).length+'</span></h3>'+visible.filter(r=>r.status===status).map(r=>tcRow(r,true)).join('')+'</section>').join('')+'</div>';
 else content+='<section class="card tc-list">'+visible.map(r=>tcRow(r)).join('')+'</section>';
 return content+'<p class="small tc-foot">Personal tasks are visible only to you and appear in My day on their scheduled date. Family tasks use shared routines, education, home, vehicle and smart home records. The date range can be changed; no records are copied.</p>'
}
function tcPersonalForm(r=null){
 const t=r?.task;
 modalOpen(t?'Edit personal task':'New personal task','<form id="tc-personal" class="form-grid" data-id="'+esc(t?.id||'')+'" data-date="'+esc(t?.date||'')+'" data-revision="'+esc(t?.revision??'')+'">'+
 pfield('title','Task title',t?.title||'','text','required maxlength="120"',true)+
 pfield('date','Due date',t?.date||today(),'date','required min="1900-01-01" max="2100-12-31"')+
 pfield('category','Category',t?.category||'Personal','text','maxlength="60"')+
 pfield('time','Time (optional)',t?.time||'','time')+pfield('minutes','Planned minutes',t?.minutes??30,'number','required min="0" max="1440" step="1"')+
 '<label class="labelled">Priority<select name="priority">'+options(['High','Normal','Low'],t?.priority||'Normal')+'</select></label><label class="labelled">Status<select name="status">'+options(tcStatuses,t?(t.done?'Done':t.phase):'Planned')+'</select></label>'+
 '<p class="span2 small">Only you can see this task. It is saved in your encrypted My day planner.</p><div class="span2 modal-foot"><div>'+(t?button('Delete','tc-remove','data-id="'+esc(t.id)+'" data-date="'+esc(t.date)+'"','danger'):'')+'</div><div>'+button('Cancel','close')+submitBtn('Save personal task')+'</div></div></form>')
}
async function tcWrite(date,change,revision){
 if(!pdAllowed()||page!=='task-center')return;
 await api('my-day/'+pdMonday(date),'POST',{...change,date},String(revision));modal.innerHTML='';await tcLoad();toast('Personal task updated.')
}
async function tcSubmit(form,v){
 if(form.id==='tc-range-form'){
  const n=(Date.parse(v.to)-Date.parse(v.from))/86400000;
  if(!Number.isFinite(n)||n<0||n>120)throw Error('Choose a range of up to 121 days.');
  tcFrom=v.from;tcTo=v.to;tcPrivate=[];tcReady=false;modal.innerHTML='';draw();await tcLoad();return
 }
 if(form.id!=='tc-personal'||!pdAllowed())return;
 const id=form.dataset.id,date=v.date,original=form.dataset.date;
 const revision=id?form.dataset.revision:(await api('my-day/'+pdMonday(date))).revision;
 const change={action:'task',id,title:v.title,time:v.time||'',minutes:Number(v.minutes),category:v.category,priority:v.priority,status:v.status};
 if(id&&original!==date){
  const targetRevision=pdMonday(original)===pdMonday(date)?Number(revision):(await api('my-day/'+pdMonday(date))).revision;
  await api('task-center','POST',{...change,from:original,to:date,targetRevision},String(revision));
  modal.innerHTML='';await tcLoad();toast('Personal task rescheduled.')
 }else await tcWrite(date,change,revision)
 if(!tcRange(date,...tcDates()))toast('Saved outside the selected range. Change the date range to view it.')
}
async function tcAction(action,el){
 if(page!=='task-center'||!allowed('routines'))return;
 if(action==='scope'){tcScope=el.dataset.scope;tcCategory='All';tcAssignee='All';draw();return}
 if(action==='layout'){tcLayout=el.dataset.layout;draw();return}
 if(action==='clear'){tcQuery='';tcScope='All';tcStatus='Open';tcPriority=tcCategory=tcAssignee='All';draw();return}
 if(action==='reload')return tcLoad();
 if(action==='range'){const [from,to]=tcDates();modalOpen('Task date range','<form id="tc-range-form" class="form-grid">'+pfield('from','From',from,'date','required min="1900-01-01" max="2100-12-31"')+pfield('to','To',to,'date','required min="1900-01-01" max="2100-12-31"')+'<p class="span2 small">Choose up to 121 days. Undated family tasks remain visible.</p><div class="span2">'+submitBtn('Apply date range')+'</div></form>');return}
 if(action==='new-personal'&&pdAllowed())return tcPersonalForm()
 if(action==='new-shared'&&writable('routines'))return editForm('routines',null,{due:today(),category:'Family tasks',duration:'30',priority:'Normal'});
 const r=tcRows().find(t=>t.id===el.dataset.id&&(el.dataset.scope?t.scope===el.dataset.scope:t.scope==='Personal')&&(!el.dataset.date||t.due===el.dataset.date));
 if(!r)return;
 if(action==='edit')return r.scope==='Personal'?tcPersonalForm(r):editForm(r.record.module,r.record);
 if(action==='toggle'&&r.scope==='Family'){
  if(!writable(r.record.module)||r.record.status==='Done'||r.record.readOnly)return;
  if(r.record.repeat!=='None'&&!confirm('Complete this shared task and schedule its next occurrence?'))return;
  return act('complete',{dataset:{id:r.id}})
 }
 if(!pdAllowed()||r.scope!=='Personal'||saving)return;
 if(action==='remove'&&!confirm('Delete this private personal task?'))return;
 saving=true;
 try{
  if(action==='toggle')await tcWrite(r.due,{action:'task-status',id:r.id,status:r.status==='Done'?'Planned':'Done'},r.task.revision);
  if(action==='remove')await tcWrite(r.due,{action:'remove',id:r.id},r.task.revision)
 }finally{saving=false}
}
