// Keep income, goal balances, schedules and monthly plans in encrypted rows.
// Posted expenses and allowance payments use the existing household ledger.
function categoryStmt(c,id,label,mod){
 return stmt(c.db,'INSERT INTO payment_categories VALUES (?,?)',id,String(label||'').trim().slice(0,80)||(mod==='utilities'?'Utilities':'Other'))
}
async function readFinance(c){
 ensure(trusted(c),'Adults only.');
 const rowsIn=await rows(c.db,'SELECT * FROM money_items ORDER BY rowid');
 const version=String(rowsIn.reduce((n,r)=>n+r.revision,0));
 const items=await Promise.all(rowsIn.map(async r=>{
  const bytes=Uint8Array.from(atob(r.body),s=>s.charCodeAt(0));
  const data=await crypt(c,'money:'+r.id+':'+r.revision,bytes,true);
  return {...JSON.parse(dec.decode(data)),id:r.id,revision:r.revision}
 }));
 return {version,items}
}
async function financeStmt(c,item){
 const {id,revision=0,...payload}=item;
 const rev=revision+1,encoded=enc.encode(JSON.stringify(payload));
 ensure(encoded.length<=30000,'Please shorten this entry.',400);
 const body=pack64(await crypt(c,'money:'+id+':'+rev,encoded));
 return stmt(c.db,'INSERT INTO money_items(id,body,revision) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,revision=excluded.revision',id,body,rev)
}
function financeAmount(v,zero=false){
 ensure(['number','string'].includes(typeof v)&&String(v).trim()&&Number.isFinite(Number(v)),'Enter an amount.',400);
 const n=cents(v);
 ensure(n>0||zero,'Enter a positive amount.',400);
 return n
}
function financeTitle(v){
 const s=shortText(v,100).replace(/\s+/g,' ');
 ensure(s,'Enter a name.',400);
 return s
}
function financeDate(v,latest='2099-12-31'){
 ensure(typeof v==='string'&&validDay(v)&&v>='1900-01-01'&&v<=latest,'Check the date. Actual transactions cannot be in the future.',400);
 return v
}
function nextMoneyDay(d,repeat,anchor){
 if(repeat==='Once')return '';
 if(repeat==='Every two weeks')return nextDate(nextDate(d,'Weekly'),'Weekly');
 return nextDate(d,repeat,anchor)
}
function goalAmount(goal,items){
 const moves=items.filter(x=>x.kind==='move'&&x.goal===goal.id&&!x.voided).sort((x,y)=>x.date.localeCompare(y.date));
 let value=goal.initial;
 for(const x of moves){
  value+=x.amount;
  ensure(value>=0&&Number.isSafeInteger(value),'That would leave the goal with a negative or invalid balance. Check earlier transfers.',400)
 }
 return value
}
async function updateFinance(c){
 ensure(trusted(c),'Only household adults can manage finances.');
 const {db,req}=c,body=await req.json();
 const {version,items}=await readFinance(c);
 ensure(req.headers.get('X-HQ-Version')===version,'Finances changed on another device. Refresh and try again.',409);
 const at=day(c),ops=[],writes=[],id=body.id||'',old=items.find(x=>x.id===id),action=body.action;
 const isPlan=x=>x&&['payday','allowance'].includes(x.kind);
 const add=(kind,fields)=>{const item={id:uuid(),kind,...fields,created:now(),by:c.member.name};writes.push(item);return item};
 const update=(x,fields)=>writes.push({...x,...fields,edited:now(),editor:c.member.name});
 const same=(x,y)=>String(x).toLowerCase().trim()===String(y).toLowerCase().trim();
 let count=null;
 if(action==='wealth'){
  ensure(body.confirmed===true,'Preview the plan before saving.',400);
  let plan;
  try{plan=wlValidate(body,items,at)}catch(e){ensure(false,e.message,400)}
  if(plan.prev)update(plan.prev,plan.values);else add(plan.kind,plan.values)
 }else if(action==='insights'){
  ensure(body.confirmed===true,'Review the spending scenario before saving.',400);
  const previous=items.find(x=>x.kind==='insights');
  const days=body.days,monthly=body.monthly===''?null:financeAmount(body.monthly,true);
  const reduce=financeAmount(body.reduce,true),floor=body.floor===''?null:financeAmount(body.floor,true);
  ensure([30,60,90].includes(days)&&reduce<=(monthly||0),'Check the time window and monthly reduction.',400);
  const exclude=body.exclude;
  ensure(Array.isArray(exclude)&&exclude.length<=100&&new Set(exclude).size===exclude.length,'Choose up to 100 different subscriptions.',400);
  ensure(exclude.every(id=>items.some(x=>x.id===id&&x.kind==='subscription'&&!x.archived&&x.include)),'A selected subscription is no longer in the forecast.',409);
  const values={days,monthly,reduce,floor,exclude};
  if(previous)update(previous,values);else add('insights',values)
 }else if(action==='outlook'){
  const kind=body.kind,data=olValidate(body,items,at);
  const prev=olSingle.includes(kind)?items.find(x=>x.kind===kind):old;
  ensure(!id||old&&old.kind===kind&&old===prev,'Plan not found.',404);
  if(data.title)ensure(!items.some(x=>x.kind===kind&&x!==prev&&!x.archived&&same(x.title,data.title)),'Use a distinct name for each plan.',409);
  if(prev){
   const revised={...prev,...data};
   if(kind==='account'&&!olReg.includes(data.type))for(const key of ['year','contributed','target'])delete revised[key];
   writes.push({...revised,edited:now(),editor:c.member.name})
  }else add(kind,data)
 }else if(action==='archivePlan'){
  ensure(old&&['account','mortgage','subscription','policy'].includes(old.kind),'Check the entry.',400);
  if(old.archived)ensure(!items.some(x=>x.kind===old.kind&&!x.archived&&same(x.title,old.title)),'A matching plan is already active.',409);
  update(old,{archived:!old.archived})
 }else if(action==='import'){
  count=await olImport(c,body.lines,at,items,add,ops)
 }else if(action==='budget'){
  const month=body.month;
  ensure(typeof month==='string'&&/^(19|20)\d\d-\d\d$/.test(month)&&validDay(month+'-01'),'Choose a valid month.',400);
  const prior=items.find(x=>x.kind==='budget'&&x.month===month);
  const lines=body.lines;
  ensure(Array.isArray(lines)&&lines.length<=40,'Add up to 40 category limits.',400);
  const keys=new Set();
  const limits=lines.map(l=>{
   const name=financeTitle(l.name).slice(0,80),key=name.toLowerCase();
   ensure(!keys.has(key),'Combine duplicate category limits.',400);keys.add(key);
   return {name,amount:financeAmount(l.amount,true)}
  });
  const values={month,limit:body.limit===''?null:financeAmount(body.limit,true),opening:body.opening===''?null:financeAmount(body.opening,true),limits};
  prior?update(prior,values):add('budget',values)
 }else if(action==='income'){
  add('income',{title:financeTitle(body.title),date:financeDate(body.date,at),amount:financeAmount(body.amount)})
 }else if(action==='goal'){
  ensure(!id||old?.kind==='goal','Goal not found.',404);
  const title=financeTitle(body.title),target=financeAmount(body.target);
  ensure(!items.some(x=>x.id!==id&&x.kind==='goal'&&!x.paused&&same(x.title,title)),'A goal with this name already exists.',409);
  const vals={title,target,due:body.due?financeDate(body.due):''};
  if(old)update(old,vals);else add('goal',{...vals,initial:financeAmount(body.initial||'0',true)})
 }else if(action==='transfer'){
  ensure(old?.kind==='goal'&&!old.paused,'Select an active goal.',400);
  ensure(['add','withdraw'].includes(body.direction),'Choose a transfer direction.',400);
  const move=add('move',{goal:old.id,title:old.title,date:financeDate(body.date,at),amount:financeAmount(body.amount)*(body.direction==='withdraw'?-1:1)});
  goalAmount(old,[...items,move])
 }else if(action==='schedule'){
  const kind=body.kind,title=financeTitle(body.title),due=financeDate(body.due),repeat=body.repeat;
  ensure(['allowance','payday'].includes(kind)&&(!id||old?.kind===kind),'Select a schedule.',400);
  ensure(['Weekly','Every two weeks','Monthly','Once'].includes(repeat),'Select a frequency.',400);
  ensure(!items.some(x=>x.id!==id&&x.kind===kind&&!x.paused&&same(x.title,title)&&x.due===due),'This schedule is already planned.',409);
  ensure(!old?.last||due>old.last,'The next date must be after the last reviewed occurrence.',400);
  const values={title,due,repeat,amount:financeAmount(body.amount),anchor:old?.due===due&&old.repeat===repeat?old.anchor:Number(due.slice(-2)),paused:false};
  if(old)update(old,values);else add(kind,values)
 }else if(action==='pause'){
  ensure((isPlan(old)||old?.kind==='goal')&&old.due!==null,'Select a goal or schedule.',400);
  ensure(!isPlan(old)||old.due,'This schedule has ended.',400);
  if(old.paused)ensure(!items.some(x=>x.kind===old.kind&&!x.paused&&same(x.title,old.title)&&(x.kind==='goal'||x.due===old.due)),'A matching plan is already active.',409);
  update(old,{paused:!old.paused})
 }else if(action==='settle'||action==='skip'){
  ensure(isPlan(old)&&old.due&&!old.paused&&body.scheduled===old.due,'This occurrence is no longer pending.',409);
  const ref={plan:id,scheduled:old.due,title:old.title};
  const next=nextMoneyDay(old.due,old.repeat,old.anchor);
  update(old,{last:old.due,due:next,paused:!next});
  if(action==='skip')add('skip',{...ref,date:at});
  else{
   const amount=financeAmount(body.amount),date=financeDate(body.date,at);
   if(old.kind==='payday')add('income',{...ref,date,amount});
   else{
    const payment=uuid(),record=uuid(),title='Allowance · '+old.title,stamp=now();
    const data={title,category:'Allowance',due:old.due,amount:(amount/100).toFixed(2),repeat:'None',status:'Paid',completedAt:stamp,lastCompleted:stamp};
    ops.push(stmt(db,'INSERT INTO records VALUES (?,?,?,?,?)',record,'expenses',JSON.stringify(data),stamp,stamp),
      event(c,record,'expenses','created'),event(c,record,'expenses','completed',amount/100,payment),
      entry(c,{id:payment,record_id:record,module:'expenses',title,paid_on:date,cents:amount,origin:payment,reason:''}),
      categoryStmt(c,payment,'Allowance','expenses'));
    add('payout',{...ref,date,payment})
   }
  }
 }else if(action==='void'){
  ensure(old&&['income','move'].includes(old.kind)&&!old.voided,'This entry cannot be reversed.',409);
  const reason=financeTitle(body.reason);
  if(old.kind==='move')goalAmount(items.find(x=>x.id===old.goal),items.filter(x=>x.id!==id));
  update(old,{voided:true,reason})
 }else ensure(false,'Unknown financial action.',400);
 for(const x of writes)ops.push(await financeStmt(c,x));
 ops.push(change(c,action,'finances',writes[0].id));
 await guarded(c,(count===null?'':'(SELECT count(*) FROM payments)=? AND ')+'(SELECT coalesce(sum(revision),0) FROM money_items)=? AND EXISTS (SELECT 1 FROM members WHERE uid=? AND role IN (\'admin\',\'adult\'))',[...(count===null?[]:[count]),Number(version),c.uid],ops);
 return json({ok:true,id:writes[0].id})
}
