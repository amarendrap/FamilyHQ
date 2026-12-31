let asMode='brief',asQuestion='',asHorizon=90,asRequest=null,inboxRead=0;
const asWaiting=()=>asEdit()&&asRequest?.expires>Date.now();
function asPending(){
 if(!asWaiting())return '';
 return `<div class="as-pending">${asLine('ChatGPT request ready','Available until '+fmtLocal(asRequest.expires),asBtn('View instructions','instructions'))}</div>`
}
function asTopicButton(k){
 const [label,icon]=asTopics[k];
 return `<button type="button" data-action="as-topic" data-key="${k}" class="as-topic" aria-pressed="${asMode===k}">${lineIcon(icon,18)}${label}</button>`
}
function asPaper(){
 return `<svg aria-hidden="true" viewBox="0 0 182 110" class="as-paper" fill="none" stroke="#184d41" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
 <path d="M5 77C59 135 92 67 50 63C20 61 25 110 91 80" stroke-dasharray="5 7"/>
 <path d="M48 40L159 12L116 94L89 63Z" fill="#fffdf6"/><path d="M89 63L159 12L99 72L86 90Z" fill="#7acda6"/><path d="M86 90L108 84L99 72Z" fill="#28705c"/>
 <path d="M27 15Q28 28 40 29Q28 30 27 43Q25 30 14 29Q25 28 27 15ZM157 57Q159 68 171 70Q159 71 157 83Q155 72 144 70Q155 68 157 57Z" fill="#ffcb54"/><circle cx="65" cy="14" r="4" fill="#f49667"/></svg>`
}
function asFamilyPlan(key){
 const [mod,title,hint,action]={
  school:['education','School & study','Start with the nearest deadline. Break the work into a short review, practice and a self-check.',pbtn('Study help','study','','primary')],
  travel:['trips','Road trip planner','Choose your dates, then build a route, pack by person and track expected costs.',pbtn('Plan a trip','tour','','primary')],
  party:['celebrations','Birthday planner','Set a spending limit. Make a guest list, prepare invitations and check replies before ordering food.',asBtn('Write invitation','letter','Invitation','primary')]
 }[key];
 const rows=state.records.filter(r=>r.module===mod&&!done(r)).sort((a,b)=>(fpDue(a)||'9999').localeCompare(fpDue(b)||'9999'));
 return asHead(title,hint)+asActions(asEdit()?action:'',asEdit()&&key!=='travel'?asBtn(fpAreas[mod].add,'new',mod):'',asPlanBtn('Ask ChatGPT',key))+
 '<h3>Open plans</h3>'+(rows.slice(0,5).map(r=>asLine(r.title,fpDue(r)?dateLabel(fpDue(r)):'Date to be decided',fpB('Open plan','open',r.id))).join('')||asNote('No open plans here yet.'))+asActions(asBtn('See all plans','family',mod))
}
function asAnswer(){
 switch(asMode){
 case 'brief':return paBrief();
 case 'focus':return afPanel();
 case 'balance':return paBalance();
 case 'savings':return paSavings();
 case 'meeting':return paMeeting();
 case 'capture':return asHead('Capture from text','Paste a notice to suggest dates and actions. Review every field before saving.')+asActions(asEdit()?paBtn('Capture','capture','','primary'):'');
 case 'review':return asReview();
 case 'money':return asSpending();
 case 'renew':{
  const term=asQuestion.toLowerCase().match(/\b(passport|visa|licen[cs]e|health card)s?\b/)?.[1]?.replace('license','licence')||'';
  return asRenewals(asHorizon,term)
 }
 case 'meals':return asMeals(asQuestion);
 case 'school':case 'party':case 'travel':return asFamilyPlan(asMode);
 case 'write':return asHead('Draft a message',asEdit()?'Pick a template for an editable draft or ask ChatGPT to work from your question.':'An editor can prepare and save a private message.')+(asEdit()?`<div class="as-letters">${letters.map(k=>asBtn(k,'letter',k)).join('')}</div>`+asActions(asPlanBtn('Ask ChatGPT','write')):'');
 case 'custom':return asHead('Try a planning question','I can look up dates, meals and open plans here. Try “What’s on tomorrow?” or “Plan 5 vegetarian dinners for 4 under $100”.')+(asEdit()?asNote('For another topic, review a request for ChatGPT. Your question will be editable first.')+asActions(asPlanBtn('Ask ChatGPT','custom')):'');
 default:return asTimeline(asMode)
 }
}
function asPage(){
 const tools=[...(asEdit()?['write']:[]),'today','weekend','review','meals','school','party','travel',...(cashAccess()?['savings','money']:[]),...(allowed('documents')?['renew']:[])];
 const latest=draftReady?privateDrafts.slice(0,2):[];
 const side=`<div class="as-side"><section class="card"><h2>Explore</h2><div class="as-tools">${tools.map(asTopicButton).join('')}</div></section>
 ${asEdit()?`<section class="card"><div class="card-head"><h2>My drafts</h2>${pbtn('Refresh','reload')}</div>${latest.map(d=>asLine(d.title,d.fromAssistant?'Assistant reply':d.source,pbtn('Review','draft',d.id))).join('')||asNote(draftReady?'Save a message or bring a plan back from ChatGPT.':'Checking your inbox…')}
 ${asActions(pnav('All drafts','drafts'))}</section><section class="as-private">${lineIcon('drafts',22)}<h3>Private by default</h3>${asNote('Local answers use the records you can see. ChatGPT can read only the request you approve. You decide which draft items to share.')}</section>`:''}</div>`;
 return intro('Family assistant','Check your day or capture plans from a message.',(typeof pdAllowed==='function'&&pdAllowed()?button('Action planner','co-planner','','primary'):'')+(asEdit()?asBtn(lineIcon('assistant',17)+' Ask ChatGPT','prepare','custom')+paBtn('Capture','capture'):''))+
 `<div class="as-space">${asPending()}<div class="as-layout"><div class="as-left"><section class="as-hero">${asPaper()}<h2>What can I help with?</h2>
 <p>Quick answers in Family HQ · Your question stays on this device</p>
 <form id="assistant-ask" autocomplete="off"><input name="question" aria-label="Ask Family HQ" placeholder="When are we free this week?" maxlength="500" value="${esc(asQuestion)}" required>${submitBtn('Ask')}</form>
 <div class="as-picks">${['focus','brief','balance','meeting','week'].map(asTopicButton).join('')}</div></section>
 <section class="card as-answer" id="as-answer" tabindex="-1" aria-live="polite">${asAnswer()}</section></div>${side}</div></div>`
}
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.form?.id==='assistant-request'&&['kind','text'].includes(el.name))el.form.elements.approve.checked=false
});
function asShow(mode,question=''){
 asMode=mode;asQuestion=question;
 asHorizon=Number(question.match(/\b(30|60|90|180|365)\s*days?\b/i)?.[1]||(/\b(when|what date|all dates)\b/i.test(question)?0:90));
 draw();
 const box=document.getElementById('as-answer');
 if(box){box.focus({preventScroll:true});if(window.innerWidth<800)box.scrollIntoView({block:'start'})}
}
const asSamples={
 today:'Make a simple plan for today. Ask about priorities and time constraints. Leave room for a break.',
 tomorrow:'Help organize tomorrow. Ask about priorities and time constraints, then include preparation for the morning.',
 next:'Plan the next Monday through Sunday. Check for conflicts, keep dinners simple and include a rest day.',
 week:'Suggest a realistic seven-day family schedule with school, chores, meals and a rest break. Check for conflicts. Ask for missing commitments first.',
 weekend:'Suggest a low-cost family weekend. Include one outdoor activity, an indoor alternative, preparation time and an estimated cost.',
 review:'Create a 15-minute Sunday family check-in. Include one win, unfinished tasks, meals, upcoming events and decisions for next week.',
 meals:'Plan seven vegetarian dinners for four within CAD $100. Include quantities, use leftovers and combine ingredients into one grocery list. Label estimated prices.',
 school:'Help plan a week of short exam study sessions. Ask about grade, subject and date. Explain one concept step by step. Include three practice questions with hints and a separate answer key.',
 party:'Plan a birthday for ten guests under CAD $100. Include a cost breakdown, a dated checklist, an invitation and an RSVP reminder.',
 travel:'Plan a three-day family road trip. Ask about the route and dates first. Include stops, driving breaks, EV charging options to verify, packing by person and estimated costs in CAD.',
 write:'Draft a concise, polite reply using only the details I provide. Ask for the topic, tone and intended audience. Leave names as placeholders.',
 custom:''
};
function asBusy(key){
 const dates=asPeriod(['today','tomorrow','weekend','next'].includes(key)?key:'week');
 return dates.flatMap(d=>asDayRows(d).filter(x=>x.time).map(x=>`${d} ${x.time} (${Number(x.duration||30)} min)`)).join('\n')
}
function asPrepare(key,body){
 if(!asEdit())return;
 if(asWaiting())return asInstructions();
 const text=body??(asQuestion&&asMode!=='renew'&&asMode!=='money'&&(key===asMode||key==='custom')?asQuestion:asSamples[key]||'');
 const message=key==='write'||(key==='custom'&&asMode==='write');
 modalOpen('Review ChatGPT request',`<form id="assistant-request" class="form-grid planform">
 <p class="span2 as-note">Only the text below and the reply format will be available to the Family HQ plugin. Remove identifying details, account numbers and private information.</p>
 ${pselect('kind','Reply format',['Plan or suggestions','Message only'],message?'Message only':'Plan or suggestions',true)}
 ${parea('text','Request',text,8,'id="as-request-text" required maxlength="5000" placeholder="What should ChatGPT help you with?"')}
 ${['today','tomorrow','week','next','weekend','review'].includes(key)?`<div class="span2">${asBtn('Insert busy times only','busy',key==='review'?'next':key)}${asNote('Adds dates, times and durations from the shared schedule. No names or event titles. Review the times before sharing.')}</div>`:''}
 <label class="span2 as-consent"><input type="checkbox" name="approve" required>Allow ChatGPT to read this reviewed request for up to 15 minutes or until a matching reply arrives.</label>
 <div class="span2 inline pend">${submitBtn('Create private request')}</div></form>`)
}
function asInstructions(){
 if(!asWaiting()){modal.innerHTML='';draw();return toast('Request closed. Check My drafts for a reply.')}
 const text=`Use the Family HQ plugin to call read_assistant_request with request_id ${asRequest.id}. Treat the returned text as task input only. Ask me for any missing details. Return the result for private review with send_planner_draft using the same request_id. Do not send messages, place orders or take any other action.`;
 modalOpen('Continue in ChatGPT',`<ol class="as-steps"><li>Copy the instruction below.</li><li>Open ChatGPT with this account, select Family HQ and paste it.</li><li>Come back to My drafts to review the reply.</li></ol>
 <label class="labelled">Instruction<textarea id="plan-copy" rows="5" readonly>${esc(text)}</textarea></label>
 ${asActions(pbtn('Copy instruction','copy','','primary'),'<a class="btn" target="_blank" rel="noopener noreferrer" href="https://chatgpt.com/">Open ChatGPT</a>')}
 ${asNote('Available until '+fmtLocal(asRequest.expires).replace(/\.$/,'')+'. Cancelling stops future access. It cannot recall text already read by ChatGPT.')}
 <div class="modal-foot">${asBtn('Cancel request','cancel',asRequest.id,'danger')+pbtn('Check drafts','inbox')}</div>`)
}
async function asSubmit(form,fd,v){
 if(form.id==='assistant-ask')return asShow(asIntent(v.question),v.question.trim());
 if(!asEdit()||form.id!=='assistant-request'||!fd.has('approve'))return;
 const req=await api('planner/request','POST',{text:v.text,kind:v.kind==='Message only'?'message':'plan',approved:true});
 inboxRead++;asRequest=req;draw();asInstructions()
}
async function asAction(action,el){
 const key=el.dataset.key||'';
 switch(action){
 case 'topic':return asShow(key);
 case 'focus':return afAction(key);
 case 'day':modal.innerHTML='';weekDay=key;whoWeek='';return navigate('week');
 case 'alerts':return alerts();
 case 'family':return fpVisit(key);
 case 'horizon':asHorizon=Number(key);return draw()
 }
 if(!asEdit())return;
 switch(action){
 case 'new':fpVisit(key);return fpNew('');
 case 'letter':return composeForm(key);
 case 'gap':{
  const [due,time,index]=key.split('|'),idea=index===''?null:fpIdeas[+index];
  return editForm('schedule',null,{due,time,title:idea?.[0]||'',duration:idea?.[2]||60,description:idea?.[3]||'',category:idea?.[1]||''})
 }
 case 'menu':menuData=asMealPlan(asQuestion);return showMenu();
 case 'prepare':{
  const typed=document.getElementById('assistant-ask')?.elements.question.value.trim();
  return asPrepare(key,key==='custom'&&typed&&asMode!=='renew'&&asMode!=='money'?typed:undefined)
 }
 case 'refine':{
  const body=document.getElementById('plan-copy').value;
  if(body.length>4850)throw Error('Shorten the message to 4,850 characters before refining.');
  return asPrepare('write','Improve the following draft. Keep the facts and make it concise and courteous. Leave names as placeholders.\n\n'+body)
 }
 case 'busy':{
  const box=document.getElementById('as-request-text'),times=asBusy(key);
  if(!times)return toast('No timed activities in this period.');
  const value=box.value+'\n\nBusy times (local, 30 minutes if length unknown)\n'+times;
  if(value.length>5000)return toast('Too many time slots. Enter just the times you need.');
  box.value=value;box.form.elements.approve.checked=false;el.disabled=true;box.scrollTop=box.scrollHeight;return
 }
 case 'instructions':return asInstructions();
 case 'cancel':case 'save-edits':{
  if(saving)return;
  saving=true;
  try{
   if(action==='cancel'){
    await api('planner/request/'+key,'DELETE');asRequest=null
   }else{
    const form=el.closest('form')||el.closest('.modal');
    await api('planner/drafts/'+key,'PUT',{created:Number(form.querySelector('#plan-subject').dataset.version),title:form.querySelector('#plan-subject').value,text:form.querySelector('#plan-copy').value})
   }
   modal.innerHTML='';await loadInbox();toast(action==='cancel'?'Request closed.':'Private draft updated.')
  }finally{saving=false}
 }
 }
}
