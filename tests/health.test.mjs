import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance()
const html=await (await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})
const date=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10)
function ui(st,expr,extra={}){
 const ctx={data:st,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra}
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="health";\n'+expr,ctx)))
}
async function setup(){
 const z=instance(),{call}=z
 await call()
 const get=(user='owner')=>call('health',undefined,{user})
 const change=async(b,user='owner',opts={})=>call('health',b,{user,version:(await get(user)).revision,...opts})
 const member=async(user,role='adult')=>{
  await call('members',{name:user,email:user+'@example.test',role})
  return call('state',undefined,{user})
 }
 return {...z,get,change,member}
}
const log={action:'save',kind:'log',date:today,time:'07:00',sys:121,dia:70,sleep:7.5,steps:0,note:'Protected record'}
const sheet={action:'sheet',name:'Example name',contact:'Sample contact',phone:'555 0123',instructions:'Only these directions'}
const med={action:'save',kind:'med',name:'Medicine A',details:'Personal instructions',time:'00:00',start:date(-5),lead:5,refill:date(2)}
const visit={action:'save',kind:'visit',name:'Personal appointment',type:'Dental',time:'10:00',date:date(1),duration:60,repeat:'Every 6 months',lead:7}
test('Personal readings are sealed and excluded from shared state and other adults including admins',async()=>{
 const {get,change,call,member,sql}=await setup()
 await member('adult')
 assert.equal((await change(log,'adult')).status,200)
 assert.equal((await get()).logs.length,0)
 assert.equal((await get('adult')).logs[0].note,log.note)
 const db=sql.prepare('SELECT * FROM health_profiles').get()
 assert.doesNotMatch(db.body+db.signals,/Protected record|instructions|sleep/)
 for(const user of ['owner','adult'])assert.doesNotMatch(JSON.stringify(await call('state',undefined,{user})),/Protected record/)
 assert.equal((await change({...log,owner_id:'adult',id:(await get('adult')).logs[0].id})).status,409)
 assert.equal((await get('adult')).logs[0].note,log.note)
})
test('Health endpoints require approved adults, same origin and a current version',async()=>{
 const {get,change,member,call}=await setup()
 for(const role of ['teen','member','viewer']){
  const state=await member(role,role)
  assert.equal(state.health,undefined)
  assert.equal((await get(role)).status,403)
  assert.equal((await call('health',log,{user:role,version:'new'})).status,403)
 }
 assert.equal((await call('health',undefined,{user:''})).status,401)
 assert.equal((await change(log,'owner',{origin:'https://unrelated.invalid'})).status,403)
 assert.equal((await call('health',log)).status,409)
 const writes=await Promise.all([log,{...log,time:'07:15'}].map(b=>call('health',b,{version:'new'})))
 assert.deepEqual(writes.map(x=>x.status).sort(),[200,409])
 assert.equal((await get()).logs.length,1)
})
test('Invalid dates, half pairs and bad measurements are rejected, and duplicate times cannot overwrite records',async()=>{
 const {change,get}=await setup()
 for(const v of [{date:date(1)},{date:'2026-02-30'},{time:'25:65'},{dia:''},{steps:1.25},{sleep:25},{oxygen:102},{pulse:0},{quality:6},{sys:'abc'}]){
  assert.equal((await change({...log,...v})).status,400)
 }
 assert.equal((await change(log)).status,200);assert.equal((await change(log)).status,409)
 const id=(await get()).logs[0].id
 assert.equal((await change({...log,id,sys:124})).status,200)
 assert.equal((await get()).logs[0].sys,124)
 assert.equal((await change({action:'remove',kind:'log',id})).status,400)
 assert.equal((await change({action:'remove',kind:'log',id,confirmed:true})).status,200)
 assert.equal((await get()).logs.length,0)
})
test('Medication status tracks taken and skipped days, while pause disables both private reminders',async()=>{
 const {get,call,change}=await setup()
 await change(med);const id=(await get()).meds[0].id
 const due=async()=>(await call()).health.due
 assert.equal((await due()).length,2)
 const dose={action:'dose',kind:'med',id,date:today,status:'Taken'}
 assert.equal((await change(dose)).status,200)
 assert.equal((await due()).length,1)
 assert.equal((await change({...dose,status:'Skipped',date:date(-1)})).status,200)
 assert.equal((await get()).meds[0].history[date(-1)],'Skipped')
 assert.equal((await change({...dose,date:date(1)})).status,400)
 await change({...med,id,paused:true})
 assert.equal((await due()).length,0)
 assert.equal((await change(dose)).status,400)
 assert.equal((await get()).meds[0].history[today],'Taken')
})
test('Personal appointments reserve time with no private titles or notes in assistant, alerts or calendar export',async()=>{
 const {get,call,change}=await setup()
 await change(visit)
 const st=await call()
 assert.equal(st.health.due.length,1);assert.equal(st.health.busy.length,1)
 assert.doesNotMatch(JSON.stringify(st),/Personal appointment|Dental/)
 const [gaps,brief,exported]=ui(st,"[paSchedule().free(dateOffset(1)),paBrief(),asBusy('week')]")
 assert.deepEqual(gaps.map(g=>g.time),['09:00','11:00']);assert.doesNotMatch(brief,/Personal appointment|Dental/);assert.equal(exported,'')
 assert.equal((await change({action:'complete',kind:'visit',id:(await get()).visits[0].id})).status,409)
})
test('Recurring appointments preserve the end-of-month anchor and cannot be completed twice',async()=>{
 const {get,change}=await setup()
 await change({...visit,date:'2024-01-31',repeat:'Monthly'})
 const complete={action:'complete',kind:'visit',id:(await get()).visits[0].id}
 assert.equal((await change(complete)).status,200)
 assert.equal((await change(complete)).status,409)
 assert.equal((await get()).visits[1].date,'2024-02-29')
 await change({...complete,id:(await get()).visits[1].id})
 assert.equal((await get()).visits[2].date,'2024-03-31')
})
test('Emergency access is for one logged-in adult, explicitly confirmed, sheet only, and revocable',async()=>{
 const {change,get,member,call,sql}=await setup()
 await member('adult');await member('other');await member('viewer','viewer')
 await change(log);await change(med);await change(sheet)
 const profile=await get()
 assert.equal(profile.people.length,2)
 const action={action:'share',recipient:profile.people.find(x=>x.name==='adult').key,days:1}
 assert.equal((await change(action)).status,400)
 for(const x of [{recipient:'other'},{days:90}])assert.equal((await change({...action,...x,confirmed:true})).status,400)
 assert.equal((await change({...action,confirmed:true})).status,200)
 const row=sql.prepare('SELECT * FROM health_shares').get()
 assert.doesNotMatch(row.body,/Only these directions|Medicine A/)
 const {id}=(await get('adult')).incoming[0]
 const open=user=>call('health/sheet/'+id,undefined,{user})
 assert.equal((await open('other')).status,404)
 assert.equal((await open('viewer')).status,403)
 const result=await open('adult')
 assert.equal(result.sheet.instructions,sheet.instructions)
 assert.doesNotMatch(JSON.stringify(result),/Medicine A|Protected record/)
 assert.equal((await get('adult')).sheet,null)
 assert.equal((await change({action:'revoke',id})).status,200)
 assert.equal((await open('adult')).status,404)
})
test('Updating sheet, expiring access, downgrading or removing either party invalidates a share',async()=>{
 const {change,get,member,call,sql}=await setup()
 await member('adult');await change(sheet)
 const share=async()=>{
  const recipient=(await get()).people[0].key
  const res=await change({action:'share',recipient,confirmed:true,days:7})
  assert.equal(res.status,200)
  return (await get('adult')).incoming[0].id
 }
 const open=id=>call('health/sheet/'+id,undefined,{user:'adult'})
 let id=await share()
 await change({...sheet,phone:'555 7777'});assert.equal((await open(id)).status,404)
 id=await share();sql.prepare('UPDATE health_shares SET expires=0').run()
 assert.equal((await open(id)).status,404)
 id=await share();await member('adult','member');await member('adult')
 assert.equal((await open(id)).status,404)
 id=await share();await call('members?email=adult%40example.test',undefined,{method:'DELETE'})
 await member('adult');assert.equal((await open(id)).status,404)
 await change(sheet,'adult')
 await change({action:'share',recipient:(await get('adult')).people[0].key,days:1,confirmed:true},'adult')
 await member('adult','viewer');assert.equal((await get()).incoming.length,0)
})
test('Encrypted data cannot be swapped between profiles',async()=>{
 const {change,member,sql,get}=await setup()
 await member('adult');await change(log);await change({...log,note:'Private B'},'adult')
 sql.prepare("UPDATE health_profiles SET body=(SELECT body FROM health_profiles WHERE owner_id='adult') WHERE owner_id='owner'").run()
 assert.equal((await get()).status,422)
 assert.equal((await get('adult')).logs[0].note,'Private B')
})
test('Imports are all-or-none, require review and skip no existing records silently',async()=>{
 const {change,get}=await setup()
 const rows={action:'import',items:[log,{...log,time:'13:00'}]}
 assert.equal((await change(rows)).status,400)
 assert.equal((await change({...rows,confirmed:true,items:[log,{...log,time:'13:00',steps:-2}]})).status,400)
 assert.equal((await get()).logs.length,0)
 assert.equal((await change({...rows,confirmed:true})).status,200)
 assert.equal((await change({...rows,confirmed:true})).status,409)
 assert.equal((await get()).logs.length,2)
})
test('Daily means use complete pairs, last daily totals and genuine zeros. Gaps stay missing',async()=>{
 const st=await f.call()
 const logs=[{...log,sys:130,dia:70,steps:100},{...log,time:'17:15',steps:200,sys:110,dia:80},{date:date(-2),time:'09:00',steps:0}]
 const [d,trend,missing]=ui(st,"const d=whDays(logs);[d.get(today()),whSeries(d,'steps',today(),7),whSeries(d,'oxygen',today(),7)]",{logs})
 assert.deepEqual([d.sys,d.dia,d.steps],[120,75,200]);assert.equal(trend.avg,100);assert.equal(trend.n,2)
 assert.equal(missing.avg,null);assert.equal(trend.points[5].value,null)
})
test('Apple Health XML keeps sources separate, merges overlapping asleep intervals, pairs pressure and ignores unsupported records',async()=>{
 const st=await f.call()
 const xml=(type,value,unit,start='08:00',end='08:30',name='Phone')=>'<Record type="HK'+(type==='SleepAnalysis'?'Category':'Quantity')+'TypeIdentifier'+type+'" sourceName="'+name+'" unit="'+unit+'" startDate="'+today+' '+start+':00 -0500" endDate="'+today+' '+end+':00 -0500" value="'+value+'"/>'
 const tags=[xml('StepCount',100,'count'),xml('StepCount',100,'count'),xml('StepCount',150,'count','09:00','09:25'),xml('StepCount',200,'count','08:00','08:30','Watch'),xml('StepCount',800,'other'),xml('SleepAnalysis','HKCategoryValueSleepAnalysisAsleepCore','','01:00','04:00'),xml('SleepAnalysis','HKCategoryValueSleepAnalysisAsleepDeep','','03:30','05:00'),xml('SleepAnalysis','HKCategoryValueSleepAnalysisInBed','','01:00','07:00'),xml('BloodPressureSystolic',120,'mmHg'),xml('BloodPressureDiastolic',75,'mmHg'),xml('BodyMass',150,'lb')]
 const [phone,watch]=ui(st,'const sources=new Map();for(const t of tags)whAppleSample(sources,t,today(),today());[...sources.values()].map(whAppleRows)',{tags})
 assert.equal(phone[0].steps,250);assert.equal(phone[0].sleep,4);assert.equal(phone[0].weight,68.04)
 assert.equal(phone[1].sys,120);assert.equal(phone[1].dia,75);assert.equal(phone[1].time,'08:00');assert.equal(watch[0].steps,200)
})
test('CSV preview rejects malformed, partial BP, duplicate and future rows, and ignores no unknown columns',async()=>{
 const st=await f.call()
 const raw=['date,time,sys,dia,steps',[today,'08:00',120,80,0],[today,'08:00',120,80,0],[today,'09:00',110,'',''],[date(1),'08:00',110,80,10],[today,'10:00','','','wrong']].join('\n')
 const preview=ui(st,'whReviewRows(whCSV(raw),[])',{raw})
 assert.equal(preview.items.length,1);assert.equal(preview.invalid,3);assert.equal(preview.duplicates,1)
 assert.throws(()=>ui(st,"whCSV('date,time,unknown\\n2020-01-01,09:00,11')"),/column/)
})
test('Private tabs, goals, emergency sheet and checklist render escaped text without populating shared search',async()=>{
 const {call,get,change}=await setup()
 await change({...log,note:'<img src=x>'});await change({...sheet,contact:'<script>alert(1)</script>'})
 await change({action:'save',kind:'goal',start:today,span:7,metric:'steps',target:5000})
 await change({action:'checks',items:[1,5,1]})
 const health=await get()
 assert.deepEqual(health.checks,[1,5])
 const pages=ui(await call(),"whData=data2;whTabs.map(t=>{whTab=t;return whPage()})",{data2:health})
 assert.equal(pages.length,6)
 assert.doesNotMatch(pages.join(''),/<img src=x|<script>alert/)
 assert.match(pages[5],/&lt;script&gt;/);assert.match(pages[4],/0 of 7/)
})

