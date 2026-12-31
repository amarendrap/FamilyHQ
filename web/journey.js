const jtB=(label,act,id='',css='')=>button(label,'jt-'+act,'data-key="'+esc(id)+'"',css);
const jtItems=(kind,trip)=>state.travel.items.filter(x=>x.kind===kind&&(!trip||x.trip===trip));
const jtTrips=()=>state.records.filter(x=>x.module==='trips').sort((a,b)=>(a.start||a.due||'9999').localeCompare(b.start||b.due||'9999'));
const jtOpen=r=>!done(r)&&(!(r.end||jtStart(r))||(r.end||jtStart(r))>=today());
const jtStart=r=>r.start||r.due;
const jtLen=r=>r.end&&jtStart(r)?Math.max(1,jtDays(jtStart(r),r.end)+1):1;
const jtDates=r=>[r.location,jtStart(r)&&formatDate(jtStart(r)),r.end&&r.end!==jtStart(r)&&'to '+formatDate(r.end)].filter(Boolean).join(' · ').replace(' · to ',' to ')||'Dates to be decided';
function jtCount(r){
 if(done(r))return r.status;
 if(r.end&&r.end<today())return 'Past trip';
 if(!jtStart(r))return 'Dates open';
 const d=jtDays(today(),jtStart(r));
 return d===0?'Leaving today':d<0?(r.end?'Day '+(1-d)+' of '+jtLen(r):'Departure passed'):d===1?'Leaving tomorrow':d+' days to go'
}
function jtAlerts(){
 const hits=[];
 if(!state.travel||!cashAccess())return hits;
 const at=today();
 for(const r of jtTrips().filter(jtOpen)){
  for(const x of jtItems('check',r.id))if(jtReview(x,r,at).due)hits.push(x);
  if(!jtStart(r)||jtStart(r)>=at)for(const x of jtItems('flight',r.id))if(jtFare(x,at,jtStart(r)).due)hits.push(x)
 }
 return hits
}
function jtStrip(onlyDue=false){
 const alerts=jtAlerts(),r=jtTrips().find(x=>jtOpen(x)&&jtStart(x)>=today()&&jtStart(x)<=dateOffset(30));
 if(alerts.length)return `<div class="card jt-strip">${lineIcon('trips')}<b>${alerts.length} travel ${alerts.length===1?'check needs':'checks need'} attention</b>${pnav('Review trips','journey','subtle')}</div>`;
 if(!r||onlyDue)return '';
 return `<div class="card jt-strip">${lineIcon('trips')}<b>${esc(r.title)} · ${jtCount(r)}</b>${pbtn('Open trip','trip',r.id,'subtle')}</div>`
}
function jtScene(){
 const pine=(x,y,h,fill)=>`<path transform="translate(${x} ${y}) scale(${h/100})" fill="${fill}" d="M-3 0v-15h-21l14-23h-9l14-25h-8L0-100l13 37H6l13 25h-9l14 23H3V0z"/>`;
 return `<svg class="jt-scene" viewBox="0 0 540 224" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
 <defs><linearGradient id="jtSky" x2="0" y2="1"><stop stop-color="#88cbc3"/><stop offset=".65" stop-color="#fad999"/></linearGradient>
 <linearGradient id="jtMist"><stop stop-color="#103e37"/><stop offset=".48" stop-color="#103e37" stop-opacity="0"/></linearGradient></defs>
 <path fill="url(#jtSky)" d="M0 0h540v224H0z"/><circle cx="360" cy="74" r="43" fill="#fff1b7"/>
 <path fill="#fff2ce" opacity=".65" d="M196 60h87q-7-8-15-7-11-14-26-3-13-5-26 5zm176 23h79q-17-8-25-6-11-11-29 1z"/>
 <path fill="#739f91" d="M25 145l168-62 45 20 51-30 68 46 93-70 90 39v76H0z"/>
 <path fill="#e6e4c4" d="M405 83l45-34 49 21-27-5 5 9-25-11-13 14-3-7zM258 91l31-18 29 20-25-9-7 4-6-5z"/>
 <path fill="#397c72" d="M0 72l153 11 169 57 64-30 31 6 123-36v87H0z"/>
 <path fill="#77b5aa" d="M0 135h540v89H0z"/><path fill="#f4da9a" d="M283 141h113l-46 4 31 3-63 3 16-3zM298 155h61l-23 2z"/>
 <path fill="#15554d" d="M0 128l116-34 217 71-26 59H0zM540 112q-60-5-156 40l156 21z"/>
 <path fill="#0e413a" d="M0 142q152-18 315 59 110-60 225-34v57H0z"/>
 <path fill="#efc488" d="M415 224h-89c70-37 169-37 87-51q-26-7 6-11-14 5 4 8c122 14 3 31-8 54"/>
 ${[[515,171,124],[480,161,82],[539,170,76],[459,154,52],[271,193,80],[244,185,127],[292,195,65],[202,178,101]].map(p=>pine(...p,'#123e38')).join('')}
 <path fill="none" stroke="#21554d" stroke-width="2" stroke-linecap="round" d="M316 41q5-1 8 4 3-6 10-6m-26-8q4-1 7 3 2-5 7-5"/>
 <path fill="url(#jtMist)" d="M0 0h540v224H0z"/></svg>`
}
function jtHero(r,detail=false){
 const title=r?r.title:'Where to next?',pack=r?.tripItems?.filter(x=>x.kind==='pack')||[];
 return `<section class="jt-hero">${jtScene()}<div><strong>${r?jtCount(r):'Family adventures'}</strong>
 <h2>${esc(title)}</h2><p>${r?esc(jtDates(r)):'Pick a place, choose your dates and start planning together.'}</p>
 ${r?(detail?`<span>${pack.filter(x=>x.done).length}/${pack.length} packed · ${(r.tripItems||[]).filter(x=>x.kind==='stop').length} stops</span>`:pbtn('Open trip','trip',r.id)):(writable('trips')?pbtn('Plan a trip','tour'):'')}</div></section>`
}
function jtLine(title,info,actions='',tag=''){
 return `<div class="jt-line"><div><b>${esc(title)}</b>${tag}<small>${esc(info)}</small></div><div class="inline">${actions}</div></div>`
}
function jtCard(title,action,content,css=''){
 return `<section class="card jt-card ${css}">${rmTitle(title,action)}${content}</section>`
}
const jtHint=s=>'<p class="jt-hint">'+esc(s)+'</p>';
function jtPage(){
 const trips=jtTrips(),current=trips.filter(jtOpen),past=trips.filter(t=>!jtOpen(t)).reverse(),wishes=jtItems('wish'),edit=writable('trips'),alerts=jtAlerts();
 const row=t=>jtLine(t.title,jtDates(t)+' · '+jtCount(t),pbtn('Open trip','trip',t.id,'subtle'));
 const wish=x=>jtLine(x.title,[x.season,x.visited?'Visited':'On the list'].filter(Boolean).join(' · '),edit?jtB('Edit','wish',x.id)+jtB('Plan trip','convert',x.id,'subtle'):'');
 const due=alerts.map(x=>{
  const r=trips.find(t=>t.id===x.trip);
  return jtLine(r.title,x.kind==='flight'?'Fare watch · '+x.title:x.person+' · '+x.type+' · '+jtReview(x,r,today()).label,jtB('Review','alert',x.id,'subtle'))
 }).join('');
 return '<div class="jt">'+intro('Travel planner','Your family trips, from the first idea to the last receipt.',pnav('Trip records','trips')+(edit&&current.length?pbtn('Plan a trip','tour','','primary'):''))+
 jtHero(current[0])+(typeof iaStrip==='function'?iaStrip():'')+(due?jtCard('Needs attention','',due,'jt-attn fp-private'):'')+
 '<div class="jt-grid"><div>'+jtCard('Upcoming & active',rmFlag(String(current.length)),current.map(row).join('')||jtHint('Plan a trip to see its daily schedule, packing progress and departure checklist in Trip brief.'))+
 (past.length?'<details class="card jt-card"><summary>Past & closed trips ('+past.length+')</summary>'+past.map(row).join('')+'</details>':'')+'</div>'+
 jtCard('Family bucket list',edit?jtB('Add idea','wish','','subtle'):'',wishes.map(wish).join('')||jtHint('Save a destination and a season. Turn it into a trip when you have dates.'))+'</div></div>'
}
function jtView(r){
 const all=r.tripItems||[],stops=all.filter(x=>x.kind==='stop'),bags=all.filter(x=>x.kind==='pack'),edit=writable('trips'),adult=cashAccess();
 const tabs=['Trip brief','Itinerary','Packing list','Before you go',...(adult?['Flights','Trip money']:[])];
 if(!tabs.includes(travelTab))travelTab='Itinerary';
 const top=pnav('All trips','journey')+fpB('Trip overview','open',r.id)+button(edit?'Edit trip':'View trip','edit','data-id="'+esc(r.id)+'"')+pbtn('Print','print');
 const it=travelTab==='Itinerary';
 let content;
 if(travelTab==='Trip brief')content=tbPage(r);
 else if(it||travelTab==='Packing list'){
  const actions=(it&&stops.length?pbtn('Export stops','stops-ics'):'')+(edit?(it?jtB('Plan drive','drive')+jtB('Fit stops','fit'):pbtn('Use checklist','pack-template')+jtB('Tailor list','pack'))+pbtn(it?'Add stop':'Add item','part','','primary'):'');
  content=jtCard(it?'Day by day':'Packing list',actions,fpTripList(r,stops,bags,edit,it))
 }else if(travelTab==='Before you go'){
  const checks=jtItems('check',r.id);
  const check=x=>{
   const review=jtReview(x,r,today());
   return jtLine(x.type+' · '+x.person,'Review '+formatDate(x.due)+(x.expiry?' · Valid through '+formatDate(x.expiry):'')+(x.extraDays?' · '+x.extraDays+' days after return':''),jtB('Edit','check',x.id),rmFlag(review.label,review.due?'late':''))
  };
  content='<div class="jt-grid"><div>'+jtCard('Leaving home',edit?jtB('Home checklist','home','','subtle'):'',jtHint('Add dated steps for the family. They also appear in Family week and Reminders.'))+fpChecklist(r,edit)+'</div>'+
  (adult?jtCard('Travel readiness',tbBtn('Set up checks','bundle')+jtB('Add check','check','','primary'),jtHint('Adults only. Track dates for each traveller. Verify destination rules and coverage separately.')+checks.map(check).join('')+pnav('Document vault','documents'),'fp-private'):'')+'</div>'
 }else content=travelTab==='Flights'?jtFlights(r):jtMoney(r);
 return `<div class="jt"><div class="inline jt-tools">${top}</div>${jtHero(r,true)}<div class="jt-tabs" aria-label="Trip sections">${tabs.map(t=>pbtn(t,'travel-tab',t,travelTab===t?'active':'')).join('')}</div>${content}</div>`
}

