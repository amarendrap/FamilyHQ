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
const check={kind:'check',person:'Secret Traveller',type:'Travel insurance',due:date,expiry:d(12)}
const flight={kind:'flight',title:'Sample fare',amount:'1000',target:'785',percent:20,interval:3}
const expense={kind:'expense',currency:'USD',rate:'1.35000000',amount:'20.01',split:['Sam','Ali'],paidBy:'Ali',date,title:'Private cabin'}
const idea={kind:'wish',title:'Spring birding',season:'May'}
test('Trip data is encrypted, filtered on the server and excluded from household activity',async()=>{
 const {save,get,invite,sql}=await fixture()
 for(const b of [check,flight,expense,idea])ok(await save(b))
 for(const who of ['viewer','member','adult','teen'])await invite(who)
 for(const who of ['viewer','member']){
  const view=await get(who)
  assert.deepEqual(view.travel.items.map(x=>x.title),[idea.title])
  assert.doesNotMatch(JSON.stringify(view),/Secret Traveller|Private cabin|Sample fare/)
  for(const b of [expense,flight,check])assert.equal((await save(b,who)).status,403)
 }
 assert.equal((await get('adult')).travel.items.length,4)
 assert.equal((await get('teen')).travel,undefined)
 assert.equal((await save(idea,'teen')).status,403)
 assert.equal((await save(idea,'viewer')).status,403)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM travel_items').all()),/Private cabin|Secret Traveller|Spring birding/)
 assert.doesNotMatch(JSON.stringify((await get()).activity),/Private cabin|Secret Traveller/)
})
test('Shared wishes can be edited by members. Audience and record kind cannot be reassigned.',async()=>{
 const {save,invite,get}=await fixture()
 await invite('member')
 const privateItem=await save(expense)
 assert.equal((await get('member')).travel.version,'0')
 const created=await save(idea,'member');ok(created)
 assert.equal((await save({...idea,id:privateItem.id},'member')).status,404)
 assert.equal((await save({...check,id:created.id})).status,404)
 ok(await save({...idea,id:created.id,visited:true},'member'))
 assert.equal((await get()).travel.items.find(x=>x.id===created.id).visited,true)
 assert.equal((await save({...idea,title:' SPRING   BIRDING '})).status,400)
})
test('Version guards reject conflicting edits, invalid origins and missing trips',async()=>{
 const {get,save}=await fixture()
 const old=(await get()).travel.version
 const {id}=await save(check)
 assert.equal((await save(expense,'owner',{version:old})).status,409)
 assert.equal((await save(idea,'owner',{origin:'https://different.test'})).status,403)
 assert.equal((await save({...flight,trip:'missing'})).status,404)
 ok(await save({action:'remove',id,kind:'check'}))
 assert.equal((await get()).travel.version,'2')
 assert.equal((await save({...check,id})).status,404)
})
test('Trashed trips hide supplemental entries and reject further updates',async()=>{
 const {save,get,trip,sql}=await fixture()
 ok(await save(expense))
 sql.prepare("UPDATE records SET data=json_set(data,'$.trashed',1) WHERE id=?").run(trip)
 assert.equal((await get()).travel.items.length,0)
 assert.equal((await save(check)).status,404)
})
test('Backup can recover missing travel rows. A changed audience fails authentication.',async()=>{
 const {sql,save,call,get}=await fixture()
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 ok(await save(expense));ok(await call('recovery/backup',{}))
 const id=(await call('recovery')).backups.find(x=>x.kind==='manual').id,prefix='recovery/'+id+'/'
 sql.exec('DELETE FROM travel_items')
 const {summary}=await call(prefix+'preview',{},{token})
 assert.equal(summary.travel_items,1)
 ok(await call(prefix+'restore',{confirm:id,counts:summary},{token}))
 assert.equal((await get()).travel.items[0].title,expense.title)
 sql.exec("UPDATE travel_items SET audience='family'")
 assert.equal((await get()).status,422)
})
test('Fare alert triggers at an exact percentage, remembers acknowledgement and rechecks later',async()=>{
 const {save,get}=await fixture(),{id}=await save(flight)
 ok(await save({id,kind:'flight',action:'quote',amount:'800'}))
 let s=await get()
 assert.equal(ui('jtAlerts().length',s),1)
 const calc=ui('jtFare(state.travel.items[0],today())',s)
 assert.equal(calc.target,false);assert.equal(calc.hit,true);assert.equal(calc.lowest,80000)
 ok(await save({id,kind:'flight',action:'seen'}));s=await get()
 assert.equal(ui('jtAlerts().length',s),0)
 assert.equal(ui('jtFare(state.travel.items[0],dateOffset(3)).due',s),true)
 ok(await save({...flight,id,paused:true}))
 assert.equal(ui('jtFare(state.travel.items[0],dateOffset(10)).due',await get()),false)
 ok(await save({id,kind:'flight',action:'quote',amount:'700'}))
 assert.equal(ui('jtAlerts().length',await get()),1)
})
test('A review can trigger on date, independently of early expiration before the return',async()=>{
 const {save,get}=await fixture()
 const {id}=await save(check)
 assert.equal(ui('jtAlerts().length',await get()),1)
 ok(await save({...check,id,ready:true,expiry:d(10)}))
 assert.equal(ui('jtAlerts().length',await get()),0)
 ok(await save({...check,id,ready:true,expiry:d(9)}))
 assert.equal(ui('jtAlerts().length',await get()),1)
 assert.equal((await save({...check,expiry:'2027-02-29'})).status,400)
})
test('Opaque travel device alerts honour quiet hours',async()=>{
 const {get,save}=await fixture()
 ok(await save(check))
 const s=await get()
 const keys=ui("rmSignals({...rmMoment(),time:'14:00'})",s).filter(x=>x.startsWith('trip-'))
 assert.equal(keys.length,1);assert.doesNotMatch(keys[0],/Secret|insurance|Autumn/)
 assert.equal(ui("state.reminders.prefs={quiet:true,start:'21:00',end:'07:00'};rmSignals({...rmMoment(),time:'22:00'}).length",s),0)
})
test('Expense keeps its rate, rounds once, and never creates a ledger payment or relabels currency',async()=>{
 const {call,save,get}=await fixture()
 ok(await save(expense))
 const s=await get()
 assert.equal(s.travel.items[0].total,2701);assert.equal(s.payments.length,0)
 assert.equal((await call('settings',{currency:'GBP'},{method:'PUT'})).status,409)
 for(const patch of [{split:[]},{split:['A',' a ']},{base:'GBP'},{rate:'-1'},{rate:'1e3'},{amount:'10.011'},{date:d(1)},{currency:'BAD'}])assert.equal((await save({...expense,...patch})).status,400)
})
test('Conversion handles half cents, very small rates and upper limits',()=>{
 assert.deepEqual(ui("[jtConvert(1,'1.5'),jtConvert(1000,'0.0005'),jtConvert(1,'0.004'),jtConvert(999999999999,'10000')]"),[2,1,null,null])
})
test('Reference rate request sends no family data. Invalid or unavailable rates allow a manual fallback.',async()=>{
 const {call,invite}=await fixture()
 await invite('viewer')
 assert.equal((await call('travel/rates',undefined,{user:'viewer'})).status,403)
 const original=globalThis.fetch
 try{
  globalThis.fetch=async(url,opts)=>{
   assert.equal(url,'https://www.bankofcanada.ca/valet/observations/group/FX_RATES_DAILY/json?recent=5')
   assert.equal(opts.body,undefined);assert.equal(opts.headers,undefined)
   const row={d:date}
   for(const key of ui('jtCurrencies'))row['FX'+key+'CAD']={v:'1.2345'}
   return Response.json({observations:[{d:date},row,{...row,d:d(-3),FXUSDCAD:{v:'8.70'}}]})
  }
  const r=await call('travel/rates');ok(r)
  assert.equal(r.rates.CAD,1);assert.equal(r.rates.USD,1.2345)
  globalThis.fetch=async()=>{throw Error('Offline')}
  assert.equal((await call('travel/rates')).status,503)
 }finally{globalThis.fetch=original}
})
test('Exact split and partial settlement conserve cents without adding to spending',async()=>{
 const {save,get}=await fixture()
 ok(await save(expense))
 const net=async()=>ui('jtBalances(state.travel.items)',await get())
 assert.deepEqual((await net()).transfers,[{from:'Sam',to:'Ali',total:1351}])
 const paid={kind:'settlement',date,from:'SAM',to:'Ali',amount:'10'}
 ok(await save(paid));assert.equal((await net()).spent,2701)
 assert.equal((await net()).transfers[0].total,351)
 assert.equal((await save(paid)).status,400)
 ok(await save({...paid,amount:'3.51'}))
 assert.equal((await net()).transfers.length,0)
})
test('Mixed payer groups settle exactly for different list lengths and uneven amounts',()=>{
 for(let n=2;n<=15;n++){
  const names=Array.from({length:n},(_,i)=>'Person '+i)
  const rows=names.map((paidBy,i)=>({kind:'expense',paidBy,total:1234+i,split:names.slice(i)}))
  const result=ui("const net=jtBalances(rows);jtBalances([...rows,...net.transfers.map(x=>({...x,kind:'settlement'}))])",{}, {rows})
  assert.ok(result.balances.every(x=>x.net===0))
 }
})