test('The shared backup does not restore private profiles or emergency grants',async()=>{
 const {change,member,get,call,sql}=await setup()
 await member('adult');await change(sheet);await change(log)
 await change({action:'share',recipient:(await get()).people[0].key,days:1,confirmed:true})
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 assert.equal((await call('recovery/backup',{})).status,200)
 const id=(await call('recovery')).backups.find(x=>x.kind==='manual').id
 sql.exec('DELETE FROM health_shares;DELETE FROM health_profiles')
 const {summary}=await call('recovery/'+id+'/preview',{},{token})
 assert.equal(summary.health_profiles,undefined);assert.equal(summary.health_shares,undefined)
 assert.equal((await call('recovery/'+id+'/restore',{confirm:id,counts:summary},{token})).status,200)
 assert.equal((await get()).logs.length,0);assert.equal((await get('adult')).incoming.length,0)
})
test('Streaming a split Apple XML record imports only recognized measurements and leaves source metadata behind',async()=>{
 const st=await f.call()
 const xml='<?xml version="1.0"?><HealthData><Record type="HKQuantityTypeIdentifierStepCount" sourceName="Test watch" unit="count" startDate="'+today+' 09:00:00 -0500" endDate="'+today+' 09:05:00 -0500" value="400"><MetadataEntry key="extra" value="DO NOT KEEP"/></Record></HealthData>'
 const bytes=new TextEncoder().encode(xml)
 const file={size:bytes.length,stream:()=>new ReadableStream({start(controller){for(let i=0;i<bytes.length;i+=11)controller.enqueue(bytes.slice(i,i+11));controller.close()}})}
 const ctx={data:st,file,TextDecoder,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{}}
 const records=await runInNewContext(script+'\nstate=data;whReadXML(file,dateOffset(-7),today(),{isConnected:true,querySelector:()=>({})}).then(m=>whAppleRows(m.get("Test watch")))',ctx)
 assert.deepEqual(JSON.parse(JSON.stringify(records)),[{date:today,time:'',steps:400}])
})
test('Unavailable personal reminders leave household records and the rest of the dashboard accessible',async()=>{
 const {sql,change,call}=await setup()
 await change(med)
 sql.exec("UPDATE health_profiles SET signals='AAAA'")
 const st=await call()
 assert.equal(st.status,200);assert.equal(st.health.unavailable,true)
 assert.match(ui(st,'dashboard()'),/Private reminders unavailable/)
})
test('A new adult sees missing values, a private import choice and no invented health readings',async()=>{
 const {get,call}=await setup()
 const st=await call()
 const pages=ui(st,'whData=blank;whTabs.map(t=>{whTab=t;return whPage()})',{blank:await get()})
 assert.match(pages[0],/Log readings/);assert.match(pages[0],/0 \/ 7/);assert.match(pages[1],/Need both periods/)
 assert.match(pages[2],/No medicines saved/);assert.match(pages[5],/No one else has access/)
})
