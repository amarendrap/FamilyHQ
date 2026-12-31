// Read-only view of the owner's ChatGPT watch. The date picker is a search preview.
// Private drafts use the existing inbox permissions, encryption and retention limits.
let iaSelected='',iaFailed=false;
const iaAccess=()=>!!(state.fareAlert&&state.travel&&isAdmin());
const iaToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Toronto'}).format(new Date());
const iaVisible=()=>iaAccess()&&iaToday()<=state.fareAlert.last;
function iaMatches(r,w){
 const s=(r.title+' '+(r.location||'')).toLowerCase().split(/[^a-z]+/);
 return String(jtStart(r)||'').slice(0,7)===w.first.slice(0,7)&&
  [w.title,...Object.keys(w.routes),...Object.values(w.routes),'Bangalore'].some(t=>s.includes(t.toLowerCase()))
}
function iaStrip(r){
 if(!iaVisible())return '';
 const w=state.fareAlert;
 if(r&&!iaMatches(r,w))return '';
 return `<div class="card jt-strip fp-private">${lineIcon('trips')}<b>${esc(w.title)} flight alerts · ${esc(w.month)}
 <small class="ia-sub">${esc(w.origin)} · ${w.nights} nights · ${esc(iaPrice(w))} per person</small></b>
 ${pnav('View alerts','india','primary')}</div>`
}
function iaPrice(w){
 return 'Under '+w.currency+' '+w.exclusiveLimit.toLocaleString('en-CA')
}
async function iaLoad(){
 iaFailed=false;draftReady=false;
 const seq=inboxRead+1;
 try{await loadInbox()}catch{
  if(seq===inboxRead&&page==='india'){iaFailed=true;if(!modal.innerHTML)draw()}
 }
}
function iaInbox(w,now=Date.now()){
 if(!draftReady)return jtHint(iaFailed?'Couldn’t load your private alerts. Try refreshing or check ChatGPT.':'Checking your private inbox…');
 const list=privateDrafts.filter(d=>d.source==='ChatGPT'&&!d.fromAssistant&&d.title===w.subject&&d.text&&d.expires>now);
 if(!list.length)return '<div class="ia-empty">'+lineIcon('drafts',26)+'<b>No saved deals here yet</b>'+jtHint('New matches arrive in ChatGPT. When a copy reaches My drafts, it appears here for up to seven days.')+'</div>';
 return list.map(d=>`<article class="ia-offer"><b>${esc(fmtLocal(d.created))}</b><p>${esc(d.text)}</p><div class="inline">${pbtn('Review draft','draft',d.id,'subtle')}<small>Expires ${esc(fmtLocal(d.expires))}</small></div></article>`).join('')+jtHint('Prices can change. Confirm the final fare and baggage terms with the airline.')
}
function iaDates(w,at,selected){
 const min=at>w.first?at:w.first;
 if(min>w.last)return null;
 const start=selected>=min&&selected<=w.last&&/^\d{4}-\d\d-\d\d$/.test(selected)&&dayPlus(selected,0)===selected?selected:min;
 return {min,start,end:dayPlus(start,w.nights),lead:jtLead(start)}
}
function iaSearch(w,code,d){
 const q='Round trip flights from '+w.origin+' to '+code+' on '+d.start+' returning '+d.end+' economy 1 adult';
 return 'https://www.google.com/travel/flights?gl=CA&curr='+w.currency+'&q='+encodeURIComponent(q)
}
function iaChoices(w,at,d){
 const trip=jtTrips().find(r=>jtOpen(r)&&iaMatches(r,w));
 const rows=Object.entries(w.routes).map(([code,city])=>{
  const link=`<a class="btn subtle" href="${esc(iaSearch(w,code,d))}" target="_blank" rel="noopener noreferrer" aria-label="Search Google Flights for ${esc(city)}">Search ↗</a>`;
  const plan=!trip&&writable('trips')?button('Plan trip','ia-plan','data-code="'+esc(code)+'" aria-label="Plan a trip to '+esc(city)+'"'):'';
  return jtLine(city,w.origin+' → '+code+' → '+w.origin,link+plan)
 }).join('');
 return `<div class="ia-dates"><label>Depart<input type="date" id="ia-day" min="${d.min}" max="${w.last}" value="${d.start}" required></label>
 <div aria-live="polite">Return<b>${esc(formatDate(d.end))}</b></div></div>`+
 jtHint((d.lead>at?'Checks start '+formatDate(d.lead):'Within the three-month window')+' for this departure. Changing the date here only updates these searches.')+
 rows+jtHint('Search opens Google Flights. Confirm the dates and price there. Planning a trip opens a form for review.')+
 (trip?pbtn('Open saved trip','trip',trip.id,'primary'):'')
}
function iaPage(at=iaToday()){
 if(!iaAccess())return '';
 const w=state.fareAlert,d=iaDates(w,at,iaSelected);
 const heading=intro(w.title+' flight alerts',w.originName+' ('+w.origin+') · '+w.month+' departures',pnav('Travel planner','journey')+pnav('My drafts','drafts'),'Private travel');
 const hero=`<section class="jt-hero">${jtScene()}<div><strong>${esc(Object.values(w.routes).join(' · '))}</strong>
 <h2>${d?esc(iaPrice(w)):'Fare watch ended'}</h2>
 <p>${d?'Per person, including taxes and mandatory fees.':'The last departure was '+esc(formatDate(w.last))+'.'}</p>
 <span>Economy · 1 adult · ${w.nights} nights · Round trip</span></div></section>`;
 const alerts=jtCard('Recent deals',button('Refresh','ia-refresh','','subtle'),iaInbox(w));
 const email=d?jtCard('Email alerts','',
  jtHint('In ChatGPT, open Settings → Notifications and select Email for tasks. You can keep push notifications on too.')+
  '<div class="inline"><a class="btn subtle" href="https://chatgpt.com/#settings/Notifications" target="_blank" rel="noopener noreferrer">Notification settings</a><a href="https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt" target="_blank" rel="noopener noreferrer">Setup help</a></div>'+
  jtHint('This preference applies to your ChatGPT tasks. Family HQ can’t see whether email is on.')):'';
 const info=jtCard('How alerts work','',jtHint(d?'ChatGPT checks every morning at 8 AM Toronto time, starting three calendar months before each departure. The watch works while Family HQ is closed.':'This watch covered March 2027 departures. Private copies expire after seven days.')+
 jtHint('Only verified round trips on a single ticket qualify. The total must be below '+w.currency+' '+w.exclusiveLimit.toLocaleString('en-CA')+' per person. A percentage drop alone won’t trigger an alert.')+
 (d?jtHint('New matches and lower fares are grouped into one update. Manage “March India fare alerts” in ChatGPT Tasks.') :''));
 const choices=d?jtCard('Compare dates',rmFlag(w.nights+' nights'),'<div id="ia-choices">'+iaChoices(w,at,d)+'</div>'):'';
 return '<div class="jt ia fp-private">'+heading+hero+'<div class="jt-grid"><div>'+alerts+email+(d?info:'')+'</div><div>'+(choices||info)+'</div></div></div>'
}
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.id!=='ia-day'||page!=='india'||!iaAccess())return;
 const w=state.fareAlert,at=iaToday(),d=iaDates(w,at,el.value);
 if(!d)return draw();
 if(!el.checkValidity()){el.reportValidity();return}
 iaSelected=d.start;
 document.getElementById('ia-choices').innerHTML=iaChoices(w,at,d);
 document.getElementById('ia-day').focus({preventScroll:true})
});
function iaAct(action,el){
 if(!iaAccess()||page!=='india')return;
 if(action==='ia-refresh'){const pending=iaLoad();draw();return pending}
 const w=state.fareAlert,code=el.dataset.code,field=document.getElementById('ia-day');
 if(action!=='ia-plan'||!writable('trips')||!Object.hasOwn(w.routes,code)||!field?.reportValidity())return;
 const d=iaDates(w,iaToday(),field.value);
 if(!d||field.value!==d.start)return draw();
 tourForm();
 const fields=modal.querySelector('form').elements;
 fields.title.value=w.title+' · '+w.routes[code];
 fields.location.value=w.routes[code]+', '+w.title;
 fields.start.value=d.start;fields.end.value=d.end
}
