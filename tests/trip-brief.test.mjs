import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance()
const html=await (await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})
const d=n=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
function ui(expr,data={},extra={}){
 const ctx={data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra}
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="journey";\n'+expr,ctx)))
}
const ok=r=>assert.equal(r.status,200,r.error)
async function fixture(){
 const z=instance(),{call}=z
 ok(await call())
 const start=d(8),end=d(10)
 const res=await call('planner/save',{items:[{module:'trips',title:'Autumn walk',start,end,due:start,tripItems:[{kind:'stop',title:'Trail',date:start}]}]})
 ok(res)
 const trip=res.created[0]
 const get=(user='owner')=>call('state',undefined,{user})
 const invite=async user=>{ok(await call('members',{name:user,role:user,email:user+'@example.test'}));ok(await get(user))}
 const save=async (b,user='owner',opt={})=>call('travel',{trip,base:'CAD',action:'save',...b},{user,version:(await get(user)).travel?.version,...opt})
 return {...z,save,get,invite,trip}
}

const bundle={action:'bundle',kind:'check',people:['Sam',' Casey ',' sam '],types:['Passport','Visa or entry permit'],due:d(2),extraDays:'30'}
const paid={kind:'expense',title:'Deposit',amount:'125.15',currency:'CAD',paidBy:'Sam',split:['Sam','Alex'],date}
const display='openTrip=jtTrips()[0].id;travelTab="Trip brief";tourView()'
const tripOf=s=>s.records.find(x=>x.module==='trips')
test('4.9 one batch creates only missing name and type pairs and never implies readiness',async()=>{
 const {save,get}=await fixture()
 ok(await save({kind:'check',type:'Passport',person:'SAM',due:date,ready:true}))
 const r=await save({...bundle,ready:true,expiry:d(20)});ok(r);assert.equal(r.count,3)
 const {travel}=await get()
 assert.equal(travel.version,'4')
 assert.equal(travel.items.filter(x=>x.ready).length,1)
 assert.equal(travel.items.find(x=>x.person==='Casey'&&x.type==='Passport').extraDays,30)
 assert.ok(travel.items.filter(x=>x.type!=='Passport').every(x=>x.extraDays===0&&!x.expiry))
 assert.equal((await save(bundle)).status,400)
 assert.equal((await get()).travel.version,'4')
})
test('4.9 validation rejects the entire selection, duplicate writes, bad roles and stale versions',async()=>{
 const {save,get,invite}=await fixture()
 for(const delta of [{extraDays:-1},{extraDays:366},{extraDays:1.5},{due:'2026-02-30'},{types:['Passport','Bad']},{people:['Sam','  ']},{people:Array(16).fill('Casey')},{types:[]},{people:Array.from({length:13},(_,i)=>'T'+i),types:['Passport','Travel insurance','Health card']}])
  assert.equal((await save({...bundle,...delta})).status,400)
 assert.equal((await save({...bundle,stamp:'stale'})).status,409)
 assert.equal((await save(bundle,'owner',{version:'100'})).status,409)
 for(const user of ['viewer','member','teen']){await invite(user);assert.equal((await save(bundle,user)).status,403)}
 assert.equal((await get()).travel.items.length,0)
})
test('4.9 private traveller rows stay encrypted, filter across roles and render only for adults',async()=>{
 const {save,get,invite,sql}=await fixture()
 for(const role of ['member','viewer','adult'])await invite(role)
 ok(await save({...bundle,stamp:tripOf(await get()).updatedAt},'adult'))
 ok(await save(paid))
 for(const role of ['owner','adult']){
  const html=ui(display,await get(role))
  for(const label of ['Trip brief','Casey','Trip forecast','125.15','Packing by person','Leaving home'])assert.ok(html.includes(label),label)
 }
 for(const role of ['member','viewer']){
  const s=await get(role),html=ui(display,s)
  assert.doesNotMatch(JSON.stringify(s)+html,/Casey|Trip forecast|Set up checks|Add expense|Deposit|125\.15/)
  if(role==='viewer')assert.doesNotMatch(html,/Plan drive|Add stop|Add item|Tailor list|Find a time/)
 }
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM travel_items').all()),/Casey|Deposit|Passport/)
})
test('4.9 validity uses the chosen number of calendar days after return, including across years',()=>{
 const result=(x={},r={end:'2026-12-30'})=>ui("jtReview(x,r,'2026-12-10')",{},{x:{extraDays:3,ready:true,due:'2026-12-08',expiry:'2027-01-02',...x},r})
 assert.deepEqual(result(),{label:'Checked',due:false})
 assert.deepEqual(result({expiry:'2027-01-01'}),{label:'Below your buffer',due:true})
 assert.equal(result({expiry:''}).label,'Add expiry date')
 assert.equal(result({},{start:'2026-12-28'}).label,'Add return date')
 assert.equal(result({expiry:'2026-12-29'}).label,'Ends before return')
 assert.equal(result({expiry:'',extraDays:0}).label,'Checked')
})
test('4.9 expense links resolve against the same trip and accept only a current estimate',async()=>{
 const {save,get,trip,call}=await fixture()
 const r=tripOf(await get()),stop=r.tripItems[0].id
 ok(await call('planner/trips/'+trip,{items:r.tripItems,costs:{[stop]:'160'}},{version:r.updatedAt,method:'PUT'}))
 const latest=tripOf(await get())
 const against='stop-'+stop
 ok(await save({...paid,against,stamp:latest.updatedAt}))
 assert.equal((await get()).travel.items[0].against,against)
 assert.equal((await save({...paid,against,stamp:r.updatedAt})).status,409)
 assert.equal((await save({...paid,against:'stop-invalid'})).status,400)
 const other=await call('planner/save',{items:[{module:'trips',title:'Other',start:date,end:d(4)}]})
 ok(other)
 assert.equal((await save({...paid,against,trip:other.created[0]})).status,400)
})
test('4.9 changing an expense releases a previously closed balance and updates the forecast',async()=>{
 const {save,get,trip,call}=await fixture()
 ok(await call('records/'+trip+'/family',{estimates:[{title:'Hotel',amount:'203.59'}]},{version:tripOf(await get()).updatedAt}))
 const against='item-'+tripOf(await get()).estimates[0].id
 const expense=await save({...paid,against,finalBill:true});ok(expense)
 const read=async()=>ui('tbBudget(jtTrips()[0],state.travel.items,today())',await get())
 assert.equal((await read()).forecast,12515)
 ok(await save({...paid,id:expense.id,against,finalBill:false}))
 assert.equal((await read()).remaining,7844)
 ok(await save({action:'remove',id:expense.id,kind:'expense'}))
 assert.equal((await read()).remaining,20359)
})
const plan={id:'A',module:'trips',start:d(2),end:d(4),budget:'400',tripItems:[{id:'s',kind:'stop',title:'Museum',date:d(3)}],costs:{s:'30.00'},estimates:[{id:'e',title:'Hotel',amount:'200.00'}]}
const entry=(amount,against='',finalBill=false)=>({kind:'expense',trip:'A',total:amount,against,finalBill})
const calculate=(items,at=date,r=plan)=>ui('tbBudget(r,items,at)',{},{items,at,r})
test('4.9 deposits and multiple linked payments are counted once, while repayments and other trips are excluded',()=>{
 const b=calculate([entry(1510,'stop-s'),entry(5010,'item-e'),entry(4932,'item-e'),entry(815),{...entry(101),trip:'B'},{...entry(1000),kind:'settlement'}])
 assert.equal(b.paid,12267);assert.equal(b.remaining,11548);assert.equal(b.forecast,23815)
 assert.equal(b.free,16185);assert.equal(b.daily,5395);assert.equal(b.unlinked.length,1)
})
test('4.9 overpayment, final bill under estimate, and removed estimates reconcile in cents',()=>{
 const b=calculate([entry(4618,'stop-s'),entry(11561,'item-e',true),entry(301,'item-gone')])
 assert.equal(b.missing,1);assert.equal(b.remaining,0);assert.equal(b.forecast,16480)
})
test('4.9 daily allowance adjusts mid-trip and for unset, passed or exceeded budgets',()=>{
 assert.equal(calculate([],d(3)).daily,8500);assert.equal(calculate([],d(5)).daily,null)
 assert.equal(calculate([],date,{...plan,budget:''}).daily,null)
 const b=calculate([entry(30000)]);assert.equal(b.free,-13000);assert.equal(b.daily,0)
})
const stop=(id,time,delta={})=>({id,title:'Visit',kind:'stop',time,date:d(3),duration:60,...delta})
const sched=(tripItems,records=[])=>ui("const t=tbSchedule(r,'',records);[...t.conflict.keys()]",{settings:{}},{r:{...plan,tripItems},records})
const slot=(s,all,gap=15,after=480,until=1320)=>ui('tbSlot(s,all,gap,after,until)',{},{s,all,gap,after,until})
test('4.9 calendar overlaps require the same person or a shared stop, excluding finished activities',()=>{
 const s=stop('a','08:30',{person:'Alex'})
 const event={id:'fam',module:'schedule',due:d(3),time:'09:00',assignee:'ALEX',title:'Call'}
 assert.deepEqual(sched([s],[event]),['a'])
 assert.deepEqual(sched([s],[{...event,assignee:'Sam'},{...event,status:'Done'}]),[])
 assert.deepEqual(sched([s,stop('b','09:30'),stop('c','08:30',{done:true})]),[])
 assert.deepEqual(sched([s,stop('b','09:00')]),['a','b'])
})
test('4.9 the next slot respects buffers, blocked intervals, current start and personal assignments',()=>{
 const s=stop('a','10:00',{person:'A'}),all=[s,stop('b','10:20'),stop('c','11:55'),stop('d','13:15',{person:'B'})]
 assert.equal(slot(s,all),'13:10')
 assert.equal(slot(s,all,15,480,840),'')
 assert.equal(slot(s,[s]),'10:00')
 assert.equal(slot(stop('f',''),[]),'08:00')
})
test('4.9 midnight, meal windows and impossible fits are handled without changing fixed times',()=>{
 const previous=stop('x','23:30',{date:d(2)}),next=stop('y','00:15')
 assert.deepEqual(sched([previous,next]),['x','y'])
 assert.equal(slot(next,[previous,next],10,0),'00:40')
 const lunch=stop('l','',{title:'Lunch'})
 assert.equal(slot(lunch,[]),'11:30')
 assert.equal(slot(lunch,[stop('z','11:00',{duration:225})]),'')
})
test('4.9 daily schedule selects the first or last travel day outside trip dates',()=>{
 const focus=r=>ui('const s=tbSchedule(r,"",[]);[s.focus,s.days,s.index]',{settings:{}},{r})
 assert.deepEqual(focus(plan),[d(2),3,0]);assert.deepEqual(focus({start:d(-2),end:d(-1)}),[d(-1),2,1])
})
test('4.9 packing progress merges case variations and counts shared items once',()=>{
 const result=ui("tbPacking(r).map(g=>[g.name,g.done,g.rows.length])",{},{r:{tripItems:[stop('t',''),...['','Sam','SAM','Ali'].map((person,i)=>({kind:'pack',person,done:i%2===0}))]}})
 assert.deepEqual(result,[['',1,1],['Ali',0,1],['Sam',1,2]])
})
const road={mode:'EV',km:490,speed:100,breakEvery:120,pause:15,battery:80,usage:20,charge:90,reserve:20,target:80,power:80,margin:25,price:'.4',date,time:'08:00'}
const route=(delta={})=>ui('tbRoad(v)',{},{v:{...road,...delta}})
test('4.9 EV price uses energy added en route and excludes starting energy',()=>{
 const {base,alternate}=route()
 assert.equal(base.added,48);assert.equal(base.cost,1920);assert.equal(base.charges,1)
 assert.equal(alternate.usage,25);assert.equal(alternate.charges,2);assert.equal(alternate.cost,3840)
 for(const x of [base,alternate])assert.ok(Math.abs(72+x.added-x.consumed-x.arrivalPct*.8)<.001)
})
test('4.9 combined charging and rest breaks remain included in estimated cost',()=>{
 const {base}=route({charge:72,km:300})
 assert.equal(base.charges,1);assert.equal(base.cost,1856);assert.match(base.stops[0].title,/Charge and rest/)
})
test('4.9 EV unknown price is different from free charging, and impossible alternate leaves the base available',()=>{
 assert.equal(route({price:''}).base.cost,null);assert.equal(route({price:0}).base.cost,0)
 assert.throws(()=>route({price:-1}),/price/)
 const {base,alternate,error}=route({time:'17:30',margin:100})
 assert.ok(base);assert.equal(alternate,null);assert.match(error,/shorter days/)
 assert.equal(route({mode:'Other'}).alternate,null)
})
const sharePlan={...plan,tripItems:[stop('quick','09:00',{title:'View, lake; picnic',person:'PersonPrivate',notes:'PrivateNotes',place:'PrivatePlace'}),stop('other','',{date:d(4)}),stop('skip','13:00',{done:true,title:'Finished'}),{kind:'pack',title:'Bag'}]}
test('4.9 day export omits private fields and completed stops and excludes places by default',()=>{
 const result=ui('const a=tbShared(r,day);[tbMessage(a),tbCalendar(a)]',{settings:{}},{r:sharePlan,day:d(3)})
 assert.match(result[0],/View, lake; picnic/);assert.match(result[1],/CLASS:PRIVATE/)
 assert.doesNotMatch(result.join(''),/Private|LOCATION|Finished|Visit|Bag|VALARM|Hotel|ATTENDEE/)
 assert.match(result[1],/DURATION:PT60M/);assert.match(result[1],/T090000/)
})
test('4.9 whole trip calendar supports opt-in places and all-day stops, using local times',()=>{
 const result=ui("tbCalendar(tbShared(r,'',true))",{},{r:sharePlan})
 assert.match(result,/LOCATION:PrivatePlace/);assert.match(result,/DTSTART;VALUE=DATE:/)
 assert.equal(result.match(/BEGIN:VEVENT/g).length,2)
 assert.ok(result.includes('View\\, lake\\; picnic'));assert.ok(result.endsWith('\r\n'))
})
test('4.9 calendar fields cannot insert additional events or alarms',()=>{
 const r={tripItems:[stop('s','10:00',{title:'A\r\nBEGIN:VALARM',place:'X\nBEGIN:VEVENT'})]}
 const result=ui('tbCalendar(tbShared(r,"",true))',{},{r})
 assert.equal(result.match(/\r\nBEGIN:VEVENT/g).length,1);assert.doesNotMatch(result,/\r\nBEGIN:VALARM/)
})


