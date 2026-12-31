import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance(),html=await(await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(expr,data={},extra={}){
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="life-os";\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra})))
}
async function setup(){
 const z=instance();await z.call()
 const get=(user='owner')=>z.call('state',undefined,{user})
 const read=(user='owner')=>z.call('executive?days=7&year=2027&review=1',undefined,{user})
 const invite=async role=>{await z.call('members',{name:role,email:role+'@example.test',role});await get(role)}
 const write=async(b,user='owner',version)=>z.call('reminders',{...b,version:version??(await get(user)).reminders?.revision??'new'},{user})
 const source=async(path,b,user='owner')=>z.call(path,b,{user,version:String((await z.call(path,undefined,{user})).revision)})
 return {...z,get,read,invite,write,source}
}
test('Weekly life review covers four completed Monday–Sunday weeks with four preceding baselines, including year rollover',()=>{
 const spans=ui('lrSpans("2027-01-04")')
 assert.equal(spans.length,4)
 assert.equal(spans[0].start,'2026-12-28');assert.equal(spans[0].end,'2027-01-03')
 assert.equal(spans[3].previous.start,'2026-11-30');assert.equal(spans[3].previous.end,'2026-12-06')
 assert.equal(ui('lrSpans("2027-01-03")[0].end'),'2026-12-27')
})
test('Weekly history aggregates own dated rows including oldest baseline, excludes current week, other members and notes',async()=>{
 const {get,read,source,invite,call}=await setup(),d=await read(),weeks=d.reviewHistory
 assert.equal(weeks.length,4);assert.deepEqual(weeks[0],d.weekly)
 assert.equal((await call('executive')).reviewHistory,undefined)
 await invite('adult');await invite('viewer');await invite('teen')
 const task=async(date,title,user='owner')=>source('my-day/'+ui('pdMonday(date)',{},{date}),{action:'task',title,date,status:'Done',minutes:15,time:''},user)
 assert.equal((await task(weeks[3].span.previous.start,'Hidden older task')).status,200)
 assert.equal((await task(weeks[0].span.start,'Owner hidden task')).status,200)
 assert.equal((await task(d.at,'Current week task')).status,200)
 assert.equal((await task(weeks[0].span.start,'Other person task','adult')).status,200)
 const r=await read()
 assert.deepEqual(r.reviewHistory[3].previous.tasks,{done:1,total:1})
 assert.deepEqual(r.reviewHistory[0].now.tasks,{done:1,total:1})
 assert.deepEqual((await read('adult')).reviewHistory[0].now.tasks,{done:1,total:1})
 assert.equal((await read('viewer')).status,403);assert.equal((await read('teen')).status,403)
 assert.doesNotMatch(JSON.stringify(r.reviewHistory),/Hidden older task|Owner hidden task|Current week task|Other person task/)
})
test('Private weekly reflections persist encrypted, enforce completed dates, stale writes, role access, and preserve Life OS preferences',async()=>{
 const {read,get,invite,write,sql}=await setup(),d=await read(),week=d.reviewHistory[0].span.start
 await invite('adult');await invite('member');await invite('teen');await invite('viewer')
 const b={action:'life-review',week,focus:'Personal tasks',win:'Private win',obstacle:'Private obstacle',step:'Private next step'}
 assert.equal((await write({action:'life-os',mode:'This week',pins:['life-review'],home:true})).status,200)
 for(const user of ['teen','viewer'])assert.equal((await write(b,user)).status,403)
 for(const week of [d.at,d.reviewHistory[0].span.end,'2020-01-06','2027-99-99'])assert.equal((await write({...b,week})).status,400)
 assert.equal((await write({...b,focus:'Unrecognized'})).status,400)
 assert.equal((await write({...b,step:'  '})).status,400)
 assert.equal((await write({...b,win:'x'.repeat(301)})).status,400)
 const old=(await get()).reminders.revision
 assert.equal((await write(b)).status,200)
 assert.equal((await write({...b,win:'Changed'},'owner',old)).status,409)
 const data=await get()
 assert.equal(data.reminders.home.start,'life-os');assert.deepEqual(data.reminders.lifeOS.pins,['life-review'])
 assert.equal(data.reminders.lifeReviews[0].win,'Private win')
 assert.equal((await get('adult')).reminders.lifeReviews,undefined)
 assert.equal((await write({...b,win:'Member win'},'member')).status,200)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM reminder_profiles').all()),/Private win|Private obstacle|Private next step|Member win/)
 assert.equal((await write({...b,step:'Updated step'})).status,200)
 assert.equal((await get()).reminders.lifeReviews.length,1)
 assert.equal((await write({action:'remove-life-review',week},'adult')).status,404)
 assert.equal((await write({action:'remove-life-review',week})).status,200)
 assert.deepEqual((await get()).reminders.lifeReviews,[])
 assert.equal((await get('member')).reminders.lifeReviews.length,1)
})
test('Insights distinguish gaps, baselines, higher, lower and stable recorded outcomes',()=>{
 const w={now:{tasks:{done:2,total:4},focus:{done:1,total:1},habits:{done:0,total:0},study:{minutes:20,sessions:1}},previous:{tasks:{done:3,total:4},focus:{done:0,total:1},habits:{done:2,total:3},study:{minutes:0,sessions:0}}}
 const insights=ui('lrInsights(w)',{},{w})
 assert.deepEqual(insights.map(x=>x.type),['review','gain','gap','baseline'])
 assert.match(insights[0].detail,/-25 percentage points/)
 assert.match(insights[2].detail,/No eligible records/)
 assert.match(insights[3].detail,/no prior sessions recorded/)
 w.now.tasks={done:3,total:4}
 assert.equal(ui('lrInsights(w)[0].type',{},{w}),'steady')
})
test('Weekly review renders missing data, restricted roles, private escaped reflections and four selected weeks',async()=>{
 const {get,read,write,invite}=await setup(),d=await read(),week=d.reviewHistory[0].span.start
 assert.match(ui('loReview=true;loView()',await get()),/Loading the four completed weeks/)
 assert.equal((await write({action:'life-review',week,focus:'Life goals',win:'<img src=x onerror=bad>',obstacle:'',step:'Plan a goal'})).status,200)
 const view=ui('loData=d;loReview=true;loView()',await get(),{d})
 assert.match(view,/Four-week execution trend/);assert.match(view,/Personal insights/);assert.match(view,/Private weekly reflection/)
 assert.match(view,/&lt;img src=x onerror=bad&gt;/);assert.doesNotMatch(view,/<img src=x onerror|NaN|undefined/)
 assert.match(view,/No study sessions logged/)
 const older=ui('loData=d;loReview=true;loReviewWeek=d.reviewHistory[2].span.start;loView()',await get(),{d})
 assert.match(older,/Write reflection/)
 await invite('viewer')
 assert.equal(ui('loData=d;loReview=true;loView()',await get('viewer'),{d}),'')
})
