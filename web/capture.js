// Paste-to-plan. The raw source stays in the modal. Only edited fields from
// selected rows go to the existing consent, draft, planner and payment endpoints.
const paTypes={schedule:'Event',routines:'To-do',education:'Schoolwork',celebrations:'Celebration'};
const paMonths='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function paDate(line,base=today()){
 const matches=[],dateToken=/\b(?:(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})|((?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?|(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?(?:,?\s+(\d{4}))?|(today|tomorrow))\b/gi;
 for(const m of line.matchAll(dateToken)){
  let date='',note='';
  if(m[1]){
   const [a,b]=m[1].split(/[-/.]/);
   if(a.length===4)date=olReadDate(m[1]);
   else if(+a>12||+b>12||+a===+b)date=olReadDate(m[1],+b>12?'MDY':'DMY')
  }else if(m[8]){
   date=dayPlus(base,m[8].toLowerCase()==='today'?0:1);note='Relative to today'
  }else{
   const month=paMonths.indexOf((m[2]||m[6]).slice(0,3).toLowerCase())+1,day=m[3]||m[5],year=m[4]||m[7];
   const stamp=y=>olReadDate([y,month,day].join('-'));
   date=stamp(year||base.slice(0,4));
   if(!year&&date){if(date<base)date=stamp(+base.slice(0,4)+1);note='Confirm the inferred year'}
  }
  matches.push({date,note,raw:m[0]})
 }
 const dow=line.match(/\b(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/i);
 const digit=dow?['mon','tue','wed','thu','fri','sat','sun'].indexOf(dow[0].slice(0,3).toLowerCase()):-1;
 if(matches.length){
  const hit=matches[0];
  if(!hit.date||matches.some(m=>m.date!==hit.date)||digit>=0&&asDow(hit.date)!==digit)return {date:'',note:'Check the date in the source',raw:''};
  return hit
 }
 if(/\b\d{1,2}[-/]\d{1,2}\b/.test(line))return {date:'',note:'Enter the full date',raw:''};
 if(digit>=0){
  const offset=(digit-asDow(base)+7)%7;
  return {date:dayPlus(base,offset||7),raw:dow[0],note:'Check the suggested weekday'}
 }
 return {date:'',note:'Choose a date',raw:''}
}
function paTime(line){
 const times=[];
 for(const m of line.matchAll(/\b(?:(noon|midnight)|(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?|(2[0-3]|[01]?\d):([0-5]\d))(?=$|[\s,.!?;–—-])/gi)){
  let h=+(m[2]||m[5]||0),min=+(m[3]||m[6]||0);
  if(m[1])h=m[1].toLowerCase()==='noon'?12:0;
  if(m[4]){
   if(h<1||h>12||min>59)return {time:'',note:'Check the time'};
   h=h%12+(m[4].toLowerCase()==='p'?12:0)
  }
  times.push({raw:m[0],time:clock(h*60+min)})
 }
 if(!times.length)return {time:''};
 if(times.length===1)return times[0];
 const duration=tmin(times[1].time)-tmin(times[0].time);
 if(times.length===2&&duration>0&&/(?:\s+to\s+|[–—-])\s*\d{1,2}(?:[:.]|\s*[ap]m)/i.test(line))return {...times[0],duration,raw2:times[1].raw};
 return {time:'',note:'Multiple times. Check the start.'}
}
function paClean(t){
 return t.replace(/https?:\/\/\S+|\S+@\S+|\+?\d(?:[\s()-]*\d){6,}/gi,'').replace(/[\s•]+/g,' ').trim().slice(0,150)
}
function paParse(source){
 const lines=source.replace(/(^|\n)((?:date|when):[^\n]*)\r?\n\s*time:\s*([^\n]+)/gi,'$1$2 at $3').split(/\r?\n|;\s+|(?<=[.!?])\s+(?=[A-Z])/).map(x=>x.trim()).filter(Boolean);
 const subject=paClean(lines.find(x=>/^subject:/i.test(x))?.replace(/^subject:\s*/i,'')||'');
 const items=[],keys=new Set();let heading=subject;
 for(let line of lines){
  if(/^(from|to|cc|bcc|sent|reply-to|subject):/i.test(line)||/^>/.test(line))continue;
  const {date,note,raw}=paDate(line),time=paTime(line);
  const task=/\b(please|bring|pack|send|pay|sign|submit|complete|due|return|confirm|apply|register|rsvp|respond|reply|wear|permission|deadline|remind|prepare|order|collect)\b/i.test(line);
  const study=/\b(assignment|project|essay|homework|worksheet|exam|quiz|test)\b/i.test(line);
  const event=/\b(concert|class|meeting|trip|visit|appointment|practice|party|game|rehearsal|performance|interview|tournament|workshop|picnic|excursion|assembly|ceremony|event)\b/i.test(line);
  if(!date&&!task&&!study&&!event&&!time.time&&!/check the date|full date/i.test(note)){
   if(!heading&&line.length<80&&!/^(dear|hi|hello|thanks|regards)/i.test(line))heading=paClean(line);
   continue
  }
  const module=study?'education':task&&(!event||/\b(by|due|deadline|rsvp|bring|pack)\b/i.test(line))?'routines':/\b(party|birthday)\b/i.test(line)?'celebrations':'schedule';
  let title=line;
  for(const token of [raw,time.raw,time.raw2])if(token)title=title.replace(token,' ');
  title=paClean(title.replace(/^\s*(?:[-*•]|date:|when:|reminder:|please\b)\s*/i,'').replace(/\b(?:(?:on|at|by|from|until|to|for|is|due)\b[\s.,–—:-]*)+$/i,'').replace(/[\s.,–—:-]+$/g,''));
  if(!title||title.length<3||/^((mon|tue|wed|thu|fri|sat|sun)\w*|time|date|when)$/i.test(title))title=heading;
  if(!title)title='Review notice';
  const key=[fpPerson(title),date,time.time].join('|');if(keys.has(key))continue;
  keys.add(key);
  items.push({title:title[0].toUpperCase()+title.slice(1),module,due:date,time:time.time,duration:time.duration||'',note:[note,time.note,date&&date<today()?'Past date':''].filter(Boolean).join(' · '),source:line.slice(0,300)});
 }
 if(!items.length)items.push({title:heading||'Review notice',module:'routines',note:'No clear event found. Edit this to-do.'});
 return items
}
function paCapture(source='',type='School email or notice'){
 if(!asEdit())return;
 const finance=state.finance&&cashAccess();
 const choices=['School email or notice',...(finance?['Paid receipt','Unpaid bill']:[])];
 modalOpen('Capture from text','<form autocomplete="off" id="pa-capture" class="form-grid planform">'+
 pselect('kind','What are you adding?',choices,type,true)+
 parea('raw','Paste the text',source,7,'maxlength="12000" required placeholder="Subject: Science fair&#10;Science fair on January 14 at 6 pm.&#10;Please return the form by January 10."')+
 '<div class="span2">'+asNote('Read on this device. Remove personal details first. Use one date or action per line. Nothing is saved or sent to ChatGPT when you preview.')+'</div>'+
 '<div class="span2 inline pend">'+(finance?olBtn('Use receipt photo','receipt'):'')+submitBtn('Preview items')+'</div></form>')
}
function paReview(items,title,source=''){
 if(!asEdit())return;
 const options=Object.keys(paTypes).filter(writable);
 const body=items.slice(0,20).map((r,i)=>{
  const duplicate=state.records.some(x=>!done(x)&&x.module===r.module&&fpPerson(x.title)===fpPerson(r.title)&&(x.due||'')===(r.due||'')&&(x.time||'')===(r.time||'')&&fpPerson(x.assignee)===fpPerson(r.assignee));
  const note=[duplicate?'Already planned':r.note].filter(Boolean).join(' · ');
  return '<section class="pa-proposal"><label class="pa-pick"><input type="checkbox" value="'+i+'" name="pick" '+(duplicate?'':'checked')+'>Include item '+(i+1)+'</label>'+
   (r.source?'<details><summary>Source line</summary><p>'+esc(r.source)+'</p></details>':'')+
   (note?'<div class="pa-alert">'+esc(note)+'</div>':'')+
   '<fieldset class="form-grid" '+(duplicate?'disabled':'')+'>'+
   pfield('title'+i,'Title',r.title,'text','required maxlength="160"',true)+
   '<label class="labelled"><span>Type</span><select name="type'+i+'">'+options.map(m=>'<option value="'+m+'" '+(m===r.module?'selected':'')+'>'+paTypes[m]+'</option>').join('')+'</select></label>'+
   pfield('due'+i,'Date',r.due,'date','required')+pfield('time'+i,'Time',r.time,'time')+
   pfield('duration'+i,'Minutes',r.duration,'number','min="1" max="1440"')+
   pfield('who'+i,'Assigned to',r.assignee,'text','maxlength="80" placeholder="Anyone"',true)+
   (r.description?parea('note'+i,'Instructions',r.description,2,'maxlength="1800"'):'')+'</fieldset></section>'
 }).join('');
 modalOpen(title,'<form id="pa-review" autocomplete="off">'+
 asNote('Check titles, dates and who can see them. Only selected fields will be saved. Source lines are excluded.'+(items.length>20?' Showing the first 20 items. Split longer lists.':''))+
 body+'<div class="pa-save">'+pselect('target','Save to',['My private drafts · 7 days','Shared family plan'],'My private drafts · 7 days',true)+
 (source?'<label class="pa-pick"><input type="checkbox" name="reply">Include a polite reply in my draft</label>':'')+
 '<div class="inline pend">'+(source?paBtn('Edit source','back'):'')+submitBtn('Save draft')+'</div></div></form>');
 const form=document.getElementById('pa-review');form.pasteText=source;
 form.onchange=e=>{
  if(e.target.name==='pick')e.target.closest('section').querySelector('fieldset').disabled=!e.target.checked;
  if(e.target.name==='target'){
   const shared=e.target.value==='Shared family plan';
   form.querySelector('button[type=submit]').textContent=shared?'Add to family plan':'Save draft';
   if(form.elements.reply){form.elements.reply.disabled=shared;form.elements.reply.parentElement.style.display=shared?'none':''}
  }
 }
}
function paExpenseFields(text,paid){
 const r=olReceiptText(text),lines=text.split(/\r?\n/);
 const d=lines.filter(x=>paid||/\b(due|by|before)\b/i.test(x)).map(x=>paDate(x)).filter(x=>x.date||/Check the date/.test(x.note));
 const dates=[...new Set(d.map(x=>x.date))];
 const date=dates.length===1&&(!paid||dates[0]<=today())?dates[0]:'';
 const fee=lines.filter(x=>/\b(amount due|due|fee|payable|balance owing|cost)\b/i.test(x)).flatMap(x=>[...x.matchAll(/(?:CAD\s*|\$)\s*([\d,]+(?:\.\d{1,2})?)(?![\d.])/gi)].map(m=>olReadMoney(m[1]))).filter(x=>x>0);
 const amounts=[...new Set([...r.totals,...(paid?[]:fee)])];
 const foreign=[...text.matchAll(/\b(CAD|USD|EUR|GBP|INR|AUD)\b/gi)].some(x=>x[1].toUpperCase()!==finCur())||/[£€₹]/.test(text);
 const amount=amounts.length===1&&!foreign&&!/\b(?:refund|credit note|voided)\b/i.test(text)?finDec(amounts[0]):'';
 const title=paClean(r.title||'');
 return {title,date,amount,foreign}
}
function paExpense(text,paid){
 if(!cashAccess()||!state.finance)return;
 const {title,date,amount,foreign}=paExpenseFields(text,paid);
 if(paid){
  olReceiptForm();
  const f=document.getElementById('ol-receipt').elements;
  f.title.value=title;f.date.value=date;f.amount.value=amount;
 }else editForm('expenses',null,{title,due:date,amount,status:'Planned'});
 const f=modal.querySelector('form');
 if(paid)f.addEventListener('input',e=>{if(e.target.name!=='checked')f.elements.checked.checked=false});
 f.insertAdjacentHTML('afterbegin','<details class="span2 pa-source"><summary>Check source text</summary><p>'+esc(text)+'</p></details>');
 f.insertAdjacentHTML('afterbegin','<p class="pa-alert span2">'+esc('Check the suggested fields in '+finCur()+'. '+(foreign?'Possible currency mismatch. Enter the converted amount. ':!amount?'Confirm the total manually. ':'')+(!date?'Enter the date. ':'')+(paid?'Save only if already paid.':'Keep Planned to leave this unpaid.'))+'</p>')
}
function paReply(items){
 const details=items.map(x=>'• '+x.title+' — '+dateLabel(x.due)+(x.time?' at '+twelve(x.time):'')).join('\n');
 return 'Hello,\n\nThank you for the update. I’ve noted the following dates.\n\n'+details+'\n\nPlease let me know if there is anything else we need to prepare.\n\nKind regards,\n[Your name]'
}
async function paSubmit(form,fd,v){
 if(!asEdit())return;
 if(form.id==='pa-capture'){
  if(!v.raw.trim())throw Error('Paste some text first.');
  if(v.kind==='Paid receipt'||v.kind==='Unpaid bill')return paExpense(v.raw,v.kind==='Paid receipt');
  return paReview(paParse(v.raw),'Review captured plans',v.raw)
 }
 if(form.id!=='pa-review')return;
 const items=fd.getAll('pick').map(i=>({module:v['type'+i],title:v['title'+i].trim(),due:v['due'+i],time:v['time'+i],duration:v['duration'+i],assignee:v['who'+i],description:v['note'+i]||''}));
 if(!items.length)throw Error('Select at least one item.');
 if(v.target==='Shared family plan')return commitPlan(items,'week');
 await api('planner/drafts','POST',{text:fd.has('reply')?paReply(items):'',title:(items[0].title+(items.length>1?' + '+(items.length-1)+' more':'')).slice(0,150),items});
 modal.innerHTML='';navigate('drafts');toast('Saved privately for seven days.')
}
function paAction(action,el){
 const key=el.dataset.key;
 if(action==='brief'){asMode='brief';asQuestion='';return navigate('assistant')}
 if(action==='day'){
  const s=paSchedule(fpCurrentMinutes(),[key]);
  return modalOpen(dateLabel(key),(s.work.map(asEvent).join('')||asNote('No plans on this date.'))+
   asActions(asBtn('Family week','day',key),asEdit()?asBtn('Add event','gap',key+'||','primary'):''))
 }
 if(action==='budget'&&state.finance){finPeriod='';finTab='Budget';return navigate('finance')}
 if(!asEdit())return;
 if(action==='capture')return paCapture();
 if(action==='back')return paCapture(el.closest('form').pasteText);
 if(action==='prompt')return asPrepare(key,paPrompt(key));
 const s=paSchedule();
 if(action==='agenda')return textPreview('Family meeting',paAgenda(s).map(x=>x.join('\n')).join('\n\n'));
 if(action==='book'){
  const gap=s.dates.map(d=>s.free(d,15,1020)[0]).find(Boolean);
  return editForm('schedule',null,{title:'Family meeting',duration:15,due:gap?.due||'',time:gap?.time||'',description:'Wins, calendar, responsibilities, dinners and family time.'})
 }
 if(action==='prep'||action==='study'){
  const items=action==='prep'?paPrep(s):paStudy(s);
  if(!items.length)return toast('The schedule changed. Check the brief again.');
  return paReview(items,action==='prep'?'Prepare for tomorrow':'Study blocks')
 }
 if(action==='move'){
  const [id,time]=key.split('|'),r=state.records.find(x=>x.id===id);
  if(!r||!writable(r.module)||!s.free(r.due,paMin(r)).some(x=>x.time===time))throw Error('Check the latest schedule for a new time.');
  return editForm(r.module,{...r,time})
 }
}
