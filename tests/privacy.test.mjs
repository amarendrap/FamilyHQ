import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const temp=instance()
const html=await (await temp.app.fetch(new Request('https://example.test/'),temp.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(state,info,source,extra={}){
 const ctx={stateData:state,info,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},...extra}
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=stateData;page="security";scData=info;vaultTicket=state.vault.expires?"dummy":"";\n'+source,ctx)))
}
const proof='a'.repeat(64),salt='b'.repeat(32)
const request={approved:true,text:'private raw request example',kind:'message'}
const ok=r=>{assert.equal(r.status,200,r.error);return r}
async function fixture(){
 const f=instance(),{call}=f
 ok(await call())
 const token=ok(await call('vault/setup',{salt,next:proof})).session
 const owner={token}
 const open=async(user='owner')=>({user,token:ok(await call('vault/unlock',{proof},{user})).session})
 const invite=async(user,role='adult')=>{
  ok(await call('members',{role,name:user,email:user+'@example.test'}))
  ok(await call('state',undefined,{user}))
  return role==='adult'?open(user):{user}
 }
 const info=(opts=owner)=>call('privacy',undefined,opts)
 const act=(path,b,opts=owner)=>call('privacy/'+path,b,opts)
 const state=(opts=owner)=>call('state',undefined,opts)
 const doc=async(access='admin',file=false)=>{
  let r=ok(await call('records',{title:'Sensitive passport',reference:'private code',module:'documents',access,due:'2027-01-01'},owner))
  if(file){
   const data=new FormData()
   data.append('file',new Blob(['example content']),'testfile.pdf')
   r=ok(await call('records/'+r.id+'/file',data,{token,version:r.updatedAt}))
  }
  return r
 }
 const grant=async(r,name='alex',extra={})=>{
  const to=(await info()).targets.find(x=>x.name===name)
  return act('grant',{document:r.id,version:r.updatedAt,recipient:to?.id,hours:1,...extra})
 }
 const backup=async()=>{ok(await call('recovery/backup',{},owner));return (await info()).backups.find(x=>x.kind==='manual')}
 return {...f,owner,open,invite,info,act,state,doc,grant,backup}
}
test('Centre is role-filtered, locked views omit session and document details, approval history stays personal',async()=>{
 const {invite,info,doc}=await fixture()
 await doc()
 const alex=await invite('alex'),member=await invite('helper','member')
 const locked=await info({})
 assert.equal(locked.sessions,undefined);assert.equal(locked.shares,undefined);assert.equal(locked.targets,undefined)
 assert.doesNotMatch(JSON.stringify(locked),/Sensitive passport|private code/)
 const adult=await info(alex)
 assert.equal(adult.sessions.length,1)
 for(const key of ['targets','backups','members','events','shares'])assert.equal(adult[key],undefined)
 assert.deepEqual(Object.keys(await info(member)).sort(),['approvalUntil','approvals','status'])
 for(const role of ['viewer','teen'])assert.equal((await info(await invite(role,role))).status,403)
})
test('Changing the lock duration never extends existing sessions and applies to new unlocks',async()=>{
 const {owner,open,act,state}=await fixture()
 const alex=await open()
 ok(await act('preferences',{minutes:1,hide:true}))
 const updated=(await state()).vault
 assert.equal(updated.hide,true)
 assert.ok(updated.expires>Date.now()&&updated.expires<=Date.now()+60000)
 const before=(await state(alex)).vault.expires
 ok(await act('preferences',{minutes:10,hide:false},owner))
 assert.equal((await state(alex)).vault.expires,before)
 const next=(await state(await open())).vault
 assert.ok(next.expires>Date.now()+590000&&next.expires<=Date.now()+600000)
 assert.equal((await act('preferences',{minutes:60,hide:false})).status,400)
})
test('Session listing contains only opaque handles. Adults cannot lock sessions of other users.',async()=>{
 const {info,open,owner,invite,act,state,sql}=await fixture()
 const second=await open(),a=await invite('Alex')
 const review=await info(),current=review.sessions.find(s=>s.current)
 for(const tok of [owner.token,second.token,a.token,...sql.prepare('SELECT token FROM vault_sessions').all().map(x=>x.token)])assert.ok(!JSON.stringify(review).includes(tok))
 assert.equal((await act('lock',{id:current.id},a)).status,409)
 const handle=(await info(second)).sessions.find(s=>s.current).id
 ok(await act('lock',{id:handle}))
 assert.equal((await state(second)).vault.expires,0)
 assert.ok((await state(a)).vault.expires)
 ok(await act('lock',{others:true}))
 assert.equal((await state(a)).vault.expires,0)
 assert.ok((await state()).vault.expires)
})
test('Individual document access requires an active approved adult and an unlocked account',async()=>{
 const {act,invite,info,doc,state,grant,call}=await fixture()
 const alex=await invite('alex'),other=await invite('other')
 const r=await doc('admin',true),q=await doc()
 const read=async(opts)=>call('records/'+r.id+'/file',undefined,opts)
 assert.equal((await read(alex)).status,403)
 ok(await grant(r))
 assert.equal((await read({user:'alex'})).status,423)
 assert.equal((await read(other)).status,403)
 assert.equal((await read(alex)).file,'example content')
 const rows=(await state(alex)).records
 assert.equal(rows.length,1);assert.equal(rows[0].readOnly,true)
 assert.ok(rows[0].sharedUntil>Date.now());assert.notEqual(rows[0].id,q.id)
 assert.equal((await grant(r)).status,409)
 const share=(await info()).shares[0]
 assert.equal((await act('revoke',{id:share.id},alex)).status,403)
 ok(await act('revoke',{id:share.id}))
 assert.equal((await read(alex)).status,403)
 assert.deepEqual((await call('privacy/status',undefined,alex)).grants,[])
})
test('Temporary recipients cannot edit, replace, complete or remove a document',async()=>{
 const {invite,call,doc,grant,state}=await fixture()
 const alex=await invite('alex'),r=await doc('admin',true);ok(await grant(r))
 for(const [suffix,method,body] of [['','PUT',{title:'Edit'}],['/file','POST',new FormData()],['/complete','POST',{}],['','DELETE',undefined]]){
  assert.equal((await call('records/'+r.id+suffix,body,{...alex,version:r.updatedAt,method})).status,403)
 }
 assert.equal((await state()).records[0].title,'Sensitive passport')
})
test('Automatic expiration hides documents, attachments and activity, and permits a new grant',async()=>{
 const {sql,invite,call,doc,grant,state}=await fixture()
 const alex=await invite('alex'),r=await doc('admin',true);ok(await grant(r))
 sql.exec('UPDATE document_grants SET expires=0')
 const st=await state(alex)
 assert.equal(st.records.length,0);assert.equal(st.activity.length,0)
 assert.equal((await call('records/'+r.id+'/file',undefined,alex)).status,403)
 ok(await grant(r))
})
test('Role changes revoke temporary access and sessions, including after a promotion back to adult',async()=>{
 const {invite,doc,grant,state,info}=await fixture()
 const alex=await invite('alex'),r=await doc()
 ok(await grant(r));await invite('alex','member')
 const again=await invite('alex')
 assert.equal((await state(again)).records.length,0)
 assert.equal((await state(alex)).vault.expires,0)
 assert.equal((await info()).shares.length,0)
})
test('Document changes invalidate old access. Only current administrator-only documents can be shared.',async()=>{
 const {owner,invite,doc,grant,state,call,info}=await fixture()
 const alex=await invite('alex'),r=await doc()
 assert.equal((await grant(await doc('adults'))).status,400)
 assert.equal((await grant(r,'alex',{hours:999})).status,400)
 assert.equal((await grant(r,'alex',{recipient:'missing'})).status,400)
 ok(await grant(r))
 ok(await call('records/'+r.id,{title:'New version'},{...owner,version:r.updatedAt,method:'PUT'}))
 assert.equal((await grant(r)).status,409)
 assert.equal((await info()).shares.length,0)
 assert.ok(!(await state(alex)).records.some(x=>x.id===r.id))
})
test('Administrator check verifies saved files even when live records still exist, without modifying them',async()=>{
 const {act,doc,backup,objects,sql,info,invite}=await fixture()
 await doc('admin',true)
 const b=await backup()
 const before=sql.prepare('SELECT * FROM records').all()
 assert.equal((await act('check',{id:b.id},{})).status,423)
 assert.equal((await act('check',{id:b.id},await invite('alex'))).status,403)
 const pass=ok(await act('check',{id:b.id}))
 assert.equal(pass.verified,true);assert.equal(pass.files,1)
 const key=[...objects.keys()].find(k=>k.startsWith('backups/')&&k.split('/').length===3)
 assert.ok(key);objects.set(key,new ArrayBuffer(33))
 const fail=ok(await act('check',{id:b.id}))
 assert.equal(fail.verified,false)
 assert.deepEqual(sql.prepare('SELECT * FROM records').all(),before)
 assert.equal((await info()).backups.find(x=>x.id===b.id).ok,0)
})
test('A backup check can verify multiple encrypted modules and detect missing snapshot storage',async()=>{
 const {call,act,backup,state,objects,sql}=await fixture()
 ok(await call('finance',{action:'income',date:'2026-01-01',amount:'35',title:'Test'},{version:(await state()).finance.version}))
 ok(await call('travel',{action:'save',kind:'wish',title:'Lake'},{version:(await state()).travel.version}))
 const b=await backup()
 assert.equal(ok(await act('check',{id:b.id})).verified,true)
 objects.delete(sql.prepare('SELECT obj FROM backups WHERE id=?').get(b.id).obj)
 assert.equal(ok(await act('check',{id:b.id})).verified,false)
})
test('Temporary permissions stay out of backup recovery',async()=>{
 const {owner,doc,grant,invite,act,backup,info,call}=await fixture()
 await invite('alex');ok(await grant(await doc()))
 const b=await backup()
 ok(await act('revoke',{id:(await info()).shares[0].id}))
 const prefix='recovery/'+b.id+'/'
 const {summary}=ok(await call(prefix+'preview',{},owner))
 ok(await call(prefix+'restore',{confirm:b.id,counts:summary},owner))
 assert.equal((await info()).shares.length,0)
})
test('ChatGPT history omits text and codes and cancellation closes the exact current approval',async()=>{
 const {call,info,invite,act,sql}=await fixture()
 const member=await invite('helper','member')
 const x=ok(await call('planner/request',request,member))
 assert.equal((await info()).approvalUntil,0)
 assert.equal((await info(member)).approvalUntil,x.expires)
 assert.equal((await act('cancel',{expires:x.expires})).status,409)
 assert.equal((await act('cancel',{expires:x.expires+1},member)).status,409)
 ok(await act('cancel',{expires:x.expires},member))
 const d=await info(member)
 assert.equal(d.approvalUntil,0)
 assert.deepEqual(d.approvals.map(x=>x.event),['Approval cancelled','Message approved'])
 const storage=JSON.stringify(sql.prepare('SELECT * FROM approval_history').all())
 assert.ok(!storage.includes(x.id)&&!storage.includes(request.text))
})
test('A real plugin request read and returned draft are logged only for their author',async()=>{
 const {call,app,env,info}=await fixture()
 const x=ok(await call('planner/request',request))
 for(const name of ['read_assistant_request','send_planner_draft']){
  const args={request_id:x.id,...(name==='send_planner_draft'?{title:'Demo',text:'Thank you'}:{})}
  const req=new Request('https://example.test/mcp',{method:'POST',headers:{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})})
  const res=await (await app.fetch(req,env)).json()
  assert.ok(!res.result.isError)
 }
 const d=await info()
 assert.deepEqual(d.approvals.map(x=>x.event),['Draft returned','Approved text read by ChatGPT','Message approved'])
 assert.equal(d.approvalUntil,0);assert.ok(!JSON.stringify(d).includes(x.id))
})
test('Approval history honours retention and shows direct withdrawals',async()=>{
 const {call,sql,info}=await fixture()
 const x=ok(await call('planner/request',request))
 ok(await call('planner/request/'+x.id,undefined,{method:'DELETE'}))
 assert.equal((await info()).approvals.length,2)
 sql.exec('UPDATE approval_history SET happened=1')
 assert.equal((await info()).approvals.length,0)
})
test('Overview, calendar and reminders omit confidential titles even while the vault is unlocked',async()=>{
 const {state,info,doc}=await fixture()
 await doc()
 const s=await state()
 s.records[0].due=dateToday()
 s.records.push({...s.records[0],id:'different',module:'wellness',title:'Personal wellness name'})
 const output=ui(s,await info(),"[dashboard(),calendar(),rmPage()]")
 assert.doesNotMatch(output.join(''),/Sensitive passport|private code|Personal wellness name/)
 assert.match(output[2],/Private document reminder/)
 function dateToday(){return new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})}
})
test('All Security Centre tabs render and names are escaped',async()=>{
 const {state,info,invite}=await fixture()
 await invite('alex')
 const s=await state(),d=await info()
 d.members[0].name='<script>danger</script>'
 const views=ui(s,d,"['Overview','Vault access','ChatGPT','Backups','Activity'].map(t=>{scTab=t;return scPage()})")
 for(const [i,pattern] of [/&lt;script&gt;danger/,/Lock session/,/Your approval history/,/Verify copy/,/Household security activity/].entries())assert.match(views[i],pattern)
 assert.doesNotMatch(views.join(''),/<script>danger/)
})
test('Failed unlocks are recorded without credentials or document names',async()=>{
 const {call,info}=await fixture()
 assert.equal((await call('vault/unlock',{proof:'incorrect test value'})).status,403)
 const d=await info()
 assert.match(JSON.stringify(d.events),/unsuccessful unlock/)
 assert.doesNotMatch(JSON.stringify(d.events),/incorrect test value/)
})

