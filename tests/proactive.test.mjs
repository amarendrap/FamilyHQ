import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance()
const html=await (await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function run(data,expr,args={}){
 const ctx={data,document:{getElementById(){return {}},addEventListener(){}},location:{origin:'https://example.test'},window:{},...args}
 return runInNewContext(script+'\nstate=data;localToday=()=>"2026-12-27";fpCurrentMinutes=()=>480;\n'+expr,ctx)
}
const ui=(st,expr,args)=>JSON.parse(JSON.stringify(run(st,expr,args)))
const record=(title,extra={})=>({title,id:title,module:'schedule',due:'2026-12-28',...extra})
test('4.0 routes planning questions locally and protects teen, viewer and member boundaries',async()=>{
 const {call}=instance()
 const st=await call()
 assert.deepEqual(ui(st,"['Daily briefing','Any conflicts?','How do we save money?','Family meeting agenda','Scan receipt'].map(asIntent)"),['brief','balance','savings','meeting','capture'])
 assert.match(ui(st,'asPage()'),/Your daily brief/)
 for(const role of ['viewer','member','teen']){
  await call('members',{name:role,email:role+'@example.test',role})
  const other=await call('state',undefined,{user:role})
  if(role==='teen'){
   assert.doesNotMatch(ui(other,'bdTeenShell()'),/Capture|Daily brief|Spending check/)
   assert.equal((await call('planner/drafts',{title:'x',text:'y'},{user:role})).status,403)
  }else{
   const page=ui(other,'asPage()')
   assert.doesNotMatch(page,/Spending check|Unlock to check|Payment|Review costs/)
   if(role==='viewer')assert.doesNotMatch(page,/Capture|Ask ChatGPT|My drafts/)
  }
 }
})
test('Same-person overlaps, overnight reservations and the board inform openings without exposing private events',async()=>{
 const st=await instance().call()
 st.records=[
  record('Overnight',{due:'2026-12-27',time:'23:00',duration:660,assignee:'Sam'}),
  record('Lesson',{time:'09:50',assignee:' sam ',duration:20}),
  record('Private visit',{module:'wellness',time:'10:00',duration:90,assignee:'PRIVATE'}),
  record('Another lesson',{time:'09:00',duration:50,assignee:'Pat'}),
  record('Ignore',{status:'Done',time:'11:00',duration:120})]
 st.board.items=[{...record('Chore',{time:'11:30',minutes:30}),kind:'work',status:'Open'}]
 const [n,mins,gap,people,page]=ui(st,"const s=paSchedule();[s.pairs.length,s.pairs[0].minutes,s.free(dateOffset(1))[0],s.people.map(x=>x.name),paBalance()+asTimeline('tomorrow')]")
 assert.equal(n,1);assert.equal(mins,10);assert.equal(gap.time,'12:00');assert.deepEqual(people.sort(),['Pat','Sam'])
 assert.doesNotMatch(page,/Private visit|PRIVATE|Ignore/)
 assert.match(page,/Chore/);assert.match(page,/12:00 pm/)
})
test('Workload totals count timed defaults, separate missing lengths and omit in-review work',async()=>{
 const st=await instance().call()
 st.records=[record('Piano',{assignee:'Sam',time:'15:00',repeat:'Daily'}),record('Bag',{assignee:'sam'})]
 st.board.items=[{...record('Tidying',{minutes:25,person:'kid',name:'Sam'}),kind:'work',status:'Open'},{...record('Submitted',{time:'15:00',person:'kid',name:'Sam'}),kind:'work',status:'In review'}]
 const [n,p,html]=ui(st,"const s=paSchedule();[s.pairs.length,s.people[0],paBrief()]")
 assert.equal(n,0);assert.equal(p.total,205);assert.equal(p.unknown,1);assert.equal(p.items.length,8)
 assert.match(html,/ready for review/)
})
test('Short study blocks stay before a deadline, account for bookings and stop after three',async()=>{
 const st=await instance().call()
 st.records=[record('Math quiz',{module:'education',assignee:'A',due:'2026-12-31'}),record('Training',{time:'16:00',duration:'60'})]
 const rows=ui(st,"paStudy(paSchedule())")
 assert.equal(rows.length,3);assert.equal(rows[1].time,'17:00')
 assert.ok(rows.every(x=>x.duration===25&&x.due<'2026-12-31'&&x.assignee==='A'))
 st.records.push(...rows)
 assert.deepEqual(ui(st,'paStudy(paSchedule())'),[])
})
test('Tomorrow prep avoids duplicates and private plans. ChatGPT starter contains counts only',async()=>{
 const st=await instance().call()
 st.records=[record('Science exam',{module:'education',assignee:'Sam'}),record('Duplicate'),record('Prep · Duplicate',{due:'2026-12-27'}),record('Private title',{module:'documents',reference:'SECRET'}),record('Bloodwork',{module:'wellness'})]
 const [prep,prompt,html,locked,open]=ui(st,"const s=paSchedule(),locked=paBrief();vaultTicket='ticket';state.vault.expires=Date.now()+50000;[paPrep(s),paPrompt('brief'),paMeeting(),locked,paBrief()]")
 assert.equal(prep.length,1);assert.match(prep[0].title,/Science exam/)
 assert.doesNotMatch(prompt,/Sam|Science exam|Private title|SECRET|Bloodwork/)
 assert.match(prompt,/Person 1/);assert.doesNotMatch(html+locked+open,/Private title|SECRET|Bloodwork/)
 assert.doesNotMatch(locked,/document to check/);assert.match(open,/1 document to check/)
})
test('Spending check includes scheduled costs once and compares corrected payments for matching days',async()=>{
 const st=await instance().call(),p={id:'p',origin:'p',paid_on:'2026-12-15',category:'Utilities',cents:12500}
 st.payments=[p,{...p,id:'edit',cents:-2000},{...p,id:'p2',origin:'p2',paid_on:'2026-11-10',cents:8000},{...p,id:'late',origin:'late',paid_on:'2026-11-28'}]
 st.settings.budget=200
 st.records=[record('Water',{module:'utilities',amount:'120'}),record('Outside',{module:'expenses',due:'2027-01-01',amount:'500'})]
 const s=ui(st,'paMoney()')
 assert.equal(s.projected,22500);assert.equal(s.delta,2500);assert.equal(s.room,-2500);assert.equal(s.trend[0].diff,2500)
 st.payments=st.payments.slice(0,2)
 assert.equal(ui(st,'paMoney().comparable'),false)
})
test('Capture separates school dates, time ranges and actions, ignores mail headers and deduplicates repeats',async()=>{
 const st=await instance().call()
 const q='From: Someone <x@example.test>\nSubject: School\nSchool concert on January 5, 2027 at 6:00 pm to 7:30 pm.\nPlease return the permission form by January 3, 2027.\nPlease return the permission form by January 3, 2027.'
 const rows=ui(st,'paParse(q)',{q})
 assert.equal(rows.length,2)
 assert.deepEqual(rows.map(r=>[r.title,r.module,r.due,r.time,r.duration]),[['School concert','schedule','2027-01-05','18:00',90],['Return the permission form','routines','2027-01-03','','']])
 const split=ui(st,"paParse('Subject: Field trip\\nDate: Monday January 4, 2027\\nTime: 9:00 am')")
 assert.equal(split.length,1);assert.equal(split[0].time,'09:00');assert.equal(split[0].title,'Field trip')
})
test('Ambiguous, impossible and conflicting dates stay blank. Year rollover is flagged',async()=>{
 const st=await instance().call()
 const dates=ui(st,"['01/02/2027','2027-02-30','Jan 2 and Jan 6','Wednesday January 5, 2027','January 10','2027-01-03','tomorrow','23/01/2027'].map(t=>paDate(t))")
 assert.deepEqual(dates.map(x=>x.date),['','','','','2027-01-10','2027-01-03','2026-12-28','2027-01-23'])
 assert.match(dates[4].note,/year/)
 assert.deepEqual(ui(st,"['midnight','noon','12 am','12 pm','13 pm','9:00 am and 2:00 pm'].map(t=>paTime(t).time)"),['00:00','12:00','00:00','12:00','',''])
})
test('Receipts and bills keep final totals separate from subtotals. Reject conflicting, foreign or refund totals',async()=>{
 const st=await instance().call()
 const receipt='Sample Market\n2026-12-23\nSubtotal 27.00\nTotal CAD 30.51'
 const rows=ui(st,"[paExpenseFields(receipt,true),paExpenseFields(receipt+'\\nTOTAL 31.51',true),paExpenseFields(receipt.replace('CAD','USD'),true),paExpenseFields(receipt+'\\nRefund',true),paExpenseFields('Winter class\\nFee $45 due January 10, 2027',false)]",{receipt})
 assert.equal(rows[0].date,'2026-12-23');assert.equal(rows[0].title,'Sample Market')
 assert.deepEqual(rows.map(r=>r.amount),['30.51','','','','45.00']);assert.equal(rows[4].date,'2027-01-10')
})
test('Private selection contains only reviewed fields, excluding raw text and unchecked items. Sharing reuses duplicate protection',async()=>{
 const {call,sql}=instance(),data=await call()
 const result=[]
 const values={title0:'Field day',type0:'schedule',due0:'2027-01-06',time0:'15:15',duration0:'60',who0:'',title1:'Ignored entry',raw:'Private source 984122'}
 await run(data,"api=async(path,method,payload)=>result.push(payload);navigate=()=>{};toast=()=>{};paSubmit({id:'pa-review'},{getAll:()=>['0'],has:()=>true},values)",{result,values})
 assert.equal(result.length,1)
 assert.doesNotMatch(JSON.stringify(result),/Ignored|Private source|984122/)
 assert.match(result[0].text,/Thank you for the update/)
 const draft=await call('planner/drafts',result[0]);assert.equal(draft.status,200)
 assert.equal((await call()).records.length,0);assert.equal((await call()).payments.length,0)
 assert.ok(!sql.prepare('SELECT body FROM planner_drafts').get().body.includes('Field day'))
 const box=await call('planner/drafts');assert.equal(box.request,null)
 const items=box.drafts[0].items
 assert.equal((await call('planner/save',{items,draft:draft.id})).created.length,1)
 assert.equal((await call('planner/save',{items})).skipped,1)
 assert.equal((await call()).records.length,1)
})
test('Markup from an email is escaped in source, title and proposal controls',async()=>{
 const st=await instance().call()
 const html=ui(st,`let out;modalOpen=(title,body)=>out=body;paReview(paParse('Meet <img src=x onerror=alert(1)> on 2027-01-03 at 3 pm'),'Review','q');out`)
 assert.doesNotMatch(html,/<img/);assert.match(html,/&lt;img/);assert.match(html,/Include a polite reply/)
})
test('The next seven days can cross a month and year without inflating the current budget',async()=>{
 const st=await instance().call()
 st.records=[record('Next bill',{due:'2027-01-02',module:'utilities',amount:'38.54'})]
 const [brief,summary,check]=ui(st,'[paBrief(),paMoney(),paSavings()]')
 assert.match(brief,/38\.54 open through/)
 assert.match(check,/38\.54 planned through/)
 assert.equal(summary.projected,0)
})
test('Future and past openings respect the household clock, including a Sunday weekend',async()=>{
 const st=await instance().call()
 const [past,now,future]=ui(st,"fpCurrentMinutes=()=>1062;const s=paSchedule(fpCurrentMinutes(),asPeriod('weekend'));[s.free('2026-12-26'),s.free(today())[0].time,paSchedule(fpCurrentMinutes(),[dateOffset(1)]).free(dateOffset(1))[0].time]")
 assert.deepEqual(past,[]);assert.equal(now,'17:45');assert.equal(future,'09:00')
})
test('A planned fee cannot create a payment until an adult separately records it',async()=>{
 const {call}=instance(),st=await call()
 const fields=ui(st,"paExpenseFields('Workshop\\nFee $24.90 due January 3, 2027',false)")
 const input={title:fields.title,amount:fields.amount,due:fields.date,status:'Planned',module:'expenses'}
 assert.equal((await call('records',input)).status,200)
 assert.equal((await call()).payments.length,0)
 await call('members',{role:'member',name:'Guest',email:'guest@example.test'})
 await call('state',undefined,{user:'guest'})
 assert.equal((await call('records',input,{user:'guest'})).status,403)
 assert.equal((await call()).records.length,1)
})
test('Pantry suggestions exclude past-date ingredients and do not reveal expense history',async()=>{
 const {call}=instance()
 for(const [name,expires] of [['Spinach','2026-12-26'],['Apples','2026-12-28']]){
  const res=await call('kitchen',{action:'stock',name,qty:2,unit:'pieces',expires},{version:(await call()).kitchen.version})
  assert.equal(res.status,200)
 }
 const [brief,agenda]=ui(await call(),'[paBrief(),paMeeting()]')
 assert.match(brief,/Check Spinach/);assert.match(brief,/Use soon · Apples/);assert.doesNotMatch(agenda,/Spinach/);assert.match(agenda,/Apples/)
})