test('Fit stops keeps fixed times and dates, respects buffers and skips overflow',()=>{
 const stops=[{title:'Fixed',time:'10:30',date,duration:60},{title:'A',date},{title:'B',date},{title:'C',date},{title:'D',date:d(1)},{title:'Finished',date,done:true}]
 const {planned,skipped}=ui('jtPlanDays(stops,540,780,60,15)',{},{stops})
 assert.deepEqual(planned.map(x=>x.time),['09:00','11:45','09:00'])
 assert.deepEqual(skipped,['C']);assert.equal(planned[2].date,d(1))
})
test('Packing considers each person, duplicate names, shared gear, prior items and quantity',()=>{
 const rows=ui("jtPacking({tripItems:[{kind:'pack',title:'Clothes and layers',person:'SAM'}]},{people:'Sam, Ali, ali',days:5},['Every trip','Road trip','EV journey'])")
 assert.equal(rows.filter(x=>x.title==='Clothes and layers').length,1)
 assert.equal(rows.find(x=>x.title==='Clothes and layers').quantity,5)
 assert.equal(rows.filter(x=>x.title==='Charging cable').length,1)
 assert.equal(rows.find(x=>x.title==='Charging cable').person,'')
})
const drive={date,time:'08:00',mode:'EV',km:500,speed:100,breakEvery:120,pause:15,battery:80,usage:20,charge:80,reserve:20,target:80,power:80}
test('Road trip accounts for charging and rest, with arrival and no charging on exact destination',()=>{
 const rows=ui('jtDrive(v)',{},{v:drive})
 assert.equal(rows[0].time,'10:00');assert.match(rows[1].title,/240/);assert.equal(rows[1].duration,36)
 assert.match(rows.at(-1).title,/Arrive/);assert.equal(rows.at(-1).time,'14:42')
 assert.equal(ui('jtDrive({...v,km:240}).filter(x=>x.category==="Charging").length',{},{v:drive}),0)
 assert.equal(ui('jtDrive({...v,mode:"Other"}).at(-1).time',{},{v:drive}),'13:30')
})
test('Impossible EV inputs and driving across midnight stop before writing',()=>{
 for(const patch of [{charge:20},{reserve:85},{power:0},{time:'23:00'}])assert.throws(()=>ui('jtDrive(v)',{},{v:{...drive,...patch}}),/drive|route/)
})
test('Countdown and budget day length cross calendar years and daylight changes',()=>{
 assert.deepEqual(ui("localToday=()=>'2026-12-27'; [jtCount({start:'2027-01-01'}),jtLen({start:'2027-03-13',end:'2027-03-15'}),jtCount({start:'2026-12-28'})]"),['5 days to go',3,'Leaving tomorrow'])
})
test('Travel screens render for every applicable role and escape names and destinations',async()=>{
 const {save,get,invite}=await fixture()
 for(const b of [expense,check,flight,{...idea,title:'<script>fake</script>'}])ok(await save(b))
 const s=await get()
 assert.match(ui('jtPage()',s),/&lt;script&gt;fake/)
 const tabs=ui("openTrip=jtTrips()[0].id;['Itinerary','Packing list','Before you go','Flights','Trip money'].map(t=>{travelTab=t;return tourView()})",s)
 for(const [i,text] of ['Day by day','Tailor list','Secret Traveller','Sample fare','Private cabin'].entries())assert.ok(tabs[i].includes(text),text)
 for(const role of ['member','viewer']){
  await invite(role)
  const result=ui("openTrip=jtTrips()[0].id;travelTab='Before you go';jtPage()+tourView()",await get(role))
  assert.doesNotMatch(result,/Secret Traveller|Private cabin|Sample fare|Trip money|Travel readiness/)
  if(role==='viewer')assert.doesNotMatch(result,/Add idea|Home checklist/)
 }
})
test('Saved trip changes preserve existing estimates and reject stale previews',async()=>{
 const {get,call,trip}=await fixture()
 const tripData=async()=> (await get()).records.find(x=>x.id===trip)
 const before=await tripData(),id=before.tripItems[0].id
 const update=(t,items,costs=t.costs)=>call('planner/trips/'+trip,{items,costs},{method:'PUT',version:t.updatedAt})
 ok(await update(before,before.tripItems,{[id]:'25'}))
 const current=await tripData()
 const proposed=ui('jtPlanDays(rows,540,900,60,10).planned',{}, {rows:current.tripItems})
 ok(await update(current,proposed))
 assert.equal((await tripData()).costs[id],'25.00')
 assert.equal((await update(current,[])).status,409)
})

