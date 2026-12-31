import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import app from '../dist/server/index.js'
export function instance(){
 const sql=new DatabaseSync(':memory:'),objects=new Map();
 for(const f of ['0000_family','0001_protection','0002_planner','0003_finance','0004_kitchen','0005_assistant','0006_reminders','0007_board','0008_care','0009_personal_health','0010_travel','0011_privacy','0012_reviews','0013_daybook','0014_habit_profiles','0015_career_profiles','0016_life_goal_profiles','0017_coach_profiles'])sql.exec(fs.readFileSync('drizzle/'+f+'.sql','utf8'));
 function prepare(q,...args){
  const s=sql.prepare(q);
  return {bind:(...a)=>prepare(q,...a),first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)}),batch:()=>/^\s*select/i.test(q)?{results:s.all(...args)}:{meta:s.run(...args)}}
 }
 const env={DB:{prepare,batch:ls=>{sql.exec('BEGIN');try{const r=ls.map(x=>x.batch());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}},BUCKET:{async get(k){const b=objects.get(k);return b&&{arrayBuffer:()=>b.slice(0),body:new Response(b).body}},async put(k,data){objects.set(k,await new Response(data).arrayBuffer())},async delete(k){for(const x of [].concat(k))objects.delete(x)},async head(k){return objects.has(k)}},HOUSEHOLD_OWNER_EMAIL:'owner@example.test',HQ_DATA_KEY:crypto.randomUUID(),HQ_VAULT_KEY:crypto.randomUUID()};
 async function call(path='state',data,options={}){
  const {user='owner',method=data===undefined?'GET':'POST',token,version,origin='https://example.test',uid=user}=options;
  const headers=new Headers({origin});if(user){headers.set('oai-authenticated-user-id',uid);headers.set('oai-authenticated-user-email',user+'@example.test')}
  if(token)headers.set('X-HQ-Vault',token);if(version)headers.set('X-HQ-Version',version);
  const res=await app.fetch(new Request('https://example.test/api/'+path,{headers,method,body:data instanceof FormData?data:JSON.stringify(data)}),env);
  const result=res.headers.get('content-type')?.includes('json')?await res.json():{file:await res.text()};
  return {status:res.status,...result}
 }
 return {app,env,sql,objects,call}
}
