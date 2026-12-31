import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance()
const html=await (await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})
const d=n=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
function ui(expr,data={},extra={}){
 const ctx={data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra}
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="today";\n'+expr,ctx)))
}
const ok=r=>assert.equal(r.status,200,r.error)
const uuid=i=>String(i).padStart(36,'0')
const ref=(i,day=date)=>'r|'+uuid(i)+'|'+day
const save={action:'priorities',date,refs:[ref(1)],version:'new'}
const preference={action:'start-page',start:'dashboard',shortcuts:['week','kitchen'],version:'new'}
async function fixture(){
 const {call,sql}=instance()
 const get=(user='owner')=>call('state',undefined,{user})
 const invite=async user=>{ok(await call('members',{name:user,role:user,email:user+'@example.test'}));ok(await get(user))}
 const write=(v,user='owner',args={})=>call('reminders',v,{user,...args})
 ok(await get())
 return {call,sql,get,write,invite}
}
test('5.0 priorities and startup preferences are encrypted, private and present on the next read',async()=>{
 const {get,write,invite,sql}=await fixture()
 await invite('adult')
 const a=await write(save);ok(a)
 const b=await write({...preference,version:a.revision});ok(b)
 assert.deepEqual((await get()).reminders.priorities[0].refs,save.refs)
 assert.deepEqual((await get()).reminders.home.shortcuts,preference.shortcuts)
 assert.equal((await get('adult')).reminders.home,undefined)
 assert.equal((await get('adult')).reminders.priorities,undefined)
 assert.doesNotMatch(JSON.stringify(sql.prepare('select * from reminder_profiles').all()),/dashboard|kitchen|0000000000000000/)
 assert.equal((await get()).records.length,0)
})
test('5.0 stale home changes cannot overwrite newer decisions or delivery settings',async()=>{
 const {write,get}=await fixture()
 const prefs={action:'preferences',version:'new',start:'22:00',end:'07:00',morning:'07:30',evening:'19:00',follow:60,quiet:true,personal:true,daily:true,nightly:false,sunday:false}
 const first=await write(prefs);ok(first)
 const a=await write({...save,version:first.revision});ok(a)
 assert.equal((await write({...preference,version:first.revision})).status,409)
 assert.deepEqual(first.prefs,(await get()).reminders.prefs)
 const next=await write({action:'ack',key:'r|123',version:a.revision})
 assert.deepEqual(next.priorities,a.priorities)
})
test('5.0 permissions restrict shortcut destinations and teens remain board only',async()=>{
 const {write,get,invite}=await fixture()
 for(const role of ['member','viewer','teen'])await invite(role)
 for(const role of ['member','viewer']){
  assert.equal((await write({...preference,shortcuts:['finance']},role)).status,400)
  ok(await write(preference,role));assert.equal(ui('dyStart()',await get(role)),'dashboard')
 }
 assert.equal((await write(save,'teen')).status,403)
 assert.equal((await get('teen')).reminders,undefined)
 assert.equal(ui('dyView()',await get('teen')),'')
 assert.equal((await write(save,'owner',{origin:'https://other.test'})).status,403)
})
test('5.0 rejects free text, out of window dates, ambiguous references and overfull selections',async()=>{
 const {write}=await fixture()
 for(const v of [{date:d(-1)},{date:d(7)},{refs:[ref(1,d(1))]},{refs:[ref(1),ref(1)]},{refs:[ref(1),ref(2),ref(3),ref(4)]},{refs:['Take a walk']},{refs:[{title:'Private'}]},{date:'not-a-date'},{refs:[ref(1,'2026-02-30')]}])
  assert.equal((await write({...save,...v})).status,400,JSON.stringify(v))
 for(const v of [{start:'health'},{shortcuts:['week','week']},{shortcuts:['reports','calendar','journey','board','week']},{shortcuts:['https://example.com']},{shortcuts:['__proto__']}])
  assert.equal((await write({...preference,...v})).status,400)
})
test('5.0 days are independent, overdue choices belong only to today and unstar is scoped',async()=>{
 const {write,get}=await fixture()
 const a=await write({...save,refs:[ref(1,d(-1))]});ok(a)
 const b=await write({...save,date:d(6),refs:[ref(1,d(6))],version:a.revision});ok(b)
 ok(await write({...save,refs:[],version:b.revision}))
 assert.deepEqual((await get()).reminders.priorities,[{date:d(6),refs:[ref(1,d(6))]}])
})
const row=(i,attrs={})=>({id:uuid(i),module:'routines',due:date,assignee:'Sam',title:'Item '+i,status:'Planned',...attrs})
const mock=(records=[],patch={})=>({member:{name:'Taylor',role:'admin'},records,settings:{setup:true},activity:[],members:[],...patch})
const plan=(records,day=date,person='',patch={},now=510)=>ui('dyBuild(day,who,now)',mock(records,patch),{day,who:person,now})
const slot=(records,options={},patch={},now=420)=>ui('dySlots(v,now)',mock(records,patch),{v:{date,from:'08:00',until:'11:00',length:'30',...options},now})
test('5.0 Today is a complete empty state and legacy Overview is reachable',async()=>{
 const {get}=await fixture()
 const data=await get()
 const html=ui('dyView()+dyDock()',data)
 for(const label of ['Set up household','No open plans','My top 3','Day sheet','Find time','Customize','All tools'])assert.ok(html.includes(label),label)
 assert.equal(ui('dyStart()',data),'today')
 assert.match(ui('dashboard()',data),/Explore your household/)
})
test('5.0 Today renders for all shared roles and only adults get finance and health shortcuts',async()=>{
 const {get,invite}=await fixture()
 for(const user of ['viewer','member','adult']){
  await invite(user)
  const page=ui('dyView()+dyDock()',await get(user))
  if(user==='viewer')assert.doesNotMatch(page,/Add routine|dy-add|Add item/)
  if(user!=='adult')assert.doesNotMatch(page,/Upcoming bills|My health|Home &amp; garage/)
  else assert.match(page,/Upcoming bills/)
 }
})
test('5.0 agenda picks up trip stops, event pickups, prep steps and family board work',()=>{
 const records=[row(1,{module:'schedule',time:'09:00',pickup:'10:15',driver:'Alex',planSteps:[{id:uuid(8),due:date,title:'Pack',assignee:'sam'}]}),
 row(2,{module:'trips',tripItems:[{kind:'stop',id:uuid(9),date,title:'Train',time:'08:30'}]})]
 const board={people:[{name:'Alex',id:'A'}],items:[{id:uuid(6),title:'Walk',kind:'work',person:'A',due:date,status:'In progress'}]}
 const {visible}=plan(records,date,'',{board})
 assert.deepEqual(visible.slice(0,3).map(x=>x.source),['trip','record','pickup'])
 assert.equal(new Set(visible.map(x=>x.ref)).size,6);assert.equal(visible.length,6)
 assert.deepEqual(plan(records,date,'alex',{board}).visible.map(x=>x.source),['pickup','board'])
})
test('5.0 saved references match current titles and disappear on closure',()=>{
 const patch={reminders:{priorities:[{date,refs:[ref(1),ref(2),ref(9)]}]}}
 const r=plan([row(1,{title:'Updated'}),row(2,{status:'Done'})],date,'',patch)
 assert.deepEqual(r.focus.map(x=>x.title),['Updated'])
})
test('5.0 rotating future activities are previews, never marked as current work or printable',()=>{
 const items=[row(1,{repeat:'Daily',rotation:'Sam, Ali'})]
 const t=plan(items,d(1),'ali')
 assert.equal(t.visible[0].preview,true)
 assert.equal(t.visible[0].printable,false)
 assert.equal(t.counts[0],0);assert.equal(t.counts[1],1)
 assert.equal(t.tabs.Overdue,undefined)
})
test('5.0 overdue tasks stay separate, review items are not late and cancelled items disappear',()=>{
 const t=plan([row(1,{due:d(-1)}),row(2),row(3,{status:'Cancelled'}),row(4,{due:d(-3),status:'In review'})])
 assert.equal(t.overdue.length,1);assert.equal(t.visible.length,1)
 assert.equal(t.tabs['To-dos'][0].title,'Item 2')
})
test('5.0 next appointment reflects in-progress times, then skips ended activities',()=>{
 const items=[row(1,{time:'08:00',duration:60}),row(2,{time:'09:00'}),row(3)]
 assert.equal(plan(items).next.title,'Item 1')
 assert.equal(plan(items,date,'',{},540).next.title,'Item 2')
 assert.equal(plan(items,date,'',{},580).next,undefined)
})
test('5.0 conflicts include the previous night, adjacent times are allowed and shared names normalize',()=>{
 const rows=[row(1,{due:d(-1),time:'23:45',duration:45}),row(2,{time:'00:10',assignee:'SAM',duration:20}),row(3,{time:'00:30'}),row(4,{time:'00:10',assignee:'Jo'})]
 assert.deepEqual(plan(rows).clashes.map(x=>x.title),['Item 2'])
 const nested=plan([row(1,{time:'10:00',duration:120}),row(2,{time:'10:15'}),row(3,{time:'11:45'})])
 assert.equal(nested.clashes.length,3)
})
test('5.0 confidential data and financial details stay out of the plan, including guest replies',()=>{
 const rows=['documents','wellness','expenses','utilities'].map((module,i)=>row(i,{module,title:'Secret'}))
 rows.push(row(9,{module:'celebrations',rsvpBy:date,guests:[{name:'Secret',response:'Awaiting reply'}],description:'Secret',budget:'945'}))
 assert.doesNotMatch(JSON.stringify(plan(rows)),/Secret|945|Check replies/)
})
test('5.0 day sheet outputs confirmed activities only and names are opt-in',()=>{
 const rows=[row(1,{title:'Lunch',description:'Sensitive',time:'12:00',location:'Secret'}),row(2,{module:'trips',title:'Secret'}),row(3,{module:'home',title:'Secret'}),row(4,{module:'schedule',title:'Play',planSteps:[{id:uuid(6),due:date,title:'Secret'}]})]
 const visible=plan(rows).visible
 const out=ui('dySheetText(items)',mock(),{items:visible})
 assert.doesNotMatch(out,/Sam|Secret|Sensitive|UUID/);assert.match(out,/Lunch/);assert.match(out,/Play/)
 assert.match(ui('dySheetText(items,true)',mock(),{items:visible}),/Sam/)
})
test('5.0 titles and names are escaped in timeline, focus and upcoming links',()=>{
 const s=mock([row(1,{title:'<script>x</script>',time:'14:00',assignee:'<img>'})],{reminders:{priorities:[{date,refs:[ref(1)]}]}})
 const out=ui("const z=dyBuild('','',0);dyHero(z)+dyAgenda(z)+dyTop(z)",s)
 assert.doesNotMatch(out,/<script>|<img>/);assert.match(out,/&lt;script&gt;/)
})
test('5.0 time finder respects private busy periods without returning any source details',()=>{
 const rows=[row(1,{time:'08:30',module:'wellness',title:'Secret',duration:'30'})]
 const slots=slot(rows,{}, {health:{busy:[{date,time:'09:30',duration:40,title:'Private'}]}})
 assert.deepEqual(slots.map(x=>x.start),['08:00','09:00','10:10'])
 assert.doesNotMatch(JSON.stringify(slots),/Secret|Private/)
})
test('5.0 time finder accounts for overnight carryover and the current time',()=>{
 const overnight=row(1,{due:d(-1),time:'23:30',duration:120})
 assert.equal(slot([overnight],{from:'00:30'},{},0)[0].start,'01:30')
 assert.equal(slot([],{}, {},493)[0].start,'08:15')
 assert.deepEqual(slot([],{}, {},632),[])
})
test('5.0 shared blocks remain busy for a named participant while unrelated commitments stay free',()=>{
 const rows=[row(1,{time:'08:00'}),row(2,{time:'08:30',assignee:''}),row(3,{time:'09:00',assignee:'Ali'})]
 assert.equal(slot(rows)[0].start,'09:30')
 assert.equal(slot(rows,{person:'ali'})[0].start,'08:00')
 assert.equal(slot(rows,{person:'sam'})[0].start,'09:00')
})
test('5.0 moving an item ignores its current time but never overrides another appointment',()=>{
 const rows=[row(1,{time:'08:00'}),row(2,{time:'08:30'})]
 assert.deepEqual(slot(rows,{exclude:ref(1)}).map(x=>x.start),['08:00','09:00'])
 const flags=ui("dyBuild('','',0).visible.map(dyMovable)",mock([row(1),row(2,{repeat:'Daily'}),row(3,{calendarKey:'linked'}),row(4,{module:'trips'})]))
 assert.deepEqual(flags,[true,false,false,false])
})
test('5.0 bad time windows, dates and durations do not produce suggestions',()=>{
 for(const v of [{date:d(-1)},{date:d(7)},{from:'20:00'},{from:'99:00'},{length:0},{length:'1.5'},{length:725},{until:''}])assert.deepEqual(slot([],v),[])
})

