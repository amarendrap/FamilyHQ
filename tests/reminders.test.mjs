import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const client=['kitchen-common','web/release','web/planner','web/planforms','web/finance','web/moneyui','web/kitchen','web/cookbook','web/family','web/planviews','web/briefing','web/assistant','web/reminders','life-os','executive','workflows','web/workflows','web/calendars','web/automations','web/app'].map(n=>readFileSync(n+'.js','utf8')).join('\n')
async function run(data,code,extra={}){
 const ctx={data,document:{addEventListener(){},getElementById(){return {}}},window:{},location:{origin:'https://example.test'},result:null,crypto,TextEncoder,...extra}
 const value=await runInNewContext(client.slice(0,client.lastIndexOf('(async()=>{try{await refresh();'))+'\nstate=data;localToday=()=>"2026-12-26";\n(async()=>{'+code+'})()',ctx)
 return JSON.parse(JSON.stringify(value))
}
async function sample(){
 const f=instance()
 for(const role of ['adult','member','viewer']){
  await f.call('members',{name:role,role,email:role+'@example.test'})
  await f.call('state',undefined,{user:role})
 }
 return f
}
const prefs={action:'preferences',version:'new',start:'22:00',end:'07:00',morning:'07:30',evening:'19:00',follow:60,quiet:true,personal:true,daily:true,nightly:true,sunday:true}
const ref='row|test|2026-12-26|07:55',ack={action:'ack',version:'new',key:ref}
const card={action:'save-card',version:'new',title:'Private morning card',trigger:'Daily',time:'08:00',phrase:'start our day',words:'A sample announcement'}
test('Reminder settings are per member, encrypted and stale-safe. No changes to household tasks',async()=>{
 const {call,sql}=await sample()
 const p=await call('reminders',prefs)
 assert.equal(p.status,200);assert.equal(p.prefs.morning,'07:30')
 assert.equal((await call('reminders',ack)).status,409)
 assert.equal((await call('reminders',{...ack,version:p.revision})).marks.length,1)
 const current=await call()
 assert.equal(current.reminders.marks[0].key,ref);assert.equal(current.records.length,0)
 const body=sql.prepare('SELECT body FROM reminder_profiles').get().body
 assert.ok(!body.includes(ref));assert.ok(!body.includes('07:30'))
 assert.equal((await call('state',undefined,{user:'adult'})).reminders.marks.length,0)
 assert.equal((await call('reminders',{...ack,action:'restore',version:current.reminders.revision})).marks.length,0)
})
test('A snooze survives a second device, expires on time and never marks a shared item complete',async()=>{
 const {call}=instance();const until=Date.now()+60000
 const x=await call('reminders',{...ack,action:'snooze',until})
 assert.equal(x.marks[0].until,until)
 const st=await call();st.records=[{id:'test',title:'sample',module:'routines',due:'2026-12-26',time:'07:55',status:'Planned'}]
 const status=await run(st,`const t=state.reminders.marks[0].until;return [t-1,t+1].map(now=>rmRows({date:today(),time:'08:00',now})[0].status)`)
 assert.deepEqual(status,['Snoozed','Open']);assert.equal(st.records[0].status,'Planned')
})
test('Origin, permissions and validation protect new automation actions',async()=>{
 const {call}=await sample()
 assert.equal((await call('reminders',ack,{origin:'https://foreign.test'})).status,403)
 assert.equal((await call('reminders',ack,{user:''})).status,401)
 for(const x of [{...ack,key:'<bad>'},{...ack,action:'snooze',until:1},{...prefs,morning:'25:00'},{...prefs,evening:'06:15'},{...prefs,start:prefs.end},{...card,time:'00:99'}])assert.equal((await call('reminders',x)).status,400)
 assert.equal((await call('reminders',card,{user:'viewer'})).status,403)
 assert.equal((await call('reminders',ack,{user:'viewer'})).status,200)
})
test('Alexa setup is private, tracks manual verification, resets after edits and is cleared on role change',async()=>{
 const {call,sql}=await sample(),as={user:'member'}
 const s=await call('reminders',card,as)
 assert.equal(s.cards.length,1);assert.equal(s.cards[0].tested,false)
 assert.doesNotMatch(sql.prepare('SELECT body FROM reminder_profiles').get().body,/sample announcement/)
 const id=s.cards[0].id
 assert.equal((await call()).reminders.cards.length,0)
 const t=await call('reminders',{action:'tested',id,version:s.revision},as)
 assert.equal(t.cards[0].tested,true)
 const edit=await call('reminders',{...card,id,version:t.revision,words:'Changed words'},as)
 assert.equal(edit.cards[0].tested,false)
 await call('members',{name:'member',role:'viewer',email:'member@example.test'})
 assert.equal((await call('state',undefined,as)).reminders.cards.length,0)
})
test('Overnight quiet hours, personal filter, snooze and one overdue follow-up',async()=>{
 const st=await instance().call()
 st.records=['owner','Alex'].map((assignee,i)=>({id:String(i),assignee,day:'',module:'routines',time:'08:00',due:'2026-12-26',title:'Example'}))
 st.reminders.prefs={...prefs,daily:false,nightly:false}
 const result=await run(st,`return ['06:59','07:00','07:59','08:00','08:59','09:00','22:00'].map(time=>rmSignals({now:Date.now(),time,date:today()}))`)
 assert.deepEqual(result.map(x=>x.length),[0,0,0,1,1,1,0])
 assert.equal(result[3][0],result[4][0]);assert.match(result[5][0],/:again$/)
})
test('Acknowledge is tied to an occurrence. Timed advance notices wake at the requested hour',async()=>{
 const st=await instance().call()
 st.records=[{id:'test',title:'Appointment',module:'schedule',time:'07:55',due:'2026-12-27',remind:'1'}]
 st.reminders.marks=[{key:ref,until:0}]
 const rows=await run(st,`return ['07:54','07:55'].map(time=>rmRows({date:today(),time,now:1})[0])`)
 assert.equal(rows[0].status,'Open');assert.equal(rows[0].notify,false);assert.equal(rows[1].notify,true)
})
test('All tabs and briefings render on a new account. No sensitive records in shared briefings',async()=>{
 const st=await instance().call()
 st.records=['wellness','documents','expenses'].map((module,i)=>({id:String(i),module,due:'2026-12-26',title:'hidden-'+module}))
 const html=await run(st,`return [...rmTabs.map(([k])=>{rmTab=k;return rmPage()}),...['Sunday','Morning','Evening'].map(rmBrief)]`)
 assert.match(html[0],/Your reminders/);assert.match(html[2],/Import calendar/);assert.match(html[3],/School morning/)
 for(const h of html.slice(4))assert.doesNotMatch(h,/hidden-/)
})
test('Local place reminders respect position accuracy and require departure before return',async()=>{
 const result=await run(await instance().call(),`const p={mode:'Returning here',radius:200};return [[0,10],[0.01,300],[0.01,5],[0,5]].map(([latitude,accuracy])=>rmCross(p,{latitude,longitude:0,accuracy}))`)
 assert.deepEqual(result,[false,false,false,true])
})
const ics=(...events)=>'BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'+events.map(x=>'BEGIN:VEVENT\r\n'+x+'\r\nEND:VEVENT').join('\r\n')+'\r\nEND:VCALENDAR'
const simple='UID:activity@example.test\r\nSUMMARY:Team prac\r\n tice\r\nDTSTART:20270102T150000Z\r\nDTEND:20270102T160000Z\r\nLOCATION:secret room\r\nDESCRIPTION:Private note'
const readCal=(state,file)=>run(state,'return await calRead(file)',{file})
test('Calendar file preview handles line folding, UTC, skips private, cancelled, duplicate and complex recurring events',async()=>{
 const st=await instance().call(),v=(s,t)=>simple.replace('activity',s)+'\r\n'+t
 const {results,skipped}=await readCal(st,ics(simple,v('b','CLASS:PRIVATE'),v('c','STATUS:CANCELLED'),v('d','RRULE:FREQ=WEEKLY;COUNT=2'),v('e','EXDATE:20270102'),v('f',''),v('f','')))
 assert.equal(skipped,6);assert.equal(results.length,1)
 const x=results[0];assert.equal(x.title,'Team practice');assert.equal(x.time,'10:00');assert.equal(x.duration,'60')
 assert.doesNotMatch(JSON.stringify(x),/secret room|Private note|example.test/)
})
test('Calendar review adds and updates one event, retains locally assigned details and rejects stale revisions',async()=>{
 const {call}=await sample()
 const data=await call(),file=ics(simple),submit=(events,user='owner')=>call('reminders',{action:'calendar',events},{user})
 const events=(await readCal(data,file)).results
 assert.equal((await submit(events,'viewer')).status,403)
 assert.equal((await submit(events)).added,1)
 const next=await call(),r=next.records[0]
 assert.equal(r.module,'schedule');assert.equal(r.title,'Team practice')
 assert.equal((await submit(events)).status,409)
 assert.equal((await readCal(next,file)).results.length,0)
 const changed=ics(simple.replace('Team prac','Weekly prac'))
 const pending=(await readCal(next,changed)).results
 await call('records/'+r.id,{title:r.title,assignee:'Robin',description:'Keep this'},{version:r.updatedAt,method:'PUT'})
 assert.equal((await submit(pending)).status,409)
 const approved=(await readCal(await call(),changed)).results
 assert.equal((await submit(approved)).updated,1)
 const records=(await call()).records
 assert.equal(records.length,1);assert.equal(records[0].assignee,'Robin')
 assert.equal(records[0].description,'Keep this');assert.equal(records[0].title,'Weekly practice')
})
test('Invalid calendar batches fail atomically. Calendar submissions cannot create bill or financial fields',async()=>{
 const {call}=instance(),ev={version:'',key:'b'.repeat(64),title:'Valid',due:'2027-02-28',module:'expenses',amount:'1500',status:'Paid'}
 const send=events=>call('reminders',{action:'calendar',events})
 assert.equal((await send([ev,{...ev,due:'2027-02-29',key:'a'.repeat(64)}])).status,400)
 assert.equal((await call()).records.length,0)
 assert.equal((await send([ev])).added,1)
 const st=await call();assert.equal(st.records[0].module,'schedule');assert.equal(st.records[0].status,'Planned');assert.equal(st.records[0].amount,undefined);assert.equal(st.payments.length,0)
})
test('Alarm exports handle Toronto winter and summer, escape titles and exclude restricted records',async()=>{
 const st=await instance().call()
 st.records=['schedule','expenses','wellness','documents','utilities'].map((module,i)=>({id:String(i),title:'private '+module+'\r\nX-TEST:injected',description:'Hidden',module,due:'2027-01-02',time:'09:20'}))
 const [file,withNames,summer]=await run(st,`return [calFile(state.records,'10'),calFile(state.records,0,true),calStamp(calInstant('2027-07-05','09:20',rmZone()))]`)
 assert.match(file,/DTSTART:20270102T142000Z/);assert.match(file,/TRIGGER:-PT10M/);assert.equal(summer,'20270705T132000Z')
 assert.doesNotMatch(file,/private|Hidden|X-TEST/)
 assert.doesNotMatch(withNames,/expenses|wellness|documents|utilities|\\r\\nX-TEST|Hidden/);assert.match(withNames,/private schedule/)
 assert.equal(file.split('BEGIN:VEVENT').length,2)
})
test('Sunday replaces the evening alarm on Sundays, and all briefing calendar links are generic',async()=>{
 const st=await instance().call()
 const file=await run(st,'return calFile(calBriefItems(),0,true,true)')
 assert.equal(file.split('BEGIN:VEVENT').length,4);assert.match(file,/BYDAY=MO,TU,WE,TH,FR,SA\r\n/);assert.match(file,/BYDAY=SU\r\n/)
 assert.match(file,/DTSTART;TZID=America\/Toronto:20261227T190000/);assert.match(file,/URL:https:\/\/example.test\/#briefings/)
 assert.doesNotMatch(file,/owner@example|user-id/)
})
test('Application manifest and device worker are served without caching any household content',async()=>{
 const {app,env}=instance()
 for(const path of ['device.js','app.webmanifest','icon.svg']){
  const res=await app.fetch(new Request('https://example.test/'+path),env)
  assert.equal(res.status,200);assert.doesNotMatch(await res.text(),/caches\.|@example.test|addEventListener\('fetch'/)
 }
})
test('Upcoming and missed times are separated in morning briefings. Silence does not complete a task',async()=>{
 const st=await instance().call()
 st.records=[{module:'schedule',title:'Morning practice',due:'2026-12-26',id:'test',time:'07:55'}]
 const [early,late,muted]=await run(st,`rmMoment=()=>({date:today(),now:1,time:'07:54'});const a=rmBrief('Morning');rmMoment=()=>({date:today(),now:1,time:'08:00'});const b=rmBrief('Morning');state.reminders.marks=[{key:'row|test|2026-12-26|07:55',until:0}];return [a,b,rmBrief('Morning')]`)
 assert.doesNotMatch(early,/Due earlier/);assert.match(late,/Due earlier/);assert.equal(late.split('Morning practice').length,2);assert.doesNotMatch(muted,/Due earlier/);assert.match(muted,/Morning practice/)
})
test('Google briefing links contain only generic timing and the private app URL',async()=>{
 const st=await instance().call();st.records=[{module:'schedule',id:'test',title:'Do not reveal',due:'2026-12-26'}]
 const link=new URL(await run(st,'return calGoogle(calBriefItems()[2])',{URLSearchParams}))
 assert.equal(link.origin,'https://calendar.google.com');assert.equal(link.searchParams.get('ctz'),'America/Toronto')
 assert.equal(link.searchParams.get('details'),'https://example.test/#briefings')
 assert.equal(link.searchParams.get('dates'),'20261228T000000Z/20261228T001000Z')
 assert.equal(link.searchParams.get('recur'),'RRULE:FREQ=WEEKLY;BYDAY=SU')
 assert.ok(!decodeURIComponent(link.search).includes('Do not reveal'))
})
test('Quiet hours suppress an overnight alert until morning and a scheduled recurring task reappears after acknowledgement',async()=>{
 const st=await instance().call()
 st.records=[{module:'routines',id:'a',time:'23:00',title:'Late routine',due:'2026-12-26',repeat:'Daily'}]
 const counts=await run(st,`state.reminders.prefs={daily:false,nightly:false,sunday:false};
 const s=(date,time)=>rmSignals({date,time,now:1}).length;
 const a=s(today(),'23:00'),b=s(dateOffset(1),'06:59'),c=s(dateOffset(1),'07:00');
 state.reminders.marks=[{key:'row|a|2026-12-26|23:00',until:0}];const d=s(dateOffset(1),'07:00');
 state.records[0].due=dateOffset(1);return [a,b,c,d,s(dateOffset(2),'07:00')]`)
 assert.deepEqual(counts,[0,0,1,0,1])
})
