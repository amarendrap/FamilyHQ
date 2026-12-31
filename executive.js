// Auditable executive scorecard calculations; no grading of health, wealth or relationships.
const exKeys=['tasks','focus','habits'];
const exLabels={tasks:'Personal tasks',focus:'Focus actions',habits:'Custom habits'};
function exShift(date,n){const d=new Date(date+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function exSpan(at,n){
 const start=exShift(at,1-n),end=at,previousEnd=exShift(start,-1);
 return {start,end,days:n,previous:{start:exShift(previousEnd,1-n),end:previousEnd,days:n}}
}
function exRatio(done,total){return total?Math.round(done/total*100):null}
function exScore(metrics){
 const available=exKeys.filter(k=>metrics[k]?.total>0);
 return {available,score:available.length>=2?Math.round(available.reduce((n,k)=>n+metrics[k].done/metrics[k].total*100,0)/available.length):null}
}
function exComparable(a,b){return a.score!==null&&b.score!==null&&a.available.join(',')===b.available.join(',')}
function exCountRows(list,span){
 const eligible=list.filter(x=>x.date>=span.start&&x.date<=span.end);
 return {done:eligible.filter(x=>x.done).length,total:eligible.length}
}

// Four disjoint buckets. Exclude undated items and never treat future dates as overdue.
function exDueBuckets(items,at,earliest=''){
 const out={overdue:0,today:0,next7:0,next30:0};
 for(const x of items){
  const date=x.date;
  if(!date||date<earliest)continue;
  if(date<at)out.overdue++;
  else if(date===at)out.today++;
  else if(date<=exShift(at,7))out.next7++;
  else if(date<=exShift(at,30))out.next30++;
 }
 return out;
}
