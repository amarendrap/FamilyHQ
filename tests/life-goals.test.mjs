import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const z=instance(),html=await(await z.app.fetch(new Request('https://example.test/'),z.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(expr,data={},extra={}){return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="life-goals";\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra})))}
const base={action:'add',year:2027,title:'Build AI leadership skills',area:'Career & learning',status:'Not started',progress:0,due:'2027-12-31',measure:'Complete a practical project',notes:'Personal plan'}
async function setup(){
 const z=instance();await z.call()
 const read=(user='owner')=>z.call('life-goals',undefined,{user})
 const send=async(b,user='owner',opts={})=>z.call('life-goals',b,{user,version:String((await read(user)).revision),...opts})
 const invite=async role=>{await z.call('members',{name:role,email:role+'@example.test',role});await z.call('state',undefined,{user:role})}
 return {...z,read,send,invite}
}
test('Annual goals are opt-in, encrypted, owner-isolated and role-limited',async()=>{
 const {read,send,invite,call,sql}=await setup()
 assert.deepEqual((await read()).goals,[])
 for(const role of ['adult','member','viewer','teen'])await invite(role)
 assert.equal((await send(base)).status,200)
 assert.equal((await send({...base,title:'Private adult annual goal'},'adult')).status,200)
 assert.equal((await read()).goals[0].title,base.title)
 assert.equal((await read('adult')).goals[0].title,'Private adult annual goal')
 assert.equal((await read('member')).goals.length,0)
 for(const role of ['viewer','teen'])assert.equal((await read(role)).status,403)
 assert.doesNotMatch(JSON.stringify(await call()),/Build AI leadership skills|Private adult annual goal/)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM life_goal_profiles').all()),/Build AI leadership skills|Private adult annual goal/)
 assert.equal((await send(base,'owner',{origin:'https://other.test'})).status,403)
})
test('Goal validation covers year, area, target date, progress and stale revisions',async()=>{
 const {read,send}=await setup();assert.equal((await send(base)).status,200)
 const s=await read(),id=s.goals[0].id
 for(const edit of [{year:2041},{area:'Other'},{due:'2028-01-01'},{due:'2027-02-30'},{progress:101},{progress:50},{status:'Completed',progress:50},{progress:100}])assert.equal((await send({...base,...edit})).status,400)
 assert.equal((await send({...base,action:'edit',id,year:2028,due:'2028-12-31'})).status,400)
 assert.equal((await send({...base,action:'edit',id,status:'Completed',progress:100})).status,200)
 assert.equal((await read()).goals[0].progress,100)
 assert.equal((await send({...base,action:'edit',id},'owner',{version:String(s.revision)})).status,409)
})
test('Quarterly milestones remain independent of goal progress and can be edited, checked and removed',async()=>{
 const {read,send}=await setup();await send(base);const id=(await read()).goals[0].id
 assert.equal((await send({action:'add-milestone',id,title:'Complete training',quarter:1})).status,200)
 assert.equal((await send({action:'add-milestone',id,title:'Invalid',quarter:5})).status,400)
 const m=(await read()).goals[0].milestones[0]
 assert.equal((await send({action:'toggle-milestone',id,milestoneId:m.id,done:true})).status,200)
 let g=(await read()).goals[0];assert.equal(g.progress,0);assert.equal(g.milestones[0].done,true)
 assert.equal((await send({action:'edit-milestone',id,milestoneId:m.id,title:'Complete pilot',quarter:2})).status,200)
 g=(await read()).goals[0];assert.equal(g.milestones[0].quarter,2);assert.equal(g.milestones[0].done,true)
 assert.equal((await send({action:'remove-milestone',id,milestoneId:m.id})).status,200)
 assert.equal((await read()).goals[0].milestones.length,0)
})
test('Monthly reviews capture current metrics, reject future months and preserve snapshots after goal edits',async()=>{
 const {read,send}=await setup();const at=(await read()).at,year=Number(at.slice(0,4)),month=Number(at.slice(5,7))
 assert.equal((await send({...base,year,due:year+'-12-31',status:'In progress',progress:25})).status,200)
 const id=(await read()).goals[0].id
 const review={action:'review',year,month,wins:'Made progress',challenges:'Time',next:'Focus'}
 assert.equal((await send(review)).status,200)
 let r=(await read()).reviews[0];assert.equal(r.snapshot.progress,25);assert.equal(r.saved,at)
 assert.equal((await send({...base,action:'edit',id,year,due:year+'-12-31',status:'In progress',progress:75})).status,200)
 assert.equal((await read()).reviews[0].snapshot.progress,25)
 assert.equal((await send({...review,year:2040,month:12})).status,400)
 assert.equal((await send({...review,wins:'',challenges:'',next:''})).status,400)
 assert.equal((await send({...review,wins:'New reflection'})).status,200)
 r=(await read()).reviews[0];assert.equal(r.snapshot.progress,75);assert.equal((await read()).reviews.length,1)
 assert.equal((await send({action:'remove',id})).status,200)
 assert.equal((await read()).reviews[0].snapshot.progress,75)
})
test('Metrics separate years and paused goals, avoid fake zero progress and count milestones independently',()=>{
 const m=ui('lgMetrics(g,2027)',{},{g:[
  {year:2027,area:'Career & learning',status:'Completed',progress:100,milestones:[{quarter:1,done:true}]},
  {year:2027,area:'Career & learning',status:'In progress',progress:50,milestones:[{quarter:1,done:false}]},
  {year:2027,area:'Finances',status:'Paused',progress:40,milestones:[{quarter:1,done:true}]},
  {year:2028,area:'Family & relationships',status:'Not started',progress:0,milestones:[]}
 ]})
 assert.equal(m.progress,75);assert.equal(m.count,2);assert.equal(m.total,3);assert.equal(m.paused,1);assert.equal(m.completed,1)
 assert.equal(m.areas.find(a=>a.area==='Finances').progress,null)
 assert.deepEqual(m.quarters[0],{quarter:1,total:2,done:1})
 assert.equal(ui('lgMetrics([],2027).progress'),null)
})
test('All five views render and escape user content; 2027 unplanned months and templates are not claimed achievements',async()=>{
 const {read,send,call}=await setup();await send({...base,title:'<img onerror=bad>'})
 const d=await read(),s=await call();
 for(const tab of ['Dashboard','Annual goals','Quarterly milestones','Monthly reviews','Goal library']){
  const markup=ui('lgData=d;lgTab=tab;lgView()',s,{d,tab})
  assert.match(markup,/Life goals · 2027/);assert.doesNotMatch(markup,/<img onerror/)
 }
 assert.match(ui('lgData=d;lgTab="Annual goals";lgView()',s,{d}),/&lt;img onerror=bad&gt;/)
 assert.match(ui('lgData=d;lgTab="Goal library";lgView()',s,{d}),/Nothing is automatically added/)
})
