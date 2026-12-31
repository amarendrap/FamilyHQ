import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
// Exercise the deployed client bundle so new assistant modules and their dependencies are included.
const fixture=instance(),html=await(await fixture.app.fetch(new Request('https://example.test/'),fixture.env)).text()
const client=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0]
function render(data,code){
 const ctx={data,document:{addEventListener(){},getElementById(){return {}}},window:{},location:{},result:null}
 runInNewContext(client.slice(0,client.lastIndexOf('(async()=>{try{await refresh();'))+'\nstate=data;localToday=()=>"2026-12-26";\n'+code,ctx)
 return JSON.parse(JSON.stringify(ctx.result))
}
async function setup(){
 const f=instance()
 for(const role of ['adult','member','viewer']){
  await f.call('members',{name:role,role,email:role+'@example.test'})
  await f.call('state',undefined,{user:role})
 }
 return f
}
async function rpc(f,args,user='owner',write=false,uid=user){
 const headers={'content-type':'application/json'}
 if(user){headers['oai-authenticated-user-id']=uid;headers['oai-authenticated-user-email']=user+'@example.test'}
 const name=write?'send_planner_draft':'read_assistant_request'
 const body=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})
 const response=await f.app.fetch(new Request('https://example.test/mcp',{method:'POST',headers,body}),f.env)
 return (await response.json()).result
}
const request={kind:'message',text:'a private sample request',approved:true}
const reply={title:'Sample subject',text:'Private response'}
test('Explicit review is required and only the signed-in requester can access an encrypted request',async()=>{
 const f=await setup(),{call,sql}=f
 for(const change of [{approved:false},{approved:1},{text:' '},{text:'x'.repeat(5001)},{kind:'other'}])assert.equal((await call('planner/request',{...request,...change})).status,400)
 assert.equal((await call('planner/request',request,{user:'viewer'})).status,403)
 assert.equal((await call('planner/request',request,{origin:'https://foreign.test'})).status,403)
 const x=await call('planner/request',request)
 assert.equal(x.status,200);assert.equal(x.expires-x.created,15*60000)
 assert.match(x.id,/^[0-9a-f]{32}$/)
 assert.equal((await call('planner/request',request)).status,409)
 assert.ok(!sql.prepare('SELECT body FROM assistant_requests').get().body.includes(request.text))
 const inbox=await call('planner/drafts')
 assert.equal(inbox.request.id,x.id);assert.ok(!JSON.stringify(inbox).includes(request.text))
 assert.equal((await call('planner/drafts',undefined,{user:'adult'})).request,null)
 assert.ok(!JSON.stringify(await call()).includes(request.text))
 for(const user of ['adult','member','viewer',''])assert.equal((await rpc(f,{request_id:x.id},user)).isError,true)
 assert.equal((await rpc(f,{request_id:x.id},'owner',false,'wrong-account')).isError,true)
 await call('planner/request/'+x.id,undefined,{method:'DELETE',user:'adult'})
 const result=await rpc(f,{request_id:x.id})
 assert.equal(result.isError,false)
 assert.deepEqual(JSON.parse(result.content[0].text),{kind:'message',approved_text:request.text,request_id:x.id})
})
test('Cancellation, expiry and a change of permissions all invalidate access and replies',async()=>{
 const f=await setup(),{call,sql}=f
 for(const scenario of ['cancel','expire','role']){
  const {id}=await call('planner/request',request,{user:'member'})
  assert.equal((await rpc(f,{request_id:id},'member')).isError,false)
  if(scenario==='cancel')await call('planner/request/'+id,undefined,{user:'member',method:'DELETE'})
  if(scenario==='expire')sql.exec('UPDATE assistant_requests SET expires=0')
  if(scenario==='role')await call('members',{name:'member',role:'adult',email:'member@example.test'})
  assert.equal((await rpc(f,{request_id:id},'member')).isError,true)
  assert.equal((await rpc(f,{request_id:id,...reply},'member',true)).isError,true)
 }
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM planner_drafts').get().n,0)
})
test('Only one matching reply can close a request. Message replies cannot add plan items',async()=>{
 const f=await setup(),{call}=f,{id}=await call('planner/request',request),args={request_id:id,...reply}
 assert.equal((await rpc(f,args,'adult',true)).isError,true)
 assert.equal((await rpc(f,{...args,items:[{module:'groceries',title:'Olives'}]},'owner',true)).isError,true)
 const replies=await Promise.all([rpc(f,args,'owner',true),rpc(f,args,'owner',true)])
 assert.equal(replies.filter(d=>!d.isError).length,1)
 const box=await call('planner/drafts')
 assert.equal(box.drafts.length,1);assert.equal(box.drafts[0].fromAssistant,true);assert.equal(box.request,null)
 assert.equal((await rpc(f,{request_id:id})).isError,true)
 assert.equal((await call()).records.length,0)
})
test('Plan responses cannot post payments or modify records. Text editing cannot replace structured plans',async()=>{
 const f=await setup(),{call}=f,{id}=await call('planner/request',{...request,kind:'plan'})
 const send=module=>rpc(f,{request_id:id,...reply,items:[{module,title:'A suggestion'}]},'owner',true)
 for(const key of ['expenses','utilities','documents','wellness'])assert.equal((await send(key)).isError,true)
 assert.equal((await send('education')).isError,false)
 const d=(await call('planner/drafts')).drafts[0]
 assert.equal((await call('planner/drafts/'+d.id,{...reply,created:d.created},{method:'PUT'})).status,400)
 const st=await call();assert.equal(st.records.length,0);assert.equal(st.payments.length,0)
})
test('Edits keep the original expiry, reject stale or foreign changes and leave one encrypted draft',async()=>{
 const {call,sql}=await setup()
 const {id}=await call('planner/drafts',reply),d=(await call('planner/drafts')).drafts[0]
 const update=(user='owner')=>call('planner/drafts/'+id,{title:'New subject',text:'Updated sample',created:d.created},{user,method:'PUT'})
 assert.equal((await update('adult')).status,409);assert.equal((await update()).status,200);assert.equal((await update()).status,409)
 const [x]=(await call('planner/drafts')).drafts
 assert.equal(x.title,'New subject');assert.equal(x.text,'Updated sample');assert.equal(x.expires,d.expires);assert.equal(x.id,id)
 assert.ok(!sql.prepare('SELECT body FROM planner_drafts').get().body.includes(x.text))
})
test('All assistant topics render, permissions restrict options, and questions route locally',async()=>{
 const {call}=await setup(),st=await call()
 const pages=render(st,`result=[...Object.keys(asTopics),'tomorrow','next','write','custom'].map(key=>{asMode=key;return asPage()})`)
 assert.ok(pages.every(p=>p.includes('Ask Family HQ')))
 const topics=render(st,`result=['Review our week','Plan seven dinners for four under $100','Draft a school email','Road trip','Passport expiry','Birthday party','Free time this weekend','Paid bills','Homework','Next week','Art inspiration'].map(asIntent)`)
 assert.deepEqual(topics,['review','meals','write','travel','renew','party','weekend','money','school','next','custom'])
 const viewer=render(await call('state',undefined,{user:'viewer'}),`result=asPage()`)
 assert.doesNotMatch(viewer,/Ask ChatGPT|Write a message|My drafts|Spending|Renewals|Add event/)
})
test('Free times account for overlaps and repeated events. Busy time export contains no names, titles or private records',async()=>{
 const st=await instance().call()
 const row={due:'2026-12-26',title:'Private name',module:'schedule',duration:60,time:'10:00',assignee:'Quinn',repeat:'Daily'}
 st.records=[row,{...row,time:'10:30'},{...row,module:'wellness',time:'13:30'},{...row,module:'documents',time:'14:45'}]
 const [busy,gaps,page,week,review]=render(st,`result=[asBusy('week'),asGaps(asDayRows(dateOffset(1)),dateOffset(1)),asTimeline('week'),asPeriod('next'),asReview()]`)
 assert.doesNotMatch(busy,/Quinn|Private|13:30|14:45/);assert.equal(busy.split('\n').length,14)
 assert.deepEqual(gaps.map(g=>[g.start,g.end]),[[540,600],[690,1200]])
 assert.match(page,/Check these times/);assert.equal(week[0],'2026-12-28');assert.equal(week[6],'2027-01-03');assert.match(review,/Sunday family review/)
})
test('Renewals respect the vault lock and date window. No document reference reaches the assistant',async()=>{
 const st=await instance().call()
 st.records=[{module:'documents',title:'Passport renewal',due:'2027-01-25',reference:'hidden-id'},{module:'documents',title:'Later',due:'2027-09-01'}]
 const [locked,open]=render(st,`const l=asRenewals();vaultTicket='ticket';state.vault.expires=Date.now()+60000;result=[l,asRenewals(30)]`)
 assert.doesNotMatch(locked,/Passport renewal/);assert.match(open,/Passport renewal/);assert.doesNotMatch(open,/hidden-id|Later/)
})
test('Spending uses posted cents after corrections, excludes future estimates and unpaid bills, and compares like periods',async()=>{
 const st=await instance().call()
 const p={id:'p',origin:'p',paid_on:'2026-12-15',category:'Utilities',cents:12500}
 st.payments=[p,{...p,id:'edit',cents:-2000},{...p,id:'p2',origin:'p2',paid_on:'2026-11-10',cents:8000},{...p,id:'late',origin:'late',paid_on:'2026-11-28'}]
 st.settings.budget=500
 st.records=[{module:'utilities',due:'2026-12-28',amount:'120',title:'Upcoming bill'}]
 const html=render(st,'result=asSpending()')
 for(const piece of ['105','395','25','higher','Upcoming bill'])assert.ok(html.includes(piece))
 assert.doesNotMatch(html,/225\.00/)
})
test('Meals are editable previews with quantity and budget, while short messages stay compact',async()=>{
 const st=await instance().call()
 const [m,menu,letter]=render(st,`result=[asMealPlan('7 vegetarian dinners for 4 within CAD $100').v,asMeals('dinners for 7 days'),renderLetter({format:'Short message',kind:'Follow-up',to:'Sam',from:'Jo',subject:'practice',details:'When is it?',tone:'Warm'})]`)
 assert.equal(m.servings,'4');assert.equal(m.days,'7');assert.equal(m.cap,'100');assert.match(menu,/4 servings/)
 assert.doesNotMatch(letter,/\n/);assert.match(letter,/Hi Sam,.*practice.*Thanks!/)
})
test('Weekend ideas show the suggested duration and skip activities already in the plan',async()=>{
 const st=await instance().call()
 st.records=[{title:'Library visit',due:'2026-12-27',module:'schedule'}]
 const h=render(st,`fpCurrentMinutes=()=>480;result=asTimeline('weekend')`)
 assert.match(h,/Bird photography walk<\/b><small>Sat, Dec 26 · 9:00 am – 10:00 am/)
 assert.doesNotMatch(h,/Library visit<\/b><small>/)
 assert.match(h,/Indoor scavenger hunt/);assert.doesNotMatch(h,/Family game night/)
})
test('An overnight shared booking blocks the next morning while untimed tasks do not consume time',async()=>{
 const st=await instance().call()
 st.records=[{title:'Night shift',due:'2026-12-26',module:'schedule',time:'23:30',duration:690},{title:'Chore',due:'2026-12-27',module:'routines'}]
 const gaps=render(st,`const d='2026-12-27';result=asGaps(asDayRows(d),d)`)
 assert.equal(gaps[0].start,660)
})
