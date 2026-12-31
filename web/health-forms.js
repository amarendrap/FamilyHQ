function whForm(title,action,body,submit,kind='',id='',extra=''){
 modalOpen(title,'<form autocomplete="off" class="form-grid wh-form" id="wh-'+action+'" data-version="'+esc(whData.revision)+'" data-kind="'+esc(kind)+'" data-id="'+esc(id)+'">'+body+
 '<div class="span2 inline pend">'+extra+submitBtn(submit)+'</div></form>')
}
const whWide=body=>'<div class="span2">'+body+'</div>';
const whDateField=(key,label,date,attrs='required')=>pfield(key,label,date,'date','min="1900-01-01" '+attrs);
const whLead=x=>pfield('lead','Remind me days before',x.lead??7,'number','min="0" max="90" required');
function whEditor(kind,id){
 const x=id?whGet(kind,id):{};
 if(!x)throw Error('Refresh to see the latest changes.');
 const name={log:'readings',med:'medicine',visit:'visit',goal:'goal'}[kind];
 let body='';
 if(kind==='log'){
  body=whWide(whHint('Fill in only what you measured. Enter daily totals for sleep, steps, water and activity. Use a different time for each reading.'))+
   whDateField('date','Date',x.date||today(),'required max="'+today()+'"')+pfield('time','Time',x.time??rmMoment().time,'time')+
   Object.entries(whMetrics).map(([k,[label,unit,min,max,dp]])=>pfield(k,k==='steps'?label:label+' ('+unit+')',x[k]??'','number','min="'+min+'" max="'+max+'" step="'+(dp?'0.01':'1')+'"')).join('')+
   parea('note','Food, mood or notes',x.note,3,'maxlength="600"')
 }
 if(kind==='med')body=pfield('name','Medicine name',x.name,'text','required maxlength="120"',true)+
  parea('details','Your instructions or notes',x.details,2,'maxlength="350"')+
  whDateField('start','Start date',x.start||today())+pfield('time','Daily time (optional)',x.time,'time')+
  whDateField('refill','Refill date (optional)',x.refill,'')+whLead(x)+
  whWide(whHint('Leave the daily time blank for a manual log. Reminders reflect only the information you enter.'))+
  whWide(rmCheck('paused','Pause this schedule',x.paused))
 if(kind==='visit')body=pfield('name','Visit name',x.name,'text','required maxlength="120"',true)+
  pselect('type','Type',whCareTypes,x.type)+pselect('repeat','Repeat after completion',whRepeats,x.repeat)+
  whDateField('date','Appointment date',x.date)+pfield('time','Time (optional)',x.time,'time')+
  pfield('duration','Minutes',x.duration||30,'number','required min="1" max="1440"')+whLead(x)+
  parea('details','Location and notes',x.details,2,'maxlength="350"')+whWide(whHint('A timed visit blocks openings in your assistant. Its title and details stay in My health.'))
 if(kind==='goal')body='<label class="labelled span2"><span>Daily measure</span><select name="metric">'+whHabits.map(k=>'<option value="'+k+'" '+(x.metric===k?'selected':'')+'>'+esc(whLabel(k)+' ('+whUnit(k)+')')+'</option>').join('')+'</select></label>'+
  pfield('target','Your daily target',x.target,'number','step="0.01" min="0.01" required')+pfield('span','Number of days',x.span||7,'number','min="1" max="90" required')+
  whDateField('start','Start date',x.start||today())+whWide(whHint('Use whole numbers for steps, minutes or millilitres. Only days with a logged value can count toward your goal.'))
 whForm((id?'Edit ':'Add ')+name,'save',body,'Save '+name,kind,id,id?whBtn('Remove','remove',kind+'|'+id,'danger'):'')
}
function whSheetForm(){
 const x=whData.sheet||{};
 const fields=Object.entries(whSheetFields).map(([k,label])=>['details','instructions','medications','allergies'].includes(k)?parea(k,label,x[k],2,'maxlength="700"'):
  pfield(k,label,x[k],k==='phone'?'tel':'text','maxlength="140" '+(k==='second'?'':'required'),k==='name'||k==='second')).join('');
 whForm('Emergency sheet','sheet',whWide(whHint('Fill in only what you want on the printed or shared sheet. No journal entries will be added. Saving changes revokes previous access.'))+fields,'Save sheet','','',whData.sheet?whBtn('Remove sheet','remove','sheet','danger'):'')
}
function whSharing(){
 const d=whData;
 if(!d.sheet)return;
 if(!d.people.length)return modalOpen('Trusted access',whHint('No other signed-in household adults are available. The sheet stays private. Another adult must already have Site access, household approval and a first sign-in before you can select them here.'));
 const recipients='<label class="labelled span2"><span>Trusted adult</span><select required name="recipient"><option value="">Choose one adult</option>'+d.people.map(p=>'<option value="'+esc(p.key)+'">'+esc(p.name+' · '+p.email)+'</option>').join('')+'</select></label>';
 whForm('Review emergency access','share',whWide(whSheet(d.sheet))+recipients+pselect('days','Access in days',['1','7','30'],'1',true)+whWide(whHint('The selected adult can open only this sheet. Revoke access anytime. Copies already seen or saved cannot be recalled.'))+whWide(rmCheck('confirm','Share this exact sheet with the selected adult for this period.',false,'required')),'Grant access')
 const f=document.getElementById('wh-share');
 f.onchange=e=>{if(e.target.name!=='confirm')f.elements.confirm.checked=false}
}
async function whOpenShared(id){
 const res=await api('health/sheet/'+encodeURIComponent(id));
 if(page!=='health'||whTab!=='Emergency'||Date.now()>=res.expires)return;
 modalOpen('Shared emergency sheet','<div id="wh-received">'+whSheet(res.sheet)+whHint('Read-only · Available until '+fmtLocal(res.expires))+'</div>');
 const el=document.getElementById('wh-received');
 const hide=()=>{if(el.isConnected){closeModal();whLoad(true)}};
 const check=async()=>{
  if(!el.isConnected)return;
  if(document.hidden||Date.now()>=res.expires)return hide();
  try{await api('health/sheet/'+encodeURIComponent(id))}catch{return hide()}
  if(el.isConnected)setTimeout(check,Math.min(30000,Math.max(0,res.expires-Date.now())))
 };
 setTimeout(check,Math.min(30000,Math.max(0,res.expires-Date.now())))
}
async function whAction(a,el){
 if(!state.health||page!=='health')return;
 const key=el.dataset.key||'',[kind,id]=key.split('|');
 if(a==='refresh')return whLoad(true);
 if(!whData)return;
 if(a==='tab'){whTab=key;whLimit=12;draw();return}
 if(a==='span'){whSpan=+key;draw();return}
 if(a==='metric'){whTab='Trends';whMetric=key;draw();return}
 if(a==='more'){whLimit+=30;draw();return}
 if(a==='form')return whEditor(kind,id);
 if(a==='import')return whImport();
 if(a==='all'||a==='none'){
  const f=el.closest('form');
  for(const item of f.querySelectorAll('input[name="pick"]'))item.checked=a==='all';
  f.elements.confirm.checked=false;return
 }
 if(a==='sheet')return whSheetForm();
 if(a==='share')return whSharing();
 if(a==='received')return whOpenShared(key);
 if(a==='print'){
  modalOpen('Print preview','<div id="wh-print">'+whSheet(whData.sheet)+'</div><div class="inline pend">'+whBtn('Print or save PDF','paper','','primary')+'</div>');
  return
 }
 if(a==='paper'&&document.getElementById('wh-print'))return window.print();
 if(a==='dose'){
  const m=whGet('med',key);
  whForm('Record status','dose',whWide(whHint(m.name+' · '+(m.time?twelve(m.time):'Manual log')))+
   pfield('date','Log date',today(),'date','required min="'+m.start+'" max="'+today()+'"')+
   '<label class="labelled"><span>Status</span><select name="status" required><option value="">Choose status</option><option>Taken</option><option>Skipped</option><option value="Clear">Clear entry</option></select></label>'+whWide(whHint('This replaces any entry for the selected date. Clear removes the status for that date.')),'Save status','med',m.id);return
 }
 if(a==='complete'){
  const x=whGet('visit',key),next=whNext(x);
  return whForm('Complete visit','complete',whWide(whHint(x.name+' · '+dateLabel(x.date)+(next?' · Next date '+dateLabel(next)+'.':''))),'Mark complete','visit',key)
 }
 if(a==='checks')return whForm('Preparedness checklist','checks',whReadyList.map((title,i)=>whWide(rmCheck('item',title,whData.checks.includes(i),'value="'+i+'"'))).join(''),'Save list');
 if(a==='revoke')return whForm('Revoke access','revoke',whWide(whHint('Stop future access to this emergency sheet for '+whData.outgoing.find(x=>x.id===key).name+'?')),'Revoke access','',key);
 if(a==='remove'){
  const item=kind==='sheet'?whData.sheet:whGet(kind,id);
  const label=item.name||item.date||whLabel(item.metric);
  return whForm('Confirm removal',kind==='sheet'?'clearSheet':'remove',whWide(whHint('Remove '+label+'? This cannot be undone.'+(kind==='med'?' The status history for this medicine will also be removed.':kind==='sheet'?' All access to this sheet will end.':'')))+whWide(rmCheck('confirm','Permanently remove this entry.',false,'required')),'Remove',kind,id)
 }
}
async function whSubmit(form,fd,v){
 if(!state.health||!whData||page!=='health')return;
 const action=form.id.slice(3);
 if(action==='file')return whReadFile(form,fd);
 if(action==='source')return whPreview(whAppleRows(form.devices[+v.source]),true);
 const payload={...v,action,id:form.dataset.id,kind:form.dataset.kind,confirmed:fd.has('confirm')};
 if(action==='save'&&payload.kind==='med')payload.paused=fd.has('paused');
 if(action==='checks')payload.items=fd.getAll('item');
 if(action==='share')payload.days=+v.days;
 if(action==='import'){
  payload.items=fd.getAll('pick').map(i=>form.proposed[+i]);
  if(!payload.items.length)throw Error('Choose readings to import.')
 }
 await api('health','POST',payload,form.dataset.version);
 if(!form.isConnected)return;
 modal.innerHTML='';whData=null;
 if(action==='import'){
  whTab='Trends';
  whMetric=Object.keys(whMetrics).find(k=>payload.items.some(x=>x[k]!=null))||'sleep';
  whSpan=payload.items.every(x=>x.date<dateOffset(-6))?30:7
 }
 await refresh();
 toast(action==='import'?payload.items.length+(payload.items.length===1?' entry imported.':' entries imported.'):'Updated privately.')
}
document.addEventListener('change',e=>{
 if(e.target.id==='wh-trend'){whMetric=e.target.value;draw()}
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&document.getElementById('wh-received')?.isConnected)closeModal()
})
