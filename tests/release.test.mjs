import assert from 'node:assert/strict'
import test from 'node:test'
import {instance} from './fixture.mjs'
const proof='a'.repeat(64),salt='b'.repeat(32),set={salt,next:proof};
const paid={module:'utilities',title:'Hydro',due:'2026-01-31',amount:'125.15',repeat:'Monthly',status:'Paid',paidOn:'2026-01-30'};
async function grant(call,role='adult',user='alex'){return call('members',{name:user,email:user+'@example.test',role})}
async function unlock(call){const x=await call('vault/setup',set);assert.equal(x.status,200);return x.session}
test('Requires approved sign-in, pinned identity, same origin and owner for settings',async()=>{
 const {call}=instance();assert.equal((await call('state',undefined,{user:''})).status,401);
 assert.equal((await call('state',undefined,{user:'alex'})).status,403);
 assert.equal((await call('records',paid,{origin:'https://other.test'})).status,403);
 await grant(call);assert.equal((await call('state',undefined,{user:'alex'})).member.role,'adult');
 assert.equal((await call('state',undefined,{user:'alex',uid:'other'})).status,403);
 assert.equal((await call('settings',{budget:'100'},{user:'alex',method:'PUT'})).status,403);
 assert.equal((await call('members?email=owner@example.test',undefined,{method:'DELETE'})).status,400)
})
test('Privacy covers shared records, activity, budget and read-only permissions',async()=>{
 const {call}=instance();await grant(call,'member');await grant(call,'viewer','sam');
 await call('settings',{budget:'3500'},{method:'PUT'});await call('records',paid);
 const rec=await call('records',{title:'Camp',module:'trips',amount:'100',reference:'X',budget:'90'});
 for(const user of ['alex','sam']){
  const s=await call('state',undefined,{user});assert.equal(s.records.length,1);
  assert.equal(s.settings.budget,undefined);assert.equal(s.payments.length,0);assert.ok(s.activity.every(x=>x.amount===0));
  for(const f of ['amount','budget','reference'])assert.equal(s.records[0][f],undefined);
  assert.equal((await call('recovery',undefined,{user})).status,403);
  const edit=await call('records/'+rec.id,{title:'Camping',budget:65},{method:'PUT',version:rec.updatedAt,user});assert.equal(edit.status,user==='sam'?403:200)
 }
 assert.equal((await call()).records.find(x=>x.id===rec.id).budget,'90')
})
test('Payment adjustments are additive, in cents and use original payment day',async()=>{
 const {call}=instance();await call('records',paid);const p=(await call()).payments[0];
 const path='payments/'+p.id+'/correct',body={amount:'124.20',previous:12515,reason:'Credit'};
 assert.equal((await call(path,{...body,reason:''})).status,400);assert.equal((await call(path,body)).status,200);
 const s=await call();assert.equal(s.payments.length,2);assert.equal(s.payments[0].cents,-95);assert.equal(s.payments[0].paid_on,paid.paidOn);assert.equal(s.records[0].amount,paid.amount);
 assert.equal((await call(path,{...body,amount:123})).status,409)
})
test('No duplicate completion across devices, monthly day preserved across February',async()=>{
 const {call}=instance();const r=await call('records',paid);assert.equal((await call()).records[0].due,'2026-02-28');
 assert.equal((await call('records',{...paid,due:'2026-02-28',status:'Planned'})).status,409);
 const complete=()=>call('records/'+r.id+'/complete',{paidAmount:'112.20'},{version:r.updatedAt});
 assert.equal((await complete()).status,200);assert.equal((await complete()).status,409);const s=await call();assert.equal(s.records[0].due,'2026-03-31');assert.equal(s.payments.length,2);
 assert.equal((await call('records',{...paid,amount:0})).status,400);
 assert.equal((await call('records',{...paid,amount:1.005})).status,400)
})
test('Older activity preserved in Toronto time zone with corrections',async()=>{
 const {sql,call}=instance(),id=crypto.randomUUID();
 sql.prepare("INSERT INTO activity VALUES (?,'expenses','completed','2026-02-01T01:00:00Z','old',20.5)").run(id);
 const p=(await call()).payments[0];assert.equal(p.paid_on,'2026-01-31');
 assert.equal((await call('payments/'+id+'/correct',{amount:15,reason:'Refund',previous:2050})).status,200);
 assert.equal((await call()).payments.reduce((n,x)=>n+x.cents,0),1500)
})
test('A recurring chore rotates to the next person',async()=>{
 const {call}=instance(),x=await call('records',{title:'Dishes',module:'routines',rotation:'Sam, Ali',assignee:'Sam',due:'2026-05-01',repeat:'Daily'});
 await call('records/'+x.id+'/complete',{},{version:x.updatedAt});const r=(await call()).records[0];assert.equal(r.assignee,'Ali');assert.equal(r.due,'2026-05-02')
})
test('Documents and files are protected at rest, unlock bound to an account and revocable',async()=>{
 const {call,sql,objects}=instance();await grant(call);const token=await unlock(call);
 const doc={title:'Passport',module:'documents'};assert.equal((await call('records',doc)).status,423);
 const x=await call('records',doc,{token}),f=new FormData();f.append('file',new Blob(['sensitive file']),'sample.txt');
 const path='records/'+x.id+'/file';assert.equal((await call(path,f,{token,version:x.updatedAt})).status,200);
 assert.ok(!sql.prepare('SELECT data FROM records').get().data.includes('Passport'));
 assert.ok(!Array.from(objects.values()).some(x=>Buffer.from(x).includes('sensitive file')));
 assert.equal((await call(path,undefined,{token})).file,'sensitive file');
 assert.equal((await call(path,undefined,{token,user:'alex'})).status,423);
 const adult=(await call('vault/unlock',{proof},{user:'alex'})).session;
 assert.equal((await call(path,undefined,{token:adult,user:'alex'})).status,403);
 await call('records',{...doc,access:'adults'},{token});
 assert.equal((await call('state',undefined,{token:adult,user:'alex'})).records.length,1);
 await grant(call,'member');await grant(call,'adult');assert.equal((await call('state',undefined,{token:adult,user:'alex'})).records.length,0);
 await call('vault/lock',{},{token});assert.equal((await call(path,undefined,{token})).status,423)
})
test('Earlier files upgraded and visible to owner only',async()=>{
 const {sql,call,objects}=instance(),id=crypto.randomUUID();
 sql.prepare("INSERT INTO records VALUES (?,'documents',?,'old','old')").run(id,JSON.stringify({title:'Old document',fileKey:'old-file'}));objects.set('old-file',new TextEncoder().encode('photo').buffer);
 assert.equal((await call()).records.length,0);assert.ok(!objects.has('old-file'));
 const token=await unlock(call);assert.equal((await call('records/'+id+'/file',undefined,{token})).file,'photo')
})
test('Five failures enforce cooldown and expired sessions stay locked',async()=>{
 const {call,sql}=instance(),token=await unlock(call);sql.exec('UPDATE vault_sessions SET expires=0');
 assert.equal((await call('state',undefined,{token})).vault.expires,0);
 for(let i=0;i<5;i++)assert.equal((await call('vault/unlock',{proof:'wrong'})).status,403);
 assert.equal((await call('vault/unlock',{proof})).status,429)
})
test('Recovery is owner-only, single-use and invalidates all sessions',async()=>{
 const {call}=instance(),{code,session}=await call('vault/setup',set);await grant(call);
 const reset={...set,next:'d'.repeat(64),code};
 assert.equal((await call('vault/recover',reset,{user:'alex'})).status,403);
 const res=await call('vault/recover',reset);assert.ok(res.code&&res.code!==code);
 assert.equal((await call('vault/recover',reset)).status,403);
 assert.equal((await call('state',undefined,{token:session})).vault.expires,0)
})
test('Backup previews do not mutate data, restore preserves newer items and permissions',async()=>{
 const {call,sql}=instance(),token=await unlock(call);await grant(call);const a=await call('records',paid),b=await call('records',{module:'routines',title:'A'});
 await call('recovery/backup',{});const id=(await call('recovery')).backups[0].id;
 await call('records/'+a.id,undefined,{method:'DELETE',version:a.updatedAt});await call('records/'+b.id,{title:'New'},{method:'PUT',version:b.updatedAt});
 await grant(call,'viewer');sql.exec('DELETE FROM payments');const path='recovery/'+id+'/';
 assert.equal((await call(path+'preview',{})).status,423);
 const x=await call(path+'preview',{},{token});assert.equal(x.summary.records,1);assert.equal(x.summary.payments,1);
 assert.equal((await call()).records.length,1);assert.equal((await call(path+'restore',{confirm:id,counts:x.summary},{token})).status,200);
 const s=await call();assert.equal(s.records.length,2);assert.ok(s.records.some(x=>x.title==='New'));assert.equal(s.payments.length,1);assert.equal(s.members.find(x=>x.name==='alex').role,'viewer')
})
test('Automatic backup once per day, tampering rejected',async()=>{
 const {call,sql,objects}=instance(),token=await unlock(call);await call();await call();const list=sql.prepare('SELECT * FROM backups').all();assert.equal(list.length,1);
 objects.set(list[0].obj,new Uint8Array(50).buffer);assert.equal((await call('recovery/'+list[0].id+'/preview',{},{token})).status,422)
})
test('Missing files can be recovered from their own encrypted copies',async()=>{
 const {call,objects}=instance(),token=await unlock(call),x=await call('records',{title:'File',module:'documents'},{token}),f=new FormData();f.append('file',new Blob(['myfile']),'doc.txt');const file='records/'+x.id+'/file';
 await call(file,f,{token,version:x.updatedAt});await call('recovery/backup',{});const id=(await call('recovery')).backups[0].id;
 for(const k of objects.keys())if(k.startsWith('safe/'))objects.delete(k);
 const path='recovery/'+id+'/',{summary}=await call(path+'preview',{},{token});assert.equal(summary.files,1);await call(path+'restore',{confirm:id,counts:summary},{token});assert.equal((await call(file,undefined,{token})).file,'myfile')
})
test('Submitting the same recurring paid form twice posts once',async()=>{
 const {call}=instance();assert.equal((await call('records',paid)).status,200);
 assert.equal((await call('records',paid)).status,409);
 assert.equal((await call()).payments.length,1)
})
test('Only the latest fourteen daily copies are retained and manual backups stay available',async()=>{
 const {call,sql}=instance();await call('recovery/backup',{});
 const original=Date.prototype.toISOString
 try{
  for(let i=1;i<=16;i++){
   Date.prototype.toISOString=function(){return '2026-01-'+String(i).padStart(2,'0')+'T18:00:00.000Z'}
   const state=await call();assert.equal(state.backupWarning,false)
  }
 }finally{Date.prototype.toISOString=original}
 assert.equal(sql.prepare("SELECT count(*) n FROM backups WHERE kind='daily'").get().n,14);
 assert.equal(sql.prepare("SELECT count(*) n FROM backups WHERE kind='manual'").get().n,1)
})
test('Report CSV and ledger agree for daily, seven-day and month-to-date ranges',async()=>{
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const web=readFileSync('web/app.js','utf8'),release=readFileSync('web/release.js','utf8');
 const data={activity:[],records:[],settings:{timezone:'America/Toronto'},payments:[
  ['a','2026-04-10',12515],['a','2026-04-10',-95],['b','2026-04-04',8623],['c','2026-04-03',2000],['d','2026-03-31',4500]
 ].map(([origin,paid_on,cents],i)=>({origin,id:cents<0?'correction':origin,paid_on,cents,created_at:String(i),module:'utilities',title:'Test'}))};
 for(const [period,expected] of [['Daily','124.20'],['Weekly','210.43'],['Monthly','230.43']]){
  const ctx={state:data,reportPeriod:period,allowed:()=>true,today:()=>'2026-04-10',dateOffset:()=>'2026-04-04',downloadFile:(name,s)=>{ctx.csv=s},modules:[['utilities','Utilities'],['documents','Documents']],md:()=>['utilities','Utilities']};
  runInNewContext(web.slice(web.indexOf('function csvValue'),web.indexOf('async function act'))+release+';reportCSV();result=paidTotal(reportPeriod).toFixed(2)',ctx);
  assert.equal(ctx.result,expected);assert.ok(ctx.csv.includes('"Net paid","","","","","'+expected+'"'));assert.ok(!ctx.csv.includes('"Documents"'))
 }
})
