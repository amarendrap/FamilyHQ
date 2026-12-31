import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const fixture=instance(),html=await(await fixture.app.fetch(new Request('https://example.test/'),fixture.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'}),dow=new Date(date+'T12:00Z').getUTCDay()
const offset=n=>new Date(Date.parse(date)+n*864e5).toISOString().slice(0,10)
function ui(expr,data={},extra={}){return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="habits";\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra})))}
const week=ui('pdMonday(d)',{},{d:date})
async function setup(){
 const z=instance();await z.call()
 const read=(user='owner')=>z.call('habits?week='+week,undefined,{user})
 const send=async (b,user='owner',options={})=>z.call('habits',b,{user,version:String((await read(user)).revision),...options});
 const invite=async role=>{await z.call('members',{name:role,email:role+'@example.test',role});await z.call('state',undefined,{user:role})}
 return {...z,read,send,invite}
}
const base={action:'add',title:'Evening reset',category:'Home',days:[dow]}
test('Custom habits are encrypted, owner-isolated and absent from shared state',async()=>{
 const {call,read,send,invite,sql}=await setup()
 for(const role of ['adult','member','viewer','teen'])await invite(role)
 assert.equal((await send(base)).status,200);assert.equal((await send({...base,title:'Adult private goal'},'adult')).status,200)
 const personal=await read();assert.equal(personal.habits.length,1);assert.equal(personal.habits[0].title,base.title)
 assert.equal((await read('adult')).habits[0].title,'Adult private goal');assert.equal((await read('member')).habits.length,0)
 for(const role of ['viewer','teen'])assert.equal((await read(role)).status,403)
 assert.doesNotMatch(JSON.stringify(await call()),/Evening reset|Adult private goal/)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM habit_profiles').all()),/Evening reset|Adult private goal/)
 assert.equal((await send(base,'owner',{origin:'https://others.test'})).status,403)
})
test('Scheduled check-ins are idempotent, stale-protected, future and pre-start dates rejected',async()=>{
 const {read,send}=await setup();await send(base);const r=await read(),id=r.habits[0].id
 assert.equal((await send({action:'check',id,date,checked:true})).status,200)
 assert.equal((await send({action:'check',id,date,checked:true})).status,200)
 assert.deepEqual((await read()).checks[id],{[date]:true})
 assert.equal((await send({action:'check',id,date,checked:false},'owner',{version:String(r.revision)})).status,409)
 for(const d of [offset(-1),offset(1),'2026-02-30'])assert.equal((await send({action:'check',id,date:d,checked:true})).status,400)
 assert.equal((await send({action:'check',id,date,checked:false})).status,200)
 assert.deepEqual((await read()).checks[id],{})
})
test('Schedule edits and archiving preserve prior check-ins and use tomorrow as effective date',async()=>{
 const {read,send}=await setup();await send(base);let r=await read(),id=r.habits[0].id
 await send({action:'check',id,date,checked:true})
 assert.equal((await send({action:'edit',id,title:'Evening reset revised',category:'Home',days:[(dow+1)%7]})).status,200)
 r=await read();assert.equal(r.habits[0].rules.length,2);assert.equal(r.habits[0].rules[1].from,offset(1));assert.equal(r.checks[id][date],true)
 assert.equal((await send({action:'archive',id})).status,200)
 r=await read();assert.equal(r.habits[0].archived,offset(1));assert.equal(r.checks[id][date],true)
 assert.equal((await send({action:'edit',id,title:'Changed',category:'Home',days:[dow]})).status,400)
 for(const x of [[],[0,0],[8],['1']])assert.equal((await send({...base,days:x})).status,400)
})
test('Existing My Day tracker checkmarks and water values are projected without unrelated data',async()=>{
 const {read,call}=await setup(),route='my-day/'+week
 for(const change of [{action:'habit',index:2},{action:'care',index:1},{action:'water',value:3},{action:'note',text:'Private diary note'}]){
  const book=await call(route);assert.equal((await call(route,{...change,date},{version:String(book.revision)})).status,200)
 }
 const r=await read();assert.equal(r.weeks.length,4);assert.deepEqual(r.weeks.at(-1).days[date],{water:3,habit:4,care:2})
 assert.doesNotMatch(JSON.stringify(r),/Private diary note/)
 assert.equal((await call('habits?week='+offset(1))).status,400)
})
test('Consistency excludes rest days, future days and days before creation; streak skips rest days',()=>{
 const h={id:'a',title:'Test',start:'2026-12-21',rules:[{from:'2026-12-21',days:[1,3,5]}]};
 const checks={a:{'2026-12-21':true,'2026-12-23':true}}
 const v=ui('htWeekStats([h],checks,"2026-12-21","2026-12-24")',{},{h,checks})
 assert.equal(v.expected,2);assert.equal(v.done,2);assert.equal(v.percent,100);assert.equal(v.per[0].scheduled,3)
 assert.equal(ui('htStreak(h,checks,"2026-12-25")',{},{h,checks}),2)
 assert.equal(ui('htStreak(h,checks,"2026-12-26")',{},{h,checks}),0)
 const h2={...h,start:'2026-12-23'}
 assert.equal(ui('htWeekStats([h],checks,"2026-12-21","2026-12-24").expected',{},{h:h2,checks}),1)
})
test('Four screens render, custom labels escaped, shared routine panel never exposes private data',async()=>{
 const {call,read,send}=await setup();await send({...base,title:'<img onerror=bad>'})
 const s=await call(),data=await read()
 for(const tab of ['Weekly check-in','Progress','Habit library','Shared routines']){
  const markup=ui('htData=book;htTab=tab;htView()',s,{book:data,tab})
  assert.match(markup,/Habits &amp; routines/);assert.doesNotMatch(markup,/<img onerror/)
 }
 assert.match(ui('htData=book;htView()',s,{book:data}),/&lt;img onerror=bad&gt;/)
 assert.match(ui('htData=book;htTab="Habit library";htView()',s,{book:data}),/Suggested habits/)
 assert.doesNotMatch(ui('htData=book;htTab="Shared routines";htView()',s,{book:data}),/onerror=bad/)
})
