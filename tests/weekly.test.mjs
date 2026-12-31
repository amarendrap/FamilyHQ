import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const temp=instance()
const html=await (await temp.app.fetch(new Request('https://example.test/'),temp.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(state,expr,extra={}){
 const ctx={stateData:state,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra}
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=stateData;page="kitchen";kTab="Week planner";\n'+expr,ctx)))
}
const now=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})
const date=n=>new Date(Date.parse(now)+n*86400000).toISOString().slice(0,10)
const ok=r=>{assert.equal(r.status,200,r.error);return r}
const start='const m=wpPlan=wpFill(wpSnapshot(wpDefaults()));'
const cook=(name,qty,unit='g')=>({name,qty,unit})
const rice=cook('Rice',300)
const meal={module:'meals',category:'Dinner',title:'Rice bowl',duration:25,due:now,recipe:{servings:4,steps:'Prepare the rice.',lines:[rice]}}
const sample="const m=wpPlan=wpFromDraft({title:'Week',items:[meal]});"
async function kitchen(){
 const f=instance(),{call}=f
 const get=async(user='owner')=>ok(await call('state',undefined,{user}))
 await get()
 const role=async role=>{
  ok(await call('members',{name:role,role,email:role+'@example.test'}))
  return get(role)
 }
 const save=(body,s,user='owner')=>call('kitchen',body,{version:s.kitchen?.version||'0',user})
 const stock=async(line,expires='')=>ok(await save({action:'stock',...line,expires},await get()))
 return {...f,get,role,save,stock}
}
test('The starting menu is seven distinct vegetarian dinners, four servings, one estimate for every ingredient',async()=>{
 const {get}=await kitchen()
 const [body,t,view]=ui(await get(),start+'[wpPayload(m,true),wpTotals(m),kitchenView()]')
 assert.equal(body.meals.length,7)
 assert.equal(new Set(body.meals.map(x=>x.title)).size,7)
 assert.ok(body.meals.every((x,i)=>x.recipe.servings===4&&x.category==='Dinner'&&x.due===date(i)))
 assert.equal(t.unknown,0);assert.equal(t.cap,10000);assert.ok(t.amount>0&&t.amount<t.cap)
 assert.equal(new Set(body.shopping.map(x=>x.name)).size,body.shopping.length)
 assert.match(view,/Weekly meal planner/);assert.match(view,/Plan with ChatGPT/)
})
test('Weekly boundaries include leap days, repeat projections and a new year',async()=>{
 const s=await (await kitchen()).get()
 assert.deepEqual(ui(s,"wpDates('2024-02-26').slice(2,5)"),['2024-02-28','2024-02-29','2024-03-01'])
 assert.equal(ui(s,"wpDates('2026-12-28')[6]"),'2027-01-03')
 assert.equal(ui(s,"wpOccurs({due:'2024-01-31',repeat:'Monthly'},'2024-02-29')"),true)
 assert.equal(ui(s,"wpOccurs({due:'2026-12-21',repeat:'Weekdays'},'2026-12-27')"),false)
})
test('Ingredient exclusions, cooking time and dietary filters also apply to swaps',async()=>{
 const s=await (await kitchen()).get()
 const options=ui(s,"const m=wpFill(wpSnapshot({diet:'Plant-based',avoid:'beans, broccoli',minutes:25}));wpAlternatives(m,1)")
 assert.ok(options.length>0)
 for(const {r} of options){
  assert.equal(r.diet,'Plant-based');assert.ok(r.mins<=25);assert.doesNotMatch(r.ingredients.join(' '),/beans|broccoli/i)
 }
 assert.match(ui(s,"wpPlan=wpFill(wpSnapshot({minutes:1}));wpView()"),/No matching suggestions/)
 for(const v of [{servings:0},{servings:17},{cap:'-100'},{start:date(-1)},{start:date(370)}])assert.throws(()=>ui(s,'wpSnapshot(v)',{v}))
})
test('Replanning protects kept, skipped and already scheduled dates',async()=>{
 const {call,get}=await kitchen()
 ok(await call('records',{module:'meals',title:'Family dinner',due:date(1),category:'dINner',repeat:'Daily'}))
 const s=await get()
 assert.equal(ui(s,start+'wpMeals(m).length'),1)
 s.records[0].repeat='None'
 const [old,items]=ui(s,start+'const old=m.days[0].pick.name;m.days[0].locked=true;m.days[2].off=true;wpFill(m);[old,wpMeals(m)]')
 assert.equal(items.length,5);assert.equal(items[0].title,old)
 assert.ok(items.every(x=>x.due!==date(1)&&x.due!==date(2)))
})
test('Partially used, expired and reserved batches reduce the list only once',async()=>{
 const {get,stock,call}=await kitchen()
 await stock(rice,date(-1));await stock(cook('Rice',350),date(2))
 ok(await call('planner/save',{items:[{...meal,due:now,category:'Lunch'}]}))
 const s=await get()
 const t=ui(s,sample+'wpTotals(m)',{meal:{...meal,due:date(1)}})
 assert.equal(t.lines[0].missing,250);assert.equal(t.lines[0].stock,50)
 assert.equal(s.kitchen.items[1].qty,350)
 const later=ui(s,sample+'wpTotals(m)',{meal:{...meal,due:date(3)}})
 assert.equal(later.lines[0].missing,300)
})
test('Changing a pack size rounds up units and price and displays a real overage',async()=>{
 const s=await (await kitchen()).get()
 const [line,t]=ui(s,sample+"m.v.cap='5';m.quotes.set(pantryKey(meal.recipe.lines[0]),{size:200,cents:350});[wpPayload(m,true).shopping[0],wpTotals(m)]",{meal})
 assert.equal(line.qty,400);assert.equal(line.amount,'7.00');assert.equal(t.over,200)
})
test('Missing prices never imply that the plan meets its limit',async()=>{
 const s=await (await kitchen()).get()
 s.settings.currency='USD'
 const [t,view,body]=ui(s,start+"m.v.cap='50';[wpTotals(m),wpView(),wpPayload(m,true)]")
 assert.ok(t.unknown>0);assert.match(view,/Estimate incomplete/)
 assert.doesNotMatch(view,/Save \$|remaining under/)
 assert.ok(body.shopping.every(x=>x.amount===undefined))
})
test('Suggested savings exactly match repricing the same basket and protect locked recipes',async()=>{
 const s=await (await kitchen()).get()
 const out=ui(s,start+`m.days[0].locked=true;const t=wpTotals(m),swap=wpSaving(m,t);m.days[swap.i].pick=swap.r;[t.amount,swap,wpTotals(m).amount]`)
 assert.ok(out[0]>out[2]);assert.equal(out[1].amount,out[2]);assert.notEqual(out[1].i,0)
})
test('Shopping changes merge normalized names, preserve metadata and exclude other groceries from menu costs',async()=>{
 const {call,get,save}=await kitchen()
 ok(await call('records',{module:'groceries',title:' rice ',quantity:'0.1 kg',amount:'0.50',vendor:'Market',due:date(4)}))
 ok(await call('records',{module:'groceries',title:'Milk',quantity:'1 L',amount:'4.00'}))
 const s=await get()
 const [t,body]=ui(s,sample+'[wpTotals(m),wpPayload(m,true)]',{meal})
 assert.equal(t.basket,550);assert.equal(t.amount,150);assert.equal(t.lines[0].op,'Increase')
 ok(await save(body,s))
 const fresh=await get(),r=fresh.records.find(x=>x.title==='rice')
 assert.equal(fresh.records.length,3);assert.equal(r.quantity,'300 g');assert.equal(r.amount,'1.50')
 assert.equal(r.due,now);assert.equal(r.vendor,'Market')
 assert.equal(fresh.payments.length,0)
})
test('A sufficient item stays unchanged and incompatible or duplicate units are flagged',async()=>{
 const {get,call}=await kitchen()
 ok(await call('records',{module:'groceries',title:'Rice',quantity:'500 g'}))
 const s=await get()
 for(const [quantity,op] of [['500 g','On list'],['1 pack','Check'],['as needed','Check']]){
  s.records[0].quantity=quantity
  const t=ui(s,sample+'wpTotals(m)',{meal})
  assert.equal(t.lines[0].op,op);assert.equal(t.changes.length,0)
 }
 s.records.push({...s.records[0],id:'other',quantity:'400 g'})
 assert.equal(ui(s,sample+'wpTotals(m).manual',{meal}),1)
})
test('Selected meals and optional groceries persist together without spending or depleting pantry',async()=>{
 const {get,stock,save}=await kitchen()
 await stock(cook('Rice',50))
 const s=await get()
 const body=ui(s,start+'wpPayload(m,true)')
 const result=ok(await save(body,s))
 const after=await get()
 assert.equal(result.meals,7);assert.equal(result.groceries,body.shopping.length)
 assert.equal(after.activity.length,7+result.groceries)
 assert.equal(after.kitchen.items[0].qty,50)
 assert.equal(after.payments.length,0)
 assert.equal(ui(after,start+'wpMeals(m).length'),0)
 assert.equal(ui(after,start+'wpTotals(m).changes.length'),0)
 assert.equal((await save(body,s)).status,409)
})
test('Saving just recipes leaves the shopping list empty',async()=>{
 const {get,save}=await kitchen()
 const s=await get(),body=ui(s,start+'wpPayload(m,false)')
 ok(await save(body,s))
 assert.ok((await get()).records.every(r=>r.module==='meals'))
})
test('No partial save after validation errors or missing confirmation',async()=>{
 const {get,save}=await kitchen()
 const s=await get(),b=ui(s,start+'wpPayload(m,true)')
 for(const patch of [{confirmed:false},{meals:[b.meals[0],b.meals[0]]},{shopping:[...b.shopping,b.shopping[0]]},{shopping:[{unit:'packs',qty:-1,name:'Rice'}]},{meals:[{...b.meals[0],due:date(8)}]},{meals:[{...b.meals[0],recipe:{}}]}]){
  assert.equal((await save({...b,...patch},s)).status,400)
  assert.equal((await get()).records.length,0)
 }
})
test('Stale pantry data, intervening grocery edits and simultaneous commits cannot silently overwrite',async()=>{
 const {call,get,stock,save}=await kitchen()
 let s=await get(),b=ui(s,start+'wpPayload(m,true)')
 await stock(rice)
 assert.equal((await save(b,s)).status,409)
 s=await get();b=ui(s,start+'wpPayload(m,true)')
 ok(await call('records',{module:'groceries',title:'Soap',quantity:'1 pack'}))
 assert.equal((await save(b,s)).status,409)
 s=await get();b=ui(s,start+'wpPayload(m,true)')
 const results=await Promise.all([save(b,s),save(b,s)])
 assert.deepEqual(results.map(x=>x.status).sort(),[200,409])
 assert.equal((await get()).records.filter(x=>x.module==='meals').length,7)
})
test('Only adult roles can provide amounts, viewers and teens cannot commit',async()=>{
 const {role,save,get}=await kitchen()
 const member=await role('member'),viewer=await role('viewer'),teen=await role('teen')
 const [view,body,ask]=ui(member,start+'[wpView(),wpPayload(m,true),wpAsk(m)]')
 assert.doesNotMatch(view,/Edit prices|Ingredient estimate|Set limit|CAD|\\$/)
 assert.doesNotMatch(ask,/CAD|100\.00/)
 assert.equal(ui(viewer,'wpLaunch()'),'')
 for(const user of ['viewer','teen'])assert.equal((await save(body,member,user)).status,403)
 const patch=structuredClone(body);patch.shopping[0].amount='9.00'
 assert.equal((await save(patch,member,'member')).status,403)
 ok(await save(body,member,'member'))
 assert.equal((await get()).records.filter(x=>x.module==='groceries'&&x.amount!=null).length,0)
})

