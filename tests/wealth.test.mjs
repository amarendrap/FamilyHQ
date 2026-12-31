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
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=stateData;page="finance";finTab="Wealth";localToday=()=>asOf;\n'+expr,ctx)))
}
const mock=(items=[],payments=[],records=[])=>({...fresh,records,payments,finance:{version:'0',items}})
const pool={area:'pool',source:'',amount:'1465.17'}
const study={area:'study',id:'',linked:'',title:'College fund',cost:'26500',start:'2031-09',growth:'3',inflation:'2',monthly:'205',cash:'500'}
const resp={action:'outlook',kind:'account',title:'Linked RESP',type:'RESP',date:'2025-01-15',year:2025,contributed:255,target:'',amount:'10000'}
const ok=r=>{assert.equal(r.status,200,r.error);return r}
const send=async(call,input,options={})=>call('finance',{action:'wealth',confirmed:true,...input},{version:(await call()).finance.version,...options})
const college={kind:'study',title:'School',cost:3000000,start:'2027-12',linked:'',cash:600000,monthly:12000,inflation:0,growth:0,id:'study'}
const retirement={kind:'retire',id:'ret',age:50,target:60,end:80,capital:20000000,save:50000,spend:300000,pension:150000,pensionAge:65,growth:0,inflation:0}
const home={kind:'mortgage',id:'loan',title:'Home',amount:12000000,rate:0,months:120,extra:0,due:'2027-01-31',date:now,renew:'2029-01-15'}
const holiday={kind:'goal',id:'goal',initial:60000,target:120000,due:'2027-06-10',title:'Getaway'}
const reserve={kind:'reserve',id:'em',essential:20000,cash:0,linked:'goal',months:6}
const rule=(area,source,amount,other={})=>({kind:'wealth',area,source,amount,...other})
test('4.7 admin and adult sync one encrypted versioned allocation, leaving records unchanged',async()=>{
 const {call,sql}=instance()
 ok(await call('members',{name:'Pat',email:'pat@example.test',role:'adult'}))
 const before=await call()
 const {id}=ok(await send(call,pool,{user:'pat'}))
 assert.equal((await send(call,pool,{version:before.finance.version})).status,409)
 ok(await send(call,{...pool,amount:2000}))
 const after=await call('state',undefined,{user:'pat'})
 assert.equal(after.finance.items.length,1)
 assert.equal(after.finance.items[0].id,id)
 assert.equal(after.finance.items[0].amount,200000)
 assert.deepEqual(before.payments,after.payments)
 assert.deepEqual(before.records,after.records)
 assert.doesNotMatch(sql.prepare('SELECT body FROM money_items').get().body,/pool|200000|wealth/)
})
test('4.7 member, viewer, teen, third-party and anonymous requests cannot reach planning data',async()=>{
 const {call}=instance()
 ok(await send(call,study))
 for(const role of ['member','viewer','teen']){
  ok(await call('members',{name:role,role,email:role+'@example.test'}))
  const s=ok(await call('state',undefined,{user:role}))
  assert.equal(s.finance,undefined)
  assert.doesNotMatch(JSON.stringify(s),/College fund/)
  assert.equal((await send(call,pool,{user:role})).status,403)
  assert.equal(ui({...s,finance:{items:[college]}},'wlPage()'),'')
 }
 assert.equal((await send(call,pool,{user:''})).status,401)
 assert.equal((await send(call,pool,{origin:'https://outside.example'})).status,403)
})
test('4.7 rejects malformed, unconfirmed and unsupported amounts, dates, rates, references and plan names',async()=>{
 const {call}=instance()
 for(const x of [{confirmed:false},{title:'   '},{cost:0},{cash:'-1'},{monthly:'3.141'},{start:'2100-05'},{start:'2027-15'},{start:'2014-01'},{growth:'NaN'},{inflation:15.1},{growth:-11},{area:'income'},{linked:'a'},{area:'reserve',source:'b'},{area:'goal',source:''}]){
  assert.equal((await send(call,{...study,...x})).status,400,JSON.stringify(x))
 }
 assert.equal((await call()).finance.items.length,0)
})
test('4.7 a linked RESP contributes only its current balance to one plan and stays unchanged',async()=>{
 const {call}=instance()
 const {id:linked}=ok(await send(call,resp))
 const before=(await call()).finance.items[0]
 ok(await send(call,{...study,linked}))
 assert.equal((await send(call,{...study,title:'Second fund',linked})).status,400)
 assert.equal((await send(call,{...study,title:'college   FUND'})).status,400)
 const s=await call(),x=ui(s,'wlOverview().studies[0]')
 assert.equal(x.capital,1000000)
 assert.equal(x.x.cash,0)
 assert.equal(ui(s,'olWorth().net'),1000000)
 assert.deepEqual(s.finance.items.find(t=>t.id===linked),before)
 ok(await send(call,{...resp,id:linked,amount:4150}))
 assert.equal(ui(await call(),'wlOverview().studies[0].capital'),415000)
})
test('4.7 education edit, archive and restore preserve IDs and the monthly total',async()=>{
 const {call}=instance()
 const {id}=ok(await send(call,study))
 ok(await send(call,{...study,id,monthly:'99.79'}))
 assert.equal(ui(await call(),'wlOverview().total'),9979)
 ok(await send(call,{id,area:'archive'}))
 assert.equal(ui(await call(),'wlOverview().total'),0)
 ok(await send(call,{id,area:'restore'}))
 assert.equal(ui(await call(),'wlOverview().total'),9979)
 assert.equal((await call()).finance.items.length,1)
})
test('4.7 a changed account type blocks reuse and prompts relinking without invented balances',async()=>{
 const {call}=instance()
 const {id:linked}=ok(await send(call,resp))
 const {id}=ok(await send(call,{...study,linked}))
 ok(await send(call,{...resp,id:linked,type:'Cash'}))
 const s=await call()
 assert.equal(ui(s,'wlOverview().studies[0].future'),null)
 assert.match(ui(s,"wlTab='Education';fmPage()"),/unavailable/)
 assert.equal((await send(call,{...study,id,linked})).status,400)
 ok(await send(call,{...study,id,linked:''}))
 assert.equal(ui(await call(),'wlOverview().studies[0].capital'),50000)
})
test('4.7 validates amounts against the current mortgage and only saves a comparison',async()=>{
 const {call}=instance()
 const {id:source}=ok(await send(call,{...home,id:'',date:'2025-05-01',amount:'125000',action:'outlook',include:true}))
 const before=(await call()).finance.items[0]
 const item={area:'mortgage',source,amount:'125',renewal:'4.5',lump:'1000'}
 for(const patch of [{renewal:36},{lump:125001},{amount:-1},{source:'wrong'}])assert.equal((await send(call,{...item,...patch})).status,400)
 ok(await send(call,item))
 ok(await send(call,{...item,amount:150,renewal:''}))
 const s=await call()
 assert.equal(s.finance.items.length,2)
 assert.deepEqual(s.finance.items.find(x=>x.id===source),before)
 assert.equal(ui(s,'wlOverview().total'),15000)
 assert.equal(ui(s,'wlOverview().loans[0].renewal'),0)
 assert.equal(ui(s,'olWorth().net'),-12500000)
})
test('4.7 a goal linked to the emergency fund cannot be allocated twice',async()=>{
 const {call}=instance()
 const {id}=ok(await send(call,{action:'goal',title:'Safety fund',target:3500,initial:1000}))
 ok(await send(call,{area:'goal',source:id,amount:225}))
 const {id:source}=ok(await send(call,{action:'outlook',kind:'reserve',linked:id,essential:1000,months:4}))
 ok(await send(call,{area:'reserve',source,amount:200}))
 assert.equal((await send(call,{area:'goal',source:id,amount:125})).status,400)
 const b=ui(await call(),'wlOverview()')
 assert.equal(b.reserve.balance,100000)
 assert.equal(b.total,20000)
 assert.deepEqual(b.goals,[])
})
test('4.7 encrypted backup can restore linked plans and reconcilable balances',async()=>{
 const {call,sql}=instance()
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 const {id:linked}=ok(await send(call,resp))
 ok(await send(call,{...study,linked}))
 ok(await send(call,pool))
 ok(await call('recovery/backup',{}))
 const id=(await call('recovery')).backups.find(b=>b.kind==='manual').id
 const prefix='recovery/'+id+'/'
 sql.exec('DELETE FROM money_items')
 const {summary}=ok(await call(prefix+'preview',{},{token}))
 assert.equal(summary.money_items,3)
 ok(await call(prefix+'restore',{confirm:id,counts:summary},{token}))
 const b=ui(await call(),'wlOverview()')
 assert.equal(b.studies[0].capital,1000000)
 assert.equal(b.left,126017)
})
test('4.7 zero-growth education projection has a precise number of payments and monthly gap',()=>{
 const g=ui(mock([college]),'wlOverview().studies[0]')
 assert.equal(g.months,12)
 assert.equal(g.future,744000)
 assert.equal(g.pace,200000)
 assert.equal(g.gap,2256000)
})
test('4.7 education costs and after-fee earnings grow independently with no grant assumption',()=>{
 const g=ui(mock([{...college,inflation:4,growth:6,monthly:0}]),'wlOverview().studies[0]')
 assert.equal(g.future,636000)
 assert.equal(g.needed,3120000)
 assert.equal(g.gap,2484000)
})
test('4.7 no monthly deposits after the study start, negative returns and extreme projections handled',()=>{
 const s=mock([college])
 assert.equal(ui(s,'wlOverview().total','2027-12-01'),0)
 assert.equal(ui(s,'wlOverview().total','2028-12-01'),0)
 assert.equal(ui(mock([{...college,monthly:0,growth:-5}]),'wlOverview().studies[0].future'),570000)
 assert.equal(ui(mock([{...college,start:'2099-12',growth:20,cash:900000000000}]),'wlOverview().studies[0].future'),null)
})
test('4.7 retirement counts the pension from its actual start and stops additional deposits at retirement',()=>{
 const t=ui(mock([retirement,rule('retire','ret',10000,{shock:2})]),'wlOverview().retire')
 assert.equal(t.planned.fund,27200000)
 assert.equal(t.planned.need,45000000)
 assert.equal(t.baseline.fund,26000000)
 assert.equal(t.planned.more,148334)
 assert.ok(t.downside.short>t.planned.short)
 assert.deepEqual(t.ages.map(x=>x.age),[58,60,62])
 assert.equal(ui(mock([{...retirement,target:50}]),'wlOverview().total'),0)
})
test('4.7 equal growth and inflation use real amounts without a division by zero',()=>{
 const s=mock([{...retirement,growth:3,inflation:3},rule('retire','ret',0,{shock:0})])
 const t=ui(s,'wlOverview().retire')
 assert.deepEqual(t.planned,t.baseline)
 assert.deepEqual(t.downside,t.planned)
 assert.equal(t.planned.need,45000000)
})
test('4.7 zero-rate prepayments shorten payoff and do not create interest savings',()=>{
 const m=ui(mock([home,rule('mortgage','loan',50000,{lump:1500000})]),'wlOverview().loans[0]')
 assert.equal(m.base.months,120)
 assert.equal(m.alt.months,70)
 assert.equal(m.saved,0)
 assert.equal(m.sooner,50)
 assert.equal(m.rows[1].date,'2027-02-28')
 assert.equal(m.rows[2].date,'2027-03-31')
 assert.equal(m.rows[13].date,'2028-02-29')
 assert.equal(m.rows.at(-1).alt,0)
})
test('4.7 mortgage comparison reproduces the existing fixed-rate baseline to the cent',()=>{
 const x={...home,rate:5.25,extra:12345}
 const [m,old]=ui(mock([x]),'const x=finItems()[0];[wlMortgage(x),olLoan(x.amount,x.rate,x.months,x.extra,true)]')
 assert.equal(m.base.interest,old.interest)
 assert.equal(m.base.months,old.rows.length)
 assert.equal(m.alt.interest,m.base.interest)
 assert.equal(m.saved,0)
 assert.equal(m.monthly,0)
})
test('4.7 a new renewal rate affects only payments from renewal onward and reconciles with principal',()=>{
 const s=mock([{...home,rate:4},rule('mortgage','loan',7500,{lump:100000,renewal:6})])
 const m=ui(s,'wlOverview().loans[0]')
 assert.equal(m.renewAt,'2029-01-31')
 assert.equal(m.rows[23].rate,4)
 assert.equal(m.rows[24].rate,6)
 assert.ok(m.renewPay>m.initial)
 assert.equal(m.rows.reduce((n,r)=>n+r.regular,0),home.amount+m.base.interest)
 assert.equal(m.rows.reduce((n,r)=>n+r.accelerated,0)+m.lump,home.amount+m.alt.interest)
 assert.ok(m.saved>0)
})
test('4.7 full upfront repayment and outdated principal never create negative balances',()=>{
 const s=mock([{...home,rate:4},rule('mortgage','loan',7500,{lump:home.amount,renewal:null})])
 let m=ui(s,'wlOverview().loans[0]')
 assert.equal(m.alt.months,0)
 assert.equal(m.monthly,0)
 assert.equal(m.base.interest,m.saved)
 assert.equal(m.alt.finish,now)
 s.finance.items[0].amount=20000
 m=ui(s,'wlOverview().loans[0]')
 assert.equal(m.invalid,true)
 assert.equal(m.monthly,0)
})
test('4.7 goals include recorded transfers and stop contributing when paused or complete',()=>{
 const items=[holiday,rule('goal','goal',9000),{kind:'move',goal:'goal',amount:30000},{kind:'move',goal:'goal',amount:70000,voided:true}]
 const s=mock(items)
 const g=ui(s,'wlOverview().goals[0]')
 assert.equal(g.pace,5000)
 assert.equal(g.gap,0)
 assert.equal(g.finish,'2027-04')
 assert.equal(ui(mock([...items,{kind:'move',goal:'goal',amount:30000}]),'wlOverview().total'),0)
 assert.equal(ui(mock([{...holiday,paused:true},items[1]]),'wlOverview().total'),0)
})
test('4.7 changes to reserve links suspend stale allocations until reviewed',()=>{
 const s=mock([reserve,holiday,rule('reserve','em',20000,{linked:''}),rule('goal','goal',4500)])
 const b=ui(s,'wlOverview()')
 assert.equal(b.total,0)
 assert.equal(b.reserve.changed,true)
 assert.equal(b.reserve.goal.months,3)
 assert.equal(b.reserve.left,60000)
})
const full=mock([holiday,home,retirement,college,{...reserve,linked:''},rule('pool','',100000),rule('mortgage','loan',10000,{lump:70000,renewal:5}),rule('reserve','em',20000,{linked:''}),rule('goal','goal',15000),rule('retire','ret',10000,{shock:2})])
test('4.7 new contributions and one-time lump sums stay separate from the monthly limit and short-term forecast',()=>{
 const s=structuredClone(full)
 s.finance.items.push({kind:'insights',monthly:80000,reduce:7000,floor:0,days:30,exclude:[]})
 const b=ui(s,'wlOverview()')
 assert.equal(b.total,117000)
 assert.equal(b.left,-17000)
 assert.equal(b.lump,70000)
 assert.equal(ui(s,'miOverviewData().f.items.length'),0)
})
test('4.7 preview recalculates each category before saving and leaves inputs untouched',()=>{
 for(const change of [study,pool,{area:'retire',source:'ret',amount:'150',shock:'2'},{area:'mortgage',source:'loan',amount:'150',lump:1000,renewal:'4'},{area:'reserve',source:'em',amount:40},{area:'goal',source:'goal',amount:55}]){
  const s=structuredClone(full)
  const update={...change,...(change===study?{title:'Other fund'}:{})}
  const [before,p,after]=ui(s,'const c=wlValidate(change,finItems(),today());[wlOverview().total,wlPreview(change.area,c,wlOverview(c)),wlOverview().total]',now,{change:update})
  assert.match(p,/Monthly plan preview/)
  assert.doesNotMatch(p,/NaN|undefined/)
  assert.equal(before,after)
 }
})
test('4.7 renders all views and escapes plan nicknames, including empty and populated states',()=>{
 for(const s of [mock(),full,mock([{...college,title:'<img onerror="x">'}])]){
  const pages=ui(s,'wlTabs.map(t=>{wlTab=t;return fmPage()})')
  assert.equal(pages.length,5)
  for(const p of pages){
   assert.match(p,/Family wealth/)
   assert.doesNotMatch(p,/undefined|NaN|\[object Object\]|<img onerror/)
  }
 }
})
test('4.7 exports all views, prefixes spreadsheet formulas and includes every mortgage payment',()=>{
 const s=structuredClone(full)
 s.finance.items[3].title='=1+2'
 const pages=ui(s,'let file;downloadFile=(n,s)=>file=s;wlTabs.map(t=>{wlTab=t;wlExport(wlOverview());return file})')
 assert.match(pages[1],/"'=1\+2"/)
 assert.match(pages[3],/Cumulative interest/)
 assert.match(pages[3],/2036-12-31/)
 assert.match(pages[4],/Getaway/)
 for(const p of pages)assert.doesNotMatch(p,/undefined|NaN/)
})
test('4.7 milestones are chronological, exclude completed goals and suppress renewals after early payoff',()=>{
 const dates=ui(full,'wlMilestones(wlOverview())')
 const months=dates.map(x=>x.month)
 assert.deepEqual(months,[...months].sort())
 assert.ok(dates.some(d=>d.description==='Renewal'))
 assert.ok(dates.some(d=>d.month==='2027-12'&&d.title==='School'))
 assert.deepEqual(ui(mock([home,rule('mortgage','loan',0,{lump:home.amount}),{...holiday,initial:holiday.target}]),'wlMilestones(wlOverview())'),[])
})
test('4.7 restoring after another plan uses the same RESP requires choosing a new source',async()=>{
 const {call}=instance()
 const {id:linked}=ok(await send(call,resp))
 const {id}=ok(await send(call,{...study,linked}))
 ok(await send(call,{id,area:'archive'}))
 ok(await send(call,{...study,linked,title:'Second plan'}))
 assert.equal((await send(call,{id,area:'restore'})).status,400)
 const fields=ui(await call(),"wlFields('restore',finItems().find(i=>i.archived).id)")
 assert.match(fields[1],/Separate balance/)
 ok(await send(call,{...study,id,area:'restore',linked:'',cash:1000}))
 const s=await call()
 assert.equal(ui(s,'wlOverview().studies.length'),2)
 assert.deepEqual(ui(s,'wlOverview().studies.map(a=>a.capital).sort((x,y)=>x-y)'),[100000,1000000])
})
test('4.7 preview for the same plan can be safely dismissed and reviewed again',()=>{
 const result=ui(full,`
 const box={innerHTML:'old'},buttons={innerHTML:'Save plan'};
 let focused=false;
 const form={reviewed:'old',querySelector(q){return q==='#wl-response'?box:q==='#wl-buttons'?buttons:{focus(){focused=true}}}};
 wlAct('back',{form,dataset:{}});
 [form.reviewed,box.innerHTML,buttons.innerHTML,focused]`)
 assert.equal(result[0],null)
 assert.equal(result[1],'')
 assert.match(result[2],/Preview plan/)
 assert.ok(result[3])
})
