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
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="today";\n'+expr,ctx)))
}
const ok=r=>assert.equal(r.status,200,r.error)
const week=ui('pdMonday(day)',{},{day:date})
const path='my-day/'+week
async function setup(){
 const z=instance(),state=await z.call();ok(state)
 const read=(user='owner',w=week)=>z.call('my-day/'+w,undefined,{user})
 const send=async (x,user='owner',opt={})=>{
  const w=x.date?ui('pdMonday(day)',{},{day:x.date}):week
  return z.call('my-day/'+w,{date,...x},{user,version:String((await read(user,w)).revision),...opt})
 }
 const invite=async role=>{ok(await z.call('members',{name:role,email:role+'@example.test',role}));ok(await z.call('state',undefined,{user:role}))}
 return {...z,read,send,invite,state}
}
const render=(expr,s,data)=>ui('page="myday";pdWeek=book;pdSelected=sel;'+expr,s,{book:data,sel:date})
test('My day renders all nine panels and opens without writing a starter plan',async()=>{
 const {state,sql,read}=await setup()
 const book=await read();ok(book)
 const view=render('shell(pdView())',state,book)
 for(const title of ['Today’s tasks','Today’s goal','Water','Mood','This week','Habit tracker','Top 3','Self-care','Notes','Use starter plan'])assert.ok(view.includes(title),title)
 assert.equal(render('pdModel().list.length',state,book),0)
 assert.equal(sql.prepare('SELECT count(*) n FROM daybook_weeks').get().n,0)
 assert.equal(render('pdLanding()',state,book),'myday')
 for(const [start,target] of [['dashboard','dashboard'],['today','today'],['myday','myday']]){
  state.reminders.home={start}
  assert.equal(render('pdLanding()',state,book),target)
 }
})
test('Personal entries are encrypted and isolated even from household admins',async()=>{
 const {invite,send,read,call,sql}=await setup()
 for(const role of ['adult','member','viewer','teen'])await invite(role)
 ok(await send({action:'note',text:'Private violet journal',owner_id:'owner'},'adult'))
 assert.equal((await read('adult')).days[date].note,'Private violet journal')
 assert.equal((await read('owner')).revision,0)
 assert.equal((await read('member')).revision,0)
 assert.ok(!JSON.stringify(await call()).includes('Private violet journal'))
 assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM daybook_weeks').all()).includes('Private violet journal'))
 for(const user of ['viewer','teen']){
  assert.equal((await read(user)).status,403)
  assert.equal((await call(path,{date,action:'starter'},{user,version:'0'})).status,403)
 }
 assert.equal((await send({action:'starter'},'owner',{origin:'https://untrusted.test'})).status,403)
})
test('Check-ins survive a fresh read, cannot be backdated into a different week or overwritten from an old tab',async()=>{
 const {read,send,call}=await setup()
 ok(await send({action:'water',value:8}))
 assert.equal((await send({action:'water',value:4},'owner',{version:'0'})).status,409)
 ok(await send({action:'mood',value:'Good'}))
 ok(await send({action:'habit',index:2}))
 ok(await send({action:'care',index:0}))
 const book=await read()
 assert.deepEqual(book.days[date],{water:8,mood:'Good',habit:4,care:1})
 assert.equal((await call(path,{action:'water',date:d(-7),value:5},{version:'4'})).status,400)
 for(const invalid of [{action:'habit',index:5},{action:'care',index:-1},{action:'water',value:9},{action:'water',value:2.3},{action:'mood',value:'unknown'},{action:'check',date:d(1)},{action:'habit',date:d(1),index:0}]){
  assert.equal((await send(invalid)).status,400,JSON.stringify(invalid))
 }
 ok(await send({action:'care',index:0}))
 assert.equal((await read()).days[date].care,0)
})
test('Private tasks can be added, pinned, timed, checked, edited, reopened and deleted',async()=>{
 const {state,send,read}=await setup()
 const task={action:'task',title:'Read on the porch',time:'16:00',minutes:30,pin:true}
 const added=await send(task);ok(added)
 const id=added.days[date].tasks[0].id
 assert.equal(render('pdModel().top[0].title',state,added),task.title)
 ok(await send({...task,title:'Call home',time:'',minutes:15,pin:false}))
 ok(await send({action:'check',id}))
 const current=render('pdModel()',state,await read())
 assert.equal(current.total,45);assert.equal(current.minutes,30);assert.equal(current.progress,2/3)
 ok(await send({...task,id,minutes:0}))
 assert.equal(render('pdModel().count',state,await read()),1)
 ok(await send({action:'check',id}))
 assert.equal(render('pdModel().count',state,await read()),0)
 ok(await send({action:'remove',id}))
 assert.equal(render('pdModel().top.length',state,await read()),0)
 assert.equal((await send({action:'remove',id})).status,409)
 const form=render('let out;modalOpen=(t,body)=>{out=body};pdTaskForm();out',state,added)
 assert.doesNotMatch(form,/name="id"/)
 assert.match(form,/name="taskId"/)
 assert.match(form,/id="pd-task"/)
})
test('Starter plan is opt-in and private, text is escaped, and priorities point to valid tasks',async()=>{
 const {state,send,read,call}=await setup()
 const starter=await send({action:'starter'});ok(starter)
 const list=render('pdModel().list',state,starter)
 assert.equal(list.length,7)
 assert.equal((await send({action:'starter'})).status,400)
 const refs=list.slice(0,3).map(t=>t.ref)
 ok(await send({action:'priorities',refs}))
 assert.equal((await send({action:'priorities',refs:[refs[0],refs[0]]})).status,400)
 assert.equal((await send({action:'priorities',refs:refs.concat(list[3].ref)})).status,400)
 ok(await send({action:'note',text:'<img src=x onerror=alert(9)>'}))
 ok(await send({action:'goal',text:'Call home & read'}))
 const view=render('pdView()',state,await read())
 assert.ok(view.includes('&lt;img'));assert.ok(view.includes('Call home &amp; read'))
 assert.equal((await call()).records.length,0)
})
test('Calendar weeks start Monday, inherit preferences, and keep all check-ins separate',async()=>{
 const {read,send}=await setup()
 const cfg=(await read()).config
 cfg.habits[0]='Stretch';cfg.cups=10
 ok(await send({action:'config',...cfg}))
 ok(await send({action:'water',value:9}))
 assert.equal((await send({action:'config',...cfg,cups:5})).status,400)
 const next=await read('owner',ui('pdMonday(day)',{},{day:d(7)}))
 assert.deepEqual(next.config,cfg);assert.equal(next.revision,0);assert.deepEqual(next.days,{})
 assert.equal(ui('pdMonday("2027-01-03")'),'2026-12-28')
 assert.equal(ui('pdMonday("2027-03-14")'),'2027-03-08')
})
test('Completing a recurring agenda task keeps its finished occurrence on the correct day',async()=>{
 const {call,read,send}=await setup()
 ok(await call('records',{title:'Daily walk',module:'routines',duration:'40',repeat:'Daily',due:date}))
 let state=await call()
 const r=state.records.find(r=>r.title==='Daily walk')
 const row=render('pdModel().list[0]',state,await read())
 assert.equal(row.checkable,true)
 ok(await send({action:'priorities',refs:[row.ref]}))
 ok(await call('records/'+r.id+'/complete',{}, {version:r.updatedAt}))
 state=await call()
 const model=render('pdModel()',state,await read())
 assert.equal(model.list.length,1);assert.equal(model.top[0].done,true);assert.equal(model.progress,1)
 assert.equal(state.records.find(x=>x.id===r.id).due,d(1))
})
