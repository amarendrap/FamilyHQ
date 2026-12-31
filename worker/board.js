// Access is keyed to a membership, never to a display name or free-text assignee.
// Including creation time prevents a deleted and re-created member from inheriting a profile.
const boardAccount=(c,m)=>sign(c,'family-board:'+m.email+':'+m.created_at);
const boardOpen=x=>x.kind==='work'&&x.status!=='Approved'&&!x.archived;
const boardShared=x=>boardPublic.includes(x.kind);
async function boardRead(c){
 const [members,stored]=await Promise.all([
  rows(c.db,"SELECT email,name,role,created_at FROM members WHERE role<>'disabled' ORDER BY created_at,email"),
  rows(c.db,'SELECT * FROM board_items ORDER BY rowid DESC')
 ]);
 const people=await Promise.all(members.map(async m=>({id:await boardAccount(c,m),name:m.name,role:m.role,...(admin(c)?{email:m.email}:{})})));
 const me=await boardAccount(c,c.member);
 const items=await Promise.all(stored.map(async row=>{
  const key='board:'+row.id+':'+row.revision,buf=Uint8Array.from(atob(row.body),s=>s.charCodeAt(0));
  const data=JSON.parse(dec.decode(await crypt(c,key,buf,true)));
  return {...data,id:row.id,revision:row.revision}
 }));
 for(const x of items)if(x.kind==='profile')people.push({id:x.id,name:x.title,role:'profile',link:x.link||'',archived:!!x.archived});
 const own=id=>id===me||c.role==='teen'&&people.some(p=>p.id===id&&p.role==='profile'&&p.link===me);
 const version=String(stored.reduce((n,x)=>n+x.revision,0));
 return {items,me,people,own,version}
}
async function boardState(c){
 const {items,me,people,own,version}=await boardRead(c),parent=trusted(c);
 const out=[],payouts=new Map();
 if(items.some(x=>x.payment&&(parent||own(x.person)))){
  for(const row of await rows(c.db,"SELECT origin,sum(cents) AS actual FROM payments GROUP BY origin"))payouts.set(row.origin,row.actual)
 }
 for(const item of items){
  if(!parent&&!boardShared(item)&&(c.role==='viewer'||!own(item.person)))continue;
  if(!parent&&item.archived)continue;
  const x={...item};
  if(x.kind==='profile'&&!parent)continue;
  if(x.kind==='Poll'){
   x.selected=x.votes[me]??null;
   x.counts=x.options.map((_,i)=>Object.values(x.votes).filter(v=>v===i).length);delete x.votes
  }
  if(['Goal','Challenge'].includes(x.kind)){
   x.mine=x.parts[me]||0;x.total=Object.values(x.parts).reduce((a,b)=>a+b,0);delete x.parts
  }
  if(x.payment){x.paid=payouts.get(x.payment)??null;if(!parent)delete x.payment}
  x.authored=x.author===me;delete x.author;
  if(!admin(c))delete x.link;
  out.push(x)
 }
 const visible=people.filter(p=>parent||own(p.id)).map(p=>({id:p.id,name:p.name,role:p.role,...(admin(c)&&p.email?{email:p.email}:{}),mine:own(p.id),archived:!!p.archived,connected:!!p.link,...(admin(c)&&p.link?{link:p.link}:{})}));
 return {items:out,people:visible,me,version,parent}
}
async function boardStmt(c,x){
 const {id,revision=0,...data}=x,next=revision+1,buf=enc.encode(JSON.stringify(data));
 ensure(buf.length<=32000,'This item is full. Start a new one.',400);
 const body=pack64(await crypt(c,'board:'+id+':'+next,buf));
 return stmt(c.db,'INSERT INTO board_items VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,body=excluded.body',id,next,body)
}
function boardAllowance(c,x,at,ops){
 const payment=uuid(),record=uuid(),stamp=now(),title='Allowance · '+x.name;
 const data={title,category:'Allowance',amount:(x.reward/100).toFixed(2),due:at,repeat:'None',status:'Paid',completedAt:stamp,lastCompleted:stamp};
 ops.push(stmt(c.db,'INSERT INTO records VALUES (?,?,?,?,?)',record,'expenses',JSON.stringify(data),stamp,stamp),
  event(c,record,'expenses','created'),event(c,record,'expenses','completed',x.reward/100,payment),
  entry(c,{id:payment,record_id:record,module:'expenses',title,paid_on:at,cents:x.reward,origin:payment,reason:''}),
  categoryStmt(c,payment,'Allowance','expenses'));
 return {payment,paidOn:at}
}
async function boardWrite(c){
 ensure(c.role!=='viewer','Read-only access.');
 const b=await c.req.json(),{items,people,me,own,version}=await boardRead(c);
 ensure(c.req.headers.get('X-HQ-Version')===version,'The board changed on another device. Refresh and try again.',409);
 const parent=trusted(c),at=day(c),stamp=now(),ops=[],writes=[],a=b?.action;
 ensure(b&&typeof b==='object'&&!Array.isArray(b),'Invalid board request.',400);
 const old=items.find(x=>x.id===b.id);
 const requireParent=()=>ensure(parent,'An adult needs to review this.');
 const required=(v,n=120)=>{const s=shortText(v,n);ensure(s,'Please fill out the required fields.',400);return s};
 const integer=(v,low,high)=>{const n=Number(v);ensure(['string','number'].includes(typeof v)&&String(v).trim()&&Number.isInteger(n)&&n>=low&&n<=high,'Enter a whole number in range.',400);return n};
 const amount=v=>{ensure(v!==undefined&&v!==null&&String(v).trim()!==''&&['string','number'].includes(typeof v),'Enter an amount.',400);const n=cents(v);ensure(n<=100000000,'Check the amount.',400);return n};
 const date=v=>{ensure(planDate(v)&&v>='1900-01-01'&&v<='2099-12-31','Choose a valid date.',400);return v};
 const time=v=>{ensure(typeof v==='string'&&planTime(v),'Check the time.',400);return v};
 const person=(id=me)=>{
  ensure(parent||own(id),'You may only update your own plans.');
  const p=people.find(p=>p.id===id&&!p.archived&&p.role!=='viewer');
  ensure(p,'Select a current participant.',400);return {person:p.id,name:p.name}
 };
 const need=k=>ensure(old?.kind===k&&!old.archived,'Item unavailable.',404);
 const add=(kind,data)=>writes.push({id:uuid(),author:me,by:c.member.name,created:stamp,kind,...data});
 const edit=(x,data)=>writes.push({...x,...data,changed:stamp});
 const checkPerson=x=>ensure(parent||own(x.person),'You may only update your own items.');
 const finish=x=>{
  edit(x,{status:'Approved',finished:at,reviewedBy:c.member.name,feedback:''});
  if(x.repeat!=='Once'){
   const due=nextDate(x.due,x.repeat,x.anchor);
   ensure(due<='2099-12-31','End of schedule reached. Change repeat to Once.',400);
   const {person,name,title,category,minutes,note,time,repeat,anchor,points,reward,review}=x;
   add('work',{person,name,title,category,minutes,note,time,repeat,anchor,points,reward,review,due,status:'To do',series:x.series||x.id})
  }
 };
 if(a==='profile'){
  requireParent();if(b.id)need('profile');
  const title=required(b.title,60);
  ensure(!people.some(p=>p.id!==b.id&&!p.archived&&p.name.toLowerCase()===title.toLowerCase()),'Choose a distinct nickname.',409);
  let link=old?.link||'';
  if('link' in b){
   ensure(admin(c));link=b.link;
   ensure(link===''||people.some(p=>p.role==='teen'&&p.id===link),'Select a Teen account.',400);
   if(link)ensure(!people.some(p=>p.link===link&&p.id!==b.id),'This account is already linked.',409)
  }
  old?edit(old,{title,link}):add('profile',{title,link})
 }else if(a==='work'){
  if(b.id){need('work');checkPerson(old);ensure(old.status!=='Approved'&&old.status!=='In review','This item is no longer editable.',409);ensure(parent||!old.review,'Only an adult can change assigned work.')}
  const p=person(b.person||me),category=b.category,repeat=b.repeat||'Once',due=date(b.due);
  ensure(boardKinds.includes(category)&&boardRepeats.includes(repeat),'Check type or frequency.',400);
  ensure(parent||['Homework','Exam','Habit','Photography','Chore'].includes(category),'An adult manages this type.');
  if(repeat==='Weekdays')ensure(![0,6].includes(new Date(due+'T12:00Z').getUTCDay()),'Choose a weekday for the first date.',400);
  const title=required(b.title),reward=amount(b.reward||0),points=integer(b.points||0,0,1000);
  ensure(parent||(!reward&&!points),'An adult sets rewards.');
  ensure(reward<=1000000,'Use a reward up to 10,000.',400);
  ensure(!items.some(x=>x.id!==b.id&&boardOpen(x)&&x.person===p.person&&x.due===due&&x.title.toLowerCase()===title.toLowerCase()),'This task is already on the board.',409);
  const data={...p,category,title,note:shortText(b.note,800),time:time(b.time||''),minutes:integer(b.minutes||0,0,1440),repeat,due,reward,points,
   anchor:old?.due===due&&old.repeat===repeat?old.anchor:+due.slice(-2),review:parent,status:'To do',feedback:''};
  old?edit(old,data):add('work',data)
 }else if(['start','submit','approve','return','pay'].includes(a)){
  need('work');checkPerson(old);
  if(a==='pay'){
   requireParent();ensure(old.status==='Approved'&&old.reward>0&&!old.payment,'Only approved, unpaid rewards can be recorded.',409);
   ensure(b.confirm===old.reward,'Check the amount before recording payment.',400);
   edit(old,boardAllowance(c,old,at,ops))
  }else if(a==='approve'||a==='return'){
   requireParent();ensure(old.status==='In review','This submission was already reviewed.',409);
   if(a==='return')edit(old,{feedback:required(b.feedback,500),status:'Changes requested'});
   else finish(old)
  }else{
   ensure(['To do','In progress','Changes requested'].includes(old.status),'This work was already submitted.',409);
   if(a==='start')edit(old,{status:'In progress'});
   else if(old.review)edit(old,{status:'In review',submitted:at,feedback:''});
   else finish(old)
  }
 }else if(a==='saveGoal'){
  const p=person(b.person||me),prior=items.find(x=>x.person===p.person&&x.kind==='savings');
  const target=amount(b.target),saved=amount(b.saved);
  ensure(target>0,'Enter a positive target.',400);
  const d={...p,target,saved,title:required(b.title)};
  prior?edit(prior,d):add('savings',d)
 }else if(a==='question'){
  const p=person(b.person||me);add('question',{...p,title:required(b.title,500),due:at,subject:shortText(b.subject,80)})
 }else if(a==='reply'){
  requireParent();need('question');edit(old,{answer:required(b.answer,1200),answeredBy:c.member.name})
 }else if(a==='focus'){
  const p=person(b.person||me);
  add('focus',{...p,title:required(b.title,100),due:at,minutes:integer(b.minutes,1,120)})
 }else if(a==='checkin'){
  const p=person(b.person||me),week=boardMonday(at),mood=b.mood;
  ensure(boardMoods.includes(mood),'Choose how the week went.',400);
  const prior=items.find(x=>x.person===p.person&&x.kind==='checkin'&&!x.archived&&x.week===week);
  const d={...p,mood,week,title:required(b.title,400),note:shortText(b.note,500)};
  prior?edit(prior,d):add('checkin',d)
 }else if(a==='post'){
  const kind=b.kind;
  ensure(boardPublic.includes(kind),'Check the post type.',400);
  if(!['Thanks','Memory','Poll'].includes(kind))requireParent();
  const d={title:required(b.title,160),note:shortText(b.note,900),due:b.due?date(b.due):at};
  if(kind==='Poll'){
   const options=required(b.options,800).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
   ensure(options.length>=2&&options.length<=6&&options.every(x=>x.length<=80)&&new Set(options.map(x=>x.toLowerCase())).size===options.length&&d.due>=at,'Add 2–6 different options up to 80 characters and a closing date from today.',400);
   Object.assign(d,{options,votes:{}})
  }
  if(['Goal','Challenge'].includes(kind)){
   ensure(d.due>=at,'Choose today or a future deadline.',400);
   ensure(b.area==null||fgAreas.includes(b.area),'Choose a family goal area.',400);
   Object.assign(d,{target:integer(b.target,1,100000),unit:required(b.unit,30),parts:{},area:b.area||'Other',milestones:[],progressHistory:[{date:at,total:0}]})
  }
  if(kind==='Meeting')d.time=time(b.time||'');
  if(kind==='Thanks')d.recipient=required(b.recipient,80);
  add(kind,d)
 }else if(a==='vote'||a==='progress'){
  ensure(old&&!old.archived&&!old.closed&&old.due>=at,'This activity has closed.',409);
  if(a==='vote'){
   need('Poll');edit(old,{votes:{...old.votes,[me]:integer(b.choice,0,old.options.length-1)}})
  }else{
   ensure(fgIsGoal(old),'Choose a goal or challenge.',400);
   const parts={...old.parts,[me]:integer(b.total,0,100000)},total=Object.values(parts).reduce((a,b)=>a+b,0);
   edit(old,{parts,targetLocked:!!old.targetLocked||fgTotal(old)>0||total>0,progressHistory:fgHistory(old.progressHistory,at,total)})
  }
 }else if(['goal-edit','goal-add-milestone','goal-edit-milestone','goal-toggle-milestone','goal-remove-milestone'].includes(a)){
  requireParent();
  ensure(old&&fgIsGoal(old)&&!old.archived&&!old.closed,'Open shared goal required.',404);
  if(a==='goal-edit'){
   ensure(fgAreas.includes(b.area),'Choose a family goal area.',400);
   const target=integer(b.target,1,100000),unit=required(b.unit,30),due=date(b.due);
   ensure(due>=at||due===old.due,'Choose today or a future deadline.',400);
   ensure(!old.targetLocked&&!(old.progressHistory||[]).some(x=>x.total>0)&&!fgTotal(old)||(target===old.target&&unit===old.unit),'Target and unit cannot change after progress has been recorded.',409);
   ensure((old.milestones||[]).every(m=>m.due<=due),'The goal deadline cannot precede a milestone.',400);
   edit(old,{title:required(b.title,160),note:shortText(b.note,900),target,unit,due,area:b.area})
  }else{
   const list=old.milestones||[],m=list.find(x=>x.id===b.milestoneId);
   if(a==='goal-add-milestone'||a==='goal-edit-milestone'){
    if(a==='goal-add-milestone')ensure(list.length<12,'Maximum 12 milestones per goal.',400);else ensure(m,'Milestone unavailable.',404);
    const due=date(b.due);
    ensure(due<=old.due&&(due>=at||due===m?.due),'Milestone date must be today through the goal deadline.',400);
    const title=required(b.title,120);
    ensure(!list.some(x=>x!==m&&x.title.toLowerCase()===title.toLowerCase()&&x.due===due),'This milestone already exists.',409);
    edit(old,{milestones:a==='goal-add-milestone'?[...list,{id:uuid(),title,due,done:false}]:list.map(x=>x===m?{...x,title,due}:x)})
   }else{
    ensure(m,'Milestone unavailable.',404);
    if(a==='goal-toggle-milestone'){ensure(typeof b.done==='boolean','Choose a completion state.',400);edit(old,{milestones:list.map(x=>x===m?{...x,done:b.done}:x)})}
    else edit(old,{milestones:list.filter(x=>x!==m)})
   }
  }
 }else if(a==='close'){
  ensure(old&&!old.archived&&['Poll','Goal','Challenge','Meeting'].includes(old.kind)&&!old.closed,'Already closed or unavailable.',409);
  ensure(parent||old.author===me);edit(old,{closed:true,summary:shortText(b.summary,600),...(fgIsGoal(old)?{closedDate:at}:{})})
 }else if(a==='archive'){
  ensure(!old?.archived||parent,'Only an adult can restore archived items.');
  ensure(old&&old.kind!=='savings'&&(parent||old.author===me&&boardShared(old)||old.kind==='work'&&!old.review&&own(old.person)),'Only the organizer can archive this.');
  if(old.kind==='work')ensure(!['Approved','In review'].includes(old.status),'Reviewed items stay in history.',409);
  if(old.kind==='profile')ensure(!old.link&&!items.some(x=>x.person===old.id&&(boardOpen(x)||x.reward&&x.status==='Approved'&&!x.payment)),'Unlink the profile and resolve active work or rewards first.',409);
  if(old.archived&&old.kind==='profile')ensure(!people.some(p=>!p.archived&&p.name.toLowerCase()===old.title.toLowerCase()),'This name is in use. Rename the active profile first.',409);
  if(old.archived&&old.kind==='work'){
   person(old.person);
   ensure(!items.some(x=>boardOpen(x)&&x.person===old.person&&x.due===old.due&&x.title.toLowerCase()===old.title.toLowerCase()),'This task is already active.',409)
  }
  edit(old,{archived:!old.archived})
 }else ensure(false,'Unknown board action.',400);
 for(const x of writes)ops.push(await boardStmt(c,x));
 ops.push(change(c,a,'family board',writes[0].id));
 await guarded(c,"(SELECT coalesce(sum(revision),0) FROM board_items)=? AND EXISTS (SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?)",[Number(version),c.uid,c.role,c.member.created_at],ops);
 return json({ok:true,id:writes[0].id})
}
