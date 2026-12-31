import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance(),html=await(await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(expr,data={},extra={}){return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="executive";\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra})))}
const shift=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10)
async function setup(){
 const z=instance();await z.call()
 const read=(user='owner',days=7)=>z.call('executive?days='+days+'&year=2027',undefined,{user})
 const source=async(path,b,user='owner')=>z.call(path,b,{user,version:String((await z.call(path,undefined,{user})).revision)})
 const invite=async role=>{await z.call('members',{name:role,email:role+'@example.test',role});await z.call('state',undefined,{user:role})}
 return {...z,read,source,invite}
}
test('Executive score is an equal-weight completion average with missing data and comparable baseline rules',()=>{
 assert.deepEqual(ui('exScore({tasks:{done:1,total:1},focus:{done:0,total:3},habits:{done:0,total:0}})'),{available:['tasks','focus'],score:50})
 assert.equal(ui('exScore({tasks:{done:1,total:1}}).score'),null)
 assert.equal(ui('exComparable({available:["tasks","focus"],score:0},{available:["tasks","habits"],score:80})'),false)
 assert.equal(ui('exComparable({available:["tasks","focus"],score:0},{available:["tasks","focus"],score:80})'),true)
 assert.deepEqual(ui('exSpan("2027-01-03",7)'),{start:'2026-12-28',end:'2027-01-03',days:7,previous:{start:'2026-12-21',end:'2026-12-27',days:7}})
})
test('Executive aggregate is read-only, date-bounded, own-record-only and excludes sensitive contents',async()=>{
 const {read,source,call,invite}=await setup(),a=await read(),at=a.at,week=ui('pdMonday(at)',{},{at})
 assert.equal(a.execution.score,null);assert.equal(a.now.tasks.total,0)
 for(const role of ['adult','member','teen','viewer'])await invite(role)
 for(const role of ['teen','viewer'])assert.equal((await read(role)).status,403)
 assert.equal((await call('executive?days=14')).status,400)
 assert.equal((await call('executive',{action:'edit'})).status,405)
 const task={action:'task',date:at,title:'Confidential task',minutes:25,time:'',status:'Done'}
 assert.equal((await source('my-day/'+week,task)).status,200)
 assert.equal((await source('my-day/'+week,{...task,title:'Other task',status:'Planned'})).status,200)
 assert.equal((await source('my-day/'+week,{...task,title:'Adult hidden task'},'adult')).status,200)
 assert.equal((await source('my-day/'+week,{action:'note',date:at,text:'Diary secret'})).status,200)
 const prior=shift(at,-7),priorWeek=ui('pdMonday(at)',{},{at:prior})
 assert.equal((await source('my-day/'+priorWeek,{...task,date:prior,title:'Prior private task'})).status,200)
 assert.equal((await source('coach',{action:'add',title:'Hidden focus',date:at,minutes:25})).status,200)
 const coach=await call('coach')
 assert.equal((await source('coach',{action:'toggle',id:coach.actions[0].id,done:true})).status,200)
 const days=[new Date(at+'T12:00Z').getUTCDay()]
 assert.equal((await source('habits?week='+week,{action:'add',title:'Hidden habit',category:'Personal',days})).status,200)
 const habits=await call('habits?week='+week)
 assert.equal((await source('habits?week='+week,{action:'check',id:habits.habits[0].id,date:at,checked:true})).status,200)
 assert.equal((await source('career',{action:'log',goalId:'',date:at,minutes:25,notes:'Sensitive study note'})).status,200)
 const r=await read()
 assert.deepEqual(r.now.tasks,{done:1,total:2})
 assert.deepEqual(r.previous.tasks,{done:1,total:1})
 assert.deepEqual(r.now.focus,{done:1,total:1});assert.deepEqual(r.now.habits,{done:1,total:1});assert.equal(r.execution.score,83)
 assert.equal(r.previousExecution.score,null);assert.equal(r.now.study.minutes,25)
 assert.equal((await read('owner',30)).now.tasks.total,3)
 assert.equal((await read('adult')).now.tasks.total,1);assert.equal((await read('member')).now.tasks.total,0)
 assert.equal((await read('member')).health,null)
 assert.doesNotMatch(JSON.stringify(r),/Confidential task|Adult hidden task|Diary secret|Hidden focus|Hidden habit|Sensitive study note|Prior private task/)
})
test('Health logging is own-user-only, counts unique dates and does not disclose actual measurements',async()=>{
 const {call,source,read,invite}=await setup(),at=(await read()).at
 await invite('adult')
 assert.equal((await source('health',{action:'save',kind:'log',date:at,time:'07:00',sys:121,dia:70,note:'Protected health note'})).status,200)
 assert.equal((await source('health',{action:'save',kind:'log',date:at,time:'08:00',steps:0})).status,200)
 assert.equal((await source('health',{action:'save',kind:'log',date:shift(at,-1),time:'07:00',note:'Note only'})).status,200)
 const r=await read();assert.deepEqual(r.health.now,{days:1,bp:1,sleep:0,steps:1,activity:0})
 assert.equal((await read('adult')).health.now.days,0)
 assert.doesNotMatch(JSON.stringify(r.health),/121|Protected health note|Note only/)
})
test('All executive dashboard tabs render real empty state and respect member restrictions',async()=>{
 const {read,call,invite}=await setup(),data=await call(),d=await read()
 for(const mode of ['Overview','Personal performance','Household details']){
  const view=ui('exData=d;exMode=mode;exView()',data,{d,mode})
  assert.match(view,/Executive dashboard/);assert.match(view,/0 of 3 components recorded/);assert.match(view,/Comparable score unavailable/)
 }
 assert.match(ui('exData=d;exView()',data,{d}),/No posted data/)
 await invite('member')
 const member=await call('state',undefined,{user:'member'}),md=await read('member')
 const view=ui('exData=d;exView()',member,{d:md})
 assert.doesNotMatch(view,/Health journal|Family finances|Home &amp; garage/)
})

