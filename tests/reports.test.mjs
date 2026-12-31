import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'

const date=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})
const after=n=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
const offset=-((new Date(date).getUTCDay()+6)%7),week=after(offset),path='reviews/'+week
const item={title:'Return the books',due:after(2),assignee:'Ali'}
const notes={win:'Walk together',decision:'Try a different route',focus:'Two afternoons outside',tasks:[item],confirmed:true}
const version={version:'0'}
const ok=r=>{assert.equal(r.status,200,r.error);return r}
async function fixture(){
 const f=instance(),state=ok(await f.call())
 const invite=async role=>{
  ok(await f.call('members',{name:role,email:role+'@example.test',role}))
  const user={user:role}
  ok(await f.call('state',undefined,user))
  return user
 }
 return {...f,state,invite}
}
const temp=instance()
const html=await (await temp.app.fetch(new Request('https://example.test/'),temp.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(state,source,extra={}){
 const ctx={stateData:state,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra}
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=stateData;page="reports";\n'+source,ctx)))
}
test('Reviews open on a Monday without writing an empty recap',async()=>{
 const {call}=await fixture()
 const r=ok(await call(path))
 assert.deepEqual(r.weeks,[])
 assert.equal(r.current.revision,0)
 for(const bad of ['bogus','2025-02-29',after(offset-1),after(offset+7)])assert.equal((await call('reviews/'+bad)).status,400)
})
test('A preview, explicit confirmation and a version are required before adding tasks',async()=>{
 const {call}=await fixture()
 for(const body of [{confirmed:false},{tasks:[],win:'',focus:'',decision:''},{focus:'x'.repeat(401)},{tasks:Array(6).fill(item)},{tasks:[null]},{tasks:[{...item,assignee:'  '}]},{tasks:[{...item,due:after(-1)}]},{tasks:[{...item,due:'2030-02-30'}]}])
  assert.equal((await call(path,{...notes,...body},version)).status,400)
 assert.equal((await call(path,notes)).status,409)
 assert.equal((await call()).records.length,0)
 assert.deepEqual((await call(path)).weeks,[])
})
test('Notes are encrypted, unavailable via general state and ordered by week',async()=>{
 const {call,sql}=await fixture()
 ok(await call(path,notes,version))
 const earlier=after(offset-7)
 ok(await call('reviews/'+earlier,{...notes,tasks:[]},version))
 const r=ok(await call(path))
 assert.deepEqual(r.weeks,[week,earlier])
 assert.equal(r.current.decision,notes.decision)
 assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM review_items').all()).includes(notes.decision))
 assert.ok(!JSON.stringify(await call()).includes(notes.decision))
 assert.ok(!JSON.stringify(await call('recovery')).includes(notes.decision))
})
test('Editors save, viewers read only, teens stay on the family board',async()=>{
 const {call,invite}=await fixture()
 const adult=await invite('adult'),member=await invite('member'),teen=await invite('teen'),viewer=await invite('viewer')
 ok(await call(path,notes,{...member,...version}))
 ok(await call(path,{...notes,tasks:[]},{...adult,version:'1'}))
 assert.equal(ok(await call(path,undefined,viewer)).current.revision,2)
 assert.equal((await call(path,notes,{...viewer,version:'2'})).status,403)
 assert.equal((await call(path,undefined,teen)).status,403)
 assert.equal((await call(path,notes,{...teen,version:'2'})).status,403)
 assert.equal((await call(path,undefined,{user:'nobody'})).status,403)
 const render=opts=>call('state',undefined,opts).then(async s=>ui(s,"rvTab='Sunday review';rvData=info;reports()",{info:await call(path)}))
 assert.doesNotMatch(await render(viewer),/Edit review|data-action="complete"/)
 assert.match(await render(member),/Edit review/)
})
test('Concurrent saves create just one review and one linked routine',async()=>{
 const {call}=await fixture()
 const statuses=await Promise.all([notes,{...notes,win:'Second',tasks:[{...item,title:'Set a timer'}]}].map(d=>call(path,d,version)))
 assert.deepEqual(statuses.map(r=>r.status).sort(),[200,409])
 const {current}=ok(await call(path)),s=await call()
 assert.equal(s.records.length,1)
 assert.deepEqual(current.links,[s.records[0].id])
 assert.equal(s.records[0].repeat,'None')
 assert.equal(s.records[0].reviewWeek,week)
 assert.equal(s.activity.filter(x=>x.action==='created').length,1)
})
test('Duplicate or invalid later tasks roll back all additions',async()=>{
 const {call}=await fixture()
 const other={...item,title:' return   THE books ',assignee:'ali'}
 assert.equal((await call(path,{...notes,tasks:[item,other]},version)).status,409)
 assert.equal((await call(path,{...notes,tasks:[item,{...item,due:''}]},version)).status,400)
 assert.equal((await call()).records.length,0)
 ok(await call('records',{...item,module:'routines'}))
 assert.equal((await call(path,{...notes,tasks:[other]},version)).status,409)
 assert.equal((await call(path)).current.revision,0)
})
test('Completion and subsequent edits preserve linked status and do not recreate records',async()=>{
 const {call}=await fixture()
 ok(await call(path,notes,version))
 const [r]=(await call()).records
 ok(await call('records/'+r.id+'/complete',{},{version:r.updatedAt}))
 ok(await call(path,{...notes,focus:'Rest',tasks:[]},{version:'1'}))
 const info=await call(path),s=await call()
 assert.equal(s.records.length,1)
 const review=ui(s,'rvData=info;rvReview()',{info})
 assert.match(review,/1 closed of 1/)
 assert.match(review,/Rest/)
 assert.match(ui(s,'rvText(info.current)',{info}),/Done/)
})
test('Security Centre verifies saved reviews and missing ones can be restored',async()=>{
 const {call,sql}=await fixture()
 const token=ok(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 ok(await call(path,notes,version))
 ok(await call('recovery/backup',{},{token}))
 const {id}=ok(await call('privacy',undefined,{token})).backups.find(x=>x.kind==='manual')
 assert.equal(ok(await call('privacy/check',{id},{token})).verified,true)
 sql.exec('DELETE FROM review_items')
 const prefix='recovery/'+id+'/'
 const {summary}=ok(await call(prefix+'preview',{},{token}))
 assert.equal(summary.review_items,1)
 ok(await call(prefix+'restore',{confirm:id,counts:summary},{token}))
 assert.equal(ok(await call(path)).current.win,notes.win)
 assert.equal((await call()).records.length,1)
})


const fixed=(state,source,day='2026-03-30')=>ui(state,"localToday=()=>day;"+source,{day})
test('Prior days, rolling weeks and Monday boundaries follow the household time zone',async()=>{
 const {state}=await fixture()
 assert.deepEqual(fixed(state,"rvSpan('Weekly',0)",'2026-03-10'),{start:'2026-03-04',end:'2026-03-10'})
 assert.deepEqual(fixed(state,"rvSpan('Weekly',-1)",'2026-01-02'),{start:'2025-12-20',end:'2025-12-26'})
 assert.deepEqual(fixed(state,"rvPrevious(rvSpan('Daily'),'Daily')",'2026-11-02'),{start:'2026-11-01',end:'2026-11-01'})
 assert.equal(fixed(state,'rvMonday()','2027-01-03'),'2026-12-28')
 assert.equal(fixed(state,'rvMonday()','2027-01-04'),'2027-01-04')
})
test('Month-to-date comparisons respect leap days and full month boundaries',async()=>{
 const {state}=await fixture()
 assert.deepEqual(fixed(state,'rvPrevious(rvSpan())'),{start:'2026-02-01',end:'2026-02-28'})
 assert.equal(fixed(state,'rvPrevious(rvSpan()).end','2024-03-30'),'2024-02-29')
 assert.equal(fixed(state,'rvPrevious(rvSpan()).end','2026-01-05'),'2025-12-05')
 assert.deepEqual(fixed(state,"rvPrevious(rvSpan('Monthly',-1))"),{start:'2026-01-01',end:'2026-01-31'})
})
test('Custom dates allow a full leap year but reject invalid, reversed, future or excessive ranges',async()=>{
 const {state}=await fixture()
 assert.equal(fixed(state,"rvDayCount(rvCustomDates('2024-01-01','2024-12-31'))"),366)
 for(const [start,end] of [['2024-01-01','2025-01-01'],['2026-02-29','2026-03-01'],['2026-03-30','2026-03-31'],['2026-03-03','2026-03-02']])
  assert.throws(()=>fixed(state,"rvCustomDates('"+start+"','"+end+"')"),/366 days/)
})
const ev=(day,action='completed',module='routines',record_id='x')=>({day,action,module,record_id,occurred_at:day+'T16:00Z'})
test('Repeated completions counted by event, current open work independent of selected period',async()=>{
 const {state}=await fixture()
 state.activity=[ev('2026-02-02'),ev('2026-02-03'),ev('2026-02-11','created'),ev('2026-02-05','completed','documents'),ev('2026-02-08','completed','utilities'),ev('2026-02-06','completed','wellness'),ev('2026-03-01')]
 state.records=['Planned','In progress','Done','Cancelled'].map((status,i)=>({id:i,title:'Task '+i,due:'2026-03-10',module:'routines',status}))
 const data=fixed(state,"rvStats(rvSpan('Monthly',-1))")
 assert.deepEqual([data.completed,data.created,data.open.length,data.late.length],[2,1,2,2])
 assert.match(fixed(state,'reports()'),/Open by section/)
})
test('Chart totals cover the complete selected and comparison months, including a longer previous month',async()=>{
 const {state}=await fixture()
 state.activity=Array.from({length:90},(_,i)=>ev(new Date(Date.parse('2026-01-01')+86400000*i).toISOString().slice(0,10)))
 for(const [d,n,m] of [['2026-02-28',28,31],['2026-03-31',31,28],['2026-03-30',30,28]]){
  const b=fixed(state,'rvBuckets(rvStats(rvSpan()),rvStats(rvPrevious(rvSpan())))',d)
  assert.equal(b.reduce((acc,x)=>acc+x.amount,0),n)
  assert.equal(b.reduce((acc,x)=>acc+x.prior,0),m)
  assert.ok(b.length<=8)
 }
})
const csv="let output;downloadFile=(name,s)=>{output=s};rvCSV();output"
test('Activity filters apply to exported rows, with formula and markup protection',async()=>{
 const {state}=await fixture()
 state.activity=[ev('2026-03-04'),ev('2026-03-04','created'),ev('2026-03-04','completed','schedule','s'),ev('2026-03-02','completed','groceries','g'),ev('2026-03-02')]
 state.records=[{id:'x',module:'routines',title:'=2+2 <test>'},{id:'s',module:'schedule',title:'Schedule only'}]
 const filtered="rvTab='Activity';rvSection='routines';rvStatus='Completed';rvDays={start:'2026-03-04',end:'2026-03-04'};"
 const output=fixed(state,filtered+csv)
 assert.match(output,/'=2\+2 <test>/)
 assert.doesNotMatch(output,/Schedule only|2026-03-02|"created"/)
 assert.match(fixed(state,filtered+'reports()'),/&lt;test&gt;/)
})
function moneyFixture(state){
 state.payments=[{id:'1',origin:'1',title:'Power company',category:'Electricity',module:'utilities',paid_on:'2026-03-10',cents:12730},{id:'2',origin:'1',paid_on:'2026-04-02',cents:-231}]
 state.finance={items:[{kind:'income',date:'2026-03-01',amount:50000},{kind:'move',date:'2026-03-01',amount:5000},{kind:'income',date:'2026-03-20',amount:1000,voided:true}]}
 state.records=[{title:'Rent',module:'expenses',amount:'700.05',due:'2026-03-06',status:'Planned'}]
}
test('Ledger adjustments follow their parent, savings and unpaid amounts stay separate',async()=>{
 const {state}=await fixture()
 moneyFixture(state)
 const m=fixed(state,'rvMoney(rvSpan())')
 assert.deepEqual([m.paid,m.income,m.saved,m.net,m.available,m.unpaid],[12499,50000,5000,37501,32501,70005])
 assert.deepEqual(m.groups,[['Electricity',12499]])
 assert.match(fixed(state,"rvTab='Money';reports()"),/Power company/)
 assert.match(fixed(state,"rvTab='Money';"+csv),/"127.30","-2.31","124.99"/)
 assert.doesNotMatch(fixed(state,csv),/Power company|Rent|124\.99|Electricity/)
})
test('The Money view and its export stay inaccessible for non-finance roles',async()=>{
 const {state}=await fixture()
 moneyFixture(state)
 for(const role of ['viewer','member','teen']){
  state.member.role=role
  assert.equal(fixed(state,'rvMoney(rvSpan())'),null)
  assert.doesNotMatch(fixed(state,"rvTab='Money';reports()"),/>Money<|Power company|Rent|124\.99/)
  assert.doesNotMatch(fixed(state,"rvTab='Money';"+csv),/Power company|Rent|124\.99/)
 }
})
test('A copied recap excludes financial, medical, document and unrelated task details',async()=>{
 const {call}=await fixture()
 ok(await call(path,notes,version))
 const s=await call(),info=await call(path)
 s.records.push(...['expenses','wellness','routines','documents'].map(module=>({module,title:'Private record',id:'other'})))
 s.payments=[{id:'p',origin:'p',title:'Private payment',paid_on:date,cents:16471}]
 const copy=ui(s,'rvText(info.current)',{info})
 assert.match(copy,/Return the books/)
 assert.match(copy,/Walk together/)
 assert.doesNotMatch(copy,/Private|164\.71/)
})
test('Next week projects dinner days once and identifies assigned overlaps',async()=>{
 const {state}=await fixture()
 const tomorrow={module:'meals',title:'Curry',category:'Dinner',due:'2026-03-30',repeat:'Daily'}
 const meeting={module:'schedule',title:'Group',time:'17:20',due:'2026-04-07',assignee:'Sam',duration:45}
 state.records=[tomorrow,{...tomorrow,title:'Beans'},meeting,{...meeting,module:'education',time:'17:35'}]
 const forecast=fixed(state,'rvFocus(rvMonday())')
 assert.match(forecast,/7 of 7 dinners planned/)
 assert.match(forecast,/1 day[s]? with overlaps/)
 assert.match(forecast,/1 school plan/)
})