test('5.0 duration comes from the requested minutes, not the count of HTML form controls',async()=>{
 const {get,call}=await fixture()
 const state=await get()
 const binding=ui(`
  let opened,fields;
  const form={elements:{length:6,date:{value:date},from:{value:'08:00'},until:{value:'18:00'},duration:{value:'45'},person:{value:''}},reportValidity:()=>true,querySelector:()=>({})};
  dyForm=(title,id,markup)=>{fields=markup;return form};
  editForm=(module,existing,preset)=>{opened={module,existing,preset}};
  dyFind(dyBuild(date,'',0));
  const slots=form.compute();
  dyUse(form,slots[0].start);
  [fields.includes('name="duration"'),slots,opened]
 `,state,{date:d(1)})
 assert.equal(binding[0],true)
 assert.deepEqual(binding[1],[{start:'08:00',end:'08:45',until:'18:00'}])
 assert.equal(binding[2].existing,null)
 assert.equal(binding[2].module,'schedule')
 assert.deepEqual(binding[2].preset,{due:d(1),time:'08:00',duration:'45',assignee:''})
 assert.equal((await get()).records.length,0)
 ok(await call('records',{module:'schedule',title:'Test outing',...binding[2].preset}))
 const plan=ui('dyBuild(date,"",0)',await get(),{date:d(1)})
 assert.equal(plan.next.title,'Test outing')
 assert.equal(plan.next.minutes,45)
 assert.equal(plan.next.time,'08:00')
})
test('5.0 moving a one-off task preserves its details and uses a review step',()=>{
 const x=row(9,{title:'One-off task',description:'Keep detail',time:'11:00',updatedAt:'v1'})
 const moved=ui(`
 const item=dyBuild(today(),'sam',0).visible[0],current=state.records[0];
 let result;
 editForm=(m,v)=>{result={m,v}};
 dyUse({item,current,elements:{date:{value:tomorrow},duration:{value:'40'}},compute:()=>[{start:'14:15'}],reportValidity:()=>true},'14:15');
 [result,current]
 `,mock([x]),{tomorrow:d(1)})
 assert.deepEqual(moved[0].v,{...x,due:d(1),duration:'40',time:'14:15'})
 assert.deepEqual(moved[1],x)
})

