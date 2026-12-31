import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {randomUUID} from 'node:crypto'
import {bridge} from './bridge.mjs'
import app from './app.mjs'
export async function run(req,token,send=bridge){
 const {rev,payload,people,uid}=await send('load',{token})
 const owner=people.find(x=>x.uid===uid&&x.level==='admin')
 if(!owner)throw Object.assign(Error(),{status:403})
 const dir=mkdtempSync('/tmp/hq-'),file=dir+'/db'
 let sql
 try{
 const state=payload?JSON.parse(gunzipSync(Buffer.from(payload,'base64'))):{files:{}}
 if(payload)writeFileSync(file,Buffer.from(state.db,'base64'))
 sql=new DatabaseSync(file)
 if(!payload){
 sql.exec(readFileSync('lib/schema.sql','utf8'))
 sql.prepare("INSERT INTO members VALUES(?,?,?,?,?)").run(owner.email,owner.display,'admin',uid,new Date().toISOString())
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
 const headers=new Headers(req.headers)
 for(const k of [...headers.keys()])if(k.startsWith('oai-')||k==='cookie'||k==='authorization')headers.delete(k)
 headers.set('oai-authenticated-user-id',uid)
 headers.set('oai-authenticated-user-email',owner.email)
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
