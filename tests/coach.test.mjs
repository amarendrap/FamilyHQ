import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const z=instance(),html=await(await z.app.fetch(new Request('https://example.test/'),z.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(expr,data={},extra={}){return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;page="coach";\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra})))}
const shift=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10)
async function setup(){
 const z=instance();await z.call()
 const read=(user='owner')=>z.call('coach',undefined,{user})
 const send=async(b,user='owner',opts={})=>z.call('coach',b,{user,version:String((await read(user)).revision),...opts})
 const source=async(path,b,user='owner')=>z.call(path,b,{user,version:String((await z.call(path,undefined,{user})).revision)})
 const invite=async role=>{await z.call('members',{name:role,email:role+'@example.test',role});await z.call('state',undefined,{user:role})}
 return {...z,read,send,source,invite}
}
test('Private coach actions are encrypted and isolated by member; teen/viewer and cross-origin denied',async()=>{
 const {read,send,invite,call,sql}=await setup(),at=(await read()).at
 assert.equal((await read()).actions.length,0)
 if(at.slice(5,7)==='12')assert.equal((await read()).signals.goalYear,Number(at.slice(0,4))+1)
 for(const role of ['adult','member','viewer','teen'])await invite(role)
 const b={action:'add',title:'Private focus item',date:at,minutes:25}
 assert.equal((await send(b)).status,200)
 assert.equal((await send({...b,title:'Adult private action'},'adult')).status,200)
 assert.equal((await read()).actions[0].title,b.title)
 assert.equal((await read('adult')).actions[0].title,'Adult private action')
 assert.equal((await read('member')).actions.length,0)
 for(const role of ['viewer','teen'])assert.equal((await read(role)).status,403)
 assert.doesNotMatch(JSON.stringify(await call()),/Private focus item|Adult private action/)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM coach_profiles').all()),/Private focus item|Adult private action/)
 assert.equal((await send(b,'owner',{origin:'https://other.test'})).status,403)
})
test('Coach plan validates three-per-day, duplicates, future completion and stale revisions',async()=>{
 const {read,send}=await setup(),at=(await read()).at
 const base={action:'add',title:'Focus',date:at,minutes:25}
 assert.equal((await send(base)).status,200)
 const s=await read(),id=s.actions[0].id
 assert.equal((await send(base)).status,400)
 for(const extra of [{date:shift(at,-1)},{date:shift(at,31)},{minutes:0},{minutes:241}])assert.equal((await send({...base,title:'Other',...extra})).status,400)
 for(const title of ['Second','Third'])assert.equal((await send({...base,title})).status,200)
 assert.equal((await send({...base,title:'Fourth'})).status,400)
 assert.equal((await send({action:'toggle',id,done:true})).status,200)
 assert.equal((await send({action:'toggle',id,done:false},'owner',{version:String(s.revision)})).status,409)
 assert.equal((await send({...base,action:'edit',id,date:shift(at,1)})).status,400)
 assert.equal((await send({...base,date:shift(at,1),title:'Tomorrow'})).status,200)
 const future=(await read()).actions.find(a=>a.title==='Tomorrow')
 assert.equal((await send({action:'toggle',id:future.id,done:true})).status,400)
 assert.equal((await send({action:'remove',id})).status,200)
 assert.equal((await read()).actions.length,3)
})
test('Coach reads only own tasks and configured trackers; no diary, goal notes, study notes or mood are returned',async()=>{
 const {read,source,invite,send}=await setup(),at=(await read()).at,week=ui('pdMonday(at)',{},{at}),year=Number(at.slice(0,4))
 const pd='my-day/'+week
 assert.equal((await source(pd,{action:'task',date:at,title:'<img onerror=bad>',minutes:35,time:'',priority:'High'})).status,200)
 await source(pd,{action:'note',date:at,text:'Sensitive diary entry'})
 await source(pd,{action:'mood',date:at,value:'Meh'})
 await invite('adult')
 await source(pd,{action:'task',date:at,title:'Adult hidden task',minutes:20,time:''},'adult')
 const dow=new Date(at+'T12:00Z').getUTCDay()
 await source('habits?week='+week,{action:'add',title:'Custom habit visible to owner',category:'Personal',days:[dow]})
 await source('career',{action:'add',title:'Private certification',provider:'Test',kind:'Certification',status:'Planned',progress:0,due:at,notes:'Secret career note'})
 await source('career',{action:'log',goalId:'',date:at,minutes:25,notes:'Secret study note'})
 await source('life-goals',{action:'add',year,title:'Private annual goal',area:'Career & learning',status:'In progress',progress:25,due:at,measure:'Private measure',notes:'Secret goal note'})
 const r=await read()
 assert.equal(r.signals.tasksToday,1);assert.equal(r.signals.taskMinutes,35);assert.equal(r.signals.habitsDue,1);assert.equal(r.signals.studyMinutes,25);assert.equal(r.signals.careerDue,1);assert.equal(r.signals.goalDue,1)
 assert.doesNotMatch(JSON.stringify(r),/Sensitive diary entry|Adult hidden task|Secret career note|Secret goal note|Private measure|Secret study note|Meh/)
 const suggestion=r.candidates.find(x=>x.source==='tasks')
 assert.equal(suggestion.title,'<img onerror=bad>')
 assert.equal((await send({action:'add',date:at,title:'Chosen focus',minutes:25,key:suggestion.key})).status,200)
 assert.equal((await send({action:'add',date:at,title:'Duplicate renamed',minutes:20,key:suggestion.key})).status,400)
 assert.equal((await send({action:'add',date:at,title:'Fake suggestion',minutes:20,key:'fake'})).status,400)
 const a=(await read()).actions[0];assert.equal(a.source,'tasks')
 assert.equal((await send({action:'toggle',id:a.id,done:true})).status,200)
 assert.equal((await read()).signals.tasksToday,1)
 const prompt=ui('coPrompt(d)',{},{d:r})
 assert.doesNotMatch(prompt,/onerror|Custom habit visible|Private certification|Private annual goal|Secret/)
 assert.match(prompt,/25 of 180 target/)
})
test('Weekly action score excludes future and empty plans, and does not treat future actions as completed',()=>{
 const actions=[{date:'2026-12-28',done:true,minutes:10},{date:'2026-12-29',done:false,minutes:20},{date:'2026-12-30',done:false,minutes:30}]
 const v=ui('coActionStats(a,"2026-12-28","2027-01-03","2026-12-29")',{},{a:actions})
 assert.deepEqual(v,{scheduled:3,done:1,elapsed:2,minutes:60,percent:50})
 assert.equal(ui('coActionStats([],"2026-12-28","2027-01-03","2026-12-29").percent'),null)
})
test('Four coach views render with escaped suggestions and the AI request preview contains counts only',async()=>{
 const {read,send,call}=await setup(),at=(await read()).at
 await send({action:'add',title:'<img onerror=bad>',date:at,minutes:20})
 const d=await read(),s=await call();
 for(const tab of ['Today','Weekly action plan','Accountability','AI coaching']){
  const markup=ui('coData=d;coTab=tab;coView()',s,{d,tab})
  assert.match(markup,/Personal coach/);assert.doesNotMatch(markup,/<img onerror/)
 }
 assert.match(ui('coData=d;coView()',s,{d}),/&lt;img onerror=bad&gt;/)
 assert.doesNotMatch(ui('coData=d;coTab="AI coaching";coView()',s,{d}),/onerror=bad/)
 assert.match(ui('coData=d;coTab="AI coaching";coView()',s,{d}),/count-only summary/)
})

