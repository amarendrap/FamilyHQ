// Career planner: verified official references are suggestions, never claimed credentials.
let crData=null,crError='',crSeq=0,crTab='Overview',crFilter='All';
const crTypes=['Certification','Leadership','Technical','Career'];
const crStatuses=['Planned','In progress','Exam booked','Completed','Paused'];
const crRoadmap=[
 {title:'AI Transformation Leader',provider:'Microsoft',kind:'Certification',track:'Leadership first',detail:'AI adoption, business value, responsible AI and change leadership.',url:'https://learn.microsoft.com/en-us/credentials/certifications/ai-transformation-leader/'},
 {title:'Generative AI Leader',provider:'Google Cloud',kind:'Certification',track:'Leadership first',detail:'Business applications of generative AI and strategies for adoption.',url:'https://cloud.google.com/learn/certification/generative-ai-leader'},
 {title:'AWS Certified AI Practitioner',provider:'AWS',kind:'Certification',track:'Cloud foundations',detail:'Foundational AI, ML, generative AI and AWS use cases.',url:'https://aws.amazon.com/certification/certified-ai-practitioner/'},
 {title:'Generative AI Engineer Associate',provider:'Databricks',kind:'Certification',track:'Hands-on specialization',detail:'Build and evaluate RAG applications, governance and deployment. Hands-on preparation recommended.',url:'https://www.databricks.com/learn/certification/genai-engineer-associate'},
 {title:'Enterprise AI quality strategy',provider:'Self-directed',kind:'Leadership',track:'QE leadership',detail:'Create an AI adoption plan, governance gates, success measures and team development roadmap.'},
 {title:'AI-assisted QE automation pilot',provider:'Self-directed',kind:'Technical',track:'QE leadership',detail:'Pilot test generation, coverage validation and evaluation with synthetic or approved test data.'},
 {title:'API and authentication quality blueprint',provider:'Self-directed',kind:'Technical',track:'QE leadership',detail:'Build a reusable API, identity, passkey, risk and security testing blueprint.'},
 {title:'Leadership portfolio and career plan',provider:'Self-directed',kind:'Career',track:'QE leadership',detail:'Capture measurable outcomes, coaching goals and leadership development milestones without confidential employer data.'}
];
function crLeave(){crData=null;crError='';crSeq++}
async function crLoad(render=true){
 if(page!=='career'||!pdAllowed())return;
 const seq=++crSeq;
 try{const x=await api('career');if(seq!==crSeq||page!=='career')return;crData=x;crError=''}
 catch(e){if(seq!==crSeq||page!=='career')return;crData=null;crError=e.message}
 if(render&&!modal.innerHTML)draw()
}
function crShift(d,n){const x=new Date(d+'T12:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
function crMinutes(sessions,from,to){return sessions.filter(s=>s.date>=from&&s.date<=to).reduce((n,s)=>n+s.minutes,0)}
function crHours(m){return Math.floor(m/60)+'h '+m%60+'m'}
function crStats(data,at){
 const w=pdMonday(at),goals=data.goals,completed=goals.filter(g=>g.status==='Completed').length;
 return {w,completed,active:goals.filter(g=>!['Completed','Paused'].includes(g.status)).length,minutes:crMinutes(data.sessions,w,at),due:goals.filter(g=>g.due&&g.status!=='Completed'&&g.status!=='Paused'&&g.due<=crShift(at,30)).sort((a,b)=>a.due.localeCompare(b.due)),certs:goals.filter(g=>g.kind==='Certification'&&g.status==='Completed').length}
}
function crBar(p){return '<div class="cr-bar" role="progressbar" aria-valuenow="'+p+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+p+'%"></i></div>'}
function crGoal(g,at){
 const status=g.status==='Completed'?'complete':g.due&&g.due<at&&g.status!=='Paused'?'late':'';
 return '<article class="cr-goal"><div class="cr-goal-top"><div><span class="small">'+esc(g.kind+(g.provider?' · '+g.provider:''))+'</span><h3>'+esc(g.title)+'</h3></div><span class="cr-tag '+status+'">'+esc(g.status)+'</span></div><div class="cr-line"><span class="small">'+(g.due?'Target '+esc(formatDate(g.due)):'No target date')+'</span><strong>'+g.progress+'%</strong></div>'+crBar(g.progress)+(g.notes?'<p class="cr-notes">'+esc(g.notes)+'</p>':'')+'<div class="inline">'+button('Edit goal','cr-edit','data-id="'+esc(g.id)+'"')+button('Log study','cr-log','data-id="'+esc(g.id)+'"')+'</div></article>'
}
function crView(){
 const header=intro('Career & learning','Your private professional development planner for AI, quality engineering and leadership.',button('Add goal','cr-add','','primary')+button('Log study','cr-log'),'Personal planner');
 if(!crData)return header+'<div class="card">'+esc(crError||'Loading career planner…')+(crError?button('Retry','cr-reload'):'')+'</div>';
 const d=crData,at=d.at||today(),s=crStats(d,at),pct=Math.min(100,Math.round(s.minutes/d.weeklyMinutes*100));
 const tabs=['Overview','My goals','Certification roadmap','Study log'];
 let body=header+'<div class="cr-metrics">'+[['Active goals',s.active],['Completed goals',s.completed],['Completed credentials',s.certs],['Study this week',crHours(s.minutes)]].map(([l,v])=>'<section class="card"><span class="small">'+l+'</span><strong>'+v+'</strong></section>').join('')+'</div><div class="ht-tabs">'+tabs.map((t,i)=>button(t,'cr-tab','data-index="'+i+'" aria-pressed="'+(crTab===t)+'"',crTab===t?'active':'')).join('')+'</div>';
 if(crTab==='Overview'){
  body+='<div class="cr-grid"><section class="card"><div class="card-head"><h2>Weekly study target</h2>'+button('Set target','cr-target')+'</div><div class="cr-line"><strong>'+crHours(s.minutes)+' of '+crHours(d.weeklyMinutes)+'</strong><span>'+pct+'%</span></div>'+crBar(pct)+'<p class="small">Week of '+esc(formatDate(s.w))+' · based on study minutes you record.</p><h3>Study time · last 4 weeks</h3>';
  for(let i=3;i>=0;i--){const start=crShift(s.w,-7*i),mins=crMinutes(d.sessions,start,crShift(start,6));body+='<div class="cr-trend"><div class="cr-line"><span>'+esc(formatDate(start))+'</span><b>'+crHours(mins)+'</b></div>'+crBar(Math.min(100,Math.round(mins/d.weeklyMinutes*100)))+'</div>'}
  body+='</section><section class="card"><h2>Upcoming & overdue goals</h2><p class="small">Open targets due within 30 days, including overdue.</p>'+(s.due.length?s.due.map(g=>'<div class="cr-list-row"><div><b>'+esc(g.title)+'</b><p class="small '+(g.due<at?'cr-late':'')+'">'+(g.due<at?'Overdue · ':'')+esc(formatDate(g.due))+'</p></div>'+button('Edit','cr-edit','data-id="'+esc(g.id)+'"')+'</div>').join(''):'<p class="muted">No upcoming target dates.</p>')+'</section></div><section class="card"><div class="card-head"><h2>Priority development plan</h2>'+button('Explore roadmap','cr-tab','data-index="2"')+'</div><div class="cr-grid">'+(d.goals.filter(g=>['Planned','In progress','Exam booked'].includes(g.status)).slice(0,6).map(g=>crGoal(g,at)).join('')||'<p class="muted">Choose a suggested credential or add your first leadership goal.</p>')+'</div></section>';
 }else if(crTab==='My goals'){
  const list=d.goals.filter(g=>crFilter==='All'||g.kind===crFilter);
  body+='<section class="card"><div class="card-head"><h2>My development goals</h2>'+button('Add goal','cr-add','','primary')+'</div><div class="ht-tabs">'+['All',...crTypes].map((t,i)=>button(t,'cr-filter','data-index="'+i+'" aria-pressed="'+(crFilter===t)+'"',crFilter===t?'active':'')).join('')+'</div><div class="cr-grid">'+(list.length?list.map(g=>crGoal(g,at)).join(''):'<p class="muted">No goals in this view.</p>')+'</div></section>';
 }else if(crTab==='Certification roadmap'){
  body+='<section class="card"><h2>Suggested 2027 roadmap</h2><p>Start with business AI leadership, then choose a cloud foundation and deepen practical QE or agent-building skills. Add only the goals that fit your role.</p><p class="small">Provider credentials checked December 29, 2026. Check the official page for current availability, fees, prerequisites and exam changes. Courses and exams may cost money; these are not claimed as free certificates.</p><div class="cr-grid">'+crRoadmap.map((g,i)=>'<article class="cr-goal"><span class="small">'+esc(g.track+' · '+g.provider)+'</span><h3>'+esc(g.title)+'</h3><p>'+esc(g.detail)+'</p><div class="inline">'+(g.url?'<a class="btn" href="'+g.url+'" target="_blank" rel="noopener noreferrer">Official details</a>':'')+button('Add to my plan','cr-template','data-index="'+i+'"','primary')+'</div></article>').join('')+'</div></section>';
 }else{
  const all=[...d.sessions].sort((a,b)=>b.date.localeCompare(a.date));
  body+='<section class="card"><div class="card-head"><h2>Study history</h2>'+button('Log session','cr-log','','primary')+'</div><p class="small">Record completed learning, practice, reading and project work. Sessions are private.</p>'+(all.length?all.map(x=>'<div class="cr-list-row"><div><b>'+esc(d.goals.find(g=>g.id===x.goalId)?.title||'General learning')+'</b><p class="small">'+esc(formatDate(x.date))+' · '+crHours(x.minutes)+'</p>'+(x.notes?'<p class="cr-notes">'+esc(x.notes)+'</p>':'')+'</div>'+button('Remove','cr-remove','data-id="'+esc(x.id)+'"','subtle')+'</div>').join(''):'<p class="muted">No recorded study sessions yet.</p>')+'</section>';
 }
 return body+'<p class="small cr-foot">Career records are private to your signed-in profile and excluded from household reports and shared backups. Study time is self-reported; progress is your own estimate, not an exam score.</p>';
}
function crSelect(name,label,options,value){return '<label class="labelled"><span>'+esc(label)+'</span><select name="'+name+'">'+options.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>'}
function crForm(g=null,t=null){
 const x=g||t||{},f=g?'Edit development goal':'Add development goal';
 modalOpen(f,'<form id="cr-goal-form" class="form-grid" data-id="'+esc(g?.id||'')+'" data-revision="'+crData.revision+'">'+pfield('title','Goal or credential',x.title||'','text','required maxlength="120"',true)+pfield('provider','Provider',x.provider||'','text','maxlength="80"')+crSelect('kind','Type',crTypes.map(s=>[s,s]),x.kind||'Certification')+crSelect('status','Status',crStatuses.map(s=>[s,s]),x.status||'Planned')+pfield('progress','Progress (%)',x.progress||0,'number','required min="0" max="100" step="1"')+pfield('due','Target date',x.due||'','date','',true)+'<label class="labelled span2"><span>Milestones, learning plan or evidence</span><textarea name="notes" maxlength="1500" rows="4">'+esc(x.notes||t?.detail||'')+'</textarea></label><p class="small span2">Set status to Completed only when progress is 100%. Do not add confidential employer information.</p><div class="span2 modal-foot"><div></div><div>'+button('Cancel','close')+submitBtn('Save goal')+'</div></div></form>');
}
function crLogForm(id=''){
 modalOpen('Log study session','<form id="cr-log-form" class="form-grid" data-revision="'+crData.revision+'">'+crSelect('goalId','Goal',[['','General learning'],...crData.goals.map(g=>[g.id,g.title])],id)+pfield('date','Date',crData.at,'date','required max="'+crData.at+'"')+pfield('minutes','Minutes studied',30,'number','required min="1" max="720"',true)+'<label class="labelled span2"><span>What did you learn?</span><textarea name="notes" maxlength="300" rows="3"></textarea></label><div class="span2 modal-foot"><div></div><div>'+button('Cancel','close')+submitBtn('Save session')+'</div></div></form>');
}
async function crWrite(change,version=crData.revision){await api('career','POST',change,String(version));modal.innerHTML='';await crLoad();toast('Career plan updated.')}
async function crSubmit(form,v){
 if(form.id==='cr-goal-form')return crWrite({action:form.dataset.id?'edit':'add',id:form.dataset.id,title:v.title,provider:v.provider,kind:v.kind,status:v.status,progress:Number(v.progress),due:v.due,notes:v.notes},form.dataset.revision);
 if(form.id==='cr-log-form')return crWrite({action:'log',goalId:v.goalId,date:v.date,minutes:Number(v.minutes),notes:v.notes},form.dataset.revision);
 if(form.id==='cr-target-form')return crWrite({action:'target',minutes:Number(v.minutes)},form.dataset.revision)
}
async function crAction(action,el){
 if(action==='reload')return crLoad();
 if(!crData)return;
 if(action==='tab'){crTab=['Overview','My goals','Certification roadmap','Study log'][Number(el.dataset.index)]||'Overview';draw();return}
 if(action==='filter'){crFilter=['All',...crTypes][Number(el.dataset.index)]||'All';draw();return}
 if(action==='add')return crForm();
 if(action==='template')return crForm(null,crRoadmap[Number(el.dataset.index)]);
 if(action==='edit'){const g=crData.goals.find(g=>g.id===el.dataset.id);if(g)return crForm(g)}
 if(action==='log')return crLogForm(el.dataset.id||'');
 if(action==='target')return modalOpen('Set weekly study target','<form id="cr-target-form" class="form-grid" data-revision="'+crData.revision+'">'+pfield('minutes','Minutes per week',crData.weeklyMinutes,'number','required min="15" max="2400" step="1"',true)+'<div class="span2">'+submitBtn('Save target')+'</div></form>');
 if(action==='remove'&&!saving&&confirm('Remove this study session from your private history?')){saving=true;try{await crWrite({action:'remove-session',id:el.dataset.id})}finally{saving=false}}
}
