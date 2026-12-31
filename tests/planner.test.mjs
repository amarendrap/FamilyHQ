import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const js=['kitchen-common.js','web/planner.js','web/cookbook.js'].map(path=>readFileSync(path,'utf8')).join('\n')
function view(code,state={records:[],settings:{currency:'CAD'}},edit=true){
 const cx={state,cash:edit,allowed:()=>edit,done:r=>['Done','Cancelled','Paid'].includes(r.status)}
 runInNewContext(js+'\n'+code,cx)
 return JSON.parse(JSON.stringify(cx.result))
}
const meal={module:'meals',category:'Dinner',title:'Pasta',due:'2027-01-02',time:'18:30'}
const plan={title:'Menu',text:'Private meal note',items:[meal,{module:'groceries',title:'Pasta',quantity:'300 g',amount:5.50}]}
const trip={module:'trips',title:'Weekend',start:'2027-01-03',end:'2027-01-04',budget:'200',tripItems:[{kind:'stop',title:'Museum',date:'2027-01-04',time:'09:30'},{kind:'pack',title:'Shoes'}]}
async function role(call,user,role){
 await call('members',{email:user+'@example.test',name:user,role})
 await call('state',undefined,{user})
}
async function rpc(f,method='tools/call',name='send_planner_draft',args=plan,user='owner',uid=user,origin=''){
 const headers={'content-type':'application/json'};
 if(user){headers['oai-authenticated-user-id']=uid;headers['oai-authenticated-user-email']=user+'@example.test'}
 if(origin)headers.origin=origin
 const res=await f.app.fetch(new Request('https://example.test/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:{name,arguments:args}})}),f.env)
 return res.json()
}
test('Plugin advertises a guide, private draft delivery and scoped request retrieval',async()=>{
 const f=instance()
 const discovery=await rpc(f,'server/discover')
 assert.ok(discovery.result.supportedVersions.includes('2026-07-28'))
 const list=await rpc(f,'tools/list')
 assert.deepEqual(list.result.tools.map(x=>x.name),['planner_guide','send_planner_draft','read_assistant_request'])
 assert.equal((await rpc(f,'tools/call','planner_guide')).result.isError,false)
 assert.ok((await rpc(f,'tools/call','get_records')).error)
})
test('No anonymous, revoked, viewer, cross-site or unbound plugin submissions',async()=>{
 const f=instance();await role(f.call,'alex','viewer');await role(f.call,'sam','adult')
 for(const [user,uid,origin] of [[''],['alex'],['guest'],['sam','different'],['owner','owner','https://foreign.test']]){
  assert.equal((await rpc(f,'tools/call','send_planner_draft',plan,user,uid,origin)).result.isError,true)
 }
 await f.call('members?email=sam@example.test',undefined,{method:'DELETE'})
 assert.equal((await rpc(f,'tools/call','send_planner_draft',plan,'sam')).result.isError,true)
 assert.equal(f.sql.prepare('SELECT count(*) n FROM planner_drafts').get().n,0)
})
test('ChatGPT can deposit only an encrypted private draft. Review is required to share',async()=>{
 const f=instance();await role(f.call,'adult','adult')
 const x=await rpc(f);assert.equal(x.result.isError,false);assert.ok(!JSON.stringify(x).includes(plan.text))
 assert.equal((await f.call()).records.length,0)
 assert.ok(!f.sql.prepare('SELECT body FROM planner_drafts').get().body.includes(plan.text))
 const draft=(await f.call('planner/drafts')).drafts[0];assert.equal(draft.source,'ChatGPT');assert.equal(draft.items.length,2)
 assert.equal((await f.call('planner/drafts',undefined,{user:'adult'})).drafts.length,0)
 await f.call('planner/drafts/'+draft.id,undefined,{method:'DELETE',user:'adult'})
 assert.equal((await f.call('planner/drafts')).drafts.length,1)
 const saved=await f.call('planner/save',{draft:draft.id,items:[draft.items[0]]})
 assert.equal(saved.created.length,1);assert.equal((await f.call()).records.length,1)
 assert.equal((await f.call('planner/drafts')).drafts.length,0)
})
test('Draft retention, encrypted message expiry and no private material in backup records',async()=>{
 const {call,sql}=instance();for(let i=0;i<22;i++)await call('planner/drafts',{title:'Note '+i,text:'private invitation'})
 assert.equal((await call('planner/drafts')).drafts.length,20)
 assert.equal((await call()).records.length,0)
 sql.exec('UPDATE planner_drafts SET expires=0')
 assert.equal((await call('planner/drafts')).drafts.length,0)
 await call('planner/drafts',{title:'Fresh',text:'New note'})
 assert.equal(sql.prepare('SELECT count(*) n FROM planner_drafts').get().n,1)
})
test('Plans are atomic, enforce roles, validate times and cannot insert payments',async()=>{
 const {call}=instance();await role(call,'alex','viewer')
 assert.equal((await call('planner/save',plan,{user:'alex'})).status,403)
 assert.equal((await call('planner/save',plan,{origin:'https://foreign.test'})).status,403)
 for(const x of [{module:'expenses',title:'No'},{module:'documents',title:'No'},{...meal,time:'24:00'},{...meal,due:'2027-02-30'},{...meal,duration:-12}]){
  assert.ok((await call('planner/save',{items:[meal,x]})).status>=400)
 }
 assert.equal((await call()).records.length,0)
 await call('planner/save',{items:[{...meal,status:'Paid',access:'adults',fileKey:'file'}]})
 const s=await call();assert.equal(s.payments.length,0);assert.equal(s.records[0].status,'Planned');assert.equal(s.records[0].fileKey,undefined)
})
test('Duplicate groceries and occupied meal slots are skipped without overwriting',async()=>{
 const {call}=instance();assert.equal((await call('planner/save',plan)).created.length,2)
 const next=await call('planner/save',{items:[{...meal,title:'Other meal'},{module:'groceries',title:' PASTA '}]})
 assert.equal(next.skipped,2);assert.equal((await call()).records.length,2)
 await role(call,'sam','member');const s=await call('state',undefined,{user:'sam'})
 assert.ok(s.records.every(x=>!('amount' in x)))
})
test('Trip costs stay private and member edits preserve them. Old versions rejected',async()=>{
 const {call}=instance();await role(call,'sam','member')
 const saved=await call('planner/save',{items:[trip]});const id=saved.created[0],path='planner/trips/'+id
 const r=(await call()).records[0];assert.equal(r.budget,'200.00');const key=r.tripItems[0].id;
 const payload={items:r.tripItems,costs:{[key]:'12.75'}}
 assert.equal((await call(path,payload,{method:'PUT',version:r.updatedAt})).status,200)
 assert.equal((await call(path,payload,{method:'PUT',version:r.updatedAt})).status,409)
 const s=(await call('state',undefined,{user:'sam'})).records[0];assert.ok(!s.budget&&!s.costs)
 s.tripItems[1].done=true
 await call(path,{items:s.tripItems,costs:{[key]:1234}},{method:'PUT',version:s.updatedAt,user:'sam'})
 const x=(await call()).records[0];assert.equal(x.costs[key],'12.75');assert.equal(x.tripItems[1].done,true)
})
test('Trip dates and packing list shape are checked before save',async()=>{
 const {call}=instance()
 for(const x of [{...trip,end:'2026-01-01'},{...trip,end:trip.start},{...trip,tripItems:[{kind:'unknown',title:'Bad'}]}])
  assert.equal((await call('planner/save',{items:[x]})).status,400)
})
test('Vegetarian planner aggregates quantities, handles pantry and skips existing groceries',()=>{
 const x=view("const m=buildMenu({slot:'Dinner',start:'2026-12-31',days:'2',diet:'Vegetarian',exclude:'',servings:'4',pantry:'Rice'});m.slots[1].pick=m.slots[0].pick;result=menuItems(m,true)",{settings:{currency:'CAD'},records:[{module:'groceries',title:'Spinach'}]})
 assert.equal(x[1].due,'2027-01-01');assert.ok(!x.some(r=>['Rice','Spinach'].includes(r.title)))
 const lentils=x.find(r=>r.title==='Lentils');assert.equal(lentils.quantity,'520 g');assert.equal(lentils.amount,'2.96')
 const plant=view("result=mealList('Dinner','Plant-based','broccoli').flatMap(x=>x.ingredients)")
 assert.ok(!plant.some(x=>['Eggs','Milk','Yogurt','Broccoli','Cheese','Paneer'].includes(x)))
})
test('Local week projects rotation and marks only overlapping appointments for the same person',()=>{
 const out=view("result=agendaFor('2027-01-03')",{records:[
 {module:'routines',title:'Clean up',repeat:'Daily',due:'2027-01-02',time:'09:00',duration:'30',assignee:'A',rotation:'A,B'},
 {module:'schedule',title:'Practice',due:'2027-01-03',time:'09:15',assignee:'B'},
 {module:'schedule',title:'Walk',due:'2027-01-03',time:'09:15',assignee:'A'},
 {module:'documents',title:'Private',due:'2027-01-03'}]})
 assert.equal(out.length,3);assert.equal(out[0].assignee,'B');assert.equal(out.filter(r=>r.clash).length,2)
})
test('Timed routines roll over midnight. Practice answers and voice intents are deterministic',()=>{
 const result=view("result=[routineRows({steps:'Read\\nSleep',gap:15,rotation:'',time:'23:55',due:'2027-01-01'}),quiz('Linear equations',0),interpret('Add apples to groceries'),interpret('delete everything'),quiz('Fractions',0)]")
 assert.equal(result[0][1].due,'2027-01-02');assert.equal(result[0][1].time,'00:10');assert.equal(result[1][1],4);assert.deepEqual(result[2],['groceries','apples']);assert.deepEqual(result[3],[]);assert.equal(result[4][1],8)
})
test('Invitation incorporates event date and RSVP and does not transmit a message',()=>{
 const s=view("const formatDate=d=>d; result=renderLetter({kind:'Invitation',to:'Sam',from:'Ali',tone:'Warm',date:'2027-02-04',time:'14:30',subject:'Park picnic',place:'Park',rsvp:'2027-02-02',details:'Bring a blanket.'})")
 for(const part of ['2:30 pm','Park picnic','2027-02-02','Sam','Ali'])assert.ok(s.includes(part))
})
test('School routines skip weekends and rotate once between Friday and Monday',async()=>{
 const {call}=instance()
 const routine={module:'routines',title:'Pack books',due:'2027-01-01',repeat:'Weekdays',rotation:'A,B,C',assignee:'A',time:'07:20'}
 const result=view("result=['2027-01-02','2027-01-03','2027-01-04','2027-01-08'].map(d=>agendaFor(d).map(r=>r.assignee))",{records:[routine]})
 assert.deepEqual(result,[[],[],['B'],['C']])
 const a=view("result=routineRows({steps:'Pack',gap:5,rotation:'',time:'07:20',due:'2027-01-02',repeat:'Weekdays'})")
 assert.equal(a[0].due,'2027-01-04')
 assert.equal((await call('planner/save',{items:[{...routine,due:'2027-01-03'}]})).status,400)
 assert.equal((await call('planner/save',{items:[routine]})).created.length,1)
 const r=(await call()).records[0]
 assert.equal((await call('records/'+r.id+'/complete',{},{version:r.updatedAt})).status,200)
 const next=(await call()).records[0]
 assert.equal(next.due,'2027-01-04')
 assert.equal(next.assignee,'B')
})
test('Timed reminders wait until the scheduled hour and completed items stay quiet',()=>{
 const result=view("const dateOffset=()=> '2027-01-01',data={due:'2027-01-01',time:'07:20'};result=[...['07:18','07:20','08:00'].map(t=>readyToNotify(data,'2027-01-01',t)),readyToNotify({...data,status:'Done'},'2027-01-01','08:30'),readyToNotify({...data,due:'2026-12-31'},'2027-01-01','06:30')]")
 assert.deepEqual(result,[false,true,true,false,true])
})
test('The built client compiles, weekday calendar exports include duration and alerts, and the print control works',async()=>{
 const client=['release','planner','planforms','app'].map(f=>readFileSync('web/'+f+'.js','utf8')).join('\n')
 assert.doesNotThrow(()=>new Function(client))
 const cal=client.slice(client.indexOf('function icsEsc'),client.indexOf('function csvValue'))
 const cx={downloadFile:(name,body)=>{cx.body=body},window:{print(){cx.printed=true}},document:{addEventListener(){}},state:{records:[]}}
 await runInNewContext(js+'\n'+readFileSync('web/planforms.js','utf8')+'\n'+cal+"\nconst done=()=>false,noShare=()=>false;calendarFile([{id:'sample',due:'2027-01-01',title:'Breakfast',time:'07:15',duration:10,repeat:'Weekdays'}]);plannerAction('plan-print',{dataset:{}})",cx)
 assert.ok(cx.body.includes('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'))
 assert.ok(cx.body.includes('DURATION:PT10M'))
 assert.ok(cx.body.includes('TRIGGER:PT0M'))
 assert.ok(cx.printed)
})