test('v5.9 preview respects daily limits, existing actions, priority focus and today-only habits',()=>{
 const data={at:'2026-12-29',actions:[{title:'Existing',date:'2026-12-29',minutes:20,key:'old'},{title:'Already planned',date:'2026-12-30',minutes:20,key:'already'}],candidates:[
  {source:'tasks',title:'Task A',reason:'Due',minutes:20,key:'t1'},
  {source:'career',title:'Learning B',reason:'Goal',minutes:25,key:'c1'},
  {source:'habits',title:'Habit C',reason:'Today',minutes:10,key:'h1'},
  {source:'tasks',title:'Duplicate source',reason:'Due',minutes:10,key:'already'},
  {source:'goals',title:'Too much',reason:'Large',minutes:120,key:'g1'}]};
 const cfg={days:7,budget:30,focus:'Habits'};
 const plan=ui('apBuild(d,c,3)',{},{d:data,c:cfg});
 assert.equal(plan.length,7);
 assert.equal(plan[0].items[0].title,'Habit C');
 assert.equal(plan.some(b=>b.items.some(x=>x.key==='already'||x.key==='g1')),false)
 assert.equal(plan.filter(b=>b.items.some(x=>x.source==='habits')).length,1)
 assert.equal(plan.some(b=>b.items.some(x=>x.source==='family')),true)
 for(const b of plan){assert.ok(b.existing+b.items.length<=3);assert.ok(b.existingMinutes+b.items.reduce((n,x)=>n+x.minutes,0)<=30)}
 const prompt=ui('apPrompt(d,c,p)',{},{d:data,c:cfg,p:plan});
 assert.doesNotMatch(prompt,/Habit C|Learning B|Task A|Already planned/);assert.match(prompt,/30 minutes/)
})
test('v5.9 saving an approved batch is atomic, version-guarded and private',async()=>{
 const {read,send,call,invite,sql}=await setup(),at=(await read()).at,day2=shift(at,1);
 const item=(title,date=at,minutes=15,key='')=>({title,date,minutes,key});
 const batch=items=>({action:'batch',approved:true,days:7,budget:30,items});
 await invite('adult');await invite('viewer');
 assert.equal((await send({...batch([item('Not approved')]),approved:false})).status,400)
 assert.equal((await send(batch([item('Valid then invalid'),item('Over budget',at,30)]))).status,400)
 assert.equal((await read()).actions.length,0)
 assert.equal((await send(batch([item('Valid then invalid'),item('Outside window',shift(at,7))]))).status,400)
 assert.equal((await read()).actions.length,0)
 assert.equal((await send(batch([item('Valid then invalid'),item('Fake',day2,10,'fake')]))).status,400)
 assert.equal((await read()).actions.length,0)
 const rev=(await read()).revision
 assert.equal((await send(batch([item('Private action one'),item('Private action two',day2)]))).status,200)
 const r=await read();assert.equal(r.actions.length,2);assert.equal(r.revision,rev+1);
 assert.equal((await send(batch([item('Stale',day2)]),'owner',{version:String(rev)})).status,409)
 assert.equal((await send(batch([item('Too many',day2,20)]))).status,400)
 assert.equal((await read()).actions.length,2)
 assert.equal((await read('adult')).actions.length,0)
 assert.equal((await call('coach',batch([item('Denied')]),{user:'viewer',version:'0'})).status,403)
 assert.doesNotMatch(JSON.stringify(await call()),/Private action one|Private action two/)
 assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM coach_profiles').all()),/Private action one|Private action two/)
})
test('v5.9 planner preview and consent dialog render escaped titles and never save automatically',async()=>{
 const {read,call}=await setup(),d=await read(),s=await call()
 assert.match(ui('coData=d;coTab="Action planner";coView()',s,{d}),/Generate action preview/)
 const hostile={...d,candidates:[{source:'tasks',title:'<img onerror=bad>',reason:'Private task',minutes:10,key:'test'}]};
 const markup=ui('coData=d;coTab="Action planner";apDraft=apBuild(d,apConfig,0);apRevision=d.revision;apAt=d.at;coView()',s,{d:hostile});
 assert.match(markup,/Review &amp; save|Review & save/)
 assert.doesNotMatch(markup,/<img onerror/)
 assert.match(markup,/&lt;img onerror=bad&gt;/)
 assert.match(markup,/Nothing has been saved yet/)
 assert.match(markup,/10 \/ 45 min used or budgeted/)
 assert.doesNotMatch(markup,/010 \/ 45 min used or budgeted/)
})
