// Read-only review: source actions remain in the original authorized modules.
// Never copy raw records, sensitive measurements or notes into this summary.
const erFilters=['All','Overdue','Today','Next 7 days','Days 8–30','Review now'];
let erFilter='All';
const erBuckets=[['overdue','Overdue'],['today','Today'],['next7','Next 7 days'],['next30','Days 8–30']];
function erObligations(d){
 const at=d.at, result=[], trusted=['admin','adult'].includes(state.member.role);
 const add=(title,counts,route,scope,detail='')=>{
  for(const [key,label] of erBuckets)if(counts?.[key])result.push({title,count:counts[key],label,route,scope,detail});
 };
 const check=(title,count,route,scope,detail)=>{if(count>0)result.push({title,count,label:'Review now',route,scope,detail})};
 const countDates=items=>exDueBuckets(items.map(r=>({date:r.due})),at);
 const open=state.records.filter(r=>allowed(r.module)&&!done(r)&&!r.privateEvent);
 const shared=open.filter(r=>!noShare(r.module)&&!isBill(r.module));
 add('Shared household obligations',countDates(shared),'week','Family','Recorded due dates; excludes projected repeats.');
 add('Personal tasks',d.upcoming?.tasks,'task-center','Personal','Past 30 days and upcoming 30 days.');
 add('Focus actions',d.upcoming?.focus,'coach','Personal','Past 30 days and upcoming 30 days.');
 add('Career targets',d.upcoming?.career,'career','Personal');
 add('Life goal targets',d.upcoming?.goals,'life-goals','Personal',String(d.year)+' plan');
 if(trusted){
  if(state.finance&&cashAccess())add('Unpaid bills',countDates(open.filter(r=>isBill(r.module))),'finance','Family');
  if(state.care)add('Home & garage',exDueBuckets(hgAll().filter(x=>!x.archived).map(x=>({date:hgDue(x)})),at),'care','Family');
  if(state.health&&!state.health.unavailable)check('Private health reminders',state.health.due?.length||0,'health','Private','Review in My health; no readings shown.');
  if(state.travel&&cashAccess())check('Travel checks',jtAlerts().length,'journey','Family','Includes due fare and document checks; not live price quotes.');
 }
 // Documents are deliberately excluded, even with the vault open.
 const board=state.board?bdEvents().filter(x=>x.status==='In review'):[]; 
 check('Family board review',board.length,'board','Family','Review submitted tasks.');
 return result.sort((a,b)=>erFilters.indexOf(a.label)-erFilters.indexOf(b.label)||b.count-a.count||a.title.localeCompare(b.title));
}
function erWeekly(d){
 const w=d.weekly;if(!w)return '<p class="muted">Weekly review data unavailable. Refresh to retry.</p>';
 const score=exScore(w.now),prior=exScore(w.previous),compare=exComparable(score,prior)?exPoints(score.score,prior.score):'Comparable score unavailable';
 const family=exFamily(w.span,d.at);
 return '<div class="ex-lib-grid">'+exMetric('Execution score',exPercent(score.score),score.available.length+' / 3 components recorded',compare)+exMetric('Shared completion events',String(family.completed),'Current visible shared records',exDelta(family.completed,family.previous))+'</div>'+
 exKeys.map(k=>exCompRow(k,w.now[k],w.previous[k])).join('')+
 exRow('Study time',crHours(w.now.study.minutes)+' · '+exDelta(w.now.study.minutes,w.previous.study.minutes,' min'))+
 '<p class="small">Completed Monday–Sunday week: '+esc(exDateLabel(w.span))+'; previous: '+esc(exDateLabel(w.span.previous))+'. Task completion reflects current status for the assigned date. Missing denominators are unscored. Shared events may omit removed records.</p>';
}
function erView(d){
 const rows=erObligations(d),visible=rows.filter(x=>erFilter==='All'||x.label===erFilter),urgent=rows.filter(x=>['Overdue','Today','Review now'].includes(x.label));
 const top=urgent.length?urgent.slice(0,3):rows.slice(0,3);
 const filters='<div class="ht-tabs er-filters">'+erFilters.map(k=>button(k,'ex-alert-filter','data-filter="'+esc(k)+'" aria-pressed="'+(erFilter===k)+'"',erFilter===k?'active':'')).join('')+'</div>';
 const list=visible.length?visible.map(x=>'<div class="er-alert"><span class="er-count '+(x.label==='Overdue'?'late':x.label==='Today'||x.label==='Review now'?'today':'')+'">'+x.count+'</span><div><b>'+esc(x.title)+'</b><p class="small">'+esc(x.label+' · '+x.scope+(x.detail?' · '+x.detail:''))+'</p></div>'+pnav('Review',x.route)+'</div>').join(''):'<p class="muted">No matching obligations in the included records.</p>';
 const plan=top.length?top.map(x=>'<div class="er-alert"><div><b>'+esc('Review '+x.title.toLowerCase())+'</b><p class="small">'+esc(x.count+' · '+x.label+' · confirm owners and dates in source')+'</p></div>'+pnav('Open',x.route)+'</div>').join(''):'<p class="muted">No dated priorities found. Add a priority or schedule a family planning session.</p>';
 return '<div class="ex-grid er-grid">'+
 exSection('Last completed week','Seven-day review, independent of the rolling scorecard controls.',erWeekly(d))+
 exSection('Upcoming obligations','Current recorded dates · through '+esc(formatDate(exShift(d.at,30))),filters+list+'<p class="small">Separate trackers can overlap; these are not a total of unique tasks. Acknowledged or snoozed reminders may still have unfinished source obligations. Documents are excluded.</p>',rmNav('Reminder inbox'))+
 exSection('Suggested next actions','Priority order: overdue, due today, then immediate reviews and upcoming commitments.',plan+'<div class="inline er-links">'+button('Build an action plan','co-planner','', 'primary')+pnav('Plan personal focus','coach')+pnav('Family week','week')+pnav('Weekly reports','reports')+'</div>')+
 exSection('Reminder & integration controls','Existing notification preferences stay in effect. This review does not send or schedule messages.',
 '<div class="er-status">'+exRow('Device alerts',rmDeviceState())+exRow('Quiet hours',rmPrefs().quiet?rmPrefs().start+'–'+rmPrefs().end:'Off')+'</div><div class="inline er-links">'+rmNav('Reminders','Reminders')+rmNav('Briefings','Briefings')+rmNav('Calendar connections','Calendars')+'</div><p class="small">Device alerts require permission and the app to be active. Apple Notes and Google Calendar use review-based import/export, not continuous sync. Closed-app ChatGPT reminders are managed separately.</p>')+
 '</div>';
}
