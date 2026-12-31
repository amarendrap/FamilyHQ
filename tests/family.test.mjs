import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const assignment={module:'education',title:'Write an essay',assignee:'Sam',due:'2027-01-31',time:'17:30'};
const step={title:'Outline',assignee:'Sam',due:'2027-01-29',time:'16:00',duration:35}
const guests=[{name:'Jo + family',count:3,response:'Awaiting reply'}]
const event={module:'celebrations',title:'Party',due:'2027-02-05',repeat:'Yearly',family:{guests,rsvpBy:'2027-02-01',budget:'100',estimates:[{title:'Cupcakes',amount:'32.75'}]}}
const activity={module:'schedule',title:'Practice',assignee:'Sam',due:'2027-01-31',time:'16:00',duration:60,repeat:'Weekly',family:{planSteps:[step],driver:'Jo',pickup:'17:00'}}
async function fixture(){
 const {call}=instance();
 for(const role of ['adult','member','viewer'])await call('members',{name:role,email:role+'@example.test',role})
 const read=async (user='owner')=>call('state',undefined,{user})
 const patch=(r,v,user='owner')=>call('records/'+r.id+'/family',v,{version:r.updatedAt,user})
 return {call,read,patch}
}
test('An old school record acquires a checklist without losing deadlines. Concurrent edits are rejected',async()=>{
 const {call,read,patch}=await fixture()
 const r=await call('records',assignment)
 assert.equal((await patch(r,{planSteps:[step]},'member')).status,200)
 assert.equal((await patch(r,{planSteps:[]})).status,409)
 const [a]=(await read()).records
 assert.equal(a.time,'17:30');assert.equal(a.title,assignment.title)
 assert.equal(a.planSteps[0].duration,35)
 const id=a.planSteps[0].id
 assert.equal((await patch(a,{planSteps:[{...a.planSteps[0],done:true}]})).status,200)
 const [b]=(await read()).records
 assert.equal(b.planSteps[0].id,id);assert.ok(b.planSteps[0].done);assert.equal(b.status,'Planned')
})
test('Only adults can manage RSVP information and cost estimates. Viewers cannot edit a shared checklist',async()=>{
 const {call,read,patch}=await fixture()
 const r=await call('records',event)
 assert.equal(r.status,200)
 for(const user of ['viewer','member']){
  const s=await read(user)
  assert.equal(s.records.length,1)
  for(const k of ['guests','rsvpBy','estimates','budget'])assert.ok(!(k in s.records[0]))
  assert.equal((await patch(r,{guests:[]},user)).status,403)
  assert.equal((await patch(r,{budget:42},user)).status,403)
  assert.equal((await call('records',event,{user})).status,403)
 }
 assert.equal((await patch(r,{planSteps:[step]},'viewer')).status,403)
 assert.equal((await patch(r,{planSteps:[step]},'member')).status,200)
 const [s]=(await read('adult')).records
 assert.equal(s.guests[0].name,guests[0].name);assert.equal(s.estimates[0].amount,'32.75')
 assert.equal((await patch(s,{guests:[{...s.guests[0],response:'Going'}]},'adult')).status,200)
 const a=await read();assert.equal(a.records[0].guests[0].response,'Going');assert.equal(a.payments.length,0)
})
test('Invalid or duplicate RSVPs, invalid dates, prices and pickup times are rejected atomically',async()=>{
 const {call,read,patch}=await fixture()
 const r=await call('records',event)
 for(const v of [{guests:guests.concat(guests)},{guests:[{...guests[0],count:0}]},{guests:[{...guests[0],response:'yes'}]},{rsvpBy:'2027-03-31'},{rsvpBy:'2027-01-32'},{estimates:[{title:'Cake',amount:'12.005'}]},{planSteps:[{...step,due:'2027-02-30'}]},{planSteps:[{...step,duration:-3}]},{planSteps:[{...step,time:'25:13'}]},{planSteps:[{...step,due:''}]},{pickup:'16:00'}]){
  assert.equal((await patch(r,v)).status,400)
 }
 assert.equal((await call('records',{...activity,family:{pickup:'11:00'}})).status,400)
 assert.equal((await read()).records.length,1)
 assert.equal((await read()).records[0].updatedAt,r.updatedAt)
})
test('Completing a weekly activity shifts preparatory dates and clears earlier checkmarks',async()=>{
 const {call,read}=await fixture()
 const r=await call('records',{...activity,family:{...activity.family,planSteps:[{...step,done:true}]}})
 assert.equal((await call('records/'+r.id+'/complete',{},{version:r.updatedAt})).status,200)
 const [a]=(await read()).records
 assert.equal(a.due,'2027-02-07');assert.equal(a.planSteps[0].due,'2027-02-05')
 assert.equal(a.planSteps[0].done,false);assert.equal(a.pickup,'17:00')
})
test('Annual party rolls forward and asks for fresh replies',async()=>{
 const {call,read}=await fixture()
 const r=await call('records',{...event,family:{...event.family,guests:[{...guests[0],response:'Going'}]}})
 await call('records/'+r.id+'/complete',{},{version:r.updatedAt})
 const [a]=(await read()).records
 assert.equal(a.due,'2028-02-05');assert.equal(a.rsvpBy,'2028-02-01')
 assert.equal(a.guests[0].response,'Awaiting reply')
})
test('Trip stop durations and packing quantities coexist with older itineraries and adult-only budgets',async()=>{
 const {call,read,patch}=await fixture()
 const data={module:'trips',title:'Weekend',due:'2027-05-01',start:'2027-05-01',end:'2027-05-03',tripItems:[{kind:'stop',title:'Walk',date:'2027-05-02',duration:45,category:'Activity'},{kind:'pack',title:'Socks',person:'Sam',quantity:3}]}
 for(const invalid of [{duration:1441},{duration:-1}])assert.equal((await call('planner/save',{items:[{...data,tripItems:[{...data.tripItems[0],...invalid}]}]})).status,400)
 assert.equal((await call('planner/save',{items:[{...data,tripItems:[{...data.tripItems[1],quantity:0}]}]})).status,400)
 await call('planner/save',{items:[data]})
 const [r]=(await read()).records
 assert.equal(r.tripItems[1].quantity,3);assert.equal(r.tripItems[0].duration,45)
 assert.equal((await patch(r,{planSteps:[step],budget:'45.50',estimates:[{title:'Tickets',amount:'26.99'}]})).status,200)
 const [child]=(await read('member')).records
 assert.equal(child.estimates,undefined);assert.equal(child.planSteps.length,1)
 assert.equal((await read()).payments.length,0)
})
test('Deleted plans are protected. Restoring returns their checklist and guest list',async()=>{
 const {call,read,patch}=await fixture()
 const r=await call('records',{...event,family:{...event.family,planSteps:[step]}})
 const trashed=await call('records/'+r.id,undefined,{method:'DELETE',version:r.updatedAt})
 assert.equal((await patch(trashed,{guests:[]})).status,404)
 assert.equal((await read()).records.length,0)
 assert.equal((await call('records/'+r.id+'/restore',{},{version:trashed.updatedAt})).status,200)
 assert.equal((await read()).records[0].planSteps.length,1);assert.equal((await read()).records[0].guests.length,1)
})
const client=['planner','family','planviews'].map(n=>readFileSync('web/'+n+'.js','utf8')).join('\n')
function run(code,records=[]){
 const ctx={state:{records,settings:{currency:'CAD'}},done:r=>['Done','Paid','Cancelled'].includes(r.status),document:{addEventListener(){}},today:()=> '2027-01-25',allowed:()=>true,esc:String,formatDate:x=>x,money:n=>Number(n).toFixed(2),options:()=>''}
 return JSON.parse(JSON.stringify(runInNewContext(client+'\n'+code,ctx)))
}
test('Suggested study sessions skip busy times, ignore filters, respect deadlines and leave other students alone',()=>{
 const busy={module:'schedule',id:'a',title:'Team',assignee:'sam',due:'2027-01-25',time:'16:30',duration:60,repeat:'Daily'}
 const code=`whoWeek='unrelated';fpGenerate({module:'education',due:'2027-01-25',assignee:'Sam',time:'18:00'},'Project','16:30',25,0)`
 const rows=run(code,[busy])
 assert.equal(rows[0].time,'17:30');assert.equal(rows[1].time,'')
 assert.equal(run(code,[{...busy,assignee:'Jo'}])[0].time,'16:30')
})
test('Steps, projected pickups, RSVP follow-ups and stops occur only once and closed tasks disappear',()=>{
 const records=[{...activity,...activity.family,id:'1'},{...event,...event.family,id:'2'},{module:'trips',id:'3',title:'Trip',tripItems:[{kind:'stop',id:'4',title:'Stop',date:'2027-01-31',time:'16:15',duration:30,person:'Sam'}]}]
 const items=run("agendaFor('2027-01-31')",records)
 assert.equal(items.length,3);assert.equal(items.filter(x=>x.clash).length,2)
 assert.equal(run("agendaFor('2027-02-07').filter(x=>x.assignee==='Jo')",records).length,1)
 assert.equal(run("fpEvents().filter(x=>x.privateEvent)",records).length,1)
 assert.equal(run('fpEvents()',records.map(r=>({...r,status:'Done'}))).length,0)
})
test('Trip plan combines separate stop costs and additional estimates once with integer cents',()=>{
 const panel=run("fpBudget({budget:'100',costs:{s:'2.15'},estimates:[{amount:'88.84',title:'Stay'}]},false)")
 assert.match(panel,/90\.99/);assert.match(panel,/9\.01 remaining/)
})
test('Same-day suggestions respect the household clock and avoid pushing work late at night',()=>{
 const code=`fpGenerate({module:'education',due:'2027-01-25',assignee:'Sam'},'Homework','16:30',25,`
 assert.equal(run(code+'1027)')[0].time,'17:15')
 assert.equal(run(code+'1257)')[0].time,'')
})
const allClient=['kitchen-common','web/release','web/planner','web/planforms','web/finance','web/moneyui','web/kitchen','web/cookbook','web/family','web/planviews','web/briefing','web/assistant','web/reminders','web/calendars','web/automations','web/home-reset','web/app'].map(n=>readFileSync(n+'.js','utf8')).join('\n')
function render(state,code){
 const ctx={data:state,document:{addEventListener(){},getElementById(){return {}}},window:{},location:{},result:null}
 runInNewContext(allClient.slice(0,allClient.lastIndexOf('(async()=>{try{await refresh();'))+'\nstate=data;\n'+code,ctx)
 return ctx.result
}
test('Search updates the upcoming plan and the list, and the overview counts records separately from their steps',async()=>{
 const {call,read}=await fixture()
 await call('records',{...assignment,family:{planSteps:[step]}})
 await call('records',{...assignment,title:'Science display',assignee:'Ali',family:{planSteps:[{...step,title:'Find pictures',assignee:'Ali'}]}})
 const data=await read()
 const [main,filtered,byPerson]=render(data,`const main=dashboard();fpQuery='pictures';const filtered=fpView();fpQuery='';fpWho='Sam';result=[main,filtered,fpView()]`)
 assert.ok(main.includes('Children &amp; education</b><small>2 open items'))
 assert.doesNotMatch(filtered,/Write an essay/);assert.match(filtered,/Find pictures/)
 assert.doesNotMatch(byPerson,/Science display/);assert.match(byPerson,/Write an essay/)
})
test('Role-specific views and calendar export keep guest details private and step links intact',async()=>{
 const {call,read}=await fixture()
 await call('records',{...event,family:{...event.family,planSteps:[step]}})
 const a=await read()
 const [adult,ics]=render(a,`let output;downloadFile=(filename,content)=>{output=content};fpId=state.records[0].id;calendarFile(state.records.concat(fpEvents().filter(x=>!x.privateEvent)));result=[fpView(),output]`)
 assert.match(adult,/Guest list/);assert.ok(adult.includes('Jo + family'))
 assert.match(ics,/Outline/);assert.doesNotMatch(ics,/Jo \+ family|Cupcakes|Check replies/)
 const limited=render(await read('viewer'),`fpId=state.records[0].id;result=fpView()`)
 assert.doesNotMatch(limited,/Guest list|Jo \+ family|Cupcakes|Add step|Cost plan/)
 assert.match(limited,/Outline/)
})
test('A household member cannot indirectly clear a recurring celebration’s private RSVPs',async()=>{
 const {call,read}=await fixture()
 const r=await call('records',{...event,family:{...event.family,guests:[{...guests[0],response:'Going'}]}})
 assert.equal((await call('records/'+r.id+'/complete',{},{version:r.updatedAt,user:'member'})).status,403)
 assert.equal((await read()).records[0].guests[0].response,'Going')
})
