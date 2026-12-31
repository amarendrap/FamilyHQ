// Annual plans and monthly reviews are separate from shared household state.
const lgKey=(c,revision)=>'life-goal-profile:'+c.uid+':'+revision;
async function lgRead(c){
 const row=await stmt(c.db,'SELECT * FROM life_goal_profiles WHERE owner_id=?',c.uid).first();
 if(!row)return {revision:0,goals:[],reviews:[]};
 const bytes=Uint8Array.from(atob(row.body),s=>s.charCodeAt(0));
 return {revision:row.revision,...JSON.parse(dec.decode(await crypt(c,lgKey(c,row.revision),bytes,true)))};
}
function lgUpdate(s,b,at){
 const check=(v,msg='Check your entry.')=>ensure(v,msg,400);
 const text=(v,max,required=false)=>{check(typeof v==='string'&&v.trim().length<=max&&(!required||v.trim()),'Check the text length.');return v.trim()};
 const int=(v,min,max)=>{check(Number.isInteger(v)&&v>=min&&v<=max,'Enter a valid number.');return v};
 const goal=s.goals.find(g=>g.id===b.id);
 if(b.action==='add'||b.action==='edit'){
  if(b.action==='add')check(s.goals.length<120,'Maximum 120 annual goals across all years.');else ensure(goal,'Goal not found.',404);
  const year=int(b.year,2026,2040);check(!goal||b.action==='add'||year===goal.year,'A goal cannot be moved to another year.');
  check(lgAreas.includes(b.area),'Choose a life area.');check(lgStatuses.includes(b.status),'Choose a goal status.');
  const progress=int(b.progress,0,100);check(b.status!=='Not started'||progress===0,'Not-started goals must have 0% progress.');check(b.status==='Completed'?progress===100:progress<100,'Completed requires 100% progress; other statuses must be below 100%.');
  check(typeof b.due==='string'&&(!b.due||validDay(b.due)&&b.due.startsWith(year+'-')),'Choose a target date within the plan year.');
  const g={year,title:text(b.title,120,true),area:b.area,status:b.status,progress,due:b.due,measure:text(b.measure,240),notes:text(b.notes,1000)};
  if(b.action==='edit')Object.assign(goal,g);else s.goals.push({id:uuid(),created:at,milestones:[],...g});return
 }
 if(b.action==='review'){
  const year=int(b.year,2026,2040),month=int(b.month,1,12),key=year+'-'+String(month).padStart(2,'0');
  check(key<=at.slice(0,7),'Review a current or past month; future reviews are not available yet.');
  const r={year,month,wins:text(b.wins,1200),challenges:text(b.challenges,1200),next:text(b.next,1200),saved:at,snapshot:lgMetrics(s.goals,year)};
  check(r.wins||r.challenges||r.next,'Write at least one reflection or next step.');
  const i=s.reviews.findIndex(x=>x.year===year&&x.month===month);
  if(i>=0)s.reviews[i]=r;else{check(s.reviews.length<180,'Monthly review limit reached.');s.reviews.push(r)}return
 }
 ensure(goal,'Goal not found.',404);
 if(b.action==='remove'){s.goals=s.goals.filter(g=>g.id!==goal.id);return}
 if(b.action==='add-milestone'||b.action==='edit-milestone'){
  const m=goal.milestones.find(x=>x.id===b.milestoneId);
  if(b.action==='add-milestone')check(goal.milestones.length<12,'Maximum 12 milestones per goal.');else ensure(m,'Milestone not found.',404);
  const changes={title:text(b.title,120,true),quarter:int(b.quarter,1,4)};
  if(b.action==='edit-milestone')Object.assign(m,changes);else goal.milestones.push({id:uuid(),...changes,done:false});return
 }
 const m=goal.milestones.find(x=>x.id===b.milestoneId);
 ensure(m,'Milestone not found.',404);
 if(b.action==='toggle-milestone'){check(typeof b.done==='boolean','Choose a completion state.');m.done=b.done;return}
 if(b.action==='remove-milestone'){goal.milestones=goal.milestones.filter(x=>x.id!==m.id);return}
 check(false,'Unknown life goal action.');
}
async function lgApi(c){
 ensure(['admin','adult','member'].includes(c.role),'Personal goals require planning access.');
 const s=await lgRead(c);
 if(c.req.method==='GET')return json({...s,at:day(c)});
 ensure(c.req.method==='POST','Invalid method.',405);
 ensure(c.req.headers.get('X-HQ-Version')===String(s.revision),'Your personal plan changed on another device. Refresh and try again.',409);
 lgUpdate(s,await c.req.json(),day(c));
 const revision=s.revision+1,body=pack64(await crypt(c,lgKey(c,revision),enc.encode(JSON.stringify({goals:s.goals,reviews:s.reviews}))));
 await guarded(c,'EXISTS(SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?) AND coalesce((SELECT revision FROM life_goal_profiles WHERE owner_id=?),0)=?',[c.uid,c.role,c.member.created_at,c.uid,s.revision],[
  stmt(c.db,'INSERT INTO life_goal_profiles(owner_id,revision,body) VALUES(?,?,?) ON CONFLICT(owner_id) DO UPDATE SET revision=excluded.revision,body=excluded.body',c.uid,revision,body)
 ]);
 return json({ok:true,revision});
}
