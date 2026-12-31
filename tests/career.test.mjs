import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const instanceForUi=instance(),html=await(await instanceForUi.app.fetch(new Request('https://example.test/'),instanceForUi.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(expr,data={},extra={}){return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="career";\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra})))}
const base={action:'add',title:'AI leadership',provider:'Microsoft',kind:'Certification',status:'Planned',progress:0,due:'2027-03-31',notes:'Leader roadmap'}
async function setup(){
 const z=instance();await z.call()
 const read=(user='owner')=>z.call('career',undefined,{user})
 const send=async(b,user='owner',opts={})=>{return z.call('career',b,{user,version:String((await read(user)).revision),...opts})}
 const invite=async role=>{await z.call('members',{name:role,email:role+'@example.test',role});await z.call('state',undefined,{user:role})}
 return {...z,read,send,invite}
}
test('Career goals are opt-in, encrypted per user, excluded from household state and role limited',async()=>{
 const {read,send,invite,call,sql}=await setup();
 assert.equal((await read()).goals.length,0);
 for(const role of ['adult','member','viewer','teen'])await invite(role)
 assert.equal((await send(base)).status,200)
 assert.equal((await send({...base,title:'Private adult portfolio'},'adult')).status,200)
 assert.equal((await read()).goals[0].title,base.title)
 assert.equal((await read('adult')).goals[0].title,'Private adult portfolio')
 assert.equal((await read('member')).goals.length,0)
 for(const role of ['viewer','teen'])assert.equal((await read(role)).status,403)
 assert.doesNotMatch(JSON.stringify(await call()),/AI leadership|Private adult portfolio/)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM career_profiles').all()),/AI leadership|Private adult portfolio/)
 assert.equal((await send(base,'owner',{origin:'https://other.test'})).status,403)
})
test('Goal progress and status are validated; optimistic concurrency prevents lost updates',async()=>{
 const {read,send}=await setup()
 assert.equal((await send(base)).status,200)
 const first=await read(),id=first.goals[0].id
 for(const extra of [{progress:101},{due:'2027-02-30'},{status:'Completed',progress:10},{kind:'Technical',status:'Exam booked'},{progress:100}])assert.equal((await send({...base,...extra})).status,400)
 assert.equal((await send({...base,action:'edit',id,status:'Completed',progress:100})).status,200)
 assert.equal((await read()).goals[0].progress,100)
 assert.equal((await send({...base,action:'edit',id},'owner',{version:String(first.revision)})).status,409)
})
test('Study logs and targets are persisted, dated, linked and safely removable',async()=>{
 const {read,send}=await setup();await send(base);const s=await read(),goalId=s.goals[0].id
 const log={action:'log',goalId,date:s.at,minutes:45,notes:'Training'}
 assert.equal((await send(log)).status,200)
 for(const extra of [{goalId:'invalid'},{minutes:0},{minutes:721},{date:'2099-01-01'},{date:'2025-02-30'}])assert.equal((await send({...log,...extra})).status,400)
 assert.equal((await send({action:'target',minutes:240})).status,200)
 assert.equal((await send({action:'target',minutes:0})).status,400)
 const current=await read();assert.equal(current.weeklyMinutes,240);assert.equal(current.sessions[0].minutes,45)
 assert.equal((await send({action:'remove-session',id:current.sessions[0].id})).status,200)
 assert.equal((await read()).sessions.length,0)
})
test('Career stats count actual minutes and exclude paused/completed goals from deadlines',()=>{
 const d={goals:[{status:'Planned',due:'2027-01-05'},{status:'Completed',kind:'Certification',due:'2027-01-03'},{status:'Paused',due:'2027-01-04'}],sessions:[{date:'2026-12-28',minutes:60},{date:'2026-12-29',minutes:45},{date:'2026-12-30',minutes:30},{date:'2026-12-27',minutes:20}]}
 const s=ui('crStats(d,"2026-12-29")',{},{d})
 assert.equal(s.minutes,105);assert.equal(s.active,1);assert.equal(s.completed,1);assert.equal(s.certs,1);assert.equal(s.due.length,1)
})
test('Four career views render escaped user data and official credential references',async()=>{
 const {read,send,call}=await setup();await send({...base,title:'<img onerror=bad>'})
 const data=await read(),s=await call();
 for(const tab of ['Overview','My goals','Certification roadmap','Study log']){
  const markup=ui('crData=d;crTab=tab;crView()',s,{d:data,tab})
  assert.match(markup,/Career &amp; learning/);assert.doesNotMatch(markup,/<img onerror/)
 }
 const roadmap=ui('crData=d;crTab="Certification roadmap";crView()',s,{d:data});
 for(const url of ['learn.microsoft.com','cloud.google.com','aws.amazon.com','www.databricks.com'])assert.ok(roadmap.includes(url))
 assert.match(ui('crData=d;crTab="My goals";crView()',s,{d:data}),/&lt;img onerror=bad&gt;/)
})
