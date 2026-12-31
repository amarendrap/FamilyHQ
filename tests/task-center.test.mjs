import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance(),html=await(await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})
const offset=n=>new Date(Date.parse(date)+n*864e5).toISOString().slice(0,10)
function ui(expr,data={},extra={}){return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="task-center";\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra})))}
const monday=d=>ui('pdMonday(d)',{},{d})
const base={action:'task',title:'Private leadership goal',time:'09:00',minutes:30,category:'Career',priority:'High',status:'Waiting'}
const path='task-center?from='+offset(-30)+'&to='+offset(60)
async function setup(){
 const z=instance();await z.call()
 async function send(v,user='owner',d=date){const route='my-day/'+monday(d),book=await z.call(route,undefined,{user});return z.call(route,{date:d,...v},{user,version:String(book.revision)})}
 async function invite(role){await z.call('members',{name:role,role,email:role+'@example.test'});await z.call('state',undefined,{user:role})}
 return {...z,send,invite}
}
test('Task center reads only own tasks, not notes, wellness or household activity',async()=>{
 const {call,send,invite,sql}=await setup()
 await invite('adult');await invite('viewer');await invite('teen')
 await send(base);await send({action:'note',text:'Secret unrelated diary entry'});await send({...base,title:'Adult private task'},'adult')
 const owner=await call(path),adult=await call(path,undefined,{user:'adult'})
 assert.equal(owner.status,200);assert.equal(owner.tasks.length,1);assert.equal(owner.tasks[0].phase,'Waiting')
 assert.equal(adult.tasks[0].title,'Adult private task')
 assert.doesNotMatch(JSON.stringify(owner),/Secret unrelated|Adult private/)
 assert.doesNotMatch(JSON.stringify(await call()),/Private leadership goal/)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM daybook_weeks').all()),/Private leadership goal/)
 for(const user of ['viewer','teen'])assert.equal((await call(path,undefined,{user})).status,403)
 assert.equal((await call('task-center?from=2020-01-01&to=2022-01-01')).status,400)
})
test('Existing My day edits preserve metadata and task status changes respect dates',async()=>{
 const {call,send}=await setup()
 const r=await send(base);const id=r.days[date].tasks[0].id
 await send({action:'task',id,title:'Edited from My day',time:'',minutes:5})
 const t=(await call(path)).tasks[0];assert.equal(t.category,'Career');assert.equal(t.priority,'High');assert.equal(t.phase,'Waiting')
 assert.equal((await send({action:'task-status',id,status:'Done'})).status,200)
 assert.equal((await call(path)).tasks[0].done,true)
 assert.equal((await send({action:'task-status',id,status:'Planned'})).status,200)
 assert.equal((await call(path)).tasks[0].done,false)
 assert.equal((await send({...base,status:'Done'},'owner',offset(1))).status,400)
 assert.equal((await send({...base,priority:'Invalid'})).status,400)
})
test('Atomic cross-week move preserves private entries and rejects stale or invalid moves',async()=>{
 const {call,send}=await setup()
 const a=await send(base);const id=a.days[date].tasks[0].id
 const destination=offset(9);await send({action:'note',text:'Target diary entry'},'owner',destination)
 await send({action:'note',text:'Source diary entry'})
 const src=await call('my-day/'+monday(date)),dst=await call('my-day/'+monday(destination))
 const move={...base,id,from:date,to:destination,targetRevision:dst.revision}
 assert.equal((await call('task-center',move,{version:'0'})).status,409)
 assert.equal((await call('task-center',{...move,targetRevision:0},{version:String(src.revision)})).status,409)
 assert.equal((await call('task-center',move,{version:String(src.revision)})).status,200)
 const list=(await call(path)).tasks;assert.equal(list.length,1);assert.equal(list[0].date,destination);assert.equal(list[0].id,id)
 assert.equal((await call('my-day/'+monday(date))).days[date].note,'Source diary entry')
 assert.equal((await call('my-day/'+monday(destination))).days[destination].note,'Target diary entry')
})
test('Waiting family routines are supported and remain separate from private tasks',async()=>{
 const {call,send}=await setup()
 await send(base)
 const record=await call('records',{module:'routines',title:'Waiting for repair estimate',status:'Waiting',priority:'High',due:offset(-1)})
 assert.equal(record.status,200)
 const s=await call(),priv=(await call(path)).tasks
 const got=ui('tcPrivate=priv;tcMetrics(tcRows(),today())',s,{priv})
 assert.equal(got.open,2);assert.equal(got.high,2);assert.equal(got.waiting,2);assert.equal(got.overdue,1)
 const view=ui('tcPrivate=priv;tcReady=true;tcView()',s,{priv})
 assert.match(view,/Private leadership goal/);assert.match(view,/Waiting for repair estimate/)
 assert.doesNotMatch(ui('tcPrivate=priv;tcReady=true;tcScope="Family";tcView()',s,{priv}),/Private leadership goal/)
 assert.match(ui('tcPrivate=priv;tcReady=true;tcLayout="Board";tcView()',s,{priv}),/tc-board/)
})
test('Viewer cannot see personal data or write controls; task labels escape content',async()=>{
 const {call,send,invite}=await setup();await invite('viewer')
 await send({...base,title:'<img onerror=bad>'})
 const owner=await call(),priv=(await call(path)).tasks,viewer=await call('state',undefined,{user:'viewer'})
 assert.match(ui('tcPrivate=priv;tcReady=true;tcView()',owner,{priv}),/&lt;img onerror=bad&gt;/)
 const view=ui('tcPrivate=priv;tcReady=true;tcView()',viewer,{priv})
 assert.doesNotMatch(view,/img onerror|New personal task|New family task/)
})
