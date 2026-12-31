import {createClient} from 'npm:@supabase/supabase-js@2'
async function hash(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('')}
Deno.serve(async req=>{
const res=(x:any,status=200)=>Response.json(x,{status})
const denied=()=>res({error:'Access denied'},403)
if(await hash(req.headers.get('x-bridge')||'')!==Deno.env.get('HQ_BRIDGE_SHA256'))return denied()
const url=Deno.env.get('SUPABASE_URL')!
const db=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{autoRefreshToken:false,persistSession:false}})
const body=await req.text()
const {op,email,password,code,token,rev,payload,key,path,method,level,at}=JSON.parse(body)
const sig=req.headers.get('x-hq-signature')
if(!sig)return denied()
{
 const pub=await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x:Deno.env.get('HQ_SERVICE_PUBLIC')},'Ed25519',false,['verify'])
 if(!Number.isFinite(at)||Math.abs(Date.now()-at)>60000||!await crypto.subtle.verify('Ed25519',pub,Uint8Array.from(atob(sig),c=>c.charCodeAt(0)),new TextEncoder().encode(body)))return denied()
}
if(op==='health'){
 const [state,bucket]=await Promise.all([db.from('hq_state').select('id').eq('id',1).single(),db.storage.getBucket('familyhq')])
 const storage=!!bucket.data&&bucket.data.public===false
 const database=!!state.data
 return res({version:'6.7',database,storage},database&&storage?200:503)
}
const access=db.from('hq_access')
if(op==='reset'){
 if(!sig||!code||code.length!==64||password.length<12)return denied()
 const digest=await hash(code)
 const {data:a}=await access.update({recovery_hash:null,invalid_before:Math.floor(Date.now()/1000)}).eq('email',email).eq('recovery_hash',digest).select('uid').single()
 if(!a?.uid)return denied()
 const {error}=await db.auth.admin.updateUserById(a.uid,{password})
 if(error){
  await access.update({recovery_hash:digest}).eq('uid',a.uid).is('recovery_hash',null)
  return res({},422)
 }
 return res({ok:true})
}
if(op==='login'){
 const a=(await access.select('*').eq('email',email).single()).data
 if(!a)return denied()
 if(!a.uid){
 if(!code||a.activation!==await hash(code)||Date.parse(a.expires)<Date.now()||password.length<12)return denied()
 const account=crypto.randomUUID()+'@familyhq.invalid'
 const {data,error}=await db.auth.admin.createUser({email:account,password,email_confirm:true})
 if(error)return res({error:'Registration failed'},422)
 const uid=data.user.id
 const saved=await access.update({uid,activation:null}).eq('email',email).eq('activation',a.activation).select().single()
 if(saved.error){await db.auth.admin.deleteUser(uid);return denied()}
 a.uid=uid
 }
 const u=await db.auth.admin.getUserById(a.uid)
 if(!u.data.user)return denied()
 const client=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{auth:{persistSession:false}})
 const {data}=await client.auth.signInWithPassword({email:u.data.user.email!,password})
 return data.session?res({token:data.session.access_token}):denied()
}
if(op==='logout'){await db.auth.admin.signOut(token,'local');return res({})}
if(!token)return denied()

 const {data:{user}}=await db.auth.getUser(token)
 if(!user)return denied()
 const {data:people}=await access.select('email,display,level,uid,invalid_before')
 if(!people?.some(x=>x.uid===user.id))return denied()
const me=people.find(x=>x.uid===user.id)
const issued=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).iat
if(!Number.isFinite(issued)||issued<=me.invalid_before)return denied()
if(op==='recovery'){
 if(!sig||!password||!user.email)return denied()
 const client=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{auth:{persistSession:false}})
 const result=await client.auth.signInWithPassword({email:user.email,password})
 if(result.error||result.data.user?.id!==user.id)return denied()
 await client.auth.signOut({scope:'local'})
 const recovery=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')
 const {error}=await access.update({recovery_hash:await hash(recovery)}).eq('uid',user.id)
 return error?res({},503):res({recovery})
}
if(op==='identity')return res({level:me.level,display:me.display})
if(me.level!=='admin'){
 if(!sig||level!==me.level||!['adult','teen'].includes(level)||!path?.startsWith('/api/'))return denied()
 if(level==='teen'&&(!['load','save'].includes(op)||!(path==='/api/state'&&method==='GET'||path==='/api/board'&&method==='POST')))return denied()
 if(level==='adult'&&path==='/api/members')return denied()
}
if(op==='load'){
 const {data:state}=await db.from('hq_state').select('*').eq('id',1).single()
 return state?res({...state,people,uid:user.id}):res({},503)
}
if(op==='save'){
 const {data,error}=await db.from('hq_state').update({rev:rev+1,payload}).eq('id',1).eq('rev',rev).select('rev')
 return res({},error?503:data.length?200:409)
}
const bucket=db.storage.from('familyhq')
if(op==='put'){
 const {error}=await bucket.upload(key,Uint8Array.from(atob(payload),c=>c.charCodeAt(0)))
 return res({},error?503:200)
}
if(op==='get'){
 const {data}=await bucket.download(key)
 return data?new Response(data):res({},404)
}
if(op==='delete'){await bucket.remove(key);return res({})}
return denied()
})
