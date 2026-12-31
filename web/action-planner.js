// Draft choices live only in this page. Saving requires a separate explicit review.
let apConfig={days:7,budget:45,focus:'Balanced'},apDraft=null,apRevision=null,apAt='';
function apReset(){apDraft=null;apRevision=null;apAt='';apConfig={days:7,budget:45,focus:'Balanced'}}
function apFamilyCount(d,days){
 const sources=dySources();
 return Array.from({length:days},(_,i)=>dyRows(sources,coShift(d.at,i)).length).reduce((a,b)=>a+b,0);
}
function apFresh(){return apDraft&&coData&&apRevision===coData.revision&&apAt===coData.at}
function apView(d){
 const cfg=apConfig,ready=apFresh(),draft=ready?apDraft:[],n=draft.reduce((n,b)=>n+b.items.length,0),mins=draft.reduce((n,b)=>n+b.items.reduce((m,x)=>m+x.minutes,0),0);
 const select=(name,label,values,current)=>'<label class="labelled"><span>'+label+'</span><select name="'+name+'">'+values.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(v)===String(current)?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';
 const setup='<section class="card ap-setup"><h2>Choose a realistic focus plan</h2><p class="small">Use your private coach suggestions and visible family agenda counts. Set a capacity for focus actions, not a promise of free calendar time.</p><form id="co-plan-config" class="form-grid">'+
 select('days','Planning window',[[1,'Today'],[7,'Next 7 days']],cfg.days)+select('budget','Maximum focus minutes per day',[[15,'15 minutes'],[30,'30 minutes'],[45,'45 minutes'],[60,'60 minutes'],[90,'90 minutes'],[120,'120 minutes']],cfg.budget)+select('focus','Preferred focus',apFocuses.map(x=>[x,x]),cfg.focus)+'<div class="span2 inline">'+submitBtn('Generate action preview')+'</div></form><p class="small">Plans preserve existing coach actions, leave space within your selected budget, and never reserve time on the shared calendar.</p></section>';
 const items=ready?'<div class="ap-summary">'+exMetric('New actions',String(n),'Review required')+exMetric('New planned minutes',String(mins),'Across '+cfg.days+' day'+(cfg.days===1?'':'s'))+'</div>'+draft.map(b=>'<article class="ap-day"><div class="ap-day-head"><div><h3>'+esc(formatDate(b.date))+(b.date===d.at?' · Today':'')+'</h3><p class="small">'+b.existing+' existing · '+b.existingMinutes+' min already planned</p></div><span class="ap-cap">'+(b.existingMinutes+b.items.reduce((n,x)=>n+x.minutes,0))+' / '+cfg.budget+' min used or budgeted</span></div>'+
 (b.items.length?b.items.map(x=>'<div class="ap-item"><div><b>'+esc(x.title)+'</b><p class="small">'+esc(apSource[x.source]||'Personal action')+' · '+esc(x.reason)+'</p></div><span>'+x.minutes+' min</span></div>').join(''):'<p class="small muted">'+(b.existing>=3||b.free===0?'Existing plan uses available capacity.':'No additional action proposed.')+'</p>')+'</article>').join(''):'<div class="empty"><b>Start with a preview</b><p class="small">'+(apDraft?'Your focus plan changed. Generate a fresh preview.':'Choose your time budget and preferred focus, then generate a preview.')+'</p></div>';
 return '<div class="ap-layout">'+setup+'<section class="card ap-preview"><div class="card-head"><div><h2>Your proposed plan</h2><p class="small">Nothing has been saved yet.</p></div>'+(ready&&n?button('Review & save','co-plan-review','','primary'):'')+'</div>'+items+(ready?'<div class="inline ap-links">'+(n?button('Review & save','co-plan-review','','primary'):'')+(asEdit()?button('Refine with ChatGPT','co-plan-ai'):'')+'</div>':'')+'<p class="small">Rule-based suggestions. Check your actual availability and other commitments before approving. Private notes, health readings and financial data are not used.</p></section></div>';
}
function apReview(){
 if(!apFresh())throw Error('Generate a fresh preview.');
 const items=apDraft.flatMap(b=>b.items);if(!items.length)return;
 modalOpen('Review your action plan','<form id="co-plan-save" data-revision="'+apRevision+'" class="form-grid"><p class="span2 small">Select the actions you want to save. Edit their names or durations as needed. These will be private focus actions, not family events.</p>'+
 items.map((x,i)=>'<fieldset class="span2 ap-edit"><legend>'+esc(formatDate(x.date))+' · '+esc(apSource[x.source]||'Personal action')+'</legend><label class="rm-check"><input type="checkbox" name="include-'+i+'" checked><span>Include this action</span></label>'+pfield('title-'+i,'Action',x.title,'text','required maxlength="150"',true)+pfield('minutes-'+i,'Estimated minutes',x.minutes,'number','required min="1" max="240"')+'</fieldset>').join('')+
 '<label class="span2 rm-check"><input type="checkbox" name="approve" required><span>I approve saving only these selected actions to my personal coach.</span></label><div class="span2 inline pend">'+button('Cancel','close')+submitBtn('Save selected actions')+'</div></form>');
}
async function apSubmit(form,v){
 if(!coData||!pdAllowed())return;
 if(form.id==='co-plan-config'){
  const days=Number(v.days),budget=Number(v.budget),focus=v.focus;
  if(![1,7].includes(days)||![15,30,45,60,90,120].includes(budget)||!apFocuses.includes(focus))throw Error('Choose valid plan settings.');
  apConfig={days,budget,focus};apDraft=apBuild(coData,apConfig,apFamilyCount(coData,days));apRevision=coData.revision;apAt=coData.at;draw();return;
 }
 if(form.id==='co-plan-save'){
  if(!apFresh()||String(apRevision)!==form.dataset.revision)throw Error('Your plan changed. Generate a fresh preview.');
  if(!v.approve)throw Error('Approve the selected actions first.');
  const items=apDraft.flatMap(b=>b.items).map((x,i)=>({selected:!!v['include-'+i],date:x.date,key:x.key,title:v['title-'+i],minutes:Number(v['minutes-'+i])})).filter(x=>x.selected).map(({selected,...x})=>x);
  if(!items.length)throw Error('Select at least one action.');
  await api('coach','POST',{action:'batch',approved:true,days:apConfig.days,budget:apConfig.budget,items},String(apRevision));
  modal.innerHTML='';apDraft=null;apRevision=null;apAt='';coTab='Weekly action plan';coWeek='';await coLoad();toast('Selected focus actions saved.');
 }
}
async function apAction(action){
 if(action==='review')return apReview();
 if(action==='ai'&&apFresh()&&asEdit()){
  await loadInbox();if(page!=='coach'||!apFresh())return;
  if(asWaiting())return asInstructions();
  return asPrepare('custom',apPrompt(coData,apConfig,apDraft));
 }
}