test('Meal names avoid an early gap and remain untimed if the window is full',()=>{
 const rows=[{title:'Lunch at the market',date},{title:'Dinner',date},{title:'Museum',time:'11:00',date,duration:60}]
 const {planned,skipped}=ui('jtPlanDays(rows,540,1020,60,15)',{},{rows})
 assert.equal(planned[0].time,'12:15')
 assert.deepEqual(skipped,['Dinner'])
})
test('Open reminder banner includes a due trip check even when the shared checklist is empty',async()=>{
 const {save,get}=await fixture()
 ok(await save(check))
 const s=await get()
 assert.match(ui('rmTab="Reminders";rmPage()',s),/1 open reminder/)
})

test('Calendar lead opens on the exact day and clamps to February, including leap years',()=>{
 assert.deepEqual(ui("['2027-03-01','2027-03-31','2027-05-31','2028-05-31','2027-07-31'].map(jtLead)"),
 ['2026-12-01','2026-12-31','2027-02-28','2028-02-29','2027-04-30'])
})
test('Three-month option persists, suppresses early alerts and keeps manual watches independent',async()=>{
 const {save,get}=await fixture()
 const res=await save({...flight,threeMonths:true,target:'1100'})
 ok(res)
 const s=await get()
 const a=s.travel.items[0]
 assert.equal(a.threeMonths,true)
 assert.deepEqual(ui(`const w=state.travel.items[0];
 [jtFare(w,'2026-12-28','2027-03-29').due,jtFare(w,'2026-12-29','2027-03-29').due,
 jtFare(w,'2026-12-29','').due,jtFare({...w,paused:true},'2026-12-29','2027-03-29').due,
 jtFare({...w,threeMonths:false},'2026-12-01','2027-03-29').due]`,s),[false,true,false,false,true])
 ok(await save({kind:'flight',action:'quote',amount:'790',id:res.id}))
 assert.equal((await get()).travel.items[0].threeMonths,true)
 ok(await save({...flight,id:res.id,threeMonths:false}))
 assert.ok(!(await get()).travel.items[0].threeMonths)
})
test('Four-week March search preview shows all airports, accurate dates and a bounded travel window',async()=>{
 const s=await instance().call()
 ok(s)
 assert.equal(s.records.filter(x=>x.module==='trips').length,0)
 const card=ui(`iaSelected='2027-03-31';draftReady=true;iaPage('2026-12-28')`,s)
 assert.match(card,/28 nights/)
 assert.equal(ui("iaDates(state.fareAlert,'2026-12-29','2027-03-01').end",s),'2027-03-29')
 assert.equal(s.fareAlert.exclusiveLimit,1200)
 assert.equal(s.fareAlert.percent,undefined)
 assert.match(card,/Under CAD 1,200/)
 assert.match(card,/Per person, including taxes and mandatory fees/)
 assert.doesNotMatch(card,/20%|1,500|or less|at or below/)
 assert.match(card,/Email alerts/)
 assert.match(card,/Settings → Notifications/)
 assert.match(card,/chatgpt.com\/#settings\/Notifications/)
 assert.match(card,/can’t see whether email is on/)
 assert.match(card,/No saved deals/)
 assert.match(card,/Checks start/)
 assert.match(card,/min="2027-03-01" max="2027-03-31"/)
 const links=[...card.matchAll(/href="(https:\/\/www.google.com\/travel\/flights[^"]*)"/g)]
 assert.equal(links.length,3)
 for(const [i,code] of ['DEL','BOM','BLR'].entries()){
  const p=new URL(links[i][1].replaceAll('&amp;','&')).searchParams
  assert.equal(p.get('curr'),'CAD')
  assert.equal(p.get('q'),'Round trip flights from YYZ to '+code+' on 2027-03-31 returning 2027-04-28 economy 1 adult')
 }
 assert.deepEqual(ui("iaDates(state.fareAlert,'2027-03-14','2027-03-02')",s),
  {min:'2027-03-14',start:'2027-03-14',end:'2027-04-11',lead:'2026-12-14'})
 assert.doesNotMatch(ui("iaPage('2027-04-01')",s),/ia-day|Search ↗|ia-plan/)
 assert.match(ui("iaPage('2027-04-01')",s),/watch ended/)
})
test('Private watch profile is absent from the shell and other household accounts',async()=>{
 const {get,invite}=await fixture()
 assert.doesNotMatch(html,/India fare deal · March 2027/)
 for(const user of ['member','viewer','teen','adult']){
  await invite(user)
  const s=await get(user)
  assert.equal(s.fareAlert,undefined)
  assert.equal(ui('iaPage()+iaStrip()',s),'')
 }
 const data=await get()
 assert.equal(data.fareAlert.subject,'India fare deal · March 2027 · Under CAD 1,200')
 assert.equal(ui("iaMatches({title:'India trip',start:'2027-03-07'},state.fareAlert)",data),true)
 assert.equal(ui("iaMatches({title:'Indiana',start:'2027-03-07'},state.fareAlert)",data),false)
 assert.equal(ui("iaMatches({title:'Mumbai',start:'2027-04-07'},state.fareAlert)",data),false)
})
test('Only current matching ChatGPT drafts appear, with escaped text and no record writes',async()=>{
 const {call,get,invite,sql,app,env}=await fixture()
 await invite('adult')
 const s=await get(),title=s.fareAlert.subject
 const send=async args=>{
  const res=await app.fetch(new Request('https://example.test/mcp',{method:'POST',
   headers:{'content-type':'application/json','oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'send_planner_draft',arguments:args}})}),env)
  assert.ok(!(await res.json()).result.isError)
 }
 await send({title,text:'Alert example <img src=x> Delhi'})
 await send({title:'Another watch',text:'Other route'})
 await send({title:'India fare deal · March 2027',text:'Previous price rule'})
 ok(await call('planner/drafts',{title,text:'Draft I entered'}))
 assert.equal((await call('planner/drafts',undefined,{user:'adult'})).drafts.length,0)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM planner_drafts').all()),/Alert example|Delhi/)
 assert.equal((await get()).records.length,s.records.length)
 const {drafts}=await call('planner/drafts')
 const render=t=>ui("draftReady=true;privateDrafts=drafts;iaInbox(state.fareAlert,at)",s,{drafts,at:t})
 const card=render(Date.now())
 assert.match(card,/Alert example &lt;img src=x&gt; Delhi/)
 assert.doesNotMatch(card,/Previous price rule|Other route|Draft I entered|<img src=x>/)
 assert.doesNotMatch(render(Date.now()+8*86400000),/Alert example/)
})
test('Alert link opens for the owner and Plan trip prefills a review form without saving',async()=>{
 const {get,invite}=await fixture()
 await invite('adult')
 const link={location:{hash:'#india-deals'},navigator:{},window:{addEventListener(){}}}
 const open="let routed=''; navigate=p=>{routed=p}; rmBoot(); routed"
 assert.equal(ui(open,await get(),link),'india')
 assert.equal(ui(open,await get('adult'),link),'')
 const elements={title:{},start:{},end:{},location:{}}
 const modal={querySelector:q=>q==='form'?{elements}:{querySelector(){},focus(){}}}
 const document={getElementById:id=>id==='modal'?modal:id==='ia-day'?{value:'2027-03-25',reportValidity:()=>true}:{},addEventListener(){}}
 const result=ui(`page='india';iaAct('ia-plan',{dataset:{code:'BOM'}});modal.innerHTML`,await get(),{document,matchMedia:()=>({matches:false}),Date:class extends Date{constructor(...v){super(...(v.length?v:['2026-12-29T18:00:00Z']))}}})
 assert.match(result,/Create trip/)
 assert.equal(elements.title.value,'India · Mumbai')
 assert.equal(elements.start.value,'2027-03-25')
 assert.equal(elements.end.value,'2027-04-22')
 assert.equal((await get()).records.filter(r=>r.module==='trips').length,1)
})
