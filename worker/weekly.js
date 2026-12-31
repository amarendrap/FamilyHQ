// A weekly menu and its optional additions to the shopping list commit together.
// Never debit stock, post expenses or replace previously planned meals here.
async function wpCommit(c,b){
 const at=day(c),version=c.req.headers.get('X-HQ-Version');
 ensure(canWrite(c.role,'meals')&&canWrite(c.role,'groceries'),'Kitchen editor access required.');
 ensure(b.confirmed===true&&Array.isArray(b.meals)&&Array.isArray(b.shopping)&&b.meals.length<=7&&b.shopping.length<=40&&b.meals.length+b.shopping.length>0,'Preview a week and select at most 40 grocery changes.',400);
 ensure(typeof b.start==='string'&&validDay(b.start)&&b.start>=at&&b.start<=wpDate(at,365)&&['Dinner','Lunch','Breakfast'].includes(b.slot),'Check the first date and meal type.',400);
 const stale='Meals, groceries or pantry stock changed. Refresh the plan and review it again.';
 const clause=" FROM records WHERE module IN ('groceries','meals')";
 const rowsIn=await rows(c.db,'SELECT *'+clause+' ORDER BY updated_at DESC');
 const records=wpRecords(rowsIn.map(r=>({...JSON.parse(r.data),module:r.module,id:r.id,updatedAt:r.updated_at})));
 ensure(b.records===wpVersion(records),stale,409);
 const ops=[],stamp=now(),dates=new Set(wpDates(b.start)),names=new Set();
 function add(m,data){
  const id=uuid();
  ops.push(stmt(c.db,'INSERT INTO records VALUES (?,?,?,?,?)',id,m,JSON.stringify(data),stamp,stamp),event(c,id,m,'created'))
 }
 for(const x of b.meals){
  ensure(x?.module==='meals'&&x.category===b.slot&&dates.delete(x.due)&&typeof x.recipe?.steps==='string'&&x.recipe.steps.trim()&&x.recipe.servings<=16,'Choose one recipe per available date.',400);
  ensure(!records.some(y=>y.module==='meals'&&foodKey(y.category)===foodKey(b.slot)&&wpOccurs(y,x.due)),stale,409);
  const [meal]=cleanPlanItems(c,[{module:'meals',title:x.title,category:b.slot,time:x.time,due:x.due,duration:x.duration,recipe:x.recipe,description:x.description,repeat:'None',remind:0}]);
  delete meal.module;add('meals',meal)
 }
 const existing=records.filter(r=>r.module==='groceries'&&wpIsOpen(r));
 for(const x of b.shopping){
  const line=foodLine(x?.name,x?.qty,x?.unit);
  ensure(line&&!names.has(foodKey(line.name)),'Review grocery names and quantities.',400);
  names.add(foodKey(line.name));
  const matches=existing.filter(r=>foodKey(r.title)===foodKey(line.name)),r=matches[0];
  ensure(matches.length<=1&&(x.id||'')===(r?.id||''),stale,409);
  const quantity=foodQty(line.qty,line.unit),priced=x.amount!=null&&x.amount!=='';
  if(priced)ensure(trusted(c),'Only adults can change price estimates.');
  const amount=priced?(cents(x.amount)/100).toFixed(2):'';
  if(!r){
   add('groceries',{title:line.name,quantity,category:'Meal plan',due:b.start,status:'Planned',repeat:'None',remind:'0',...(priced?{amount}:{})})
  }else{
   const previous=parseFood(r.title,r.quantity);
   ensure(previous&&line.unit===previous.unit&&line.qty>previous.qty&&r.updatedAt===x.updatedAt,stale,409);
   const data=JSON.parse(rowsIn.find(y=>y.id===r.id).data);
   data.quantity=quantity;
   if(priced)data.amount=amount;
   else if(data.amount)data.amount=(Math.round(cents(data.amount)*line.qty/previous.qty)/100).toFixed(2);
   if(!data.due||data.due>b.start)data.due=b.start;
   const update=new Date(Math.max(Date.now(),Date.parse(r.updatedAt)+1)).toISOString();
   ops.push(stmt(c.db,'UPDATE records SET data=?,updated_at=? WHERE id=?',JSON.stringify(data),update,r.id))
  }
 }
 ops.push(change(c,'saved weekly meal plan','kitchen',uuid()));
 const guard=kitchenGuard+' AND EXISTS (SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?) AND (SELECT count(*)'+clause+')=? AND (SELECT coalesce(max(updated_at),\'\')'+clause+')=?';
 await guarded(c,guard,[Number(version),c.uid,c.role,c.member.created_at,rowsIn.length,rowsIn[0]?.updated_at||''],ops);
 return json({ok:true,meals:b.meals.length,groceries:b.shopping.length})
}

// The optional preferences are part of the owner's encrypted personal draft.
// Only recipe snapshots are ever copied to shared meal records.
function wpDraftOptions(c,x){
 const {start,diet,mode}=x;
 ensure(typeof start==='string'&&validDay(start)&&wpDiets.includes(diet)&&wpModes.includes(mode),'Check the draft meal preferences.',400);
 const opts={start,diet,mode,avoid:shortText(x.avoid,400),minutes:kitchenInt(x.minutes,720)};
 if(!trusted(c)){if(mode==='Lowest cost')opts.mode='Balanced';return opts}
 if(x.cap!==''&&x.cap!=null){
  ensure(/^\d{1,7}(\.\d{1,2})?$/.test(String(x.cap))&&/^[A-Z]{3}$/.test(x.currency),'Check the ingredient limit.',400);
  opts.cap=String(x.cap);opts.currency=x.currency
 }
 return opts
}
