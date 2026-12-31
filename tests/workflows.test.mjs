import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance(),html=await(await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(expr,data={},extra={}){
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="automations";\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra})))
}
async function setup(){
 const z=instance();await z.call()
 const get=(user='owner')=>z.call('state',undefined,{user})
 const invite=async role=>{await z.call('members',{name:role,email:role+'@example.test',role});await get(role)}
 const write=async(b,user='owner',version)=>z.call('reminders',{...b,version:version??(await get(user)).reminders?.revision??'new'},{user})
 const s=await get(),at=ui('today()',s)
 const template={action:'save-workflow',title:'Private workflow',frequency:'Manual',start:at,time:'00:00',notify:false,steps:[{title:'Private step',module:'routines',offset:0,time:'09:30',assignee:'',lead:1},{title:'Pick up supplies',module:'groceries',offset:2,time:'',assignee:'',lead:0}]}
 return {...z,get,invite,write,at,template}
}
test('Workflow schedules honor local times, weekdays, leap/month-end anchoring and latest-only missed runs',()=>{
 const w={enabled:true,frequency:'Monthly',start:'2027-01-31',time:'09:00',lastSlot:''}
 assert.deepEqual(ui('wfStatus(w,"2027-02-28","08:59")',{},{w}),{status:'Overdue',slot:'2027-01-31',next:'2027-02-28'})
 assert.deepEqual(ui('wfStatus(w,"2027-02-28","09:00")',{},{w}),{status:'Due today',slot:'2027-02-28',next:'2027-03-31'})
 assert.deepEqual(ui('wfOccurrences(w,"2027-02-01","2027-04-30")',{},{w}),['2027-02-28','2027-03-31','2027-04-30'])
 assert.equal(ui('wfMonth("2028-01-31",1)'),'2028-02-29')
 const b={...w,frequency:'Weekdays',start:'2027-01-04',lastSlot:'2027-01-08'}
 assert.deepEqual(ui('wfStatus(b,"2027-01-10","14:00")',{},{b}),{status:'Upcoming',slot:'',next:'2027-01-11'})
 assert.equal(ui('wfStatus({...b,lastSlot:""},"2027-01-10","14:00").slot',{},{b}),'2027-01-08')
 assert.equal(ui('wfStatus({...b,enabled:false},"2027-01-10","14:00").status',{},{b}),'Paused')
})
test('Workflow templates are member-private, encrypted and validated; no record changes on save',async()=>{
 const {get,invite,write,sql,template}=await setup()
 await invite('adult');await invite('member');await invite('teen');await invite('viewer')
 for(const role of ['teen','viewer'])assert.equal((await write(template,role)).status,403)
 for(const change of [{frequency:'Hourly'},{start:'2027-12-99'},{notify:'true'},{steps:[]},{steps:[{...template.steps[0],module:'expenses'}]},{steps:[{...template.steps[0],offset:7}]},{steps:[{...template.steps[0],assignee:'Unknown person'}]},{steps:[template.steps[0],template.steps[0]]}])assert.equal((await write({...template,...change})).status,400)
 const r=await write(template);assert.equal(r.status,200);assert.equal(r.workflows.length,1)
 const id=r.workflows[0].id
 assert.equal((await get('adult')).reminders.workflows,undefined)
 assert.equal((await write({action:'pause-workflow',id},'adult')).status,404)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM reminder_profiles').all()),/Private workflow|Private step/)
 assert.equal((await get()).records.length,0)
 assert.equal((await write({...template,id,title:'Changed'},'owner','new')).status,409)
})
test('Preparing a workflow creates only one private draft, with date offsets and no shared records, and rejects stale or repeated runs',async()=>{
 const {get,invite,write,call,at,template}=await setup();await invite('adult')
 const p=await write(template),id=p.workflows[0].id,b={action:'run-workflow',id,slot:at,base:at}
 assert.equal((await write({...b,base:'2020-01-01'})).status,409)
 const [one,two]=await Promise.all([write(b,'owner',p.revision),write(b,'owner',p.revision)])
 assert.deepEqual([one.status,two.status].sort(),[200,409])
 const s=await get(),w=s.reminders.workflows[0]
 assert.equal(w.lastSlot,at);assert.equal(w.history[0].action,'Draft prepared')
 assert.equal(s.records.length,0)
 const drafts=await call('planner/drafts')
 assert.equal(drafts.drafts.length,1);assert.equal(drafts.drafts[0].source,'Workflow')
 assert.equal(drafts.drafts[0].items[0].due,at)
 assert.equal(drafts.drafts[0].items[1].due,ui('exShift(at,2)',{},{at}))
 assert.equal((await call('planner/drafts',undefined,{user:'adult'})).drafts.length,0)
 assert.equal((await write(b)).status,409)
 assert.equal((await write({action:'remove-workflow',id})).status,200)
 assert.equal((await call('planner/drafts')).drafts.length,1)
})
test('Scheduled skip and pause only change private template status, not shared data',async()=>{
 const {get,write,call,at,template}=await setup()
 const r=await write({...template,frequency:'Daily'}),id=r.workflows[0].id
 assert.equal((await write({action:'pause-workflow',id})).workflows[0].enabled,false)
 const b={action:'skip-workflow',id,slot:at,base:at}
 assert.equal((await write(b)).status,409)
 assert.equal((await write({action:'resume-workflow',id})).status,200)
 const z=await write(b);assert.equal(z.status,200);assert.equal(z.workflows[0].history[0].action,'Skipped')
 assert.equal((await write(b)).status,409)
 assert.equal((await call('planner/drafts')).drafts.length,0);assert.equal((await get()).records.length,0)
})
test('Workflow calendar exports use UTC instants across DST, skip nonexistent wall times and omit private titles, steps, assignees by default',async()=>{
 const s=await instance().call(),w={id:'test',enabled:true,title:'Private workflow name',frequency:'Daily',start:'2027-03-13',time:'02:30',lastSlot:'',steps:[{title:'Hidden step',assignee:'Hidden person'}]}
 const moment={date:'2027-03-13',time:'00:00',now:1}
 const r=ui('wfCalendarRows([w],3,moment,"America/Toronto")',s,{w,moment})
 assert.equal(r.events.length,2);assert.equal(r.skipped.length,1)
 const file=ui('wfCalendarFile(r.events,false)',s,{r})
 assert.match(file,/DTSTART:20270313T073000Z/);assert.match(file,/DTSTART:20270315T063000Z/)
 assert.match(file,/BEGIN:VALARM/);assert.match(file,/CLASS:PRIVATE/);assert.match(file,/UID:wf-test-20270313@familyhq/)
 assert.doesNotMatch(file,/Private workflow name|Hidden step|Hidden person/)
 assert.match(ui('wfCalendarFile(r.events,true)',s,{r}),/SUMMARY:Private workflow name/)
 assert.doesNotMatch(ui('wfCalendarFile(r.events,true)',s,{r}),/Hidden step|Hidden person/)
 assert.equal(ui('wfCalendarRows([{...w,enabled:false}],3,moment,"America/Toronto").events.length',s,{w,moment}),0)
})
test('Workflow reminders honor existing quiet hours, opt-in, status and role; workflows and calendar controls render',async()=>{
 const {get,write,template,at,invite}=await setup()
 await invite('viewer')
 const r=await write({...template,frequency:'Daily',notify:true}),s=await get(),key='workflow-'+r.workflows[0].id+'-'+at;
 const result=ui('["06:59","09:00","22:00"].map(time=>rmSignals({date:at,time,now:1}).filter(x=>x.startsWith("workflow-")))',s,{at})
 assert.deepEqual(result,[[],[key],[]])
 assert.match(ui('rmTab="Workflows";rmPage()',s),/Family workflows/)
 assert.match(ui('rmTab="Calendars";rmPage()',s,{navigator:{}}),/Workflow calendar alarms/)
 assert.doesNotMatch(ui('rmTab="Workflows";rmPage()',await get('viewer')),/Private workflow|Start from a template/)
})
