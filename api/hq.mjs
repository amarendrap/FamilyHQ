import {bridge} from '../lib/bridge.mjs'
import {run} from '../lib/store.mjs'
import app from '../lib/app.mjs'
const origin=process.env.HQ_ORIGIN
const reply=(status,error,headers={})=>Response.json({error},{status,headers:{'Cache-Control':'private, no-store',...headers}})
const cookie=(v,age)=>'__Host-hq='+v+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+age
export default {async fetch(req){
 const url=new URL(req.url),path=url.pathname
 const token=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-hq=([^;]+)/)?.[1]
 const api=path.startsWith('/api/')
 try{
 if(!origin)return reply(503,"Origin not configured")
 if(!['GET','HEAD'].includes(req.method)&&req.headers.get('origin')!==origin)return reply(403,'Origin rejected')
 if(path==='/api/signout'&&req.method==='POST'){
 if(token)await bridge('logout',{token}).catch(()=>{})
 return new Response(null,{status:303,headers:{Location:'/','Set-Cookie':cookie('',0),'Cache-Control':'no-store','Clear-Site-Data':'"storage", "cache"'}})
 }
 if(path==='/api/signin'&&req.method==='POST'){
 const {email,password,code}=await req.json()
 if(typeof email!=='string'||typeof password!=='string'||password.length>128||typeof code!=='string')return reply(400,'Invalid input')
 const out=await bridge('login',{email:email.trim().toLowerCase(),password,code:code.trim()})
 return reply(200,null,{'Set-Cookie':cookie(out.token,3500)})
 }
 if(!token)return api?reply(401,'Sign in again'):Response.redirect(origin+'/')
 if(path==='/dashboard'){
 const identity=await bridge('identity',{token})
 if(identity.level!=='admin')return new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>FamilyHQ</title><main style="margin:10vh auto;max-width:30rem;font:18px system-ui;padding:2rem"><h1>FamilyHQ</h1><p>Your '+(identity.level==='teen'?'Teen':'Adult')+' login is active. Shared dashboard access is still being configured.</p><form method="post" action="/api/signout"><button>Sign out</button></form></main>',{headers:{'Content-Type':'text/html','Cache-Control':'no-store'}})
 const r=await app.fetch(new Request(origin+'/'),{})
 const html=(await r.text()).replace('<div class="status-sync">Cloud synced</div>','<form method="post" action="/api/signout"><button type="submit" class="btn subtle">Sign out</button></form>').replaceAll('ChatGPT sign-in email','FamilyHQ sign-in email')
 return new Response(html,{headers:r.headers})
 }
 if(['/icon.svg','/device.js','/app.webmanifest'].includes(path))return app.fetch(req,{})
 if(!api||path==='/api/hq')return reply(404,'Not found')
 return await run(req,token)
 }catch(e){
 if([401,403].includes(e.status))return api?reply(403,'Check your email, password and first-time activation code.'):Response.redirect(origin+'/')
 return reply(e.status===409?409:503,e.status===409?'Refresh and try again.':'Service unavailable. Try again later.')
 }
}}
