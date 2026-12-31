// Recaps are deliberately kept out of general state, search and assistant prompts.
let rvData=null,rvError='',rvSeq=0,rvWeek='';
const rvMonday=()=>dayPlus(today(),-asDow(today()));
const rvWeekOf=()=>rvWeek||rvMonday();
function rvLeave(){
 rvSeq++;rvData=null;rvError='';rvWeek='';rvTab='Overview';rvResetFilters()
}
function rvOpen(tab){
 rvSeq++;rvData=null;rvError='';rvWeek='';rvTab=tab;rvResetFilters();
 if(page!=='reports')return navigate('reports');
 draw();window.scrollTo(0,0);
 if(tab==='Sunday review')return rvLoad()
}
function rvHome(){
 if(asDow(today())!==6)return '';
 return `<div class="card rv-home">${lineIcon('reports',24)}<div><b>Sunday family review</b><p>Look back at the week and choose your next steps.</p></div>${rvB('Open review','review','','subtle')}</div>`
}
async function rvLoad(render=true){
 const seq=++rvSeq,week=rvWeekOf();
 const live=()=>seq===rvSeq&&page==='reports'&&rvTab==='Sunday review'&&week===rvWeekOf();
 try{
  const result=await api('reviews/'+week);
  if(!live())return;
  rvData=result;rvError=''
 }catch(e){
  if(!live())return;
  rvError=e.message;rvData=null
 }
 if(render&&!modal.innerHTML)draw()
}
function rvChangeWeek(key){
 rvWeek=key===rvMonday()?'':key;rvData=null;rvError='';draw();return rvLoad()
}
function rvWeekNav(week){
 const weeks=rvData?.weeks||[],past=week!==rvMonday(),end=dayPlus(week,6);
 const list=weeks.length?`<select id="rv-saved" aria-label="Saved reviews"><option value="">Saved reviews (${weeks.length})</option>${weeks.map(w=>`<option value="${w}">Week of ${esc(formatDate(w))}</option>`).join('')}</select>`:'';
 return `<div class="rv-week-nav"><div><small>${past?'Past week':end===today()?'This week':'Week so far'}</small><b>${esc(rvLabel({start:week,end:past?end:today()}))}</b></div><div class="inline">${week>'1900-01-01'?rvB('Earlier week','week',dayPlus(week,-7)):''}${past?rvB('This week','week',rvMonday())+rvB('Later week','week',dayPlus(week,7)):''}${list}</div></div>`
}
function rvFocus(week){
 const dates=Array.from({length:7},(_,i)=>dayPlus(week,7+i));
 const days=dates.map(date=>({date,rows:asDayRows(date)}));
 const all=days.flatMap(x=>x.rows);
 const collisions=days.filter(x=>x.rows.some(r=>r.clash)),dinners=days.filter(x=>x.rows.some(r=>r.module==='meals'&&finKey(r.category)==='dinner')).length;
 const school=all.filter(r=>r.module==='education').length,first=days[0].date;
 const chart=days.map(({date,rows})=>{
  const overlap=rows.some(x=>x.clash);
  const label=dateLabel(date)+' · '+rows.length+(rows.length===1?' plan':' plans')+(overlap?' · Overlap':'');
  return `<button class="rv-dow ${overlap?'clash':''}" data-action="rv-calendar" data-key="${date}" aria-label="${esc(label)}" title="${esc(label)}"><small>${esc(weekday(date,'short'))}</small><b>${rows.length}</b></button>`
 }).join('');
 return rvCard('Next week',rvHint(rvLabel({start:first,end:dates[6]})+' · Select a day to open Family week.')+'<div class="rv-week-chart">'+chart+'</div>'+
  rvRow(collisions.length?collisions.length+(collisions.length===1?' day':' days')+' with overlaps':'No assigned time conflicts',collisions.length?'Review the shaded days together.':'Checks timed items assigned to the same person.',rvB('Calendar','calendar',collisions[0]?.date||first))+
  rvRow(school+(school===1?' school plan':' school plans'),'School items and study steps on the calendar.',pnav('School','education'))+
  rvRow(dinners+' of 7 dinners planned',kLow().length+' low in stock · '+kExpiring().length+' to check for expiry',kOpen('Meals','Kitchen')+(kActive()&&typeof wpBtn==='function'?wpBtn('Plan dinners','next',first,'subtle'):''))+
  rvHint('Includes projected repeats. Untimed plans count toward the day but do not trigger a conflict.'),'','rv-ahead')
}
function rvLinked(current){
 const map=new Map(state.records.filter(x=>x.module==='routines'&&x.reviewWeek===current.week).map(x=>[x.id,x]));
 return current.links.map(id=>map.get(id)||null)
}
function rvWeekStats(w){
 const span={start:w,end:[dayPlus(w,6),today()].sort()[0]};
 return {s:rvStats(span),previous:rvStats({start:dayPlus(w,-7),end:dayPlus(span.end,-7)})}
}
function rvRecap(item){
 const {s,previous}=rvWeekStats(item.week),tasks=rvLinked(item);
 const highlights=s.areas.filter(x=>x.completed).sort((a,b)=>b.completed-a.completed).slice(0,3);
 const header=`<div class="rv-recap-head"><div class="rv-seal">${lineIcon('reports',27)}</div><div><strong>${s.completed} ${s.completed===1?'completion':'completions'}</strong><p>${esc(rvChange(s.completed,previous.completed))} · ${s.created} ${s.created===1?'item':'items'} added</p></div></div>`;
 const text=highlights.map(x=>x.label+' · '+x.completed).join('   /   ');
 const details=[['A win',item.win],['What we decided',item.decision],['Next week’s focus',item.focus]].filter(([,v])=>v);
 const saved=item.revision?rvHint('Saved by '+item.author+' · '+fmtLocal(item.updated)):rvHint('No review saved for this week.');
 const links=tasks.map(x=>x?`<div class="rv-linked">${task(x)}<span class="rv-paper">${esc(x.title+' · '+(x.assignee||'Unassigned')+' · '+dateLabel(x.due)+' · '+x.status)}</span></div>`:rvHint('A linked task is no longer available.')).join('');
 return `<div class="card rv-recap">${header}${text?rvHint(text):''}
 ${details.map(([k,v])=>`<div class="rv-note"><h3>${k}</h3><p>${esc(v)}</p></div>`).join('')}
 ${tasks.length?'<h3>Follow-ups · '+tasks.filter(x=>x&&done(x)).length+' closed of '+tasks.length+'</h3>'+links:''}
 ${saved}<div class="inline">${writable('routines')?rvB(item.revision?'Edit review':'Write review','write','','primary'):''}${item.revision?rvB('Copy recap','copy'):''}</div></div>`
}
function rvReview(){
 const week=rvWeekOf(),top=rvWeekNav(week);
 if(rvError)return top+rvCard('Review unavailable',rvHint(rvError),rvB('Retry','week',week));
 if(!rvData||rvData.current.week!==week)return top+'<p role="status">Opening the week…</p>';
 const past=week!==rvMonday(),item=rvData.current,late=rvStats({start:week,end:today()}).late;
 const carry=late.length?rvCard('Still overdue today',late.slice(0,4).map(task).join(''),rvB('See all','late'),'rv-ahead'):'';
 return top+'<div class="rv-grid rv-review"><div>'+rvRecap(item)+rvHint('Notes are shared with household admins, adults, members and viewers. Teen accounts stay on the Family board. Totals use recorded events and follow-up statuses are current.')+'</div><div>'+
 (past?rvCard('Review another week',rvHint('Past notes stay with their original week. Return to this week for current planning suggestions.'),'','rv-ahead'):rvFocus(week)+carry)+'</div></div>'
}
const rvNewFields=(i,x)=>`<fieldset class="rv-new span2"><legend>New task</legend>${pfield('title'+i,'What needs doing?',x.title,'text','maxlength="150" required',true)+pfield('owner'+i,'Owner',x.assignee,'text','list="rv-people" maxlength="80" required')+pfield('due'+i,'Due date',x.due||dateOffset(1),'date','required min="'+today()+'" max="2199-12-31"')}${rvB('Remove task','remove')}</fieldset>`;
function rvAddRow(f){
 if(f.querySelectorAll('.rv-new').length>=5)throw Error('Save up to five new tasks at a time.');
 const i=f.next++;
 f.querySelector('.rv-list').insertAdjacentHTML('beforeend',rvNewFields(i,{}));
 f.elements['title'+i].focus()
}
function rvEditor(old){
 const x=old||rvData.current,rows=x.tasks||[];
 const people=state.members.map(m=>'<option value="'+esc(m.name)+'"></option>').join('');
 modalOpen('Review the week',`<form class="form-grid planform" id="rv-editor" data-version="${x.revision}" data-week="${x.week}">
 <div class="span2">${rvHint('Week of '+formatDate(x.week)+' · Keep private or financial details out of these shared notes.')}</div>
 ${parea('win','What went well?',x.win,2,'maxlength="800" placeholder="Something worth celebrating"')}
 ${parea('decision','What did we decide?',x.decision,2,'maxlength="800" placeholder="Agreements and changes"')}
 ${parea('focus','One priority for next week',x.focus,2,'maxlength="400"')}
 <div class="rv-list span2">${rows.map((v,i)=>rvNewFields(i,v)).join('')}</div>
 <datalist id="rv-people">${people}</datalist><div class="span2 inline pend">${rvB('Add follow-up','add')+submitBtn('Preview review')}</div></form>`);
 document.getElementById('rv-editor').next=rows.length
}
function rvPreview(data){
 const tasks=data.tasks.map(x=>rvRow(x.title,x.assignee+' · '+dateLabel(x.due))).join('');
 modalOpen('Confirm family review',`<form id="rv-save"><div class="rv-confirm">
 ${rvHint('Week of '+formatDate(data.week)+' · Shared with household admins, adults, members and viewers.')}
 ${[['A win',data.win],['Decision',data.decision],['Priority',data.focus]].filter(([,x])=>x).map(([k,x])=>rvRow(k,x)).join('')}
 ${tasks?'<h3>New follow-ups</h3>'+tasks+rvHint('These become shared Daily routines with a due date and no repeat. Your reminder preferences apply.'):'No new tasks.'}
 ${data.revision?rvHint('This updates the notes for this week. Existing tasks stay linked.'):''}</div>
 <div class="inline pend">${rvB('Change details','back')+submitBtn('Save shared review')}</div></form>`);
 document.getElementById('rv-save').proposal=data
}
async function rvSubmit(form,fd,v){
 if(form.id==='rv-range'){
  rvCustom=rvCustomDates(v.start,v.end);reportPeriod='Custom';rvShift=0;rvResetFilters();modal.innerHTML='';return draw()
 }
 if(form.id==='rv-editor'){
  const tasks=[];
  for(let i=0;i<form.next;i++)if(fd.has('title'+i)){
   const title=v['title'+i].trim(),assignee=v['owner'+i].trim(),due=v['due'+i];
   if(!title||!assignee||!due)throw Error('Give each task a title, an owner and a due date.');
   tasks.push({title,assignee,due})
  }
  const data={week:form.dataset.week,revision:Number(form.dataset.version),win:v.win.trim(),decision:v.decision.trim(),focus:v.focus.trim(),tasks};
  if(!(data.win||data.decision||data.focus||tasks.length||rvData.current.links.length))throw Error('Write a note or add a follow-up first.');
  return rvPreview(data)
 }
 if(form.id==='rv-save'){
  const data=form.proposal;
  if(!data||data.week!==rvWeekOf())throw Error('Reopen the correct review week.');
  await api('reviews/'+data.week,'POST',{...data,confirmed:true},String(data.revision));
  modal.innerHTML='';await refresh();toast('Family review saved.')
 }
}
function rvText(item){
 const {s}=rvWeekStats(item.week),lines=['Family review · '+rvLabel(s.span),s.completed+' completed · '+s.created+' added'];
 for(const [label,text] of [['A win',item.win],['Decision',item.decision],['Next week',item.focus]])if(text)lines.push(label+' — '+text);
 const tasks=rvLinked(item).filter(Boolean);
 if(tasks.length)lines.push('Follow-ups',...tasks.map(x=>[x.title,x.assignee,dateLabel(x.due),x.status].join(' · ')));
 return lines.join('\n')
}
async function rvCopy(){
 const text=rvText(rvData.current);
 try{await navigator.clipboard.writeText(text);toast('Recap copied. Nothing was sent.')}
 catch{modalOpen('Copy recap',parea('recap','Select and copy',text,10,'readonly'));modal.querySelector('textarea').select()}
}
