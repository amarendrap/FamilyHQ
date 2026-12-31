import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
function house(){
 const {call,sql}=instance();
 const state=async(user='owner')=>call('state',undefined,{user});
 const send=async(data,user='owner',version)=>call('kitchen',data,{version:version??(await state(user)).kitchen?.version??'0',user});
 return {call,sql,state,send}
}
const stock={action:'stock',name:'Rice',qty:'1.25',unit:'kg',low:0.3,expires:'2099-01-01',place:'Pantry'};
const recipe={action:'recipe',name:'Rice bowl',minutes:20,servings:4,lines:[{name:'Rice',qty:300,unit:'g'}],slot:'Dinner',diet:'Vegetarian',steps:'Cook the rice.'};
const meal={module:'meals',title:recipe.name,category:'Dinner',due:'2026-12-24',recipe};
const milk={name:'Milk',qty:1000,unit:'ml',amount:'3.99',due:'2026-12-24'};
const list={action:'list',lines:[milk]};
const ref=r=>({id:r.id,updatedAt:r.updatedAt});
const receipt={amount:'5.25',store:'Test',date:'2025-01-01'};
const checkout=r=>({action:'checkout',lines:[{...ref(r),stock:true,qty:'1.5',unit:'L',place:'Fridge',expires:'2099-01-01'}],receipt})
test('Stock normalizes quantities, rejects invalid units and protects against stale edits',async()=>{
 const {state,send}=house();
 const a=await send(stock);assert.equal(a.status,200)
 const s=await state();assert.equal(s.kitchen.items[0].qty,1250);assert.equal(s.kitchen.items[0].low,300)
 assert.equal((await send(stock,'owner','0')).status,409)
 for(const x of [{qty:'1.2',unit:'pieces'},{qty:-1},{name:''},{unit:'carton'},{expires:'2025-02-30'},{low:'-1'}])
  assert.equal((await send({...stock,...x})).status,400)
 assert.equal((await send({...stock,id:a.id,qty:0})).status,200)
 assert.equal((await send({action:'archive',id:a.id})).status,200)
 assert.equal((await state()).kitchen.items.length,0)
 assert.equal((await send({...stock,id:a.id})).status,409)
})
test('Recipe snapshots keep instructions after edits, reject duplicate lines and stale plan saves',async()=>{
 const {call,send,state}=house()
 const a=await send(recipe);assert.equal(a.status,200)
 assert.equal((await send(recipe)).status,409)
 assert.equal((await send({...recipe,id:a.id,lines:recipe.lines.concat(recipe.lines)})).status,400)
 assert.equal((await call('planner/save',{items:[meal],kitchenVersion:'0'})).status,409)
 assert.equal((await call('planner/save',{items:[meal],kitchenVersion:'1'})).status,200)
 await send({...recipe,id:a.id,steps:'New steps'})
 await send({action:'archive',id:a.id})
 const s=await state();assert.equal(s.records[0].recipe.steps,recipe.steps);assert.equal(s.kitchen.items.length,0)
})
test('Cooking uses the earliest eligible batches once, ignores past dates and prevents overdrawing',async()=>{
 const {call,send,state}=house()
 for(const [qty,expires] of [[0.3,'2099-01-01'],[0.5,'2000-01-01'],[0.1,'2098-01-01']])await send({...stock,qty,expires})
 await call('planner/save',{items:[meal]})
 const s=await state(),cook={action:'cook',...ref(s.records[0]),deduct:[300]}
 assert.equal((await send({...cook,deduct:[301]})).status,400)
 assert.equal((await send(cook)).batches,2)
 assert.equal((await send(cook)).status,409)
 const after=await state();assert.deepEqual(after.kitchen.items.map(x=>x.qty),[100,500,0])
 assert.equal(after.records[0].status,'Done')
 await call('planner/save',{items:[{...meal,due:'2026-12-25'}]})
 const next={...cook,...ref((await state()).records.find(x=>x.due==='2026-12-25'))}
 assert.equal((await send(next)).status,409)
 assert.equal((await send({...next,deduct:[0]})).status,200)
})
test('List raises existing quantity only, scales its estimate and never posts a payment',async()=>{
 const {send,state}=house()
 assert.equal((await send(list)).status,200);assert.equal((await send(list)).status,409)
 const item=(await state()).records[0],top={action:'list',lines:[{...milk,...ref(item),qty:2000}]}
 assert.equal((await send(top)).status,200);assert.equal((await send(top)).status,409)
 const s=await state();assert.equal(s.records.length,1);assert.equal(s.payments.length,0)
 assert.equal(s.records[0].quantity,'2000 ml');assert.equal(s.records[0].amount,'7.98')
})
test('Basket posts exactly one actual receipt for multiple items and restocks only checked lines',async()=>{
 const {send,state}=house()
 await send({...list,lines:[milk,{...milk,name:'Juice'}]})
 const [a,b]=(await state()).records,body=checkout(a)
 body.lines.push({...ref(b),stock:false})
 assert.equal((await send({...body,lines:[body.lines[0],{...body.lines[1],updatedAt:'stale'}]})).status,409)
 assert.equal((await state()).payments.length,0);assert.equal((await state()).kitchen.items.length,0)
 assert.equal((await send(body)).status,200);assert.equal((await send(body)).status,409)
 const s=await state();assert.equal(s.payments.length,1);assert.equal(s.payments[0].cents,525);assert.equal(s.payments[0].category,'Groceries')
 assert.equal(s.records.filter(x=>x.module==='expenses').length,1)
 assert.equal(s.records.filter(x=>x.status==='Done').length,2)
 assert.equal(s.kitchen.items.length,1);assert.equal(s.kitchen.items[0].qty,1500)
})
test('Viewers cannot edit. Members can shop but cannot post receipts',async()=>{
 const {call,send,state}=house()
 for(const role of ['member','viewer'])await call('members',{email:role+'@example.test',role,name:role})
 await send(list)
 assert.equal((await send(stock,'viewer')).status,403)
 const item=(await state('member')).records.find(r=>r.module==='groceries')
 const body=checkout(item)
 assert.equal((await send(body,'member')).status,403)
 assert.equal((await send({...body,receipt:null},'member')).status,200)
 assert.equal((await state()).payments.length,0)
})
test('Kitchen stock and recipes round trip in an encrypted backup',async()=>{
 const {call,sql,state,send}=house()
 await send(stock);await send(recipe)
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 await call('recovery/backup',{})
 const id=(await call('recovery')).backups.find(x=>x.kind==='manual').id
 sql.exec('DELETE FROM kitchen_items')
 const {summary}=await call('recovery/'+id+'/preview',{},{token});assert.equal(summary.kitchen_items,2)
 assert.equal((await call('recovery/'+id+'/restore',{confirm:id,counts:summary},{token})).status,200)
 assert.equal((await state()).kitchen.items.length,2)
})
const client=['kitchen-common.js','web/planner.js','web/cookbook.js'].map(f=>readFileSync(f,'utf8')).join('\n')
function calc(code,items=[]){
 const ctx={state:{kitchen:{items,version:'1'},records:[],settings:{currency:'CAD'}},today:()=> '2026-12-24',allowed:()=>true,done:r=>['Done','Paid','Cancelled'].includes(r.status)}
 return JSON.parse(JSON.stringify(runInNewContext(client+'\n'+code,ctx)))
}
test('Weekly shortfall consumes each batch only once in date order with exact unit matches',()=>{
 const x=calc(`
 const rice={name:'Rice',qty:300,unit:'g'},days=['26','24','25'].map(d=>({date:'2026-12-'+d,lines:[rice]}));
 mealNeeds(days,[{kind:'stock',id:'1',...rice,qty:450,expires:'2026-12-24'},{kind:'stock',id:'2',...rice,qty:400},{kind:'stock',id:'3',...rice,unit:'packs'}],today())`)
 assert.deepEqual(x,[{name:'Rice',unit:'g',qty:900,stock:700,missing:200}])
})
test('Pantry-aware menu scales servings, omits staples and covered stock and keeps recipe amounts',()=>{
 const items=[{kind:'stock',id:'a',name:'Spinach',qty:100,unit:'g',expires:'2026-12-24'},{kind:'stock',id:'b',name:'Rice',qty:800,unit:'g'}]
 const rows=calc(`menuItems(buildMenu({slot:'Dinner',days:1,servings:4,diet:'Vegetarian',pantry:'lentils',start:today()}),true)`,items)
 assert.equal(rows[0].recipe.servings,4)
 assert.equal(rows[0].recipe.lines.find(x=>x.name==='Spinach').qty,220)
 assert.equal(rows.find(x=>x.title==='Spinach').quantity,'120 g')
 assert.ok(!rows.some(x=>['Lentils','Rice'].includes(x.title)))
 assert.ok(calc("mealList('Dinner','Plant-based','tofu').every(x=>x.diet==='Plant-based'&&!x.ingredients.includes('Tofu'))"))
})
test('Archived kitchen items can return from backup without overwriting live stock or reusing the old revision',async()=>{
 const {call,state,send}=house()
 const a=await send(stock),b=await send(recipe)
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 await call('recovery/backup',{})
 const id=(await call('recovery')).backups.find(x=>x.kind==='manual').id
 await send({...stock,id:a.id,qty:2});await send({action:'archive',id:b.id})
 const prior=(await state()).kitchen.version
 const {summary}=await call('recovery/'+id+'/preview',{},{token});assert.equal(summary.kitchen_items,1)
 assert.equal((await call('recovery/'+id+'/restore',{confirm:id,counts:summary},{token})).status,200)
 const current=(await state()).kitchen
 assert.notEqual(current.version,prior);assert.equal(current.items.length,2)
 assert.equal(current.items.find(x=>x.id===a.id).qty,2000)
})
test('Seven vegetarian dinners for four produce a consolidated CAD estimate and no actual expenses',async()=>{
 const {call,state}=house()
 const rows=calc(`menuItems(buildMenu({slot:'Dinner',days:7,servings:4,diet:'Vegetarian',cap:'100',start:today()}),true)`)
 const groceries=rows.filter(x=>x.module==='groceries'),meals=rows.filter(x=>x.module==='meals')
 assert.equal(meals.length,7);assert.equal(new Set(meals.map(x=>x.title)).size,7)
 assert.equal(new Set(groceries.map(x=>x.title)).size,groceries.length)
 const total=groceries.reduce((sum,x)=>sum+Math.round(100*Number(x.amount)),0)
 assert.ok(total>0&&total<=10000)
 assert.equal((await call('planner/save',{items:rows,kitchenVersion:'0'})).status,200)
 const s=await state();assert.equal(s.records.length,rows.length);assert.equal(s.payments.length,0)
})
test('Family roles cannot view receipt details or estimates, and rejected receipts leave shopping unchanged',async()=>{
 const {call,send,state}=house()
 await send(list)
 const item=(await state()).records[0],body=checkout(item)
 for(const amount of ['-1','0','13.345']){
  assert.equal((await send({...body,receipt:{...receipt,amount}})).status,400)
 }
 assert.equal((await state()).records[0].status,'Planned')
 assert.equal((await send(body)).status,200)
 for(const role of ['member','viewer']){
  await call('members',{email:role+'@example.test',role,name:role})
  const s=await state(role);assert.equal(s.payments.length,0);assert.equal(s.finance,undefined)
  assert.equal(s.records.length,1);assert.equal(s.records[0].amount,undefined)
  assert.equal(s.kitchen.items.length,1)
 }
})
test('Empty batches are tucked away, while active low-stock alerts remain reachable',()=>{
 const items=[
  {id:'a',kind:'stock',name:'Spinach',qty:0,unit:'g',low:0},
  {id:'b',kind:'stock',name:'Lentils',qty:0,unit:'g',low:100},
  {id:'c',kind:'stock',name:'Apples',qty:5,unit:'pieces',low:2}
 ]
 const ctx={state:{kitchen:{items}},document:{addEventListener(){}},today:()=> '2026-12-24',writable:()=>false,lineIcon:()=>'',esc:String}
 const result=runInNewContext(client+'\n'+readFileSync('web/kitchen.js','utf8')+`
  kFilter='Active';const active=kPantryRows();kFilter='Used up';const used=kPantryRows();({active,used,alerts:kAlerts()})`,ctx)
 assert.match(result.active,/Apples/);assert.match(result.active,/Lentils/);assert.doesNotMatch(result.active,/Spinach/)
 assert.match(result.used,/Spinach/);assert.doesNotMatch(result.used,/Apples/)
 assert.equal(result.alerts.length,1);assert.equal(result.alerts[0].id,'low:b')
})
