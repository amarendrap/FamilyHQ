async function kitchenState(c){
 ensure(canView(c.role,'groceries'),'Kitchen access required.');
 const rowsIn=await rows(c.db,'SELECT * FROM kitchen_items ORDER BY rowid');
 const version=String(rowsIn.reduce((a,r)=>a+r.revision,0));
 const items=rowsIn.map(r=>({...JSON.parse(r.data),kind:r.kind,id:r.id})).filter(x=>!x.archived);
 return {version,items}
}
const kitchenGuard='(SELECT coalesce(sum(revision),0) FROM kitchen_items)=?';
function kitchenSave(c,x){
 const {id,kind,...data}=x;
 return stmt(c.db,'INSERT INTO kitchen_items(id,kind,data,revision) VALUES (?,?,?,1) ON CONFLICT(id) DO UPDATE SET data=excluded.data,revision=kitchen_items.revision+1',id,kind,JSON.stringify(data))
}
function kitchenInt(n,max){
 ensure(/^\d{1,4}$/.test(String(n))&&Number(n)>0&&Number(n)<=max,'Check servings and preparation time.',400);
 return Number(n)
}
function recipeSnapshot(raw){
 ensure(Array.isArray(raw.lines)&&raw.lines.length>0&&raw.lines.length<=24,'Add 1 to 24 ingredients.',400);
 const seen=new Set(),lines=raw.lines.map(x=>{
  const line=foodLine(x?.name,x?.qty,x?.unit);
  ensure(line,'Use positive quantities in grams, millilitres or whole units.',400);
  ensure(!seen.has(foodKey(line.name)),'Combine duplicate ingredients.',400);seen.add(foodKey(line.name));
  return line
 });
 return {servings:kitchenInt(raw.servings,64),steps:shortText(raw.steps,3000),lines}
}
function stockValues(x){
 const line=foodLine(x?.name,x?.qty,x?.unit,true),min=foodLine(x?.name,x?.low??0,x?.unit,true);
 ensure(line&&min,'Check the item name, amount and low-stock level. Use whole grams, millilitres or counts.',400);
 const place=x.place||'Pantry',expires=x.expires||'';
 ensure(kitchenPlaces.includes(place)&&typeof expires==='string'&&(!expires||validDay(expires)),'Check storage location and date.',400);
 return {...line,place,low:min.qty,expires}
}
async function kitchenUpdate(c){
 ensure(canWrite(c.role,'groceries'),'Only household editors can change the kitchen.');
 const {req,db}=c,{items,version}=await kitchenState(c),v=await req.json(),action=v.action;
 ensure(req.headers.get('X-HQ-Version')===version,'The kitchen changed on another device. Refresh and review again.',409);
 if(action==='week')return wpCommit(c,v);
 const ops=[],updates=[],checked=[],existing=items.find(x=>x.id===v.id),at=day(c);
 let target=v.id||uuid(),out={ok:true},label='';
 const checkRecord=(r,expected,mod)=>{
  const d=r&&JSON.parse(r.data);
  ensure(r&&r.module===mod&&r.updated_at===expected&&!d.trashed&&!closed(d)&&d.status!=='Cancelled','A selected item changed. Refresh before continuing.',409);
  checked.push([r.id,r.updated_at]);return d
 };
 function updateRecord(r,d,complete){
  const stamp=new Date(Math.max(Date.now(),Date.parse(r.updated_at)+1)).toISOString();
  if(complete){
   d.status='Done';d.completedAt=d.lastCompleted=stamp;
   if(d.repeat&&d.repeat!=='None'&&d.due){d.anchor=d.anchor||Number(d.due.slice(-2));d.due=nextDate(d.due,d.repeat,d.anchor);d.status='Planned'}
   ops.push(event(c,r.id,r.module,'completed'))
  }
  ops.push(stmt(db,'UPDATE records SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),stamp,r.id))
 }
 if(action==='stock'||action==='recipe'){
  ensure(!v.id||existing?.kind===action,'This item is no longer available.',409);
  if(action==='stock')updates.push({kind:action,id:target,...stockValues(v)});
  else{
   const name=shortText(v.name,100),slot=v.slot,diet=v.diet;
   ensure(name&&['Breakfast','Lunch','Dinner'].includes(slot)&&['Vegetarian','Egg-free vegetarian','Plant-based','Other'].includes(diet),'Check name, meal and menu type.',400);
   ensure(!items.some(x=>x.kind==='recipe'&&x.id!==target&&foodKey(x.name)===foodKey(name)),'Use a unique recipe name.',409);
   const recipe=recipeSnapshot(v);
   ensure(recipe.steps,'Add preparation steps.',400);
   updates.push({id:target,kind:'recipe',name,slot,diet,minutes:kitchenInt(v.minutes,720),...recipe})
  }
  label=existing?'updated '+action:'added '+action
 }else if(action==='archive'){
  ensure(existing,'This item is no longer available.',409);
  updates.push({...existing,archived:true});label='removed '+existing.kind
 }else if(action==='cook'){
  const r=await getRecord(db,target),d=checkRecord(r,v.updatedAt,'meals');
  ensure(d.recipe?.lines?.length,'This meal does not have a saved recipe.',400);
  const lots=pantryLots(items,at),changed=new Set();
  ensure(Array.isArray(v.deduct)&&v.deduct.length===d.recipe.lines.length,'Review the pantry quantities.',400);
  for(const [i,line] of d.recipe.lines.entries()){
   const qty=v.deduct[i];
   ensure(Number.isInteger(qty)&&qty>=0&&qty<=line.qty,'Use at most the recipe quantity.',400);
   const {used,remaining}=useLots(lots,{...line,qty},at);
   ensure(remaining===0,'There is not enough in the pantry. Review quantities.',409);
   for(const x of used)changed.add(x.id)
  }
  updates.push(...lots.filter(l=>changed.has(l.id)));updateRecord(r,d,true);label='cooked meal';out.batches=updates.length
 }else if(action==='checkout'){
  ensure(Array.isArray(v.lines)&&v.lines.length>0&&v.lines.length<=30,'Select 1 to 30 groceries at a time.',400);
  if(v.receipt)ensure(trusted(c),'Only adults can record expenses.');
  const source=new Map((await rows(db,"SELECT * FROM records WHERE module='groceries'")).map(x=>[x.id,x]));
  for(const x of v.lines){
   ensure(x&&source.has(x.id),'Select unique grocery items.',400);
   const row=source.get(x.id);source.delete(x.id);
   const d=checkRecord(row,x.updatedAt,'groceries');
   if(x.stock){
    const lot=stockValues({name:d.title,qty:x.qty,unit:x.unit,place:x.place,expires:x.expires});
    ensure(lot.qty>0,'Enter a purchased quantity or leave the item out of pantry stock.',400);
    updates.push({kind:'stock',id:uuid(),...lot})
   }
   updateRecord(row,d,true)
  }
  if(v.receipt){
   const stamp=now(),paid_on=v.receipt.date,amount=financeAmount(v.receipt.amount),vendor=shortText(v.receipt.store,100);
   ensure(validDay(paid_on)&&paid_on<=at,'Choose today or an earlier receipt date.',400);
   const title=vendor?'Groceries · '+vendor:'Groceries',payment=uuid(),record=uuid();
   const d={title,vendor,category:'Groceries',amount:(amount/100).toFixed(2),due:paid_on,status:'Paid',repeat:'None',completedAt:stamp,lastCompleted:stamp};
   ops.push(stmt(db,'INSERT INTO records VALUES (?,?,?,?,?)',record,'expenses',JSON.stringify(d),stamp,stamp),
    event(c,record,'expenses','created'),event(c,record,'expenses','completed',amount/100,payment),
    entry(c,{id:payment,record_id:record,module:'expenses',title,paid_on,cents:amount,origin:payment,reason:''}),
    categoryStmt(c,payment,'Groceries','expenses'),change(c,'recorded grocery receipt','expenses',record))
  }
  label='finished grocery shopping';out.batches=updates.length
 }else if(action==='list'){
  ensure(Array.isArray(v.lines)&&v.lines.length&&v.lines.length<=40,'Select 1 to 40 grocery items.',400);
  const existingRows=await rows(db,"SELECT * FROM records WHERE module='groceries'");
  const open=new Map();
  for(const r of existingRows){
   const d=JSON.parse(r.data);
   if(!d.trashed&&!closed(d)&&d.status!=='Cancelled')open.set(foodKey(d.title),r)
  }
  const seen=new Set();
  for(const x of v.lines){
   const line=foodLine(x?.name,x?.qty,x?.unit);
   ensure(line&&validDay(x.due),'Check the grocery quantities and date.',400);
   const key=foodKey(line.name),r=open.get(key);
   ensure(!seen.has(key),'Combine items with the same name.',400);seen.add(key);
   const quantity=foodQty(line.qty,line.unit);
   if(r){
    ensure(x.id===r.id,'This item was added on another device. Review the list.',409);
    const d=checkRecord(r,x.updatedAt,'groceries'),prev=parseFood(d.title,d.quantity);
    ensure(prev&&prev.unit===line.unit&&prev.qty<line.qty,'Check the existing quantity.',409);
    d.quantity=quantity;
    if(d.amount)d.amount=(Math.round(cents(d.amount)*line.qty/prev.qty)/100).toFixed(2);
    updateRecord(r,d,false)
   }else{
    ensure(!x.id,'This grocery item changed. Refresh and review.',409);
    const id=uuid(),stamp=now(),data={title:line.name,quantity,category:'Meal plan',due:x.due,repeat:'None',status:'Planned',remind:'0'};
    if(trusted(c)&&x.amount!==undefined&&x.amount!=='')data.amount=(cents(x.amount)/100).toFixed(2);
    ops.push(stmt(db,'INSERT INTO records VALUES (?,?,?,?,?)',id,'groceries',JSON.stringify(data),stamp,stamp),event(c,id,'groceries','created'))
   }
  }
  out.listCount=existingRows.length;label='updated grocery list'
 }else ensure(false,'Unknown kitchen action.',400);
 ensure(updates.length<=60,'Too many separate batches. Adjust a few batches first.',400);
 for(const item of updates)ops.push(kitchenSave(c,item));
 ops.push(change(c,label,'kitchen',target));
 let guard=kitchenGuard+" AND EXISTS (SELECT 1 FROM members WHERE uid=? AND role IN ('admin','adult','member'))",args=[Number(version),c.uid];
 if(v.receipt){guard+=" AND EXISTS (SELECT 1 FROM members WHERE uid=? AND role IN ('admin','adult'))";args.push(c.uid)}
 if(checked.length){
  guard+=" AND NOT EXISTS (SELECT 1 FROM json_each(?) j LEFT JOIN records r ON r.id=json_extract(j.value,'$[0]') WHERE r.id IS NULL OR r.updated_at<>json_extract(j.value,'$[1]'))";args.push(JSON.stringify(checked))
 }
 if(action==='list'){guard+=" AND (SELECT count(*) FROM records WHERE module='groceries')=?";args.push(out.listCount);delete out.listCount}
 await guarded(c,guard,args,ops);
 return json({...out,id:target})
}