async function rpc(f,method,params){
 const headers={'content-type':'application/json','oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'}
 const body=JSON.stringify({jsonrpc:'2.0',id:1,method,params})
 const r=await f.app.fetch(new Request('https://example.test/mcp',{method:'POST',headers,body}),f.env)
 return (await r.json()).result
}
test('A reviewed ChatGPT recipe week returns to a private draft without automatic publication or access to stock',async()=>{
 const f=await kitchen(),{get,stock,call,role}=f
 await stock(cook('Private flour',700),date(3))
 const s=await get()
 const [brief,withPantry]=ui(s,start+'[wpAsk(m),wpAsk(m,true)]')
 assert.doesNotMatch(brief,/Private flour|owner|account/i)
 assert.match(withPantry,/Private flour · 700 g/)
 assert.match(brief,/recipe with servings, steps and lines/)
 const spec=(await rpc(f,'tools/list',{})).tools.find(x=>x.name==='send_planner_draft')
 assert.deepEqual(spec.inputSchema.properties.items.items.properties.recipe.required,['servings','steps','lines'])
 const request=ok(await call('planner/request',{kind:'plan',approved:true,text:brief}))
 const read=await rpc(f,'tools/call',{name:'read_assistant_request',arguments:{request_id:request.id}})
 assert.equal(JSON.parse(read.content[0].text).approved_text,brief)
 const items=[meal,{...meal,due:date(2),title:'Second <meal>'},{module:'groceries',title:'Other'}]
 const response=await rpc(f,'tools/call',{name:'send_planner_draft',arguments:{request_id:request.id,title:'Dinner',items}})
 assert.ok(!response.isError)
 const {drafts,request:closed}=ok(await call('planner/drafts'))
 assert.equal(drafts.length,1);assert.equal(closed,null)
 assert.equal((await get()).records.length,0)
 assert.equal(drafts[0].items[0].recipe.steps,meal.recipe.steps)
 const [view,out]=ui(s,'const m=wpPlan=wpFromDraft(d);[wpView(),wpPayload(m,true)]',{d:drafts[0]})
 assert.equal(out.meals.length,2);assert.equal(out.shopping.length,1)
 assert.equal(out.shopping[0].qty,600)
 assert.match(view,/Second &lt;meal&gt;/)
 await role('adult')
 assert.equal((await call('planner/drafts',undefined,{user:'adult'})).drafts.length,0)
})
test('Invalid quantities and repeated ingredients are rejected when receiving recipe drafts',async()=>{
 const {call}=await kitchen()
 for(const lines of [[rice,rice],[cook('Pack',1.5,'pieces')],[cook('Rice',-1)],[cook('Salt',2,'spoons')]]){
  const body={title:'Bad',items:[{...meal,recipe:{...meal.recipe,lines}}]}
  assert.equal((await call('planner/drafts',body)).status,400)
 }
 assert.equal((await call('planner/drafts')).drafts.length,0)
})
test('Private saved recipes can be reopened from a different session and cart amounts recomputed',async()=>{
 const {get,call,stock,sql}=await kitchen()
 const items=ui(await get(),start+'wpMeals(m)')
 ok(await call('planner/drafts',{title:'Private menu',items}))
 assert.ok(!sql.prepare('SELECT body FROM planner_drafts').get().body.includes(items[0].title))
 await stock(cook('Rice',3000))
 const [draft]=(await call('planner/drafts')).drafts
 const body=ui(await get(),"const m=wpFromDraft(draft);wpPayload(m,true)",{draft})
 assert.equal(body.meals.length,7)
 assert.equal(body.shopping.some(x=>x.name==='Rice'),false)
 assert.equal((await get()).records.length,0)
})
test('A recurring meal cannot be replaced even if a stale or modified client submits a new recipe',async()=>{
 const {get,call,save}=await kitchen()
 ok(await call('records',{module:'meals',title:'Regular dinner',category:'Dinner',due:date(-1),repeat:'Daily'}))
 const s=await get(),body=ui(s,start+'wpPayload(m,false)')
 assert.equal(body.meals.length,0)
 assert.equal((await save({...body,meals:[meal]},s)).status,409)
})
test('Future menu refresh respects newly scheduled meals and new stock',async()=>{
 const {get,call,stock}=await kitchen(),s=await get()
 ok(await call('records',{module:'meals',title:'Special dinner',category:'Dinner',due:date(2)}))
 await stock(cook('Rice',2000))
 const [stale,total,n]=ui(s,start+"state=fresh;const r=wpRebase(m);[wpStale(m),wpTotals(r).changes,wpMeals(r).length]",{fresh:await get()})
 assert.equal(stale,true)
 assert.equal(total.some(x=>x.name==='Rice'),false)
 assert.equal(n,6)
})


