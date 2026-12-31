// Weekly reflection is private, with no copying to team reports, tasks or calendars.
const lrSaved=()=>state.reminders?.lifeReviews||[];
const lrWeeks=()=>loData?.reviewHistory||[];
const lrDate=week=>formatDate(week)+' – '+formatDate(exShift(week,6));
function lrTrend(weeks){
 return '<div class="lr-trend">'+weeks.slice().reverse().map(w=>{
  const s=exScore(w.now),p=exScore(w.previous),comparable=exComparable(s,p);
  return '<button type="button" class="lr-week '+(loReviewWeek===w.span.start||!loReviewWeek&&w===weeks[0]?'selected':'')+'" data-action="lo-review-week" data-key="'+esc(w.span.start)+'" aria-pressed="'+(loReviewWeek===w.span.start||!loReviewWeek&&w===weeks[0])+'"><span>'+esc(lrDate(w.span.start))+'</span><strong>'+esc(exPercent(s.score))+'</strong><div class="lr-track"><i style="width:'+(s.score??0)+'%"></i></div><small>'+s.available.length+' / 3 components'+(comparable?' · '+esc(exPoints(s.score,p.score)):' · no comparable baseline')+'</small></button>';
 }).join('')+'</div>';
}
function lrComparison(w){
 const rows=exKeys.map(k=>{
  const a=w.now[k],b=w.previous[k],p=exRatio(a.done,a.total),q=exRatio(b.done,b.total);
  return '<div class="lr-component"><b>'+esc(exLabels[k])+'</b><div class="lr-bars">'+[['Selected',a,p],['Prior',b,q]].map(([label,m,n])=>'<div><span>'+label+'</span><div class="lr-track '+(label==='Prior'?'prior':'')+'"><i style="width:'+(n??0)+'%"></i></div><strong>'+esc(n===null?'Not recorded':m.done+'/'+m.total+' · '+n+'%')+'</strong></div>').join('')+'</div></div>';
 }).join('');
 return rows+'<div class="lr-component"><b>Study time</b><div class="lr-study"><span>Selected: '+esc(w.now.study.sessions?crHours(w.now.study.minutes):'No sessions logged')+'</span><span>Prior: '+esc(w.previous.study.sessions?crHours(w.previous.study.minutes):'No sessions logged')+'</span></div></div>';
}
function lrInsightPanel(w){
 const labels={gain:'Higher',review:'Lower',steady:'Unchanged',gap:'Data gap',baseline:'No baseline'};
 return lrInsights(w).map(x=>'<div class="lr-insight"><span class="lr-status '+x.type+'">'+labels[x.type]+'</span><div><b>'+esc(x.title)+'</b><p class="small">'+esc(x.detail)+'</p></div>'+loNav(x.route,'Review')+'</div>').join('');
}
function lrReflectionPanel(week){
 const r=lrSaved().find(x=>x.week===week);
 return loSection('Private weekly reflection',r?'<div class="lr-reflection"><p><b>What went well</b><span>'+esc(r.win||'Not recorded')+'</span></p><p><b>What got in the way</b><span>'+esc(r.obstacle||'Not recorded')+'</span></p><p><b>Next focus · '+esc(r.focus)+'</b><span>'+esc(r.step)+'</span></p></div><div class="inline">'+loNav(lrRoutes[r.focus],'Open focus area')+loBtn('Edit reflection','reflect',week)+loBtn('Remove','remove-reflection',week)+'</div>':'<p class="muted">Take a moment to reflect on the week. Choose one achievable next step.</p>'+loBtn('Write reflection','reflect',week,'primary'))+'';
}
function lrArchive(){
 const list=lrSaved();
 return loSection('Reflection history',list.length?'<p class="small">'+list.length+' / 52 saved reviews · only you can view them in your member profile.</p>'+list.map(r=>'<div class="lr-archive-row"><div><b>'+esc(lrDate(r.week))+'</b><p class="small">'+esc(r.focus)+'</p></div>'+loBtn('View / edit','reflect',r.week)+'</div>').join(''):'<p class="muted">Your saved reflections will appear here.</p>');
}
function lrView(d){
 const weeks=lrWeeks(),w=weeks.find(x=>x.span.start===loReviewWeek)||weeks[0];
 if(!w)return '<div class="lr-root">'+loSection('Weekly life review','<p class="muted">'+(loError?'Weekly metrics unavailable. Refresh to try again.':'Loading the four completed weeks…')+'</p>')+lrArchive()+'</div>';
 return '<div class="lr-root"><div class="lr-heading"><div><h2>Weekly life review</h2><p class="small">Last four completed Monday–Sunday weeks. Choose one to review.</p></div>'+loNav('weekly-review','Upcoming obligations')+'</div>'+
 loSection('Four-week execution trend',lrTrend(weeks)+'<p class="small">Equal-weight average of task, focus and custom-habit completion, with at least two recorded components. Compare scores only where the component sets match.</p>')+
 '<div class="lr-selected"><h2>'+esc(lrDate(w.span.start))+'</h2><span>Prior: '+esc(lrDate(w.span.previous.start))+'</span></div>'+
 '<div class="lo-grid">'+loSection('What changed',lrComparison(w))+loSection('Personal insights',lrInsightPanel(w))+lrReflectionPanel(w.span.start)+loSection('Plan the next step','<p>Use your reflection to decide what fits this week. Review choices before creating any action.</p><div class="inline">'+loNav('action-planner','Build an action plan','primary')+loNav('week','Check family week')+'</div><p class="small">No tasks, reminders or messages are created by saving a reflection.</p>')+'</div>'+lrArchive()+
 '<p class="small lo-foot">Current recorded completion for each assigned date is used; older records may change when updated. Missing records are not failures. Overlapping tasks and focus actions are not unique counts. No health, relationship or financial score is generated.</p></div>';
}
function lrReflection(week){
 const r=lrSaved().find(x=>x.week===week);
 if(!r&&!lrWeeks().some(w=>w.span.start===week))return;
 const field=(label,k,required=false)=>'<label class="labelled span2">'+label+'<textarea name="'+k+'" maxlength="300" rows="3" '+(required?'required':'')+'>'+esc(r?.[k]||'')+'</textarea></label>';
 modalOpen('Private weekly reflection','<p class="small">'+esc(lrDate(week))+' · Saved in your private member profile, not family reports.</p><form class="form-grid" id="lo-reflection" data-week="'+esc(week)+'" data-version="'+esc(state.reminders?.revision||'new')+'">'+field('What went well?','win')+field('What got in the way?','obstacle')+pselect('focus','Next focus area',lrFocus,r?.focus||lrFocus[0],true)+field('One concrete next step','step',true)+'<div class="span2 inline">'+button('Cancel','close')+submitBtn('Save reflection')+(r?loBtn('Remove reflection','remove-reflection',week):'')+'</div></form>');
}