test('v5.8 obligation buckets are disjoint, bounded and exclude undated records',()=>{
 const items=['2026-11-26','2026-11-29','2026-12-28','2026-12-29','2026-12-30','2027-01-05','2027-01-06','2027-01-28','2027-01-29',''].map(date=>({date}));
 assert.deepEqual(ui('exDueBuckets(items,"2026-12-29","2026-11-29")',{}, {items}),{overdue:2,today:1,next7:2,next30:2})
})
test('v5.8 weekly review uses last completed Monday–Sunday and future own-task counts without titles',async()=>{
 const {read,source,invite}=await setup(),d=await read(),at=d.at;
 assert.equal(d.weekly.span.end,shift(ui('pdMonday(at)',{},{at}),-1))
 assert.equal(d.weekly.span.start,shift(d.weekly.span.end,-6))
 const task=(date,title,status='Planned')=>({action:'task',date,title,minutes:25,time:'',status});
 for(const [date,title,status] of [[d.weekly.span.start,'Weekly done','Done'],[at,'Today secret','Planned'],[shift(at,7),'Future secret','Planned'],[shift(at,8),'Later secret','Planned']]){
  assert.equal((await source('my-day/'+ui('pdMonday(at)',{},{at:date}),task(date,title,status))).status,200)
 }
 await invite('adult')
 assert.equal((await source('my-day/'+ui('pdMonday(at)',{},{at}),task(at,'Other person secret'),'adult')).status,200)
 const r=await read()
 assert.deepEqual(r.weekly.now.tasks,{done:1,total:1})
 assert.deepEqual(r.upcoming.tasks,{overdue:0,today:1,next7:1,next30:1})
 assert.equal((await read('adult')).upcoming.tasks.today,1)
 assert.doesNotMatch(JSON.stringify(r),/Weekly done|Today secret|Future secret|Later secret|Other person secret/)
})
test('v5.8 review renders filters and honest empty state, keeps vault and restricted sources out',async()=>{
 const {read,call,invite}=await setup(),data=await call(),d=await read()
 const view=ui('exData=d;exMode="Weekly review & alerts";exView()',data,{d})
 assert.match(view,/Last completed week/);assert.match(view,/Upcoming obligations/);assert.match(view,/No matching obligations/);assert.match(view,/Calendar connections/);assert.match(view,/not continuous sync/)
 await invite('member')
 const member=await call('state',undefined,{user:'member'}),md=await read('member')
 member.records.push({id:'doc',module:'documents',title:'Vault Secret',status:'Open',due:md.at},{id:'bill',module:'expenses',title:'Bill Secret',status:'Open',due:md.at},{id:'routine',module:'routines',title:'Visible routine',status:'Open',due:md.at},{id:'private',module:'schedule',title:'Private Secret',privateEvent:true,status:'Open',due:md.at})
 const rows=ui('erObligations(d)',member,{d:md})
 assert.equal(rows.find(x=>x.title==='Shared household obligations').count,1)
 assert.doesNotMatch(JSON.stringify(rows),/Vault Secret|Bill Secret|Private Secret|Unpaid bills|Private health/)
 const filtered=ui('exData=d;exMode="Weekly review & alerts";erFilter="Overdue";exView()',member,{d:md})
 assert.match(filtered,/No matching obligations/);assert.doesNotMatch(filtered,/Vault Secret|Bill Secret|Private Secret/)
})
