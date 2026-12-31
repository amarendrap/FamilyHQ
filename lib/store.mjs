import {rehearse} from './checkpoint.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {randomUUID} from 'node:crypto'
import {bridge} from './bridge.mjs'
import app from './app.mjs'
export async function run(req,token,send=bridge){
 const path=new URL(req.url).pathname
 const actor=await send('identity',{token})
 const deny=()=>{throw Object.assign(Error(),{status:403})}
 if(!['admin','adult','teen'].includes(actor.level)||!path.startsWith('/api/'))deny()
 if(actor.level==='teen'&&!(path==='/api/state'&&req.method==='GET'||path==='/api/board'&&req.method==='POST'))deny()
 const maintenance=path==='/api/operations'||path==='/api/verify-backup'
 if(maintenance&&actor.level!=='admin')deny()
 const service=send
 send=(op,args)=>service(op,{...args,path,method:req.method,level:actor.level})
 const {rev,payload,people,uid}=await send('load',{token})
 const me=people.find(x=>x.uid===uid&&x.level===actor.level)
 if(!me||!uid)deny()
 const owner=people.find(x=>x.uid&&x.level==='admin')
 if(!owner)throw Object.assign(Error(),{status:403})
 const dir=mkdtempSync('/tmp/hq-'),file=dir+'/db'
 let sql
 try{
 const state=payload?JSON.parse(gunzipSync(Buffer.from(payload,'base64'))):{files:{}}
 if(payload)writeFileSync(file,Buffer.from(state.db,'base64'))
 sql=new DatabaseSync(file)
 if(!payload){
 sql.exec(readFileSync('lib/schema.sql','utf8'))
 sql.prepare("INSERT INTO members VALUES(?,?,?,?,?)").run(owner.email,owner.display,'admin',owner.uid,new Date().toISOString())
 }
 if(me.level!=='admin'){
  sql.prepare('INSERT OR IGNORE INTO members VALUES(?,?,?,?,?)').run(me.email,me.display,me.level,uid,new Date().toISOString())
  const m=sql.prepare('SELECT role,uid FROM members WHERE email=?').get(me.email)
  if(!m||m.role!==me.level||(m.uid&&m.uid!==uid))deny()
 }
 function prepare(q,...args){
  const s=sql.prepare(q)
  return {bind:(...a)=>prepare(q,...a),first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)}),batch:()=>/^\s*select/i.test(q)?{results:s.all(...args)}:{meta:s.run(...args)}}
 }
 const DB={prepare,batch:ls=>{sql.exec('BEGIN');try{const r=ls.map(x=>x.batch());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}}
 const old=new Set(Object.values(state.files))
 const BUCKET={
 async get(k){if(!Object.hasOwn(state.files,k))return null
 const b=await send('get',{token,key:state.files[k]})
 return {arrayBuffer:()=>b,body:new Response(b).body}},
 async head(k){return Object.hasOwn(state.files,k)},
 async put(k,data){const key=randomUUID();await send('put',{token,key,payload:Buffer.from(await new Response(data).arrayBuffer()).toString('base64')});state.files[k]=key},
 async delete(keys){for(const k of [].concat(keys))delete state.files[k]}
 }
 if(maintenance){
  if(me.level!=='admin'||owner.uid!==uid)deny()
  const latest=sql.prepare('SELECT * FROM backups ORDER BY stamp DESC LIMIT 1').get()
  const headers={'cache-control':'private,no-store'}
  if(path==='/api/operations'&&req.method==='GET'){
   return Response.json({rev,bytes:Buffer.byteLength(payload||''),objects:old.size,latest:latest?.stamp??null,accounts:people.filter(x=>x.uid).length},{headers})
  }
  if(path!=='/api/verify-backup'||req.method!=='POST')deny()
  if(!latest)return Response.json({error:'Create a backup first.'},{status:409,headers})
  try{
   const report=await rehearse({env:{BUCKET,HQ_DATA_KEY:process.env.HQ_DATA_KEY}},latest)
   return Response.json(report,{headers})
  }catch{return Response.json({error:'Backup verification failed. Keep earlier copies and review Recovery.'},{status:422,headers})}
 }
 const headers=new Headers(req.headers)
 for(const k of [...headers.keys()])if(k.startsWith('oai-')||k==='cookie'||k==='authorization')headers.delete(k)
 headers.set('oai-authenticated-user-id',uid)
 headers.set('oai-authenticated-user-email',me.email)
 const response=await app.fetch(new Request(req,{headers}),{DB,BUCKET,HOUSEHOLD_OWNER_EMAIL:owner.email,HQ_DATA_KEY:process.env.HQ_DATA_KEY,HQ_VAULT_KEY:process.env.HQ_VAULT_KEY})
 sql.close();sql=null
 if(response.ok){
 const db=readFileSync(file).toString('base64')
 if(db!==state.db||JSON.stringify(state.files)!==JSON.stringify(payload?JSON.parse(gunzipSync(Buffer.from(payload,'base64'))).files:{})){
 const next=gzipSync(JSON.stringify({...state,db})).toString('base64')
 await send('save',{token,rev,payload:next})
 const unused=[...old].filter(x=>!Object.values(state.files).includes(x))
 if(unused.length)await send('delete',{token,key:unused}).catch(()=>{})
 }
 }
 return response
 }finally{sql?.close();rmSync(dir,{recursive:true,force:true})}
}
