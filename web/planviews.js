function fpArt(){
 return `<svg class="fp-art" viewBox="0 0 220 130" fill="none" aria-hidden="true">
 <ellipse cx="110" cy="116" rx="101" ry="8" fill="#154D43" opacity=".12"/>
 <path d="M35 112C12 111 0 87 6 81Q13 74 29 94Q13 57 28 54Q41 52 41 83Q53 69 58 84Q63 105 35 112" fill="#69a17d"/>
 <path d="M34 111L29 67M33 99L15 89M33 99L49 85" stroke="#307563" stroke-width="2"/>
 <path d="M51 108L79 23H183L207 110Z" fill="#285E52"/>
 <path d="M67 31Q68 23 78 23H180Q173 24 171 31L154 105Q152 111 145 111H57Q48 111 50 103Z" fill="#fffdf2"/>
 <path d="M67 31Q68 23 78 23H180Q173 24 171 31L168 45H64Z" fill="#f18a59"/>
 <path d="M87 31L90 15M112 31L115 15M137 31L140 15M157 31L160 15" stroke="#27584d" stroke-width="6" stroke-linecap="round"/>
 <g transform="translate(79 56) skewX(-12)" stroke="#699487" stroke-width="4.5" stroke-linecap="round">
 <path d="M19 3H61M19 21H50M19 39H54" opacity=".45"/><path d="M0 1l4 5 8-10M0 20l4 5 8-10"/><circle cx="4" cy="38" r="4" stroke="#e89648"/></g>
 <g transform="rotate(37 171 78)"><rect x="163" y="22" width="16" height="81" rx="3" fill="#F6B441"/><path d="M175 35v67" stroke="#D58135" stroke-width="4"/><path d="M163 101h16l-8 19Z" fill="#ffdfab"/><path d="M168 113h6l-3 7Z" fill="#23463c"/><rect x="162" y="28" width="18" height="6" rx="2" fill="#51766C"/></g>
 <path d="M38 15q1 10 10 10-9 1-10 11-1-10-10-11 9 0 10-10M201 13q1 7 8 7-7 1-8 8-1-7-8-8 7 0 8-7" fill="#DF9B22"/></svg>`
}
function fpProgress(rows,noun){
 const n=rows.filter(x=>x.done).length,total=rows.length;
 return total?`<div class="fp-progress"><span>${n} of ${total} ${esc(noun)}</span><progress value="${n}" max="${total}" aria-label="${esc(noun)}"></progress></div>`:''
}
function fpView(){
 const r=fpRec(fpId);
 if(r)return fpDetail(r);
 const a=fpAreas[fpTab],write=writable(fpTab),rows=state.records.filter(x=>x.module===fpTab),active=fpFiltered().filter(x=>!done(x));
 const people=[...new Set(rows.flatMap(fpNameList))].sort();
 return `<div class="fp-space">${intro('Family plans','Keep schoolwork, outings and special dates together.',button('Print','print')+(write?fpB(a.add,'new','','','primary'):''))}
 <div class="fp-tabs">${Object.entries(fpAreas).map(([m,s])=>`<button data-action="fp-tab" data-key="${m}" aria-pressed="${fpTab===m}">${lineIcon(m,19)}${s.label}</button>`).join('')}</div>
 <div id="fp-banner">${fpBanner(active)}</div>
 <div class="fp-layout"><section class="card">${fpHead(a.label,pnav('All records',fpTab))}
 <div class="fp-tools"><input id="fp-search" type="search" aria-label="Find a plan" placeholder="Find a plan or step" value="${esc(fpQuery)}">
 <select id="fp-filter" aria-label="Plan status">${options(['Open','Next 7 days','Overdue','Completed','All'],fpFilter)}</select>
 <select id="fp-who" aria-label="Filter by family member"><option value="">Everyone</option>${options(people,fpWho)}</select></div>
 <div id="fp-results">${fpResults()}</div></section>
 <aside>${fpSide(write)}<div id="fp-upcoming">${fpUpcoming(active)}</div></aside></div></div>`
}
function fpBanner(active){
 const a=fpAreas[fpTab],next=sorted(fpEvents(active).concat(active).filter(x=>x.due))[0];
 if(!active.length&&(fpQuery||fpWho||fpFilter!=='Open'))return '';
 return `<section class="fp-hero fp-${fpTab}"><div><div class="eyebrow">${esc(a.label)} · ${active.length} open</div><h2>${next?esc(next.title):esc(a.prompt)}</h2>
 <p>${esc(next?[next.due<today()?'Overdue':'Up next',dateLabel(next.due),next.time&&twelve(next.time),next.assignee].filter(Boolean).join(' · '):a.subtitle)}</p>
 ${next?fpB('View plan','open',next.parent||next.id):''}</div>${fpArt()}</section>`
}
function fpFiltered(){
 return sorted(state.records.filter(r=>{
  if(r.module!==fpTab||fpWho&&!fpNameList(r).includes(fpWho)||!fpSearchText(r).includes(fpQuery.trim().toLowerCase()))return false;
  const dates=[fpDue(r),...fpEvents([r]).map(e=>e.due)].filter(Boolean);
  return fpFilter==='All'||(fpFilter==='Completed'?['Done','Paid'].includes(r.status):!done(r)&&(fpFilter==='Open'||(fpFilter==='Overdue'?dates.some(d=>d<today()):dates.some(d=>d>=today()&&d<=dateOffset(6)))))
 }));
}
function fpResults(){
 const list=fpFiltered();
 if(!list.length){
  const searching=fpQuery||fpWho||fpFilter!=='Open';
  return `<div class="fp-empty">${lineIcon(fpTab,32)}<h3>${searching?'No matching plans':'No open plans'}</h3>${fpHint(searching?'Try another name, date range or status.':fpAreas[fpTab].subtitle)}
 ${searching?fpB('Clear filters','reset'):writable(fpTab)?fpB(fpAreas[fpTab].add,'new','','','subtle'):''}</div>`
 }
 return list.map(r=>{
  const steps=r.planSteps||[],bags=(r.tripItems||[]).filter(x=>x.kind==='pack'),d=fpDue(r);
  return `<article class="fp-item"><div class="fp-day">${d?`<small>${weekday(d)}</small><b>${Number(d.slice(-2))}</b>`:lineIcon(r.module)}</div>
  <div class="fp-body"><button class="linkbtn" data-action="fp-open" data-id="${r.id}">${esc(r.title)}</button>
  <small>${esc([formatDate(d),r.time&&twelve(r.time),r.assignee,r.location,r.category].filter(Boolean).join(' · '))}</small>
  ${fpProgress(steps,'steps done')}${fpProgress(bags,'packed')}${r.pickup?`<small>Pickup · ${esc([twelve(r.pickup),r.driver].filter(Boolean).join(' · '))}</small>`:''}</div>
  <div class="fp-end">${badge(r)}${fpB('Open plan','open',r.id)}</div></article>`
 }).join('')
}
function fpSide(write){
 if(!write)return `<section class="card">${fpHead('Family week')}${fpHint('View the household calendar, including active steps and pickups.')}${pnav('View week','week')}</section>`;
 const card=(heading,desc,actions)=>`<section class="card">${fpHead(heading)}${fpHint(desc)}<div class="inline">${actions}</div></section>`;
 if(fpTab==='education')return card('Homework help','Try a worked example, practise questions or write a note to a teacher.',pbtn('Start practice','study','','subtle')+pbtn('School email','teacher')+pbtn('ChatGPT prompt','prompt','study'));
 if(fpTab==='schedule')return card('Activity ideas','Select an idea to customize a plan.',fpIdeas.map((x,i)=>fpB(x[0],'new','',String(i))).join(''));
 if(fpTab==='celebrations')return card('Invitations','Choose a celebration to track replies, or prepare a standalone invitation.',pbtn('Write invitation','invite','','subtle'));
 return card('Plan a getaway','Add stops and checklists to your trip, or prepare a day-by-day itinerary with ChatGPT.',pbtn('Travel prompt','prompt','trips')+pnav('My drafts','drafts'))
}
function fpUpcoming(active){
 const all=sorted(fpEvents(active));
 return `<section class="card">${fpHead('Next steps',pnav('Family week','week'))}${all.length?all.slice(0,5).map(x=>`<div class="fp-line"><div class="fp-body"><button class="linkbtn" data-action="fp-open" data-id="${x.parent}">${esc(x.title)}</button><small>${esc([dateLabel(x.due),x.time&&twelve(x.time),x.assignee].filter(Boolean).join(' · '))}</small></div></div>`).join(''):fpHint('Add dated steps to see them here and in Family week.')}</section>`
}
function fpDetail(r){
 const area=fpAreas[r.module],active=!done(r),edit=active&&writable(r.module),trip=r.module==='trips',party=r.module==='celebrations',activity=r.module==='schedule',school=r.module==='education';
 const tools=fpB(area.label,'tab','',r.module)+button(writable(r.module)?'Edit details':'View details','edit',`data-id="${r.id}"`)+button('Print','print');
 const conflicts=!active?[]:[r,...fpEvents([r])].filter(x=>x.due&&x.time&&x.assignee).flatMap(x=>fpConflict(x,agendaFor(x.due,true),x.id).map(other=>[dateLabel(x.due),x.assignee,x.title+' overlaps '+other.title].join(' · ')));
 return `<div class="fp-space">${intro(r.title,[dateLabel(fpDue(r)),r.end&&'to '+formatDate(r.end),r.time&&twelve(r.time),r.location,r.assignee,r.category,r.repeat&&r.repeat!=='None'&&r.repeat].filter(Boolean).join(' · '),tools,area.label)}
 ${conflicts.length?`<div class="notice fp-warn"><b>Check the schedule</b>${[...new Set(conflicts)].slice(0,4).map(s=>fpHint(s)).join('')}</div>`:''}
 <div class="fp-layout"><div class="fp-main"><section class="card">${fpHead('Plan details',badge(r))}
 ${r.description?`<p class="fp-text">${esc(r.description)}</p>`:''}
 ${activity?fpHint(r.pickup?'Pickup at '+twelve(r.pickup)+(r.driver?' with '+r.driver:''):'No pickup time set.'):''}
 ${trip?fpProgress((r.tripItems||[]).filter(x=>x.kind==='pack'),'packed')+fpProgress((r.tripItems||[]).filter(x=>x.kind==='stop'),'stops visited'):''}
 <div class="inline">${trip?fpB('Itinerary','trip',r.id,'Itinerary','primary')+fpB('Packing list','trip',r.id,'Packing list','subtle'):''}
 ${edit&&activity?fpB('Set pickup','ride',r.id):''}
 ${edit&&party?fpB('Write invitation','invite',r.id,'','primary'):''}
 ${edit&&school?pbtn('Study help','study',r.id,'primary')+fpB('Teacher email','teacher',r.id):''}
 ${active?fpB('Export dates','calendar',r.id):''}
 ${edit?button('Complete '+area.noun,'complete',`data-id="${r.id}"`,'subtle'):''}</div>
 ${r.repeat&&r.repeat!=='None'?fpHint('Completing this plan moves it to the next date and resets its steps.'+(party&&cashAccess()?' Guest replies reset to awaiting.':'')):''}</section>
 ${fpChecklist(r,edit)}${party&&cashAccess()?fpGuests(r,edit):''}</div>
 <aside>${(party||trip)&&cashAccess()?fpBudget(r,edit):''}
 ${school&&edit?`<section class="card">${fpHead('Study support')}${fpHint('Try explaining the first step in your own words. Write down the point where you get stuck, then ask for a hint.')}${pbtn('Homework prompt','prompt','study')}</section>`:''}
 ${trip&&edit?`<section class="card">${fpHead('Before departure')}${fpHint('Keep travel documents in the vault. Store only general reminders in your shared plan.')}<div class="inline">${fpB('Choose checklist','template',r.id)}${allowed('documents')?pnav('Family documents','documents'):''}</div></section>`:''}
 ${fpUpcoming(active?[r]:[])}</aside></div></div>`
}
function fpChecklist(r,edit){
 const rows=(r.planSteps||[]).slice().sort((a,b)=>Number(a.done)-Number(b.done)||(a.due||'9999').localeCompare(b.due||'9999')||(a.time||'99').localeCompare(b.time||'99'));
 return `<section class="card">${fpHead(r.module==='education'?'Study plan':'Checklist',edit?fpB('Use template','template',r.id)+fpB('Add step','step',r.id,'','primary'):'')}
 ${fpProgress(rows,'steps done')}${rows.map(x=>`<div class="fp-line ${x.done?'fp-done':''}">${edit?`<button class="tick" data-action="fp-tick" data-id="${r.id}" data-key="${x.id}" aria-pressed="${x.done}" aria-label="${esc((x.done?'Reopen ':'Complete ')+x.title)}">${x.done?lineIcon('check',18):'<span></span>'}</button>`:lineIcon(x.done?'check':'calendar')}
 <div class="fp-body"><b>${esc(x.title)}</b><small>${esc([dateLabel(x.due),x.time&&twelve(x.time),x.duration&&x.duration+' min',x.assignee].filter(Boolean).join(' · '))}</small></div>
 ${!x.done&&!done(r)&&x.due&&x.due<today()?'<span class="pill red">Overdue</span>':''}${edit?fpB('Edit','step',r.id,x.id):''}</div>`).join('')||fpHint('No steps yet. Start from a template or add your own.')}</section>`
}
function fpGuests(r,edit){
 const rows=r.guests||[],counts=s=>rows.filter(x=>x.response===s).reduce((a,x)=>a+x.count,0);
 const n=counts('Going'),pending=counts('Awaiting reply');
 return `<section class="card fp-private">${fpHead('Guest list',edit?fpB('Add guest','guest',r.id,'','primary'):'')}
 ${fpHint('Adults only · '+n+' going · '+pending+' awaiting reply · '+counts('Maybe')+' maybe · '+counts('Declined')+' declined')}
 <div class="fp-line"><b>${r.rsvpBy?'RSVP by '+esc(dateLabel(r.rsvpBy)):'No RSVP deadline'}</b>${edit?fpB('Set deadline','deadline',r.id):''}</div>
 ${rows.length?`<div class="inline">${['All','Awaiting reply','Going','Maybe','Declined'].map(s=>fpB(s,'guests',r.id,s,s===fpGuestFilter?'subtle':'')).join('')}</div>`:''}
 ${rows.filter(g=>fpGuestFilter==='All'||fpGuestFilter===g.response).map(g=>`<div class="fp-line"><div class="fp-body"><b>${esc(g.name)}</b><small>${g.count} ${g.count===1?'person':'people'} · ${esc(g.response)}</small></div>
 <div class="inline">${edit?fpB('Update','guest',r.id,g.id)+fpB('Invite','invite',r.id,g.id)+(g.response==='Awaiting reply'?fpB('Follow up','follow',r.id,g.id):''):''}</div></div>`).join('')||fpHint(rows.length?'No invitations in this group.':'Add one entry per guest or group. Log replies here as you receive them.')}</section>`
}
function fpBudget(r,edit){
 const lines=r.estimates||[],stops=Object.values(r.costs||{}).reduce((a,x)=>a+Math.round(Number(x)*100),0);
 const amount=stops+lines.reduce((a,x)=>a+Math.round(Number(x.amount)*100),0),has=r.budget!=null&&r.budget!=='',gap=Math.round(Number(r.budget)*100)-amount;
 return `<section class="card fp-private">${fpHead('Cost plan',edit?fpB(has?'Edit budget':'Set budget','budget',r.id):'')}
 <div class="fp-price"><b>${money(amount/100)}</b>${has?' of '+money(r.budget):' estimated'}</div>
 ${has?fpHint(money(Math.abs(gap)/100)+(gap<0?' over budget':' remaining')):''}
 ${stops?`<div class="fp-line">Trip stops <b>${money(stops/100)}</b></div>`:''}
 ${lines.map(x=>`<div class="fp-line"><span class="fp-body">${esc(x.title)}</span><b>${money(x.amount)}</b>${edit?fpB('Edit','cost',r.id,x.id):''}</div>`).join('')}
 ${edit?fpB('Add estimate','cost',r.id,'','subtle'):''}${fpHint('Adults only. Estimates do not change your expense ledger.')}</section>`
}
function fpTripList(r,items,bags,edit,itinerary){
 const people=[...new Set(bags.map(x=>x.person||''))].sort();
 if(!people.includes(fpBag))fpBag='';
 const selected=bags.filter(x=>!fpBag||fpBag===x.person);
 const rows=itinerary?items.slice().sort((a,b)=>(a.date+(a.time||'99')).localeCompare(b.date+(b.time||'99'))):selected.filter(x=>!fpUnpacked||!x.done);
 const tools=itinerary?'':`<div class="fp-bags"><select aria-label="Packing for" id="fp-bag"><option value="">Everyone</option>${options(people.filter(Boolean),fpBag)}</select>
 <label class="inline"><input type="checkbox" id="fp-unpacked" ${fpUnpacked?'checked':''}>Still to pack</label></div>${fpProgress(selected,'packed')}`;
 if(!rows.length)return tools+`<div class="empty">${lineIcon('trips',30)}<b>${itinerary?'No stops planned':selected.length?'Everything packed':'No items to pack'}</b><p>${itinerary?'Add a stop and choose a time.':selected.length?'Clear the filter to review your list.':'Add a checklist or individual items for each person.'}</p></div>`;
 let prev='';
 return tools+rows.map(x=>{
  const group=itinerary?x.date:'',peers=itinerary?items.filter(y=>y.date===x.date):[];
  let heading='';
  if(group!==prev){
   const n=r.start?1+Math.round((Date.parse(group)-Date.parse(r.start))/86400000):0;
   const amount=peers.reduce((a,y)=>a+Math.round(Number(r.costs?.[y.id]||0)*100),0);
   heading=`<div class="fp-stopday"><b>${n?'Day '+n+' · ':''}${esc(dateLabel(group))}</b>${amount&&cashAccess()?`<span>${money(amount/100)} estimated</span>`:''}</div>`;prev=group
  }
  const clash=!x.done&&x.time&&peers.some(y=>y.id!==x.id&&!y.done&&y.time&&(!x.person||!y.person||fpPerson(y.person)===fpPerson(x.person))&&tmin(x.time)<tmin(y.time)+Number(y.duration||1)&&tmin(y.time)<tmin(x.time)+Number(x.duration||1));
  const meta=itinerary?[x.time?twelve(x.time):'Any time',x.duration&&x.duration+' min',x.category,x.place,x.person,cashAccess()&&r.costs?.[x.id]?money(r.costs[x.id]):'']:[x.person||'Shared',x.quantity?'Qty '+x.quantity:''];
  return heading+`<div class="tripline ${x.done?'finished':''}">${edit?button(x.done?lineIcon('check',18):'<span></span>','plan-tick-part','aria-label="'+esc((itinerary?'Visit ':'Pack ')+x.title+(x.person?' for '+x.person:''))+'" aria-pressed="'+!!x.done+'" data-key="'+esc(x.id)+'"','tick'):'<span>'+(x.done?'✓':'○')+'</span>'}<div><b>${esc(x.title)}</b>${clash?' <span class="pill red">Overlap</span>':''}<small>${esc(meta.filter(Boolean).join(' · '))}</small>${x.notes?`<p>${esc(x.notes)}</p>`:''}</div>${edit?pbtn('Edit','part',x.id):''}</div>`
 }).join('')
}