test('Cheaper recommendations do not introduce a third serving of the same meal',async()=>{
 const s=await (await kitchen()).get()
 const [freq,swap]=ui(s,"const m=wpFill(wpSnapshot({mode:'Lowest cost',cap:'32',avoid:'Eggs'})),titles=wpMeals(m).map(r=>r.title);[Math.max(...titles.map(x=>titles.filter(y=>y===x).length)),wpSaving(m,wpTotals(m))]")
 assert.ok(freq<=2)
 assert.ok(!swap||swap.repeat<2)
})
test('A batch consumed by an earlier planned recipe is not recommended again',async()=>{
 const {get,stock}=await kitchen()
 await stock(cook('Rice',300),date(2))
 const used=ui(await get(),"const m=wpFromDraft({title:'Menu',items:[meal,{...meal,due:wpDate(meal.due,1)}]});m.days.slice(0,2).map(d=>wpBefore(m,m.days,d.date).length)",{meal})
 assert.deepEqual(used,[1,0])
})
test('Private drafts retain filters and limits with the original currency, never sharing them with the Kitchen',async()=>{
 const {get,call,save}=await kitchen(),s=await get()
 const data=ui(s,"const m=wpFill(wpSnapshot({avoid:'Eggs',diet:'Plant-based',minutes:35,cap:'45'}));m.days[0].off=true;({title:'Dinner options',items:wpMeals(m),weekOptions:{...m.v,currency:m.currency}})")
 ok(await call('planner/drafts',data))
 const [draft]=(await call('planner/drafts')).drafts
 const [options,payload]=ui(s,"const m=wpFromDraft(draft);[m.v,wpPayload(m,true)]",{draft})
 assert.equal(options.avoid,'Eggs');assert.equal(options.diet,'Plant-based')
 assert.equal(options.cap,'45');assert.equal(options.minutes,35);assert.equal(options.start,now)
 const usd=structuredClone(s);usd.settings.currency='USD'
 assert.equal(ui(usd,"wpFromDraft(draft).v.cap",{draft}),'')
 ok(await save(payload,s))
 const records=(await get()).records
 assert.equal(records.filter(x=>x.module==='meals').length,6)
 assert.ok(records.every(x=>!x.weekOptions&&!x.cap&&!x.avoid))
 assert.equal((await call('planner/drafts',{...data,weekOptions:{...data.weekOptions,cap:'-5'}})).status,400)
})

