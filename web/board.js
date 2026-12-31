// Family board — each browser receives only its authorized slice of the board.
let bdTab='Overview',bdWho='',bdFilter='Open',bdType='',bdSearch='',bdWeek=0;
const bd=()=>state.board,bdParent=()=>bd().parent,bdWrite=()=>state.member.role!=='viewer';
const bdPeople=()=>bd().people.filter(x=>!x.archived&&x.role!=='viewer');
const bdActive=()=>bd().items.filter(x=>!x.archived);
const bdItems=k=>bdActive().filter(x=>x.kind===k&&(!bdWho||x.person===bdWho));
const bdWork=()=>sorted(bdItems('work'));
const bdOpen=()=>bdWork().filter(x=>x.status!=='Approved');
const bdItem=id=>bd().items.find(x=>x.id===id);
const bdName=x=>bd().people.find(p=>p.id===x.person)?.name||x.name||'Family';
const bdTotal=(items,key)=>items.reduce((n,x)=>n+(x[key]||0),0);
const bdButton=(label,action,id='',css='',key='')=>button(label,'bd-'+action,'data-id="'+esc(id)+'" data-key="'+esc(key)+'" data-version="'+bd().version+'"',css);
const bdAdd=(category,label,css='')=>bdButton(label||'+ '+category,'work','',css,category);
const bdHint=t=>'<p class="bd-hint">'+esc(t)+'</p>';
const bdText=s=>s?'<p class="bd-text">'+esc(s)+'</p>':'';
const bdCard=(heading,body,extra='')=>'<section class="card bd-card"><div class="bd-head"><h2>'+esc(heading)+'</h2>'+extra+'</div>'+body+'</section>';
const bdSplit=(a,b)=>'<div class="bd-split"><div class="bd-stack">'+a+'</div><div class="bd-stack">'+b+'</div></div>';
const bdPill=(s,style='')=>'<span class="pill '+style+'">'+esc(s)+'</span>';
const bdBar=(n,total)=>'<div class="bd-bar" aria-hidden="true"><i style="width:'+Math.min(100,Math.round(100*n/Math.max(1,total)))+'%"></i></div>';
const bdStats=arr=>'<div class="bd-stats">'+arr.map(([n,k])=>'<div><strong>'+esc(n)+'</strong><span>'+esc(k)+'</span></div>').join('')+'</div>';
const bdList=(a,h)=>a.length?a.map(x=>bdRow(x)).join(''):bdHint(h);
const bdWhen=x=>dateLabel(x.due)+(x.time?' · '+twelve(x.time):'');
function bdEvents(){
 return (state.board?.items||[]).filter(x=>!x.archived&&(x.kind==='work'&&x.status!=='Approved'||x.kind==='Meeting'&&!x.closed)).map(x=>({...x,board:true,assignee:x.person?bdName(x):'',module:'board',remind:1}))
}
function bdRow(x){
 const active=x.kind==='work',late=x.due<today()&&!['Approved','In review'].includes(x.status);
 const meta=[active?bdName(x):'Together',x.category||x.kind,bdWhen(x),x.minutes&&x.minutes+' min'].filter(Boolean).join(' · ');
 return '<div class="bd-row"><div class="bd-icon '+(late?'warm':'')+'">'+lineIcon(({Homework:'education',Exam:'education',Chore:'chores',Habit:'routines',Photography:'celebrations'})[x.category]||'calendar',19)+'</div><div><button type="button" class="bd-link" data-action="bd-view" data-id="'+esc(x.id)+'">'+esc(x.title)+'</button><div class="small">'+esc(meta)+'</div></div>'+bdButton(late?'Overdue':esc(x.status||'View'),'view',x.id,'bd-status '+(late?'warm':x.status==='In review'?'amber':''))+'</div>'
}
function bdOptions(rows,value){return rows.map(([key,label])=>'<option value="'+esc(key)+'"'+(key===value?' selected':'')+'>'+esc(label)+'</option>').join('')}
const bdChoices=()=>bdPeople().map(p=>[p.id,p.name+(bdPeople().some(q=>q.id!==p.id&&q.name===p.name)?' · '+(p.email||p.id.slice(-6)):'')+(p.role==='profile'?(p.connected?' · linked':' · profile'):p.mine?' · me':' · '+p.role)]);
function bdTeenShell(){
 return '<div class="bd-teen"><div class="bd-brand"><span>'+lineIcon('home',23)+' Family HQ</span><span>'+esc(memberName())+' · Teen</span></div><main>'+bdPage()+'</main></div>'
}
function bdPage(){
 if(!bdPeople().some(p=>p.id===bdWho))bdWho='';
 const tabs=bdWrite()?['Overview','Responsibilities','Study','Rewards','Together','Goals & performance','Week chart']:['Together','Goals & performance','Week chart'];
 if(!tabs.includes(bdTab))bdTab=tabs[0];
 const select=bdPeople().length>1&&!['Together','Goals & performance'].includes(bdTab)?'<select aria-label="Filter by person" id="bd-who">'+bdOptions([['',bdParent()?'Everyone':'All my work'],...bdChoices()],bdWho)+'</select>':'';
 const head=intro(bdParent()?'Family board':bdWrite()?'My board':'Family board',bdParent()?'Plan the week, share responsibilities and celebrate progress.':bdWrite()?'Your plans, study time and rewards. Shared posts live in Together.':'Read shared posts and meeting plans.',(bdParent()?bdButton('Add profile','profile'):'')+(bdWrite()?bdAdd('Chore',bdParent()?'+ Assign work':'+ Add task','primary'):''),bdParent()?'Parent view':state.member.role==='teen'?'Teen view':'Family HQ');
 const nav='<div class="bd-nav"><div>'+tabs.map(k=>bdButton(k,'tab',k,bdTab===k?'bd-selected':'')).join('')+'</div>'+select+'</div>';
 const view=({'Overview':bdOverview,'Responsibilities':bdResponsibilities,'Study':bdStudy,'Rewards':bdRewards,'Together':bdTogether,'Goals & performance':fgHub,'Week chart':bdChart})[bdTab];
 return '<div class="bd-page '+(bdTab==='Week chart'?'bd-printable':'')+'">'+head+nav+view()+'</div>'
}
function bdOverview(){
 const active=bdOpen(),review=active.filter(x=>x.status==='In review'),due=active.filter(x=>x.status!=='In review'&&x.due<=today()),qs=bdItems('question').filter(x=>!x.answer);
 const week=boardMonday(today()),end=dayPlus(week,6),finished=bdWork().filter(x=>x.finished>=week&&x.finished<=end);
 const until=active.filter(x=>x.due<=end),minutes=bdTotal(until.filter(x=>x.status!=='In review'),'minutes');
 const heading=review.length&&bdParent()?review.length+(review.length===1?' submission to review':' submissions to review'):due.length?due.length+(due.length===1?' task due':' tasks due'):'Your week at a glance';
 const hero='<section class="bd-hero"><div><div class="bd-date">'+esc(formatDate(week)+' – '+formatDate(end))+'</div><h2>'+esc(heading)+'</h2>'+bdStats([[minutes,'min left this week'],[finished.length,'completed'],[review.length,'in review']])+'</div>'+bdArt()+'</section>';
 const approvals=review.length?bdCard(bdParent()?'Review submissions':'With an adult',bdList(review,'')):'';
 const next=bdCard('Next up',bdList(active.filter(x=>x.status!=='In review').slice(0,6),'No tasks waiting. Add a responsibility to start planning.'),bdButton('See all','tab','Responsibilities','subtle'));
 const questions=qs.length?bdCard('Open questions',qs.map(bdQuestion).join('')):'';
 const logistics=bdParent()?bdCard('School & transport',bdList(active.filter(x=>boardKinds.slice(6).includes(x.category)),'Permission slips, appointments, pickups and meetings will appear here.')+'<div class="bd-actions">'+boardKinds.slice(6).map(k=>bdAdd(k)).join('')+'</div>'):bdExams();
 const people=bdPeople().filter(p=>!bdWho||p.id===bdWho);
 const workload=bdCard(bdParent()?'Workload this week':'My progress',people.map(p=>{
  const waiting=until.filter(x=>x.person===p.id),n=finished.filter(x=>x.person===p.id).length,total=n+waiting.length;
  return '<div class="bd-block"><div class="bd-head"><strong>'+esc(p.name)+'</strong><span class="small">'+n+' of '+total+' done</span></div>'+bdBar(n,total)+'<div class="bd-head"><span class="small">'+bdTotal(waiting.filter(x=>x.status!=='In review'),'minutes')+' min left · '+waiting.filter(x=>x.due<today()&&x.status!=='In review').length+' overdue</span>'+ (p.role==='profile'?bdButton(p.connected?'Linked profile':'Edit profile','profile',p.id,'subtle'):'')+'</div></div>'
 }).join('')+bdHint('Includes overdue work and the next open occurrence of repeating tasks.'));
 const starter=bdParent()&&bdPeople().length===1?bdCard('Plan for someone else',bdHint('Add a nickname to plan together on this device. A profile has no login. A Teen login requires separate Site access and approval in Settings.')+'<div class="bd-actions">'+bdButton('Add profile','profile','', 'primary')+(isAdmin()?button('Settings','navigate','data-page="settings"'):'')+'</div>'):'';
 const quick=bdCard('Quick plans','<div class="bd-actions">'+bdAdd('Homework')+bdAdd('Habit')+bdAdd('Photography','Photo milestone')+(bdParent()?bdAdd('Screen time','Screen time agreement'):'')+'</div>');
 const history=bdItems('checkin').filter(x=>x.week<week);
 const checkins=bdCard('Weekly check-in',bdItems('checkin').filter(x=>x.week===week).map(x=>'<div class="bd-block"><b>'+esc(bdName(x))+'</b> '+bdPill(x.mood)+bdText(x.title)+bdText(x.note)+bdButton('Update','checkin',x.id,'subtle')+'</div>').join('')+bdHint('Share a win and where you need help. Visible to the participant and adults.')+bdButton('Check in','checkin')+(history.length?'<details class="bd-block"><summary>Earlier check-ins</summary>'+history.map(x=>'<div class="bd-block"><b>'+esc(bdName(x)+' · '+formatDate(x.week))+'</b> '+bdPill(x.mood)+bdText(x.title)+bdText(x.note)+'</div>').join('')+'</details>':''));
 const meetings=sorted(bdActive().filter(x=>x.kind==='Meeting'&&!x.closed));
 const archive=bdParent()?bd().items.filter(x=>x.archived):[];
 return hero+bdSplit(approvals+next+questions+logistics+(meetings.length?bdCard('Family meetings',bdList(meetings,'')):'')+ (archive.length?'<details class="card"><summary>Archived items ('+archive.length+')</summary>'+archive.map(x=>'<div class="bd-head bd-block">'+esc(x.title)+bdButton('Restore','archive',x.id)+'</div>').join('')+'</details>':''),starter+workload+quick+checkins)
}
function bdArt(){
 return '<svg class="bd-art" viewBox="0 0 295 154" fill="none" aria-hidden="true"><circle cx="204" cy="77" r="68" fill="#ffdc83"/><path fill="#5ba48c" d="M0 155q65-85 137-50t160-25v75"/><path fill="#39826c" d="M60 155q120-87 235-25v25"/><g transform="rotate(-8 142 90)"><rect x="76" y="25" width="138" height="113" rx="13" fill="#113f37"/><rect x="68" y="19" width="138" height="113" rx="13" fill="#fff9ec"/><path d="M68 32q0-13 13-13h112q13 0 13 13v15H68" fill="#f59a73"/><path d="M96 11v17m83-17v17" stroke="#173e36" stroke-width="8" stroke-linecap="round"/><path d="M116 66h66m-66 21h48m-48 21h55" stroke="#bacfc5" stroke-width="6" stroke-linecap="round"/><path d="m85 65 5 5 10-11m-15 27 5 5 10-11" stroke="#227961" stroke-width="4" stroke-linecap="round"/><circle cx="92" cy="108" r="6" stroke="#f59a73" stroke-width="3"/></g><circle cx="208" cy="109" r="28" fill="#b7e5cd" stroke="#194c40" stroke-width="4"/><path d="m196 108 9 9 16-18" stroke="#185745" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="m42 36 4 12 12 4-12 4-4 12-4-12-12-4 12-4zm219 5 3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#fff2bb"/></svg>'
}
function bdMatches(){
 return bdWork().filter(x=>(bdFilter==='All'||(bdFilter==='Open'?x.status!=='Approved':x.status===bdFilter))&&(!bdType||bdType===x.category)&&[x.title,x.note,x.category,bdName(x)].join(' ').toLowerCase().includes(bdSearch.toLowerCase()))
}
function bdResponsibilities(){
 const select=(id,label,values,current)=>'<select id="bd-'+id+'" aria-label="'+label+'">'+bdOptions(values,current)+'</select>';
 return bdCard('Responsibilities','<div class="bd-filters"><input type="search" aria-label="Search work" placeholder="Search work or notes" id="bd-search" value="'+esc(bdSearch)+'">'+select('type','Filter by category',[['','All categories'],...boardKinds.map(x=>[x,x])],bdType)+select('filter','Filter by status',['Open','All',...boardStates].map(x=>[x,x]),bdFilter)+'</div><div id="bd-results">'+bdList(bdMatches(),'No work matches these filters.')+'</div>',bdButton('Clear filters','clear'))
}
function bdQuestion(x){
 return '<div class="bd-block"><div class="small">'+esc([bdName(x),x.subject,formatDate(x.due)].filter(Boolean).join(' · '))+'</div><b>'+esc(x.title)+'</b>'+bdText(x.answer)+(x.answer?'<small>'+esc('From '+x.answeredBy)+'</small>':'')+(bdParent()?'<div class="bd-actions">'+bdButton(x.answer?'Edit answer':'Reply','reply',x.id)+bdButton('Archive','archive',x.id,'subtle')+'</div>':'')+'</div>'
}
function bdExams(){
 const rows=bdOpen().filter(x=>x.category==='Exam');
 return bdCard('Exam countdown',rows.map(x=>{const n=Math.round((Date.parse(x.due)-Date.parse(today()))/86400000);return '<div class="bd-block">'+bdPill(n<0?'Past date':n===0?'Today':n===1?'Tomorrow':n+' days left','gold')+bdRow(x)+'</div>'}).join('')||bdHint('Add exam dates to see how long you have to prepare.'),bdAdd('Exam'))
}
function bdStudy(){
 const focus=bdItems('focus').filter(x=>x.due>=boardMonday(today()));
 return bdSplit(bdCard('Homework & milestones',bdList(bdOpen().filter(x=>['Homework','Photography'].includes(x.category)),'Add a school assignment or a photography milestone.')+'<div class="bd-actions">'+bdAdd('Homework')+bdAdd('Photography')+'</div>')+bdCard('Questions for an adult',bdHint('Only you and household adults can see questions and replies.')+bdItems('question').map(bdQuestion).join(''),bdButton('Ask a question','question')),bdTimerCard()+bdExams()+bdCard('Study log',bdHint(bdTotal(focus,'minutes')+' minutes this week')+focus.map(x=>'<div class="bd-block"><b>'+esc(x.title)+'</b><div class="small">'+esc(bdName(x)+' · '+formatDate(x.due)+' · '+x.minutes+' min')+'</div></div>').join(''),bdButton('Log time','focus')))
}
function bdRewards(){
 const completed=bdWork().filter(x=>x.status==='Approved'&&(x.points||x.reward)).reverse();
 const history=completed.map(x=>'<div class="bd-block"><div class="bd-head"><strong>'+esc(x.title)+'</strong>'+bdPill(x.points+' pts')+'</div><div class="small">'+esc(bdName(x)+' · '+formatDate(x.finished))+'</div>'+(x.reward?'<div class="bd-head">'+(x.paidOn?esc('Recorded '+finAmt(x.paid??0)+' · '+formatDate(x.paidOn)+(x.paid!==x.reward?' · check adjustment':'')):esc(finAmt(x.reward)+' due')+(bdParent()?bdButton('Record payout','pay',x.id):''))+'</div>':'')+'</div>').join('');
 const goals=bdItems('savings').map(x=>'<div class="bd-block"><strong>'+esc(x.title)+'</strong><div class="small">'+esc(bdName(x))+'</div>'+bdBar(x.saved,x.target)+'<div class="bd-head">'+esc(finAmt(x.saved)+' of '+finAmt(x.target))+bdButton('Update','saveGoal',x.id,'subtle')+'</div></div>').join('');
 return bdSplit(bdCard('Approved rewards',bdStats([[bdTotal(completed,'points'),'points'],[finAmt(bdTotal(completed.filter(x=>!x.paidOn),'reward')),'awaiting payment'],[finAmt(bdTotal(completed,'paid')),'recorded']])+(history||bdHint('Approved points and allowances will appear here.'))),bdCard('Savings goals',goals+bdHint('Track one goal per person. Update savings manually when money is set aside. This does not change household spending.')+bdButton('Set a goal','saveGoal'))+bdCard('How rewards work',bdHint('An adult sets rewards on assigned tasks. Approval earns points and makes an allowance due. Record payment once, after money changes hands. Avoid recording the same allowance in Finances.')))
}
function bdTogether(){
 const kinds=boardPublic.filter(k=>bdParent()||['Thanks','Memory','Poll'].includes(k));
 const posts=bdActive().filter(x=>boardPublic.includes(x.kind));
 const add=bdWrite()?'<div class="bd-actions">'+kinds.map(k=>bdButton('+ '+k,'post','',k==='Thanks'?'primary':'',k)).join('')+'</div>':'';
 const open=posts.filter(x=>!x.closed&&!['Thanks','Memory'].includes(x.kind));
 return bdCard('Share with the household',bdHint('Everyone with Family board access can read these posts. Polls count one vote per login. Keep personal details in your own plans.')+add)+bdSplit(bdCard('Family activities',open.map(bdPost).join('')||bdHint('Start a weekend poll, plan a meeting or set a shared goal.')),bdCard('Appreciation & memories',posts.filter(x=>!open.includes(x)).map(bdPost).join('')||bdHint('Thank someone for helping out, or save a moment from your week.')))
}
function bdPost(x){
 const active=bdWrite()&&!x.closed&&x.due>=today(),manage=bdWrite()&&(bdParent()||x.authored),tally=!!x.options;
 const card='<div class="bd-block"><div class="bd-head">'+bdPill(x.kind+(x.closed?' · closed':x.due<today()&&!['Thanks','Memory'].includes(x.kind)?' · ended':''),'gold')+'<span class="small">'+esc(bdWhen(x))+'</span></div><h3>'+esc((x.recipient?'To '+x.recipient+' · ':'')+x.title)+'</h3><div class="small">By '+esc(x.by)+'</div>'+bdText(x.note);
 let detail='';
 if(tally)detail=x.options.map((s,i)=>{
  const label=esc(s)+' · '+x.counts[i]+(x.selected===i?' ✓':'');
  return active?bdButton(label,'vote',x.id,'bd-choice '+(x.selected===i?'bd-selected':''),i):'<p>'+label+'</p>'
 }).join('');
 if(x.target)detail=bdBar(x.total,x.target)+bdText(x.total+' of '+x.target+' '+x.unit)+(active?bdButton('My contribution · '+x.mine,'progress',x.id):'')+fgBtn('Goal details','view',x.id);
 return card+detail+bdText(x.summary)+'<div class="bd-actions">'+(manage&&!x.closed&&!['Memory','Thanks'].includes(x.kind)?bdButton('Close & recap','close',x.id):'')+(manage?bdButton('Archive','archive',x.id,'subtle'):'')+'</div></div>'
}
function bdChart(){
 const week=dayPlus(boardMonday(today()),bdWeek*7);
 const events=bdWork().map(x=>({...x,assignee:bdName(x),repeat:x.status==='Approved'?'Once':x.repeat})).concat(bdActive().filter(x=>x.kind==='Meeting'&&!x.closed));
 if(!bdWho)events.push(...state.records.filter(r=>['schedule','routines'].includes(r.module)&&!done(r)));
 const days=Array.from({length:7},(_,i)=>{
  const d=dayPlus(week,i),rows=sorted(events.map(r=>projection(r,d)).filter(Boolean));
  return '<section class="bd-day"><h3>'+esc(dateLabel(d))+'</h3><div>'+(rows.map(r=>'<div><span>'+(r.status==='Approved'?'☑':'□')+'</span><span><b>'+esc(r.title)+'</b>'+esc([r.assignee,twelve(r.time),r.projected?'planned':''].filter(Boolean).join(' · ').replace(/^/,'  '))+'</span></div>').join('')||'<small>Open</small>')+'</div></section>'
 }).join('');
 return '<div class="bd-head bd-hide"><div class="bd-actions">'+bdButton('‹ Previous','week','-1')+bdButton('This week','week','0')+bdButton('Next ›','week','1')+'</div>'+bdButton('Print chart','print','','primary')+'</div><div class="bd-hide">'+bdHint('Review titles before printing. Includes board plans, meetings and, without a person filter, accessible routines and schedules. Planned repeats depend on completion. Notes and reward amounts are omitted.')+'</div><section class="card bd-chart"><h2>'+esc((bdWho?bdName({person:bdWho}):'Family')+' week · '+formatDate(week)+' – '+formatDate(dayPlus(week,6)))+'</h2>'+days+'</section>'
}
// No study details are stored on this device. Transitions are driven by wall time.
let bdTimer={length:25,left:1500000,until:0,handle:null};
const bdLeft=()=>bdTimer.until?Math.max(0,bdTimer.until-Date.now()):bdTimer.left;
function bdClock(){
 const sec=Math.ceil(bdLeft()/1000);
 return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
}
function bdTimerCard(){
 const started=bdTimer.until||bdTimer.left!==bdTimer.length*60000;
 return bdCard('Focus timer','<div class="bd-clock" id="bd-clock">'+bdClock()+'</div><div class="bd-actions">'+(!started?[10,25,45].map(n=>bdButton(n+' min','length',n,bdTimer.length===n?'bd-selected':'')).join(''):'')+'</div><div class="bd-actions">'+(bdLeft()?bdButton(bdTimer.until?'Pause':started?'Resume':'Start timer','timer','','primary'):bdButton('Log session','focus','','primary','timer'))+bdButton('Reset','reset')+'</div>'+bdHint('Keep this tab open. Log your time when you finish.'))
}
function bdReset(n=bdTimer.length){
 clearInterval(bdTimer.handle);bdTimer={length:n,left:n*60000,until:0,handle:null}
}
function bdToggle(){
 if(bdTimer.until){bdTimer.left=bdLeft();bdTimer.until=0;clearInterval(bdTimer.handle)}
 else if(bdTimer.left){
  bdTimer.until=Date.now()+bdTimer.left;
  bdTimer.handle=setInterval(()=>{
   const t=document.getElementById('bd-clock');if(t)t.textContent=bdClock();
   if(!bdLeft()){
    clearInterval(bdTimer.handle);bdTimer.left=bdTimer.until=0;
    if(t&&!modal.innerHTML)draw();toast('Focus time complete. Log your session in Study.')
   }
  },500)
 }
 draw()
}
document.addEventListener('change',e=>{
 const t=e.target;
 if(t.id==='bd-who')bdWho=t.value;
 else if(t.id==='bd-filter')bdFilter=t.value;
 else if(t.id==='bd-type')bdType=t.value;
 else if(t.id==='bd-person'&&['saveGoal','checkin'].includes(t.form.dataset.op)){
  const op=t.form.dataset.op,k=op==='saveGoal'?'savings':'checkin';
  bdForm(op,bdActive().find(x=>x.kind===k&&x.person===t.value&&(k==='savings'||x.week===boardMonday(today()))),'',t.value);return
 }else return;
 draw()
});
document.addEventListener('input',e=>{
 if(e.target.id!=='bd-search')return;
 bdSearch=e.target.value;document.getElementById('bd-results').innerHTML=bdList(bdMatches(),'No work matches these filters.')
});
