import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance(),html=await (await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(expr,data={},extra={}){
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="life-os";\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra})))
}
async function setup(){
 const z=instance();await z.call();
 const get=(user='owner')=>z.call('state',undefined,{user})
 const read=(user='owner')=>z.call('executive?days=7&year=2027',undefined,{user})
 const invite=async role=>{await z.call('members',{name:role,email:role+'@example.test',role});await get(role)}
 const write=(b,user='owner',version)=>get(user).then(d=>z.call('reminders',{...b,version:version??d.reminders?.revision??'new'},{user}))
 return {...z,get,read,invite,write}
}
test('Life OS preferences persist privately, preserve existing settings, and can opt in or out of home',async()=>{
 const {get,invite,write,sql}=await setup();
 await invite('adult')
 assert.equal(ui('pdLanding()',await get()),'myday')
 let r=await write({action:'start-page',start:'dashboard',shortcuts:['week','kitchen']})
 assert.equal(r.status,200)
 const old=r.revision
 const b={action:'life-os',mode:'This week',pins:['myday','weekly-review','action-planner','finance'],home:true}
 r=await write(b);assert.equal(r.status,200)
 const d=await get();assert.equal(ui('pdLanding()',d),'life-os');assert.deepEqual(d.reminders.home.shortcuts,['week','kitchen'])
 assert.deepEqual(d.reminders.lifeOS,{mode:'This week',pins:b.pins})
 assert.equal((await get('adult')).reminders.lifeOS,undefined)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM reminder_profiles').all()),/weekly-review|This week|action-planner/)
 assert.equal((await write({...b,mode:'Long term'},'owner',old)).status,409)
 r=await write({...b,home:false});assert.equal(r.status,200);assert.equal(ui('pdLanding()',await get()),'myday')
 assert.equal((await write({action:'start-page',start:'life-os',shortcuts:['week']})).status,200)
 assert.equal(ui('pdLanding()',await get()),'life-os')
})
test('Life OS rejects restricted tools, unsupported mode, duplicate and overfull pins and non-planning roles',async()=>{
 const {get,invite,write}=await setup(),b={action:'life-os',mode:'Today',pins:['myday'],home:true}
 for(const role of ['adult','member','viewer','teen'])await invite(role)
 for(const role of ['viewer','teen']){
  assert.equal((await write(b,role)).status,403)
  assert.equal(ui('loView()',await get(role)),'')
 }
 for(const pin of ['finance','health','documents','security','care','india','recovery'])assert.equal((await write({...b,pins:[pin]},'member')).status,400)
 assert.equal((await write({...b,pins:['india']},'adult')).status,400)
 assert.equal((await write({...b,pins:['myday','myday']})).status,400)
 assert.equal((await write({...b,pins:['myday','today','week','calendar','board','family','kitchen']})).status,400)
 assert.equal((await write({...b,pins:['https://example.test']})).status,400)
 assert.equal((await write({...b,mode:'Custom'})).status,400)
 assert.equal((await write({...b,home:'true'})).status,400)
 assert.equal((await write(b,'member')).status,200)
 assert.equal(ui('pdLanding()',await get('member')),'life-os')
 assert.equal((await write({action:'start-page',start:'life-os',shortcuts:[]},'viewer')).status,400)
})
test('Life OS aggregates honest empty states and renders each horizon with real routes',async()=>{
 const {get,read}=await setup(),s=await get(),d=await read()
 assert.match(ui('loView()',s),/Loading private indicators/)
 for(const mode of ['Today','This week','Long term']){
  const v=ui('loData=d;loMode=mode;loView()',s,{d,mode});
  assert.match(v,/Life OS/);assert.match(v,/Pinned tools/);assert.match(v,/Find a tool/);assert.match(v,/Review priorities/)
  assert.match(v,/Build an action plan/);assert.doesNotMatch(v,/NaN|undefined/)
 }
 assert.match(ui('loData=d;loView()',s,{d}),/Not enough recorded components/)
 assert.match(ui('loError="Unavailable";loView()',s),/Shared agenda and tools are still available/)
})
test('Life OS catalog search and priority list are filtered by roles and de-duplicated by destination',async()=>{
 const {get,invite}=await setup();await invite('member')
 const member=await get('member')
 assert.doesNotMatch(JSON.stringify(ui('loAvailable()',member)),/Family finances|My health|Family documents|Home & garage|Security Centre|Backup & recovery|India fare alerts/)
 assert.match(ui('loQuery="career";loView()',member),/Career &amp; learning/)
 assert.match(ui('loQuery="finance";loView()',member),/No matching tools/)
 const sample=[{title:'Upcoming',count:4,label:'Next 7 days',route:'week'},{title:'Late',count:1,label:'Overdue',route:'week'},{title:'Today',count:2,label:'Today',route:'coach'},{title:'Review',count:5,label:'Review now',route:'journey'},{title:'Later',count:9,label:'Days 8–30',route:'career'}]
 const rows=ui('loUniquePriorities(rows,"Today")',member,{rows:sample})
 assert.deepEqual(rows.map(x=>x.title),['Late','Today','Review'])
 const all=ui('loUniquePriorities(rows,"Long term")',member,{rows:sample})
 assert.deepEqual(all.map(x=>x.title),['Late','Today','Review','Later'])
})
test('Life OS shared agenda omits vault, wellness, private calendar data and escapes visible titles',async()=>{
 const {get,read}=await setup(),s=await get(),d=await read(),at=d.at;
 const row=(id,module,title,extra={})=>({id,module,title,status:'Planned',due:at,time:'08:30',repeat:'None',...extra});
 s.records.push(row('r1','schedule','<img onerror=bad>'),row('r2','documents','Vault secret'),row('r3','wellness','Health secret'),row('r4','schedule','Private appointment',{privateEvent:true}),row('r5','expenses','Bill details'))
 const view=ui('loData=d;loView()',s,{d})
 assert.match(view,/&lt;img onerror=bad&gt;/);assert.doesNotMatch(view,/<img onerror|Vault secret|Health secret|Private appointment|Bill details/)
})
