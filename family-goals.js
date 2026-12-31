// Shared goal analytics separate from personal goals, health, finance and private contributions.
const fgAreas=['Family connection','Home & organization','Learning & creativity','Travel & experiences','Community & contribution','Other'];
const fgStatuses=['All','Active','Reached target','Overdue','Closed'];
const fgIsGoal=x=>['Goal','Challenge'].includes(x.kind);
const fgTotal=x=>Object.values(x.parts||{}).reduce((n,v)=>n+v,0);
const fgPercent=x=>x.target>0?Math.min(100,Math.round(100*(x.total??fgTotal(x))/x.target)):null;
function fgStatus(x,at){
 if(x.closed)return 'Closed';
 if((x.total??fgTotal(x))>=x.target)return 'Reached target';
 return x.due<at?'Overdue':'Open'
}
function fgMetrics(items,at){
 const all=items.filter(x=>fgIsGoal(x)&&!x.archived),active=all.filter(x=>!x.closed),reached=all.filter(x=>x.target>0&&(x.total??fgTotal(x))>=x.target),overdue=active.filter(x=>fgStatus(x,at)==='Overdue'),due=active.filter(x=>fgStatus(x,at)==='Open'&&x.due>=at&&x.due<=exShift(at,30));
 const milestones=active.flatMap(x=>x.milestones||[]),done=milestones.filter(m=>m.done).length;
 return {count:all.length,open:active.length,reached:reached.length,overdue:overdue.length,due:due.length,closed:all.length-active.length,average:active.length?Math.round(active.reduce((n,x)=>n+fgPercent(x),0)/active.length):null,
  milestones:{done,total:milestones.length,overdue:active.flatMap(x=>(x.milestones||[]).filter(m=>!m.done&&m.due<at)).length},
  areas:fgAreas.map(area=>{const list=active.filter(x=>(fgAreas.includes(x.area)?x.area:'Other')===area);return {area,count:list.length,reached:list.filter(x=>fgStatus(x,at)==='Reached target').length,progress:list.length?Math.round(list.reduce((n,x)=>n+fgPercent(x),0)/list.length):null}})}
}
function fgFilter(items,status,area,at){
 return items.filter(x=>fgIsGoal(x)&&!x.archived&&(status==='All'||status===fgStatus(x,at)||status==='Active'&&!x.closed)&&(area==='All'||(fgAreas.includes(x.area)?x.area:'Other')===area)).sort((a,b)=>Number(!!a.closed)-Number(!!b.closed)||a.due.localeCompare(b.due)||a.title.localeCompare(b.title))
}
function fgHistory(history,at,total){
 // One aggregate snapshot per local date; corrections replace the current day's value.
 return [...(history||[]).filter(x=>x.date!==at),{date:at,total}].sort((a,b)=>a.date.localeCompare(b.date)).slice(-60)
}
function fgBoardWeeks(items,at){
 const end=exShift(pdMonday(at),-1);
 return Array.from({length:4},(_,i)=>{
  const to=exShift(end,-7*(3-i)),from=exShift(to,-6);
  return {from,to,approved:items.filter(x=>x.kind==='work'&&!x.archived&&x.status==='Approved'&&x.finished>=from&&x.finished<=to).length}
 })
}
