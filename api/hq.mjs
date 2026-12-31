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
 if(path==='/api/recovery'&&req.method==='POST'&&token){
 const {password}=await req.json()
 if(typeof password!=='string'||password.length>128)return reply(400,'Invalid password')
 return Response.json(await bridge('recovery',{token,password}),{headers:{'Cache-Control':'no-store'}})
 }
 if(path==='/api/reset'&&req.method==='POST'){
 const {email,password,code}=await req.json()
 if(typeof email!=='string'||typeof password!=='string'||password.length<12||password.length>128||typeof code!=='string')return reply(400,'Check your input')
 await bridge('reset',{email:email.trim().toLowerCase(),password,code:code.trim()})
 return reply(200,null,{'Set-Cookie':cookie('',0)})
 }
 if(path==='/api/signin'&&req.method==='POST'){
 const {email,password,code}=await req.json()
 if(typeof email!=='string'||typeof password!=='string'||password.length>128||typeof code!=='string')return reply(400,'Invalid input')
 const out=await bridge('login',{email:email.trim().toLowerCase(),password,code:code.trim()})
 return reply(200,null,{'Set-Cookie':cookie(out.token,3500)})
 }
 if(path==='/api/health'&&req.method==='GET'){
  const {database,storage}=await bridge('health')
  return Response.json({version:'6.7',database,storage},{headers:{'Cache-Control':'public, s-maxage=30'}})
 }
 if(path==='/api/source-week'&&req.method==='GET'&&token&&process.env.HQ_ORIGINAL){
  if((await bridge('identity',{token})).level!=='admin')return reply(403,'Administrator only')
  const week=url.searchParams.get('week')
  if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(week))return reply(400,'Invalid date')
  return Response.redirect(new URL('/api/my-day/'+week,process.env.HQ_ORIGINAL))
 }
 if(path==='/api/original'&&req.method==='GET'&&process.env.HQ_ORIGINAL)return Response.redirect(process.env.HQ_ORIGINAL)
 if(!token)return api?reply(401,'Sign in again'):Response.redirect(origin+'/')
 if(path==='/dashboard'){
 const identity=await bridge('identity',{token})
 if(!['admin','adult','teen'].includes(identity.level))return reply(403,'Access denied')
 const controls='<a class="btn subtle" href="/security.html">Account</a><form method="post" action="/api/signout"><button type="submit" class="btn subtle">Sign out</button></form>'
 const r=await app.fetch(new Request(origin+'/'),{})
 const html=(await r.text()).replace('<div class="status-sync">Cloud synced</div>',controls).replace(' · Teen</span>', ' · Teen</span>'+controls).replaceAll('ChatGPT sign-in email','FamilyHQ sign-in email').replaceAll('/signin-with-chatgpt?returnTo=%2F','/').replaceAll('/signout-with-chatgpt?returnTo=%2F','/security.html')
 return new Response(html,{headers:r.headers})
 }
 if(['/icon.svg','/device.js','/app.webmanifest'].includes(path))return app.fetch(req,{})
 if(!api||path==='/api/hq')return reply(404,'Not found')
 return await run(req,token)
 }catch(e){
 if(!e.status||e.status>=500)console.error('FamilyHQ service error',Number(e.status)||500,req.method)
 if([401,403].includes(e.status)&&path==='/api/reset')return reply(403,'Check your email and single-use recovery code.')
 if([401,403].includes(e.status)&&path==='/api/recovery')return reply(403,'Sign in again and confirm your current password.')
 if([401,403].includes(e.status)&&api&&path!=='/api/signin')return reply(403,'Access denied. Check your permissions or sign in again.')
 if([401,403].includes(e.status))return api?reply(403,'Check your email, password and first-time activation code.'):Response.redirect(origin+'/')
 return reply(e.status===409?409:503,e.status===409?'Refresh and try again.':'Service unavailable. Try again later.')
 }
}}
