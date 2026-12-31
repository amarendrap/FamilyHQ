const rmDefault={start:'22:00',end:'07:00',quiet:true,follow:60,morning:'07:00',evening:'19:00',daily:true,nightly:true,sunday:true,personal:false};
const rmPrefs=()=>({...rmDefault,...state.reminders?.prefs});
const rmCards=()=>state.reminders?.cards||[];
const rmZone=()=>state.settings.timezone||'America/Toronto';
let rmTab='Reminders',rmFilter='Open',rmDeviceError='',rmSending=false,rmPlace=null,rmSelected='';
const rmTabs=[['Reminders','bell'],['Briefings','assistant'],['Calendars','calendar'],['Alexa','voice'],['Workflows','routines']];
const rmBtn=(s,a,k='',cls='')=>button(s,'rm-'+a,`data-key="${esc(k)}"`,cls);
const rmNav=(label,k='Reminders',cls='')=>rmBtn(label,'tab',k,cls);
const rmTip=s=>`<p class="rm-tip">${esc(s)}</p>`;
const rmFlag=(s,cls='')=>`<span class="rm-flag ${cls}">${esc(s)}</span>`;
const rmTitle=(s,actions='')=>`<div class="rm-title"><h2>${esc(s)}</h2><div class="inline">${actions}</div></div>`;
const rmControls=(...xs)=>`<div class="inline rm-controls">${xs.join('')}</div>`;
const rmCheck=(name,label,checked=false,more='')=>`<label class="rm-check"><input type="checkbox" name="${name}" ${checked?'checked':''} ${more}><span>${esc(label)}</span></label>`;
const rmForm=(mode,content,submit,id='',extra='')=>`<form id="rm-${mode}" data-id="${esc(id)}" data-version="${esc(state.reminders?.revision||'new')}" class="form-grid planform">${content}<div class="span2 inline pend">${extra}${submitBtn(submit)}</div></form>`;
function rmGo(tab='Reminders'){
 modal.stopListening?.();modal.stopListening=null;
 modal.innerHTML='';rmTab=tab;rmFilter='Open';navigate('automations')
}
function rmQuiet(p,t){return p.quiet&&(p.start<p.end?t>=p.start&&t<p.end:t>=p.start||t<p.end)}
function rmMoment(now=Date.now()){
 const d=new Intl.DateTimeFormat('sv-SE',{timeZone:rmZone(),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(now));
 return {now,date:d.slice(0,10),time:d.slice(-5)}
}
// Use local household time rather than UTC day boundaries for lead days and the next occurrence.
function rmRows(moment=rmMoment(),p=rmPrefs()){
 const {date,time,now}=moment,marks=new Map((state.reminders?.marks||[]).map(m=>[m.key,m]));
 const me=fpPerson(memberName()),out=[];
 const add=(r,type)=>{
  if(!r.due||done(r))return;
  if(p.personal&&r.assignee&&fpPerson(r.assignee)!==me)return;
  const key=[type,r.id,r.due,r.time||''].join('|'),mark=marks.get(key);
  const notice=Math.max(0,Math.min(365,parseInt(r.remind)||0)),lead=dayPlus(date,notice);
  const ahead=r.due>lead;
  if(ahead&&r.due>dayPlus(date,7)&&!mark)return;
  const late=r.due<date||(r.due===date&&r.time&&time>r.time);
  const arrived=!ahead&&(!r.time||r.due<date||r.time<=time||(r.due<lead&&r.due>date));
  const status=mark?.until===0?'Acknowledged':mark?.until>now?'Snoozed':ahead?'Upcoming':'Open';
  const follow=p.follow&&late&&(r.due<date||tmin(time)-tmin(r.time)>=p.follow);
  out.push({r,key,type,mark,late:!!late,status,notify:status==='Open'&&(mark?.until>0||arrived),follow:!!follow})
 };
 for(const r of state.records.concat(fpEvents()))add(r,'row');
 for(const r of finItems())if(['payday','allowance'].includes(r.kind)&&!r.paused)add({...r,module:'finance'},'money');
 if(state.finance&&typeof olRenewals==='function')for(const r of olRenewals())add(r,'renewal');
 if(state.care&&typeof hgEvents==='function')for(const r of hgEvents())add(r,'care');
 if(state.board&&typeof bdEvents==='function')for(const r of bdEvents())add(r,'board');
 for(const r of kExpiring())add({id:r.id,title:'Check '+r.name,module:'groceries',due:r.expires,remind:3},'expiry');
 for(const r of kLow())add({id:r.id,title:'Low stock · '+r.name,module:'groceries',due:date},'stock');
 return out.sort((a,b)=>Number(b.late)-Number(a.late)||a.r.due.localeCompare(b.r.due)||(a.r.time||'99').localeCompare(b.r.time||'99')||a.r.title.localeCompare(b.r.title))
}
function rmSignals(moment=rmMoment()){
 const p=rmPrefs(),{time,date}=moment;
 if(rmQuiet(p,time))return [];
 const keys=rmRows(moment,p).filter(x=>x.notify).map(x=>[x.key,date,x.mark?.until||0,x.follow?'again':'first'].join(':'));
 if(state.travel&&typeof jtAlerts==='function')for(const x of jtAlerts())keys.push('trip-'+date+'-'+x.id+'-'+x.revision);
 if(state.health)for(const k of state.health.due)keys.push('personal-'+date+'-'+k);
 const sunday=asDow(date)===6;
 if(time>=p.morning&&time<p.evening&&p.daily)keys.push(date+'-morning');
 if(time>=p.evening&&(p.nightly||sunday&&p.sunday))keys.push(date+(sunday&&p.sunday?'-weekly':'-evening'));
 for(const {w,s} of wfDue(moment))if(w.notify)keys.push('workflow-'+w.id+'-'+s.slot);
 if(rmPlace?.triggered)keys.push('place-'+rmPlace.triggered);
 return keys
}
function rmPaused(){try{return localStorage.getItem('family-hq-alerts-paused')==='yes'}catch{return false}}
function rmDeviceState(){
 if(rmPaused())return 'Paused on this device';
 if(typeof Notification==='undefined')return 'Unavailable here. On iPhone, add Family HQ to your Home Screen and open it there.';
 if(Notification.permission==='denied')return 'Blocked by device settings';
 if(Notification.permission!=='granted')return 'Permission required';
 return rmDeviceError||'Allowed on this device'
}
async function rmNotify(test=false){
 const note={body:test?'Test received. Your device can show alerts.':'Open Family HQ to review your reminders and briefing.',tag:'family-hq',icon:'/icon.svg'};
 if(navigator.serviceWorker){
  try{
   await navigator.serviceWorker.register('/device.js');
   const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(reject,3500))]);
   await reg.showNotification('Family HQ',note);return
  }catch{}
 }
 const n=new Notification('Family HQ',note);
 n.onclick=()=>{window.focus();if(!modal.innerHTML)rmGo();n.close()}
}
async function rmEnable(){
 if(typeof Notification==='undefined')return toast('Use the calendar reminders below or open the app from your Home Screen.');
 const granted=await Notification.requestPermission();
 if(granted!=='granted'){draw();return toast('Notifications are off. Check your device settings.')}
 try{localStorage.removeItem('family-hq-alerts-paused')}catch{}
 try{await rmNotify(true);rmDeviceError='';toast('Test notification requested.')}
 catch{rmDeviceError='Test failed. Check device permissions.';toast(rmDeviceError)}
 draw()
}
async function checkNotifications(){if(state.member.role==='teen')return;
 if(rmSending||rmPaused()||typeof Notification==='undefined'||Notification.permission!=='granted'||document.visibilityState==='hidden')return;
 const prefix='hq-'+(state.reminders?.deviceKey||'local')+'-';
 const keys=rmSignals().filter(k=>{
  if(notified.has(k))return false;
  try{return !sessionStorage.getItem(prefix+k)}catch{return true}
 });
 if(!keys.length)return;
 rmSending=true;
 try{
  await rmNotify();
  for(const k of keys){notified.add(k);try{sessionStorage.setItem(prefix+k,'1')}catch{}}
  rmDeviceError=''
 }catch{rmDeviceError='Device notifications unavailable.'}finally{rmSending=false}
}
function rmSettings(){
 const p=rmPrefs();
 modalOpen('Reminder preferences',rmForm('prefs',`<div class="span2">${rmTip('These settings are yours across devices. All times use '+rmZone()+'.')}${rmCheck('personal','Only my assignments and unassigned items',p.personal)}
 ${rmCheck('quiet','Silence app alerts during quiet hours',p.quiet)}</div>`+
 pfield('start','Quiet from',p.start,'time','required')+pfield('end','Until',p.end,'time','required')+
 pselect('follow','Repeat an overdue alert once',['Off','15 minutes','30 minutes','60 minutes','120 minutes'],p.follow?p.follow+' minutes':'Off',true)+
 `<div class="span2"><h3>Briefing alerts</h3>${rmCheck('daily','Morning overview',p.daily)}${rmCheck('nightly','Evening preparation',p.nightly)}${rmCheck('sunday','Sunday review at evening time',p.sunday)}</div>`+
 pfield('morning','Morning',p.morning,'time','required')+pfield('evening','Evening',p.evening,'time','required')+
 `<div class="span2">${rmTip('App alerts run while this page is active. Calendar alarms and ChatGPT schedules have separate settings. Alerts never include household details.')}</div>`,'Save preferences'))
}
function rmItem(x){
 const {type,key,status,mark,late}=x;
 const r=noShare(x.r.module)?{...x.r,title:x.r.module==='documents'?'Private document reminder':'Wellness reminder',assignee:''}:x.r;
 const complete=type==='row'&&!r.parent&&writable(r.module)&&!isBill(r.module)&&!noShare(r.module)?button(lineIcon('check',16),'complete',`aria-label="Complete ${esc(r.title)}" data-id="${esc(r.id)}"`,'rm-done'):'';
 const action=type==='care'?hgBtn('Review','view',r.id):type==='board'?bdButton('Review','view',r.id):type==='renewal'?olAdd(r.id,'Review'):type==='money'?fb('Review','review',r.id):type!=='row'?kOpen('Pantry','View pantry'):asJump(r);
 const muted=['Snoozed','Acknowledged'].includes(status);
 const subtitle=[type==='care'?'Home & garage':type==='board'?'Family board':type==='money'||type==='renewal'?'Family finances':type==='row'?md(r.module)[1]:'Pantry',dateLabel(r.due),r.time&&twelve(r.time),r.assignee].filter(Boolean).join(' · ');
 const badge=muted?rmFlag(status):late?rmFlag('Overdue','urgent'):r.due===today()?rmFlag('Today','warm'):rmFlag('Upcoming');
 const desc=status==='Snoozed'?rmTip('Returns '+fmtLocal(mark.until)):status==='Acknowledged'?rmTip('Silenced for this occurrence. The task stays on your list.'):'';
 return `<article class="rm-item"><div class="rm-main">${complete}<div class="rm-copy"><b>${esc(r.title)}</b><small>${esc(subtitle)}</small></div>${badge}</div>${desc}
 <div class="inline rm-mini">${action}${muted?rmBtn('Restore alert','restore',key):rmBtn('Snooze','later',key)+rmBtn('Acknowledge','ack',key,'subtle')}</div></article>`
}
function rmList(){
 const all=rmRows();
 const tabs=['Open','Upcoming','Snoozed','Acknowledged'];
 const count=k=>all.filter(x=>x.status===k).length;
 const shown=all.filter(x=>x.status===rmFilter);
 const hints={Open:'Due, overdue or within your reminder window.',Upcoming:'The next seven days, beyond your current reminder window.',Snoozed:'These alerts return at the chosen time.',Acknowledged:'These reminders are muted for you. The original tasks stay open.'};
 return wfDueNotice()+(state.travel&&typeof jtStrip==='function'?jtStrip(true):'')+(state.health&&typeof whStrip==='function'?whStrip():'')+`<div class="rm-grid"><section class="card">${rmTitle('Your reminders',asEdit()?button('New reminder','add','data-module="routines"','subtle'):'')}
 <div class="rm-switch">${tabs.map(k=>`<button type="button" data-action="rm-filter" data-key="${k}" aria-pressed="${rmFilter===k}">${k} · ${count(k)}</button>`).join('')}</div>
 ${rmTip(hints[rmFilter])}${shown.map(rmItem).join('')||`<div class="rm-empty">${lineIcon('check',26)}<h3>Nothing here right now</h3>${rmTip('Use the tabs above to check your other reminders.')}</div>`}</section>
 <aside class="rm-stack">${rmDeviceCard()}<section class="card">${rmTitle('Place reminder')}${rmPlacePanel()}</section></aside></div>`
}
function rmDeviceCard(){
 const p=rmPrefs();
 return `<section class="card">${rmTitle('Device alerts')}${rmTip(rmDeviceState())}
 ${rmTip(p.quiet?'Quiet from '+twelve(p.start)+' to '+twelve(p.end)+'.':'Quiet hours are off.')}
 ${rmControls(rmBtn('Enable & test','enable'),typeof Notification!=='undefined'&&Notification.permission==='granted'&&!rmPaused()?rmBtn('Pause','pause'):'')}
 <hr>${rmTip('The app checks while open. For alerts while closed, add alarms to your calendar and check its notification settings.')}${rmNav('Calendar alarms','Calendars','subtle')}</section>`
}
function rmBrief(mode){
 if(mode==='Sunday')return asReview();
 const evening=mode==='Evening',d=evening?dateOffset(1):today(),rows=asDayRows(d);
 const late=rmRows().filter(x=>x.status==='Open'&&x.late&&x.type==='row'&&!x.r.privateEvent&&!noShare(x.r.module)&&!isBill(x.r.module)).map(x=>x.r);
 const lateIds=new Set(late.map(r=>r.id+'|'+r.due));
 const meals=rows.filter(x=>x.module==='meals'),rides=rows.filter(x=>x.id?.endsWith('-pickup')),school=rows.filter(x=>x.module==='education');
 const timed=rows.filter(x=>x.time&&x.module!=='meals'),conflicts=timed.filter(x=>x.clash);
 return asHead(evening?'Get ready for tomorrow':'Start your day',dateLabel(d)+' · Shared plans')+
 asNums(asNum(rows.length,'Planned'),asNum(conflicts.length,'Overlapping'),asNum(late.length,'Overdue alerts'))+
 (late.length?'<h3>Due earlier</h3>'+late.slice(0,4).map(asEvent).join(''):'')+
 (conflicts.length?'<h3>Resolve overlaps</h3>'+conflicts.slice(0,4).map(asEvent).join(''):'')+
 '<h3>'+(evening?'Prepare tonight':'Coming up')+'</h3>'+
 ([...new Set([...rides,...school,...timed,...rows].filter(x=>!meals.includes(x)&&!lateIds.has(x.id+'|'+x.due)))].slice(0,6).map(asEvent).join('')||rmTip('No school, pickup or household plans to prepare.'))+
 '<h3>Meals</h3>'+(meals.map(asEvent).join('')||rmTip('No meals planned for this day.'))+
 asActions(rmBtn('View day','day',d),kOpen('Meals','Open kitchen'),rmNav('Check reminders'))
}
function rmBriefs(){
 const p=rmPrefs(),key=rmSelected||(clock(fpCurrentMinutes())>=p.evening?(asDow(today())===6&&p.sunday?'Sunday':'Evening'):'Morning');
 return `<div class="rm-grid"><section class="card as-answer">
 <div class="rm-switch">${['Morning','Evening','Sunday'].map(k=>`<button type="button" data-action="rm-brief" data-key="${k}" aria-pressed="${key===k}">${k}</button>`).join('')}</div>
 ${rmBrief(key)}</section><aside class="rm-stack"><section class="card">${rmTitle('Briefing schedule')}
 ${[['Morning',p.daily,p.morning],['Evening',p.nightly,p.evening],['Sunday review',p.sunday,p.evening]].map(([s,on,t])=>asLine(s,on?twelve(t):'Off')).join('')}
 ${rmTip(rmZone()+' · Sunday review replaces the evening alert on Sunday when enabled.')}${rmControls(rmBtn('Edit schedule','prefs'),rmBtn('Add calendar alarms','digest'))}
 ${rmTip('Add repeating calendar events to get prompted even with Family HQ closed. Replace old calendar copies if you change times.')}</section>${rmDeviceCard()}</aside></div>`
}
function rmPage(){
 const p=rmPrefs(),all=rmRows(),open=all.filter(x=>x.status==='Open'),snoozed=all.filter(x=>x.status==='Snoozed');
 const openCount=open.length+(state.travel&&typeof jtAlerts==='function'?jtAlerts().length:0)+(state.health?.due.length||0);
 const quick=rmQuiet(p,clock(fpCurrentMinutes()))?'Quiet hours until '+twelve(p.end):p.quiet?'Quiet hours from '+twelve(p.start):'Quiet hours off';
 return intro('Automations','Reminders and routines for your household.',rmBtn('Preferences','prefs')+rmNav('My briefing','Briefings','primary'))+
 `<div class="rm-space"><nav class="rm-tabs" aria-label="Automation tools">${rmTabs.filter(([s])=>s!=='Workflows'||wfAllowed()).map(([s,i])=>`<button type="button" data-action="rm-tab" data-key="${s}" aria-pressed="${rmTab===s}">${lineIcon(i,18)}${s}</button>`).join('')}</nav>
 ${rmTab==='Reminders'?`<div class="rm-banner"><div><div class="eyebrow">${esc(dateLabel(today()))}</div><h2>${openCount?openCount+' open reminder'+(openCount===1?'':'s'):'You’re all caught up'}</h2><p>${open.filter(x=>x.late).length} overdue · ${snoozed.length} snoozed · ${esc(quick)}</p></div>${rmIllustration()}</div>`+rmList():rmTab==='Briefings'?rmBriefs():rmTab==='Calendars'?calPage():rmTab==='Workflows'?wfPage():alPage()}</div>`
}
async function rmWrite(data,version=state.reminders?.revision||'new'){
 const profile=await api('reminders','POST',{...data,version});
 reading++;state.reminders=profile;modal.stopListening?.();modal.stopListening=null;modal.innerHTML='';draw()
}
async function rmAction(action,el){
 const key=el.dataset.key;
 switch(action){
 case 'tab':return rmGo(key);
 case 'filter':rmFilter=key;return draw();
 case 'brief':rmSelected=key;return draw();
 case 'day':weekDay=key;whoWeek='';return navigate('week');
 case 'enable':return rmEnable();
 case 'pause':localStorage.setItem('family-hq-alerts-paused','yes');draw();return toast('Device alerts paused.');
 case 'prefs':return rmSettings();
 case 'later':return modalOpen('Snooze reminder',rmForm('later',pselect('delay','Remind me again',['15 minutes','30 minutes','1 hour','3 hours','Tomorrow at 9 am','Next week at 9 am'],'1 hour',true)+`<div class="span2">${rmTip('Only your alert changes. The due date and other people’s reminders stay the same.')}</div>`,'Snooze',key));
 case 'ack':case 'restore':case 'tested':case 'remove-card':
  if(saving||action==='remove-card'&&!confirm('Remove this setup card? This does not change Alexa.'))return;
  saving=true;
  try{await rmWrite({action,key,id:key});toast(({ack:'Acknowledged. Task unchanged.',restore:'Reminder restored.',tested:'Setup checklist updated.','remove-card':'Card removed.'})[action])}finally{saving=false}
  return;
 case 'digest':return calBriefOptions();
 case 'place':case 'stop-place':return rmPlaceAction(action);
 default:if(action.startsWith('wf-'))return wfAction(action.slice(3),el);
  if(action.startsWith('cal-'))return calAction(action.slice(4),el);
  if(action.startsWith('al-'))return alAction(action.slice(3),key)
 }
}
async function rmSubmit(form,fd,v){
 if(form.id.startsWith('rm-wf-'))return wfSubmit(form,fd,v);
 const version=form.dataset.version,key=form.dataset.id;
 switch(form.id){
 case 'rm-prefs':{
  const prefs={...v,action:'preferences',follow:parseInt(v.follow)||0};
  for(const k of ['quiet','daily','nightly','sunday','personal'])prefs[k]=fd.has(k);
  await rmWrite(prefs,version);toast('Your preferences were saved.');return
 }
 case 'rm-later':{
  const minutes={'15 minutes':15,'30 minutes':30,'1 hour':60,'3 hours':180}[v.delay];
  const until=minutes?Date.now()+minutes*60000:calInstant(dateOffset(v.delay.startsWith('Next')?7:1),'09:00',rmZone());
  await rmWrite({action:'snooze',key,until},version);toast('Snoozed until '+fmtLocal(until));return
 }
 case 'rm-card':await rmWrite({...v,action:'save-card',id:key},version);toast('Alexa setup card saved privately.');return;
 case 'rm-place':return rmStartPlace(v);
 default:return calSubmit(form,fd,v)
 }
}
