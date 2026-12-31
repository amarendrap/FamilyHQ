import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const temp=instance()
const html=await (await temp.app.fetch(new Request('https://example.test/'),temp.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
const now='2026-12-28'
const fresh=await temp.call()
function ui(state,expr,asOf=now,extra={}){
 const ctx={stateData:state,asOf,document:{getElementById(){return {dataset:{}}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra}
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=stateData;page="finance";finTab="Insights";localToday=()=>asOf;\n'+expr,ctx)))
}
const mock=(items=[],payments=[],records=[])=>({...fresh,records,payments,finance:{version:'0',items}})
const payment=(id,paid_on,cents=1000,title='Stream',category='Home',origin=id)=>({id,paid_on,cents,title,category,origin,record_id:id,created_at:paid_on,module:'expenses'})
const bill=(due,amount='10',title='Stream')=>({id:'bill',module:'expenses',due,amount,title,status:'Pending',repeat:'None'})
const sub={id:'service',title:'Stream',kind:'subscription',amount:1000,cycle:'Monthly',due:'2027-01-02',decision:'Review',include:true}
const cash={kind:'budget',opening:40000,limit:60000,month:'2026-12'}
const prefs={kind:'insights',monthly:null,reduce:0,floor:null,days:30,exclude:[]}
const action={action:'insights',confirmed:true,monthly:'475.08',reduce:'70.51',floor:'501',exclude:[],days:60}
const repeat=[payment('a','2026-10-28'),payment('b','2026-11-28',1200,' STREAM '),payment('c',now,1399)]
const ok=r=>{assert.equal(r.status,200,r.error);return r}
const save=async(call,body,params={})=>call('finance',body,{version:(await call()).finance.version,...params})
test('4.6 adult scenario sync is encrypted, isolated from the ledger and versioned',async()=>{
 const {sql,call}=instance()
 ok(await call('members',{name:'Parent',email:'parent@example.test',role:'adult'}))
 const s=await call()
 ok(await save(call,action,{user:'parent'}))
 const first=(await call()).finance
 assert.equal(first.items[0].monthly,47508)
 assert.equal(first.items[0].reduce,7051)
 assert.equal(first.items[0].floor,50100)
 assert.doesNotMatch(sql.prepare('select body from money_items').get().body,/monthly|insights|47508/)
 assert.equal((await save(call,action,{version:s.finance.version})).status,409)
 ok(await save(call,{...action,days:90,monthly:'',floor:'',reduce:'0'}))
 const updated=await call('state',undefined,{user:'parent'})
 assert.equal(updated.finance.items.length,1)
 assert.equal(updated.finance.items[0].id,first.items[0].id)
 assert.equal(updated.finance.items[0].days,90)
 assert.equal(updated.finance.items[0].monthly,null)
 assert.deepEqual(updated.records,s.records)
 assert.deepEqual(updated.payments,s.payments)
})
test('4.6 private controls reject members, viewers, teens, unauthenticated and cross-site writes',async()=>{
 const {call}=instance()
 ok(await save(call,action))
 for(const role of ['member','viewer','teen']){
  ok(await call('members',{name:role,email:role+'@example.test',role}))
  const s=ok(await call('state',undefined,{user:role}))
  assert.equal(s.finance,undefined)
  assert.equal((await save(call,action,{user:role})).status,403)
  assert.equal(ui({...s,finance:mock([prefs]).finance},'miPage()'),'')
  assert.equal(ui(s,'miOverviewData()'),null)
 }
 assert.equal((await save(call,action,{origin:'https://other.test'})).status,403)
 assert.equal((await save(call,action,{user:''})).status,401)
})
test('4.6 requires confirmation, eligible services and bounded whole cents',async()=>{
 const {call}=instance()
 for(const x of [{confirmed:false},{days:45},{days:'30'},{monthly:'0'},{reduce:'-1'},{reduce:'475.09'},{monthly:'1e4'},{floor:'1.001'},{exclude:{}},{exclude:['a','a']},{exclude:Array.from({length:101},(_,i)=>String(i))}]){
  assert.equal((await save(call,{...action,...x})).status,400,JSON.stringify(x))
 }
 assert.equal((await save(call,{...action,exclude:['missing']})).status,409)
 assert.equal((await call()).finance.items.length,0)
})
test('4.6 exclusion is a simulation and does not change a subscription',async()=>{
 const {call}=instance()
 const item={action:'outlook',kind:'subscription',title:'Stream',due:sub.due,amount:'10',cycle:'Monthly',decision:'Review',include:true}
 ok(await save(call,item))
 const x=(await call()).finance.items[0]
 ok(await save(call,{...action,exclude:[x.id]}))
 const s=await call()
 assert.deepEqual(s.finance.items.find(i=>i.kind==='subscription'),x)
 assert.equal(ui(s,'miOverviewData().f.avoided'),2000)
 ok(await save(call,{...item,id:x.id,include:false}))
 assert.equal(ui(await call(),'miOverviewData().f.avoided'),0)
 assert.equal((await save(call,{...action,exclude:[x.id]})).status,409)
})
test('4.6 encrypted backup round-trips the scenario',async()=>{
 const {sql,call}=instance()
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 ok(await save(call,action))
 ok(await call('recovery/backup',{}))
 const id=(await call('recovery')).backups.find(x=>x.kind==='manual').id
 const prefix='recovery/'+id+'/'
 sql.exec('DELETE FROM money_items')
 const {summary}=ok(await call(prefix+'preview',{},{token}))
 assert.equal(summary.money_items,1)
 ok(await call(prefix+'restore',{confirm:id,counts:summary},{token}))
 assert.equal((await call()).finance.items[0].reduce,7051)
})
test('4.6 net payment history reflects adjustments once on the original payment date',()=>{
 const entries=[payment('a','2026-11-12'),payment('b',now,-350,'Stream','Home','a'),payment('c',now),payment('d',now,-1000,'Stream','Home','c')]
 const r=ui(mock([],entries),'miSource()')
 assert.equal(r.length,1)
 assert.equal(r[0].adjusted,true)
 assert.equal(r[0].date,'2026-11-12')
 assert.equal(r[0].amount,650)
})
test('4.6 same-day comparisons skip missing months and later days',()=>{
 const entries=[payment('1','2026-09-09',1000),payment('2','2026-11-02',2000),payment('3','2026-11-30',8000),payment('4',now,3000)]
 const h=ui(mock([],entries),'miBase().history')
 assert.equal(h.active.length,2)
 assert.equal(h.baseline,1500)
 assert.equal(h.largest.change,1500)
 assert.equal(h.months[5].paid,10000)
 assert.equal(ui(mock([],entries.slice(1)),'miBase().history.baseline'),null)
})
test('4.6 recurring cost detection uses the earlier median and never inserts a bill',()=>{
 const r=ui(mock([],repeat),'const b=miOverviewData();[b.patterns,b.f.items,b.variable]')
 assert.equal(r[0].length,1)
 assert.equal(r[0][0].cycle,'Monthly')
 assert.equal(r[0][0].delta,299)
 assert.equal(r[0][0].due,'2027-01-28')
 assert.equal(r[0][0].canTrack,true)
 assert.deepEqual(r[1],[])
 assert.equal(r[2],null)
})
test('4.6 known schedules show as tracked and prevent a second suggestion',()=>{
 for(const s of [mock([sub],repeat),mock([],repeat,[{...bill('2027-01-10'),repeat:'Monthly'}])]){
  const x=ui(s,'miBase().patterns[0]')
  assert.ok(x.schedule)
  assert.equal(x.canTrack,false)
 }
})
test('4.6 irregular, stale, short, mixed-category and allowance histories are ignored',()=>{
 for(const s of [mock([],repeat.slice(1)),mock([],repeat.slice(0,2).concat(payment('c','2026-12-15'))),mock([],repeat.map(x=>({...x,paid_on:x.paid_on.replace('2026','2025')}))),mock([],repeat.map((x,i)=>i?x:{...x,category:'Other'})),mock([{kind:'payout',payment:'c'}],repeat)]){
  assert.deepEqual(ui(s,'miBase().patterns'),[])
 }
})
test('4.6 everyday suggestion needs three prior months and omits known services',()=>{
 const entries=[...repeat,payment('g1','2026-09-04',2900,'Market A'),payment('g2','2026-10-14',5900,'Market B'),payment('g3','2026-11-21',3200,'Market C'),payment('g4','2026-11-18',300,'Child','Allowance')]
 const s=mock([],entries)
 assert.equal(ui(s,'miBase().variable'),3200)
 assert.equal(ui(s,'miOverviewData().f.variable'),0)
})
test('4.6 date math clamps leap days, year changes and 30, 60 and 90 day bounds',()=>{
 assert.deepEqual(ui(mock(),"[miExpected('2028-01-31','Monthly'),miExpected('2028-02-29','Yearly'),miExpected('2026-12-28','Every two weeks')]"),['2028-02-29','2029-02-28','2027-01-11'])
 assert.deepEqual(ui(mock(),'[30,60,90].map(n=>{const f=miFlow(miBase(),miSaved(),n);return [f.days.length,f.weeks.length,f.end]})'),[[30,5,'2027-01-26'],[60,9,'2027-02-25'],[90,13,'2027-03-27']])
})
test('4.6 everyday forecast reconciles to cents through February and long months',()=>{
 for(const [date,n] of [['2028-02-01',29],['2027-02-01',28],['2027-03-01',31],['2027-04-01',30]]){
  const s=mock([{...prefs,monthly:25007,reduce:1902}])
  const f=ui(s,'miFlow(miBase(),miSaved(),'+n+')',date)
  assert.equal(f.variable,25007)
  assert.equal(f.reduced,1902)
  assert.equal(f.saved,1902)
  assert.equal(f.closing,-25007)
 }
})
test('4.6 current cash includes paid, received and saved amounts once and reports the first breach',()=>{
 const items=[cash,{...prefs,floor:39600},{kind:'income',amount:5000,date:now},{kind:'move',date:now,amount:3000},{kind:'income',amount:9000,date:now,voided:true},{kind:'payday',due:'2027-01-03',amount:10000,repeat:'Once',title:'Pay'}]
 const s=mock(items,[payment('x',now,1500,'Groceries')],[bill('2027-01-01')])
 const b=ui(s,'miOverviewData()')
 assert.equal(b.start,40500)
 assert.equal(b.f.closing,49500)
 assert.equal(b.f.low.balance,39500)
 assert.equal(b.f.below.date,'2027-01-01')
 assert.equal(b.f.income,10000)
})
test('4.6 without opening cash, project net changes only and flag earlier obligations separately',()=>{
 const s=mock([{...prefs,floor:10000}],[payment('q',now,50000)],[bill('2026-11-05'),bill('2026-12-01'),bill('2027-01-26'),bill('2027-01-27'),bill(now,'')])
 const b=ui(s,'miOverviewData()')
 assert.equal(b.start,null)
 assert.equal(b.f.net,-1000)
 assert.equal(b.f.missing,1)
 assert.equal(b.f.earlier.length,2)
 assert.equal(b.f.below,null)
 assert.equal(b.f.threshold,null)
})
test('4.6 a matched bill suppresses just one contract and cannot generate imaginary savings',()=>{
 const s=mock([sub,{...sub,id:'other'},{...prefs,exclude:['service']}],[],[bill(sub.due,'10.00',' STREAM ')])
 const b=ui(s,'miOverviewData()')
 assert.equal(b.f.out,2000)
 assert.equal(b.f.avoided,0)
 assert.equal(b.f.matches.length,1)
 assert.equal(b.f.matches[0].reason,'Scheduled bill')
 assert.equal(b.forecast.months[1].out,2000)
})
test('4.6 paid matches today stay out of projections while amount and date mismatches stay in',()=>{
 const s=mock([cash,{...sub,due:now},{...sub,id:'alt',amount:1200,due:now},{...sub,id:'later'}], [payment('q',now)])
 const b=ui(s,'miOverviewData()')
 assert.equal(b.f.matches[0].reason,'Recorded payment')
 assert.equal(b.f.out,2200)
 assert.equal(b.start,39000)
 assert.equal(b.forecast.months[0].out,2200)
})
test('4.6 excludes quotes, inactive plans and 12-month assumptions from dated forecasts',()=>{
 const s=mock([sub,{...sub,id:'old',archived:true},{...sub,id:'quote',kind:'policy',mode:'Quote'},{...sub,id:'paused',kind:'allowance',paused:true},{...sub,id:'view',include:false},{kind:'forecast',otherOut:900000,save:125000}])
 const b=ui(s,'miOverviewData()')
 assert.equal(b.f.out,1000)
 assert.equal(b.services.length,2)
 assert.equal(b.annual,24000)
})
test('4.6 costs reconcile by week and a what-if plan counts only renewals in the window',()=>{
 const s=mock([cash,sub,{...prefs,monthly:31000,reduce:3100,exclude:['service']}])
 const f=ui(s,'miOverviewData().f')
 assert.equal(f.avoided,1000)
 assert.equal(f.variable,30000)
 assert.equal(f.weeks.reduce((n,w)=>n+w.out,0),f.out)
 assert.equal(f.alternate-f.closing,4000)
 assert.equal(f.saved,4000)
 assert.equal(f.weeks.at(-1).days.length,2)
})
test('4.6 monthly renewal recovery does not drift after a short month',()=>{
 const s=mock([{...sub,due:'2026-01-31'}])
 assert.equal(ui(s,'miBase().services[0].next','2028-02-02'),'2028-02-29')
 assert.equal(ui(s,'miBase().services[0].next','2028-03-02'),'2028-03-31')
})
test('4.6 CSV escapes formula-like text and separates alternative values from actual charges',()=>{
 const s=mock([{...sub,title:'=1+1'},{...prefs,exclude:['service']}])
 const csv=ui(s,'let out;downloadFile=(name,data)=>{out=data};miCSV(miOverviewData());out')
 assert.match(csv,/"'=1\+1"/)
 assert.match(csv,/Alternative change/)
 assert.match(csv,/Model skipping/)
 assert.match(csv,/2027-01-26/)
})
test('4.6 all four views render in the full app, format empty state and escape private input',()=>{
 for(const s of [mock(),mock([cash,prefs,{...sub,title:'<img onerror="x">'}],repeat)]){
  const pages=ui(s,"miTabs.map(t=>{miTab=t;return fmPage()})")
  assert.equal(pages.length,4)
  for(const p of pages){
   assert.match(p,/Money insights/)
   assert.doesNotMatch(p,/undefined|NaN|\[object Object\]|<img onerror/)
  }
  assert.match(pages[1],/Pattern filter/)
  assert.match(pages[3],/Preview changes/)
 }
})
test('4.6 fractional daily reductions cannot increase spending on any single day',()=>{
 const s=mock([{...prefs,monthly:17,reduce:9,days:90}])
 const rows=ui(s,'miOverviewData().f.days','2027-01-01')
 assert.ok(rows.every(d=>d.adjusted>=0&&d.adjusted<=d.variable&&d.alternate>=d.balance))
 assert.equal(rows.reduce((total,d)=>total+d.adjusted,0),24)
})
test('4.6 confirmation warns about a remaining cash shortfall without changing stored settings',()=>{
 const s=mock([cash,prefs],[],[bill(now,'350')])
 const result=ui(s,`let msg='';
 modalOpen=(title,html)=>{msg=html};
 miPreview({dataset:{days:'60',version:'0'}},{getAll:()=>[]},{monthly:'30',reduce:'10',floor:'100'});
 [msg,miSaved().floor]`)
 assert.match(result[0],/Even with these changes/)
 assert.equal(result[1],null)
})
