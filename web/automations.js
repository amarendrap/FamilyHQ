function rmIllustration(){
 return `<svg viewBox="0 0 200 122" class="rm-clock" fill="none" stroke="#15493f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <ellipse cx="102" cy="110" rx="68" ry="6" fill="#bbdac5" stroke="none"/>
 <g transform="rotate(-9 100 61)"><path d="M72 88l-9 18m65-18 9 18M70 33 59 19m71 14 11-14" stroke-width="6"/>
 <circle cx="100" cy="60" r="45" fill="#6fbc95"/><circle cx="100" cy="60" r="37" fill="#fffdf4"/>
 <path d="M100 30v4m0 52v4M70 60h4m52 0h4M83 48l17 12 16-20" />
 <circle cx="100" cy="60" r="4" fill="#ffbe6e"/>
 <path d="M44 35A21 21 0 0 1 78 9ZM156 35A21 21 0 0 0 122 9Z" fill="#f8bd67"/></g>
 <path d="M23 36v12m-6-6h12m141 24v16m-8-8h16M35 75l-8 7m128-70 4-8m5 17 10-4"/></svg>`
}
const alPresets=[
 ['School morning','start our morning','07:00','Weekdays','Good morning! Time to get dressed, eat breakfast and check school bags.'],
 ['Bedtime','start bedtime','20:30','Daily','Time to wind down. Put devices away, brush teeth and pick a story.'],
 ['Dinner','call everyone for dinner','18:00','Voice','Dinner is ready. Please wash your hands and help set the table.'],
 ['Chore rotation','start cleanup','19:00','Daily','Let’s take ten minutes to tidy up. Please check your tasks in Family HQ.'],
 ['Sunday reset','start our Sunday review','19:00','Sunday','Let’s check the calendar, plan dinners and agree on next week’s chores.'],
 ['Leaving home','start our exit checklist','08:00','Voice','Check the windows, lights, keys and bags before heading out.']
];
function alPage(){
 const cards=rmCards();
 return `<div class="rm-grid"><div class="rm-stack"><section class="card">${rmTitle('Alexa routine builder',asEdit()?rmBtn('New routine','al-new','','primary'):'')}
 ${rmTip('Create a private setup card. Copy the phrase and announcement to the Alexa app, then test on your speaker.')}
 ${asEdit()?`<div class="rm-options">${alPresets.map((x,i)=>rmBtn(lineIcon(['calendar','routines','meals','chores','week','home'][i],19)+esc(x[0]),'al-new',i)).join('')}</div>`:rmTip('An editor can prepare routine cards.')}
 </section><section class="card">${rmTitle('My setup cards')}
 ${cards.map(x=>`<article class="rm-item"><div class="rm-main"><div><b>${esc(x.title)}</b><small>${esc(x.trigger==='Voice'?'Alexa, '+x.phrase:x.trigger+' · '+twelve(x.time))}</small></div>${rmFlag(x.tested?'Tested by you':'To set up',x.tested?'':'warm')}</div>
 ${rmControls(rmBtn('View steps','al-open',x.id,'subtle'),rmBtn('Edit','al-edit',x.id))}</article>`).join('')||rmTip('Pick a starting point above. Saved cards stay private across your devices.')}
 </section></div>
 <aside class="rm-stack"><section class="card">${rmTitle('Using Alexa')}
 ${rmTip('The Alexa app controls your Echo. Cards here do not connect to Amazon or change your smart home. Use only words safe to hear on a shared speaker.')}
 <h3>Calendar announcements</h3>${rmTip('In Alexa, open More › Settings › Preferences › Calendar. Choose your provider and follow its prompts. Check which calendars are visible and ask Alexa about your next event.')}
 ${rmNav('Prepare calendar','Calendars','subtle')}</section>
 <section class="card">${rmTitle('Voice in Family HQ')}${rmTip('Dictate a reminder or add a grocery with the existing voice tools. Review the item before saving.')}${asEdit()?pbtn('Voice & Alexa','voice'):''}</section></aside></div>`
}
function alEdit(card){
 const x=card||{};
 modalOpen(x.id?'Edit routine card':'Create routine card',rmForm('card',
 pfield('title','Routine name',x.title,'text','required maxlength="90"',true)+
 pselect('trigger','Trigger',['Voice','Daily','Weekdays','Weekends','Sunday'],x.trigger||'Voice')+
 pfield('time','Scheduled time',x.time||'07:00','time','required')+
 pfield('phrase','Voice phrase after “Alexa”',x.phrase,'text','required maxlength="120" placeholder="start our morning"',true)+
 parea('words','Announcement',x.words,4,'required maxlength="300"')+
 `<div class="span2">${rmTip('Voice triggers ignore the scheduled time. For scheduled routines, the voice phrase is an optional alternative to set up separately. Keep private information out of announcements.')}</div>`,'Save setup card',x.id))
}
function alSteps(x){
 const trigger=x.trigger==='Voice'?'Voice · '+x.phrase:x.trigger+' · '+twelve(x.time);
 modalOpen(x.title,`<ol class="as-steps"><li>Open Routines in the Alexa app and create a routine.</li><li>Choose the trigger below, then add an announcement or spoken response.</li><li>Select your speaker, save in Alexa and test the routine.</li></ol>
 <label class="labelled">Trigger<input value="${esc(trigger)}" readonly></label><label class="labelled">Announcement<textarea id="plan-copy" readonly rows="3">${esc(x.words)}</textarea></label>
 ${rmControls(pbtn('Copy announcement','copy'),x.trigger==='Voice'?rmBtn('Copy phrase','al-phrase',x.id):'',rmBtn('Listen locally','al-play',x.id))}
 ${rmTip('The listening preview uses an available on-device voice. Only mark tested after you verify your Alexa routine. This status is self-reported.')}
 <div class="modal-foot">${rmBtn('Remove card','remove-card',x.id,'danger')+rmBtn(x.tested?'Mark untested':'Mark tested','tested',x.id,'primary')}</div>`)
}
async function alAction(a,key){
 if(!asEdit())return;
 const x=rmCards().find(c=>c.id===key);
 if(a==='transfer'){
  const v=Object.fromEntries(new FormData(document.getElementById('plan-alexa')));
  rmGo('Alexa');return alEdit({...v,trigger:v.time?'Daily':'Voice'})
 }
 if(a==='new'){
  if(key==='')return alEdit();
  const [title,phrase,time,trigger,words]=alPresets[key];return alEdit({title,phrase,time,trigger,words})
 }
 if(!x)throw Error('Refresh to see the latest setup cards.');
 if(a==='open')return alSteps(x);
 if(a==='edit')return alEdit(x);
 if(a==='phrase'){
  try{await navigator.clipboard.writeText(x.phrase);toast('Voice phrase copied.')}catch{throw Error('Select the trigger above and copy the phrase.')}
 }
 if(a==='play'){
  const voice=window.speechSynthesis?.getVoices().find(v=>v.localService&&/^en/i.test(v.lang));
  if(!voice)throw Error('No local English voice available. Test in the Alexa app.');
  const msg=new SpeechSynthesisUtterance(x.words);msg.voice=voice;
  modal.stopListening=()=>window.speechSynthesis.cancel();
  modal.stopListening();window.speechSynthesis.speak(msg)
 }
}
// An optional one-use location check. The landmark and samples never leave page memory.
function rmPlacePanel(){
 if(!rmPlace)return rmTip('Get a reminder on returning here or leaving. Only works while the page is active. No location is saved.')+rmBtn('Set a place reminder','place');
 return `<div class="rm-local"><b>${esc(rmPlace.title)}</b>${rmTip(rmPlace.triggered?'You reached your trigger.':rmPlace.error||rmPlace.info||'Checking this location…')}${rmBtn(rmPlace.triggered?'Dismiss':'Stop monitoring','stop-place')}</div>`
}
function rmPlaceAction(action){
 if(action==='stop-place'){
  if(rmPlace?.watch!=null)navigator.geolocation.clearWatch(rmPlace.watch);
  rmPlace=null;draw();return
 }
 modalOpen('Place reminder',rmForm('place',pfield('title','Remind me to','','text','required maxlength="90" placeholder="Take the return parcel"',true)+
 pselect('mode','When',['Leaving here','Returning here'],'Leaving here')+pselect('radius','Distance',['200 metres','500 metres','1000 metres'],'500 metres')+
 `<div class="span2">${rmTip('Your browser will ask for location access. The first accurate reading becomes the reference point. Returning requires leaving first. This reminder ends when you reload or close this page. Location is never uploaded to Family HQ.')}</div>`,'Use this location'))
}
function rmDistance(a,b){
 const rad=Math.PI/180,sq=v=>Math.sin(v*rad/2)**2;
 return 12742000*Math.asin(Math.min(1,Math.sqrt(sq(a.latitude-b.latitude)+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*sq(a.longitude-b.longitude))))
}
function rmCross(p,pos){
 if(pos.accuracy>p.radius/2){p.info='Waiting for a more accurate location.';return false}
 if(!p.origin)p.origin={latitude:pos.latitude,longitude:pos.longitude,accuracy:pos.accuracy};
 const d=rmDistance(p.origin,pos),margin=p.origin.accuracy+pos.accuracy;
 if(d>p.radius+margin)p.left=true;
 p.info=(p.left?'Waiting for your return':'Watching for departure')+' · '+p.radius+' m';
 return !!p.left&&(p.mode==='Leaving here'||d+margin<p.radius)
}
function rmStartPlace(v){
 if(!navigator.geolocation)throw Error('Location is unavailable in this browser.');
 const p={title:v.title,mode:v.mode,radius:parseInt(v.radius)};rmPlace=p;
 const update=()=>{if(page==='automations'&&rmTab==='Reminders'&&!modal.innerHTML)draw()};
 p.watch=navigator.geolocation.watchPosition(pos=>{
  if(p!==rmPlace||p.triggered||document.visibilityState==='hidden')return;
  p.error='';
  if(rmCross(p,pos.coords)){
   p.triggered=Date.now();p.origin=null;navigator.geolocation.clearWatch(p.watch);p.watch=null;
   if(!rmQuiet(rmPrefs(),rmMoment().time))toast('Your place reminder is ready. Open Automations.');
   checkNotifications()
  }
  update()
 },e=>{
  if(p!==rmPlace)return;
  p.error=e.code===1?'Location permission denied. Stop and check your device settings.':'Waiting for a location signal.';update()
 },{enableHighAccuracy:false,timeout:30000,maximumAge:15000});
 modal.innerHTML='';draw()
}
function rmBoot(){
 const open=()=>{if(!modal.innerHTML&&location.hash==='#family-goals'&&state.board)return fgOpen();if(!modal.innerHTML&&location.hash==='#workflows'&&wfAllowed())return rmGo('Workflows');if(!modal.innerHTML&&location.hash==='#life-os'&&typeof loAllowed==='function'&&loAllowed())return page!=='life-os'&&navigate('life-os');if(!modal.innerHTML&&location.hash==='#my-day'&&typeof pdAllowed==='function'&&pdAllowed())return page!=='myday'&&navigate('myday');
 if(!modal.innerHTML&&location.hash==='#india-deals'&&typeof iaAccess==='function'&&iaAccess())return navigate('india');
 if(!modal.innerHTML&&state.member.role!=='teen'&&['#today','#overview'].includes(location.hash))return navigate(location.hash==='#today'?'today':'dashboard');if(!modal.innerHTML&&location.hash==='#trip-brief'&&state.travel&&typeof tbOpen==='function')return tbOpen();if(!modal.innerHTML&&location.hash==='#wealth'&&typeof wlJump==='function'&&miAccess())return wlJump();if(!modal.innerHTML&&location.hash==='#insights'&&typeof miAccess==='function'&&miAccess())return miJump();if(!modal.innerHTML&&location.hash==='#menu'&&state.member.role!=='teen'&&typeof wpOpen==='function')return wpOpen();if(!modal.innerHTML&&state.member.role!=='teen'&&['#reports','#review'].includes(location.hash)&&typeof rvOpen==='function')return rvOpen(location.hash==='#review'?'Sunday review':'Overview');if(!modal.innerHTML&&location.hash==='#security'&&typeof scAllowed==='function'&&scAllowed())return navigate('security');if(!modal.innerHTML&&state.travel&&location.hash==='#travel')return navigate('journey');if(!modal.innerHTML&&state.health&&['#health','#emergency'].includes(location.hash))return whGo(location.hash==='#emergency'?'Emergency':'Today');if(!modal.innerHTML&&location.hash==='#assistant'&&state.member.role!=='teen'){asMode='brief';return navigate('assistant')}if(!modal.innerHTML&&state.care&&['#care','#garage'].includes(location.hash))return hgGo(location.hash==='#garage'?'Garage':'Overview');if(!modal.innerHTML&&location.hash==='#board')return navigate('board');if(!modal.innerHTML&&state.finance&&location.hash==='#planning')return olJump();if(!modal.innerHTML&&['#briefings','#reminders'].includes(location.hash))rmGo(location.hash==='#briefings'?'Briefings':'Reminders')};
 open();window.addEventListener('hashchange',open);
 navigator.serviceWorker?.addEventListener('message',e=>{if(e.data==='open-reminders'&&!modal.innerHTML)rmGo()})
}
