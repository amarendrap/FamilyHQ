import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const mod=n=>readFileSync('web/'+n+'.js','utf8')
const client=['release','planner','planforms','finance','moneyui','app'].map(mod).join('\n')
const receipt={action:'income',title:'Sample deposit',amount:'850.05',date:'2024-02-15'}
const schedule={action:'schedule',kind:'allowance',title:'Sample',amount:'20.75',due:'2024-01-31',repeat:'Monthly'}
const budget={action:'budget',month:'2024-02',limit:'850',opening:'100',lines:[{name:'Utilities',amount:'50'},{name:'Allowance',amount:'42'}]}
const goal={action:'goal',title:'Travel',target:'3000',initial:'200.00',due:'2025-04-30'}
function household(){
 const {call,sql,objects}=instance();
 const state=async user=>call('state',undefined,{user});
 const send=async(data,user='owner',version)=>call('finance',data,{version:version??(await state(user)).finance?.version??'0',user});
 const grant=async(name,role)=>call('members',{email:name+'@example.test',name,role});
 return {call,sql,objects,state,send,grant}
}
function run(state,code,date='2024-02-22'){
 const ctx={state,today:()=>date,document:{addEventListener(){}},done:r=>['Paid','Cancelled','Done'].includes(r.status),allowed:()=>true,
 md:m=>[m,m],modules:[['expenses','Expenses'],['utilities','Utilities']],reportPeriod:'Monthly',downloadFile:(name,value)=>{ctx.csv=value}}
 const app=mod('app')
 const src=readFileSync('outlook.js','utf8')+'\n'+mod('outlook')+'\n'+mod('outlook-ui')+'\n'+mod('release')+'\n'+mod('planner')+'\n'+mod('finance')+'\n'+mod('moneyui')+'\n'+app.slice(app.indexOf('function csvValue'),app.indexOf('async function act'))
 runInNewContext(src+'\n'+code,ctx)
 return JSON.parse(JSON.stringify(ctx.result))
}
test('3.2 client compiles as one script and all adult finance tabs render',async()=>{
 assert.doesNotThrow(()=>new Function(client))
 const {state,send}=household();await send(receipt);await send(goal);await send(schedule);await send(budget)
 const app=mod('app')
 const chunk=app.slice(app.indexOf('const esc='),app.indexOf('const today='))+app.slice(app.indexOf('const money='),app.indexOf('const sorted='))+app.slice(app.indexOf('const button='),app.indexOf('const empty='))+app.slice(app.indexOf('function intro('),app.indexOf('function stat('))+app.slice(app.indexOf('function options('),app.indexOf('function filters('))
 const pages=run(await state(),chunk+';const formatDate=d=>d;result=finTabs.map(t=>{finTab=t;return fmPage()})')
 assert.equal(pages.length,6)
 for(const p of pages){assert.ok(p.includes('Family finances'));assert.doesNotMatch(p,/NaN|undefined|\[object Object\]/)}
})
test('Only administrators and adults can see finance data, write from same origin, or open payout history',async()=>{
 const {call,state,grant,send,sql}=household();await grant('parent','adult')
 assert.equal((await send(receipt,'parent')).status,200)
 assert.ok(!sql.prepare('SELECT body FROM money_items').get().body.includes(receipt.title))
 for(const role of ['member','viewer']){
  await grant(role,role)
  assert.equal((await send(receipt,role)).status,403)
  const s=await state(role)
  assert.equal(s.finance,undefined);assert.equal(s.payments.length,0);assert.ok(!JSON.stringify(s).includes(receipt.title))
 }
 assert.equal((await call('finance',receipt,{version:'1',origin:'https://other.test'})).status,403)
 assert.equal((await call('finance',receipt,{user:''})).status,401)
 assert.equal((await call('planner/save',{items:[{module:'finance',title:'Private'}]})).status,403)
 assert.equal((await call('settings',{currency:'USD'},{method:'PUT'})).status,409)
})
test('Budget validates zeros, duplicate categories, bad dates, negative and fractional cents',async()=>{
 const {send,state}=household()
 for(const a of [{...budget,month:'2023-13'},{...budget,lines:[...budget.lines,{name:' utilities ',amount:20}]},{...receipt,amount:'10.789'},{...receipt,amount:'-1'},{...receipt,date:'2024-02-31'},{...receipt,date:'2099-01-01'},{...schedule,repeat:'Never'}])assert.equal((await send(a)).status,400)
 assert.equal((await state()).finance.items.length,0)
 await send(budget)
 await send({...budget,limit:'0',opening:'',lines:[]})
 const f=(await state()).finance;assert.equal(f.items.length,1);assert.equal(f.items[0].limit,0);assert.equal(f.items[0].opening,null)
})
test('Two sessions cannot double-post. Allowance books one expense, respects corrections, advances at month end',async()=>{
 const {send,call,state,grant}=household();const parent=await send(schedule)
 const pay={action:'settle',id:parent.id,scheduled:schedule.due,date:'2024-02-01',amount:'20.75'}
 assert.equal((await send(pay,'owner','1')).status,200)
 assert.equal((await send(pay,'owner','1')).status,409)
 assert.equal((await send(pay)).status,409)
 const s=await state();assert.equal(s.payments.length,1);assert.equal(s.payments[0].cents,2075)
 assert.equal(s.finance.items.find(x=>x.id===parent.id).due,'2024-02-29')
 assert.equal((await call('payments/'+s.payments[0].id+'/correct',{amount:'18.50',previous:2075,reason:'Correction'})).status,200)
 assert.equal((await send({action:'skip',id:parent.id,scheduled:'2024-02-29'})).status,200)
 const t=await state();assert.equal(t.finance.items.find(x=>x.id===parent.id).due,'2024-03-31')
 const report=run(t,"const s=finSummary('2024-02');result=[s.paid,finSum(fmPaid(s)),paidTotal('Monthly')]")
 assert.deepEqual(report,[1850,1850,18.5])
 await grant('sam','member');const child=await state('sam');assert.equal(child.records.length,0);assert.equal(child.activity.length,0)
})
test('Goal transfers are separate from expenses and income, including backdated reversals',async()=>{
 const {send,state}=household();const id=(await send(goal)).id
 const add={action:'transfer',id,direction:'add',date:'2024-02-15',amount:'100.01'}
 const added=await send(add)
 const withdraw={...add,direction:'withdraw',amount:'275'}
 assert.equal((await send({...withdraw,date:'2024-02-14'})).status,400)
 const w=await send(withdraw)
 assert.equal(w.status,200);assert.equal((await send({action:'void',id:added.id,reason:'Wrong entry'})).status,400)
 assert.equal((await send({action:'void',id:w.id,reason:'Reversal'})).status,200)
 const out=run(await state(),"const s=finSummary('2024-02');result=[goalStatus(finItems()[0]).balance,s.paid,s.income,s.saved,s.available]")
 assert.deepEqual(out,[30001,0,0,10001,-10001])
})
test('Biweekly paydays are projected, confirmed once, skipped or paused without phantom income',async()=>{
 const {state,send}=household()
 const {id}=await send({...schedule,kind:'payday',repeat:'Every two weeks',amount:'900',due:'2024-02-01'})
 const calc=async()=>run(await state(),"const s=finSummary('2024-02');result=[s.income,s.futureIn,s.forecast]")
 assert.deepEqual(await calc(),[0,270000,270000])
 assert.equal((await send({action:'settle',id,date:'2024-02-02',scheduled:'2024-02-01',amount:'880'})).status,200)
 assert.deepEqual(await calc(),[88000,180000,268000])
 await send({action:'skip',id,scheduled:'2024-02-15'})
 assert.deepEqual(await calc(),[88000,90000,178000])
 await send({action:'pause',id});assert.deepEqual(await calc(),[88000,0,88000])
 await send({action:'pause',id});assert.deepEqual(await calc(),[88000,90000,178000])
})
test('Monthly spending preserves payment category, handles recurring estimates and reconciles both CSVs',async()=>{
 const {call,state,send}=household();await send(budget);await send(receipt)
 const a=await call('records',{module:'expenses',category:'Power',title:'Power bill',status:'Paid',amount:'43.26',paidOn:'2024-02-03',due:'2024-01-31',repeat:'Monthly'})
 const r=(await state()).records[0]
 assert.equal((await call('records/'+a.id,{...r,category:'Utilities'},{method:'PUT',version:r.updatedAt})).status,200)
 const s=await state()
 const summary=run(s,"result=finSummary('2024-02')")
 assert.equal(summary.paid,4326);assert.equal(summary.futureOut,4326);assert.equal(summary.net,80679)
 assert.equal(summary.categories.find(x=>x.name==='Power').spent,4326)
 assert.equal(summary.categories.find(x=>x.name==='Utilities').pending,4326)
 assert.equal(summary.forecast,76353)
 const csv=run(s,"reportCSV();const report=csv;financeCSV();result=[report,csv]")
 for(const text of csv){assert.ok(text.includes('806.79'));assert.ok(text.includes('850.05'))}
})
test('Encrypted backup restores missing finance entries and rejects tampered revisions',async()=>{
 const {call,state,sql,send,objects}=household()
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 await send(goal);await call('recovery/backup',{})
 const id=(await call('recovery')).backups.find(x=>x.kind==='manual').id
 const prefix='recovery/'+id+'/'
 sql.exec('DELETE FROM money_items')
 const {summary}=await call(prefix+'preview',{},{token});assert.equal(summary.money_items,1)
 assert.equal((await call(prefix+'restore',{confirm:id,counts:summary},{token})).status,200)
 assert.equal((await state()).finance.items[0].title,goal.title)
 const v=sql.prepare('SELECT id,body FROM money_items').get()
 sql.prepare('UPDATE money_items SET revision=revision+1 WHERE id=?').run(v.id)
 assert.equal((await state()).status,422)
})
test('A pre-3.2 encrypted backup can still be previewed and restored without clearing new budgets',async()=>{
 const {call,sql,env,objects}=instance()
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 const old={records:[{id:crypto.randomUUID(),module:'home',data:JSON.stringify({title:'Check filter',status:'Planned'}),updated_at:'2025-02-01',created_at:'2025-02-01'}],settings:[],payments:[],activity:[],files:[]}
 const crypt=new Function(readFileSync('worker/security.js','utf8')+'\nreturn crypt')()
 const id=crypto.randomUUID(),path='backups/'+id
 const sealed=await crypt({env},'backup:'+id,new TextEncoder().encode(JSON.stringify(old)))
 objects.set(path,sealed.buffer)
 sql.prepare("INSERT INTO backups VALUES (?,'manual','2025-02-01','2025-02-01',1,0,?)").run(id,path)
 await call('finance',budget,{version:'0'})
 const prefix='recovery/'+id+'/'
 const {summary}=await call(prefix+'preview',{},{token})
 assert.equal(summary.records,1);assert.equal(summary.money_items,0);assert.equal(summary.payment_categories,0)
 assert.equal((await call(prefix+'restore',{confirm:id,counts:summary},{token})).status,200)
 const s=await call()
 assert.equal(s.finance.items[0].limit,85000)
 assert.equal(s.records[0].title,'Check filter')
})
test('New households have no sample money and a 3.1 bill keeps its category when the next bill is edited',async()=>{
 const {state,call,sql}=household()
 const empty=await state()
 assert.deepEqual(empty.finance,{version:'0',items:[]})
 assert.equal(run(empty,"result=finSummary('2024-02')").limit,null)
 await call('records',{module:'expenses',title:'Old category',amount:'35',category:'Family',due:'2024-01-01',paidOn:'2024-01-01',repeat:'Monthly',status:'Paid'})
 sql.exec('DELETE FROM payment_categories')
 const rec=(await state()).records[0]
 await call('records/'+rec.id,{...rec,category:'Education'},{method:'PUT',version:rec.updatedAt})
 assert.equal((await state()).payments[0].category,'Family')
})
test('One-time allowances close and cannot produce a second payment. Income reversals keep the original history',async()=>{
 const {send,state}=household()
 const plan=await send({...schedule,repeat:'Once'})
 const payout={action:'settle',id:plan.id,date:schedule.due,scheduled:schedule.due,amount:'15'}
 assert.equal((await send(payout)).status,200)
 assert.equal((await send(payout)).status,409)
 const item=await send(receipt)
 assert.equal((await send({action:'void',id:item.id,reason:'Duplicate deposit'})).status,200)
 const s=await state()
 assert.equal(s.payments.length,1)
 const feb=run(s,"result=finSummary('2024-02')")
 assert.equal(feb.income,0);assert.equal(feb.lines[0].voided,true)
 assert.equal(feb.futureOut,0)
})
