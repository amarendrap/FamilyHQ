// Personal review calculations. A missing denominator is never a zero score.
const lrFocus=['Personal tasks','Focus actions','Custom habits','Career & learning','Family planning','Life goals'];
const lrRoutes={'Personal tasks':'task-center','Focus actions':'coach','Custom habits':'habits','Career & learning':'career','Family planning':'week','Life goals':'life-goals'};
function lrSpans(at){
 const end=exShift(pdMonday(at),-1);
 return Array.from({length:4},(_,i)=>exSpan(exShift(end,-7*i),7));
}
function lrInsights(w){
 const out=[];
 for(const k of exKeys){
  const a=w.now[k],b=w.previous[k],p=exRatio(a.done,a.total),q=exRatio(b.done,b.total);
  const route=lrRoutes[exLabels[k]];
  if(p===null)out.push({type:'gap',title:exLabels[k],detail:'No eligible records for this completed week. Add or review records if relevant.',route});
  else if(q===null)out.push({type:'baseline',title:exLabels[k],detail:a.done+' of '+a.total+' completed; no comparable prior-week records.',route});
  else if(p!==q)out.push({type:p>q?'gain':'review',title:exLabels[k],detail:a.done+' of '+a.total+' completed vs '+b.done+' of '+b.total+' prior ('+(p>q?'+':'')+(p-q)+' percentage points).',route});
  else out.push({type:'steady',title:exLabels[k],detail:a.done+' of '+a.total+' completed; same rounded completion rate as prior week.',route});
 }
 const a=w.now.study,b=w.previous.study;
 out.push({type:!a.sessions?'gap':!b.sessions?'baseline':a.minutes>b.minutes?'gain':a.minutes<b.minutes?'review':'steady',title:'Career & learning',detail:!a.sessions?'No study sessions logged. This does not establish that no learning took place.':a.minutes+' minutes across '+a.sessions+' recorded session'+(a.sessions===1?'':'s')+(b.sessions?' vs '+b.minutes+' minutes prior.':'; no prior sessions recorded.'),route:'career'});
 return out;
}
