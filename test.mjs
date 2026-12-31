import {run} from './lib/store.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
process.env.HQ_DATA_KEY=randomUUID()
process.env.HQ_VAULT_KEY=randomUUID()
let s={rev:0,people:[{email:'sample@example.org',display:'Owner',uid:'1',level:'admin'}],uid:'1'},objs={}
for(let i=0;i<2;i++){let r=await run(new Request('https://example.org/api/state'),'test',async(op,a)=>{if(op==='identity')return {level:'admin'};if(op==='save')s.payload=a.payload;if(op==='put')objs[a.key]=a.payload;return s});let b=await r.json();console.log(r.status,b.error,b.member?.role);assert.equal(b.member.role,'admin');assert(s.payload)}
s.people.push({email:'adult@example.test',display:'Adult',uid:'2',level:'adult'},{email:'teen@example.test',display:'Teen',uid:'3',level:'teen'})
async function check(uid,path,method='GET',body){
 s.uid=uid
 const req=new Request('https://example.org/api/'+path,{method,body:JSON.stringify(body),headers:{origin:'https://example.org','oai-authenticated-user-id':'1','oai-authenticated-user-email':'sample@example.org'}})
 return run(req,'test',async(op,a)=>{
 if(op==='identity')return {level:s.people.find(p=>p.uid===uid).level}
 if(op==='save')s.payload=a.payload
 if(op==='get')return Uint8Array.from(Buffer.from(objs[a.key],'base64')).buffer
 if(op==='put')objs[a.key]=a.payload
 return s})
}
const adult=await (await check('2','state')).json()
assert.equal(adult.member.role,'adult')
assert.equal((await check('2','members','POST',{})).status,403)
const teen=await (await check('3','state')).json()
assert.equal(teen.member.role,'teen')
assert(teen.board&&teen.records.length===0&&teen.members.length===0&&teen.payments.length===0&&!teen.health)
for(const path of ['records','finance','health','settings','members','recovery'])await assert.rejects(check('3',path),{status:403})
assert.equal((await (await check('1','state')).json()).member.role,'admin')
console.log('Role separation passed')
process.env.HQ_ORIGIN='https://example.org';const {default:handler}=await import('./api/hq.mjs')
assert.equal((await handler.fetch(new Request('https://example.org/api/state'))).status,401)
assert.equal((await handler.fetch(new Request('https://example.org/api/reset',{method:'POST',headers:{origin:'https://invalid.example'}}))).status,403)
// Render the real production shell against a synthetic identity. No live data or keys.
const {generateKeyPairSync,verify}=await import('node:crypto')
const {publicKey,privateKey}=generateKeyPairSync('ed25519')
process.env.HQ_SERVICE_KEY=privateKey.export({type:'pkcs8',format:'der'}).toString('base64')
const original=global.fetch
try {
 for(const level of ['admin','adult','teen']){
  global.fetch=async(_,opts)=>{
   assert(verify(null,Buffer.from(opts.body),publicKey,Buffer.from(opts.headers['x-hq-signature'],'base64')))
   assert.equal(JSON.parse(opts.body).op,'identity')
   return Response.json({level})
  }
  const html=await (await handler.fetch(new Request('https://example.org/dashboard',{headers:{cookie:'__Host-hq=fixture'}}))).text()
  assert.match(html,/Family HQ 6\.7/)
  assert.equal(html.split('action="/api/signout"').length-1,2)
  const {Script}=await import('node:vm')
  new Script(html.match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)[1])
 }
} finally {global.fetch=original}
for(const uid of ['2','3']){
 await assert.rejects(check(uid,'operations'),{status:403})
 await assert.rejects(check(uid,'verify-backup','POST'),{status:403})
}
const before=s.payload
assert.equal((await check('1','operations')).status,200)
assert.equal((await check('1','verify-backup','POST')).status,200)
assert.equal(s.payload,before)
for(const id of Object.keys(objs))objs[id]='AAAA'
assert.equal((await check('1','verify-backup','POST')).status,422)
assert.equal(s.payload,before)
const sample={week:'2024-01-01',revision:2,config:{cups:8,habits:['a','b','c','d','e'],care:['a','b','c']},days:{'2024-01-01':{note:'sample',water:3,tasks:[{title:'Walk',id:randomUUID(),time:'',minutes:10,done:true}]}}}
assert.equal((await check('2','import-week','POST',sample)).status,403)
assert.equal((await check('1','import-week','POST',sample)).status,200)
assert.equal((await check('1','import-week','POST',sample)).status,409)
assert.equal((await (await check('1','my-day/'+sample.week)).json()).days[sample.week].note,'sample')