test('4.9 elapsed time reconciles to clock time and no extra stop is priced near the destination',()=>{
 const x=route({speed:85,usage:22,margin:20})
 for(const run of [x.base,x.alternate]){
  const [hh,mm]=run.arrival.split(':').map(Number)
  assert.equal(hh*60+mm,480+run.minutes)
 }
 const close=route({charge:72,km:207}).base
 assert.equal(close.added,0);assert.equal(close.charges,0)
})
test('4.9 only selected EV estimates enter the forecast and no price appears on a shared stop',async()=>{
 const {trip,get,call,invite}=await fixture()
 const r=tripOf(await get()),v={...road,date:r.start,price:'0.3967',km:675,usage:23}
 const pick=include=>ui('let n=1;const x=tbRoad(v).base;[x.cost,tbDriveSelection(x.stops,{},include,()=>String(n++).padStart(36,"0"))]',{},{v,include})
 const [total,priced]=pick(true)
 assert.deepEqual(pick(false)[1].costs,{})
 assert.equal(Object.values(priced.costs).reduce((s,n)=>s+Math.round(+n*100),0),total)
 assert.doesNotMatch(JSON.stringify(priced.stops),/estimateCents|price|0.3967/)
 ok(await call('planner/trips/'+trip,{items:[...r.tripItems,...priced.stops],costs:priced.costs},{version:r.updatedAt,method:'PUT'}))
 assert.equal(ui('tbBudget(jtTrips()[0],[],today()).forecast',await get()),total)
 await invite('member')
 const shared=tripOf(await get('member'))
 assert.equal(shared.costs,undefined)
 assert.ok(shared.tripItems.some(x=>x.category==='Charging'))
})
test('4.9 drive preview deselects family calendar conflicts while leaving available stops checked',()=>{
 const x=ui('let body; jtForm=(title,key,html)=>{body=html;return {}};openTrip="A";jtPreview("drive",rows,"Review");body',
 {settings:{},member:{role:'admin'},travel:{items:[]},records:[plan,{id:'evt',module:'schedule',title:'Errand',time:'09:45',due:d(3)}]},
 {rows:[stop('first','10:00'),stop('second','11:00')]})
 assert.match(x,/Overlaps a stop or calendar event/)
 assert.doesNotMatch(x,/value="0" checked/);assert.match(x,/value="1" checked/)
})