function jtFlights(r){
 const watches=jtItems('flight',r.id);
 const card=x=>{
  const {last,hit,target,drop,remaining,lowest,waiting,opens}=jtFare(x,today(),jtStart(r));
  const flags=[target?'At or below target':'',hit?'Drop goal reached':'',remaining<=0?'Check price today':''].filter(Boolean).join(' · ');
  const history=x.quotes.slice().reverse().map(q=>jtLine(formatDate(q.date),finAmt(q.amount))).join('');
  const badge=x.paused?'Paused':waiting?(opens?'Alerts start '+formatDate(opens):'Set a departure date'):flags||'Check again '+formatDate(dayPlus(last.date,x.interval));
  const bars=x.quotes.slice(-15),high=Math.max(...bars.map(q=>q.amount));
  return jtCard(x.title,jtB('Edit','flight',x.id),`<div class="jt-price">${finAmt(last.amount)} <span>${finCur()} · ${drop===0?'Baseline price':Math.abs(drop).toFixed(1)+'% '+(drop>0?'lower':'higher')}</span></div>
  <div class="jt-bars" aria-hidden="true">${bars.map(q=>`<div style="height:${100*q.amount/high}%" title="${esc(finAmt(q.amount))}"></div>`).join('')}</div>
  ${jtHint('Target '+finAmt(x.target)+' or '+x.percent+'% below first price · Lowest '+finAmt(lowest))}
  ${rmFlag(badge,flags&&!x.paused&&!waiting?'late':'')}<details><summary>Price history (${x.quotes.length})</summary>${history}</details>
  <div class="inline">${jtB(x.paused?'Resume with price':'Log price','quote',x.id,'primary')}${!x.paused&&!waiting&&!x.seen&&(hit||target)?jtB('Acknowledge','seen',x.id):''}</div>`,'fp-private')
 };
 return (typeof iaStrip==='function'?iaStrip(r):'')+jtCard('Fare watch',jtB('Watch a route','flight','','primary'),jtHint('Log comparable prices in '+finCur()+'. Family HQ checks your entries against your targets and reminds you when to look again. It does not fetch fares or book flights.')+
 '<p class="jt-hint">For automatic emails, open <a href="https://www.google.com/travel/flights" target="_blank" rel="noopener noreferrer">Google Flights</a>, search your route and turn on Track prices there. Enter new quotes here.</p>','fp-private')+
 '<div class="jt-grid">'+watches.map(card).join('')+'</div>'
}
function jtMoney(r){
 const entries=state.travel.items.filter(x=>x.trip===r.id&&['expense','settlement'].includes(x.kind)).sort((a,b)=>b.date.localeCompare(a.date));
 const {spent,transfers,balances}=jtBalances(entries),budget=r.budget==null||r.budget===''?null:Math.round(+r.budget*100);
 const gap=budget==null?0:budget-spent;
 const estimate=[...Object.values(r.costs||{}),...(r.estimates||[]).map(x=>x.amount)].reduce((a,n)=>a+Math.round(Number(n)*100),0);
 const tile=(label,amt)=>`<div><span>${label}</span><b>${esc(amt)}</b></div>`;
 const summary=`<div class="jt-tiles">${tile('Planned',finAmt(estimate))+tile('Spent',finAmt(spent))+tile(gap>=0?'Budget left':'Over budget',budget==null?'No budget':finAmt(Math.abs(gap)))}</div>`;
 const line=x=>x.kind==='expense'?jtLine(x.title+' · '+finAmt(x.total),formatDate(x.date)+' · '+x.paidBy+' paid for '+x.split.join(', ')+(x.currency!==x.base?' · '+x.currency+' '+finDec(x.amount)+' × '+x.rate:''),jtB('Edit','expense',x.id)):
 jtLine('Repaid · '+finAmt(x.total),formatDate(x.date)+' · '+x.from+' to '+x.to,jtB('Remove','remove',x.id));
 const suggested=transfers.map((x,i)=>jtLine(x.from+' pays '+x.to,finAmt(x.total),jtB('Record repayment','settle',String(i),'subtle'))).join('');
 return '<div class="fp-private">'+jtCard('Trip spending · '+finCur(),jtB('Budget calculator','budget')+jtB('Convert currency','convert-money')+jtB('Add expense','expense','','primary'),summary+
 jtHint('Budget left counts recorded expenses only. Match payments to estimates below. Trip expenses stay separate from Home expenses.'))+
 '<div class="jt-grid"><div>'+jtCard('Expected trip total',fpB('Add estimate','cost',r.id,'','subtle'),tbForecast(tbBudget(r,entries,today()),true))+jtCard('Transactions','',entries.map(line).join('')||jtHint('Add a purchase to start tracking spending and shared costs.'))+fpBudget(r,true)+'</div><div>'+
 jtCard('Settle up','',(suggested||jtHint('No outstanding balances.'))+jtHint('Only record money already exchanged. Family HQ does not send payments.')+balances.map(x=>jtLine(x.name,x.net===0?'Settled':(x.net>0?'Gets back ':'Owes ')+finAmt(Math.abs(x.net)))).join(''))+'</div></div></div>'
}
