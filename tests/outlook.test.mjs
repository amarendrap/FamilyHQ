import {instance} from './fixture.mjs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import test from 'node:test'
const f0=instance()
const html=await (await f0.app.fetch(new Request('https://example.test/'),f0.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0]
const client=script.slice(0,script.lastIndexOf('(async()=>{try{await refresh();'))
function web(state,expr,extra={}){
 const ctx={document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},data:state,...extra};
 const value=runInNewContext(client+'\nstate=data; localToday=()=>"2026-12-26";\n'+expr,ctx);
 return JSON.parse(JSON.stringify(value))
}
function fixture(){
 const f=instance(),state=async user=>f.call('state',undefined,{user});
 const send=async(body,version,user='owner')=>f.call('finance',{action:'outlook',...body},{version:version??(await state()).finance.version,user});
 return {...f,state,send}
}
const date='2025-02-01';
const account={kind:'account',title:'Private TFSA',type:'TFSA',amount:'2150.05',date,year:2026,target:'2000',contributed:200};
const mortgage={kind:'mortgage',title:'Loan',date,amount:1200,rate:0,months:12,extra:0,due:'2026-12-31',renew:'2027-11-30',include:true};
const policy={kind:'policy',title:'Example offer',group:'Vehicle',mode:'Quote',renew:'2026-12-29',amount:150,cycle:'Monthly',coverage:20000,deductible:500,include:'on'};
const retire={kind:'retire',age:50,target:60,end:85,capital:50000,save:200,spend:2000,pension:1000,pensionAge:65,growth:2,inflation:2};
const buy={kind:'buy',title:'Van',price:60000,down:0,rate:0,months:60,running:150,room:1250};
const expense={type:'Expense',title:'Sample store',amount:'10.36',category:'Groceries',date};
const income={type:'Income',title:'Payroll',amount:2600,date};
const imp=(...lines)=>({action:'import',lines});
test('3.7 bundle compiles and all six sections render without invented balances',async()=>{
 assert.doesNotThrow(()=>new Function(script))
 const s=await fixture().state()
 const pages=web(s,"finTab='Planning';olSections.map(t=>{olTab=t;return fmPage()})")
 assert.equal(pages.length,6);assert.match(pages[0],/Add a balance/);assert.doesNotMatch(pages.join(''),/NaN|undefined|object Object/)
})
test('Financial plans are encrypted. Viewers and members cannot read or post them',async()=>{
 const {state,call,send,sql}=fixture()
 await send(account)
 assert.doesNotMatch(sql.prepare('SELECT body FROM money_items').get().body,/Private TFSA/)
 for(const role of ['member','viewer','adult']){
  await call('members',{role,name:role,email:role+'@example.test'})
  const s=await state(role);assert.equal(JSON.stringify(s).includes('Private TFSA'),role==='adult')
  if(role!=='adult'){
   assert.equal((await send(mortgage,'1',role)).status,403)
   assert.equal((await send(imp(income),'1',role)).status,403)
  }
 }
 assert.equal((await send(mortgage,'1','adult')).status,200)
 assert.equal((await call('finance',{action:'outlook',...buy},{origin:'https://elsewhere.test',version:'2'})).status,403)
})
test('Accounts, mortgage and goals stay distinct. Archiving and restoring update net worth',async()=>{
 const {state,send}=fixture()
 await send(account);await send({action:'goal',title:'Trip',initial:20,target:500})
 const m=await send(mortgage);const value=async()=>web(await state(),'olWorth().net')
 assert.equal(await value(),95005)
 assert.equal((await send({action:'archivePlan',id:m.id},'2')).status,409)
 await send({action:'archivePlan',id:m.id});assert.equal(await value(),215005)
 await send({action:'archivePlan',id:m.id});assert.equal(await value(),95005)
 assert.equal((await state()).payments.length,0)
})
test('All four registered types validate contributions, zero balances and duplicate labels',async()=>{
 const {send,state}=fixture()
 for(const type of ['TFSA','RRSP','FHSA','RESP'])assert.equal((await send({...account,title:type,type,amount:0,target:''})).status,200)
 assert.equal((await send({...account,title:'tfsa'})).status,409)
 assert.equal((await send({...account,contributed:-1})).status,400)
 assert.equal(web(await state(),'olWorth().net'),0)
})
test('Server rejects invalid plan dates, down payments, rates and age order',async()=>{
 const {send,state}=fixture()
 for(const r of [{...retire,target:49},{...retire,end:60},{...buy,down:61000},{...buy,months:1.1},{...mortgage,rate:'NaN'},{...account,date:'2099-12-01'},{...account,year:0},{...account,kind:'income'},{...account,kind:['account']},{kind:'reserve',linked:'invalid',essential:1,months:4}])assert.equal((await send(r)).status,400)
 assert.equal((await state()).finance.items.length,0)
})
test('Linked emergency fund reflects transfers and does not manufacture another asset',async()=>{
 const {send,state}=fixture()
 const g=await send({action:'goal',title:'Fund',initial:300,target:1000})
 await send({kind:'reserve',linked:g.id,essential:100,months:5})
 await send({action:'transfer',date,id:g.id,amount:100,direction:'add'})
 assert.deepEqual(web(await state(),"const f=olFund(olOne('reserve'));[f.months,f.gap,olWorth().net]"),[4,10000,0])
})
test('Forecast rolls into next year and separates actuals, schedules, and one-time assumptions',async()=>{
 const {send,state}=fixture()
 await send({action:'income',date:'2026-12-01',title:'Paid',amount:50})
 await send({action:'budget',month:'2026-12',opening:1000,limit:'',lines:[]})
 await send({kind:'forecast',otherIn:100,otherOut:25,save:10,month:'2027-01',oneIn:0,oneOut:300})
 await send({action:'schedule',kind:'payday',title:'Schedule',amount:200,repeat:'Monthly',due:'2026-12-31'})
 await send(mortgage);await send(policy)
 const f=web(await state(),'olForecast()')
 assert.equal(f.months.length,12);assert.equal(f.months[0].running,115000);assert.equal(f.months[1].net,-13500)
 assert.equal(f.months[2].planned[0].date,'2027-02-28');assert.equal(f.months[11].period,'2027-11')
 assert.equal(f.months[0].contracts.length,1);assert.equal(f.low.period,'2027-01')
 assert.equal(web(await state(),"finSummary('2026-12').paid"),0)
})
test('Goal pace in forecast stops at exact target, quotes and inactive contracts excluded',async()=>{
 const {send,state}=fixture()
 await send({action:'goal',title:'Trip',initial:0,target:10,due:'2027-02-01'})
 await send(policy);await send({kind:'subscription',title:'Stream',cycle:'Monthly',amount:25,due:'2026-12-31',decision:'Review'})
 assert.deepEqual(web(await state(),'olForecast({goals:true}).months.slice(0,4).map(x=>x.net)'),[-334,-334,-332,0])
})
test('Canadian fixed-rate projection reconciles principal, interest, zero rate and accelerated payoff',async()=>{
 const s=await fixture().state()
 const results=web(s,"const a=olLoan(10000000,5,300,0,true),b=olLoan(10000000,5,300,20000,true);[a.payment,a.rows.reduce((n,r)=>n+r.paid-r.cost,0),a.rows.at(-1).balance,b.interest<a.interest,b.rows.length<300,olLoan(120000,0,12).payment]")
 assert.deepEqual(results,[58160,10000000,0,true,true,10000])
})
test('Retirement handles zero real growth and delayed pension, no extra years counted',async()=>{
 const {send,state}=fixture();await send(retire)
 const x=web(await state(),"olRetirement(olOne('retire'),60)")
 assert.equal(x.fund,7400000);assert.equal(x.need,36000000);assert.equal(x.short,28600000)
})
test('Vehicle scenario includes running costs and down payment, without posting a transaction',async()=>{
 const {state,send}=fixture();await send(buy);await send({...buy,price:61000,down:1000})
 const s=await state();assert.equal(s.finance.items.length,1)
 const x=web(s,"olBuy(olOne('buy'))")
 assert.equal(x.monthly,115000);assert.equal(x.total,7000000);assert.equal(x.left,10000);assert.equal(s.payments.length,0)
})
test('Subscription and insurance estimates compare annual costs and keep quotes out of cash flow',async()=>{
 const {state,send}=fixture();await send(policy);await send({...policy,mode:'Active',title:'Existing',due:'2027-01-01',amount:200})
 await send({kind:'subscription',title:'Streaming',amount:15,cycle:'Monthly',decision:'Consider cancelling',due:'2026-12-27'})
 const s=await state();assert.match(web(s,'olContracts()'),/600\.00 less/);assert.equal(web(s,"olAnnual(olOne('subscription'))"),18000)
 assert.equal(web(s,"rmRows().filter(x=>x.type==='renewal').length"),3)
})
test('Spending alerts require two prior months and apply absolute and relative thresholds',async()=>{
 const lines=[15000,11000,9000].map((amount,i)=>({amount,kind:'Expense',category:'Power',date:'2026-'+(12-i)+'-01'}))
 const f=web(await fixture().state(),'olFlags(lines)',{lines})
 assert.equal(f.flags[0].delta,5000);assert.equal(web(await fixture().state(),'olFlags(lines.slice(0,2)).flags.length',{lines}),0)
})
test('Bank import handles date order, quoted delimiters, strict decimals and transfer warnings',async()=>{
 const rows='Date,Description,Amount\r\n26/11/2026,"Shop, South","(1,050.12)"\r\n25/11/2026,Transfer,250\r\n31/11/2026,T,10\r\n25/11/2026,A,1.225\r\n25/11/2026,Transfer,250'
 const r=web(await fixture().state(),"olParseBank(olCSVRows(raw),{order:'DMY',header:true,date:'0',title:'1',amount:'2',mode:'signed'})",{raw:rows})
 assert.equal(r.invalid,2);assert.equal(r.dupes,1);assert.equal(r.result[0].amount,105012);assert.equal(r.result[0].type,'Expense');assert.equal(r.result[1].caution,true)
})
test('Split debit/credit mapping rejects ambiguous rows and malformed quotes',async()=>{
 const s=await fixture().state(),rows=[['2025-01-01','Debit','15',''],['2025-02-01','Salary','','20'],['2025-03-01','Both','1','2']]
 const r=web(s,"olParseBank(rows,{date:'0',title:'1',debit:'2',credit:'3',mode:'split'})",{rows})
 assert.equal(r.invalid,1);assert.deepEqual(r.result.map(x=>x.type),['Expense','Income'])
 assert.throws(()=>web(s,"olCSVRows(raw)",{raw:'Date,Title,Amount\n2025-01-01,"broken,10'}))
})
test('Imports commit once and integrate with ledger corrections and income reversal',async()=>{
 const {send,state,call}=fixture()
 assert.equal((await send(imp(expense,income))).status,200)
 const s=await state();assert.equal(s.payments.length,1);assert.equal(s.payments[0].cents,1036)
 assert.equal((await send(imp(expense),'0')).status,409)
 assert.equal((await send(imp({...expense,title:' Sample STORE '}))).status,409)
 assert.equal((await call('payments/'+s.payments[0].id+'/correct',{previous:1036,reason:'Correction',amount:9})).status,200)
 assert.equal((await send(imp(expense))).status,409)
 await send({action:'void',id:s.finance.items.find(x=>x.kind==='income').id,reason:'Correction'})
 assert.deepEqual(web(await state(),"const t=finSummary('2025-02');[t.paid,t.income]"),[900,0])
})
test('Import is atomic on invalid, future or duplicate rows and only stores reviewed fields',async()=>{
 const {send,state}=fixture()
 for(const r of [imp(expense,{...income,date:'2099-12-01'}),imp(expense,expense),imp(income,{...expense,amount:-1}),imp()])assert.ok((await send(r)).status>=400)
 const s=await state();assert.equal(s.payments.length,0);assert.equal(s.finance.items.length,0)
 assert.equal((await send(imp(...Array.from({length:40},(_,i)=>({...expense,title:'Item '+i,raw:'UNSAVED'}))))).status,200)
 const after=await state();assert.equal(after.payments.length,40);assert.doesNotMatch(JSON.stringify(after),/UNSAVED/)
})
test('Receipt text matches a final total, ignores subtotals, redacts account-like identifiers',async()=>{
 const raw='Food Market\n2025-03-04\nSUBTOTAL 13.00\nTAX 1.69\nTOTAL $14.69\nSAVINGS TOTAL 50.00'
 const r=web(await fixture().state(),"[olReceiptText(raw),olCleanTitle('Store 9999-9999-9999-9999')]",{raw})
 assert.deepEqual(r,[{title:'Food Market',date:'2025-03-04',totals:[1469]},'Store …'])
})
test('All populated planning sections escape household input and prevent sensitive briefing leaks',async()=>{
 const {send,state}=fixture()
 for(const item of [account,buy,retire,policy,{...mortgage,title:'<script>private</script>'}])assert.equal((await send(item)).status,200)
 const s=await state(),pages=web(s,"finTab='Planning';olSections.map(t=>{olTab=t;return fmPage()}).join('')")
 assert.doesNotMatch(pages,/NaN|undefined|object Object|<script>/);assert.match(pages,/&lt;script&gt;/)
 assert.doesNotMatch(web(s,"rmBrief('Morning')+rmBrief('Evening')+rmBrief('Sunday')"),/Private TFSA|Example offer|<script>/)
})