test('Pre-4.3 sessions continue to work without labels and are individually revocable',async()=>{
 const {sql,info,act,owner,state}=await fixture()
 sql.exec('DELETE FROM session_labels')
 sql.prepare('INSERT INTO vault_sessions VALUES (?,?,?)').run('older-session','owner',Date.now()+45000)
 const sessions=(await info()).sessions
 assert.equal(sessions.length,2)
 assert.ok(sessions.every(s=>s.device==='Browser'))
 ok(await act('lock',{id:sessions.find(s=>!s.current).id}))
 assert.equal((await info()).sessions.length,1)
 assert.ok((await state(owner)).vault.expires>0)
})
test('Rolling lock preferences and session labels stay scoped to each account',async()=>{
 const {sql,invite,act,state,call}=await fixture()
 const other=await invite('alex')
 ok(await act('preferences',{minutes:5,hide:true},other))
 assert.equal((await state()).vault.minutes,15)
 assert.equal((await call('privacy/status',undefined,other)).hide,true)
 assert.equal((await state()).vault.hide,false)
 ok(await act('lock',{others:true}))
 assert.equal(sql.prepare('SELECT count(*) AS n FROM session_labels').get().n,1)
})
test('A shared document cannot remain visible beyond its earliest access deadline',async()=>{
 const {invite,doc,grant,state,info,sql}=await fixture()
 const other=await invite('alex')
 ok(await grant(await doc()))
 sql.prepare('UPDATE document_grants SET expires=?').run(Date.now()+4000)
 const o=ui(await state(other),await info(other),'scSetClock();[delay.value,recordCard(state.records[0])]',{clearTimeout(){},delay:{},setTimeout:function(){}})
 assert.doesNotMatch(o[1],/data-action="complete"|>Edit<|Share temporarily/)
 assert.match(o[1],/Read-only until/)
 const result=ui(await state(other),await info(other),'let ms=0;const setTimeout=(f,t)=>ms=t;scSetClock();ms',{clearTimeout(){}})
 assert.ok(result>0&&result<=4000)
})
test('Tab hiding is opt-in and preserves the one-time recovery screen',async()=>{
 const {state,info}=await fixture()
 const s=await state(),r=await info()
 const run=hide=>ui(s,r,"let locked=0;const listeners={};document.addEventListener=(key,f)=>listeners[key]=f;lockVault=async()=>{locked++};state.vault.hide="+hide+";scWatch();document.visibilityState='hidden';listeners.visibilitychange();recoveryCode='only once';listeners.visibilitychange();locked",{window:{addEventListener(){}},setInterval(){}})
 assert.equal(run(false),0);assert.equal(run(true),1)
})

