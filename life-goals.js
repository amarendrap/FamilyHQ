// Shared aggregate model; paused goals are displayed separately, never counted in progress.
const lgAreas=['Health & wellbeing','Family & relationships','Career & learning','Finances','Home & organization','Personal growth','Travel & experiences','Community & contribution'];
const lgStatuses=['Not started','In progress','Completed','Paused'];
const lgMonths=['January','February','March','April','May','June','July','August','September','October','November','December'];
function lgMetrics(goals,year){
 const all=goals.filter(g=>g.year===year),included=all.filter(g=>g.status!=='Paused');
 const metrics=list=>({count:list.length,completed:list.filter(g=>g.status==='Completed').length,progress:list.length?Math.round(list.reduce((n,g)=>n+g.progress,0)/list.length):null});
 return {...metrics(included),total:all.length,paused:all.length-included.length,areas:lgAreas.map(area=>({area,...metrics(included.filter(g=>g.area===area))})),quarters:[1,2,3,4].map(quarter=>{const m=included.flatMap(g=>g.milestones.filter(m=>m.quarter===quarter));return {quarter,total:m.length,done:m.filter(m=>m.done).length}})};
}
