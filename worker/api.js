const allowed = new Set(['routines','schedule','expenses','utilities','home','vehicles','trips','groceries','meals','wellness','education','celebrations','smart','assets','documents']);
const restricted = new Set(['expenses','utilities','wellness','documents']);
const youth = new Set(['routines','schedule','groceries','meals','education','celebrations','trips']);
const roles = ['admin','adult','member','viewer'];
const now=()=>new Date().toISOString();
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'}});
function canView(role,mod){return role==='admin'||role==='adult'||(role==='viewer'?!restricted.has(mod):youth.has(mod))}
function canWrite(role,mod){return role!=='viewer'&&canView(role,mod)}
const fail=(s,m)=>json({error:m},s);
export default {async fetch(req,env){
 const u=new URL(req.url),p=u.pathname,method=req.method;
 const nonce=uuid();
 if(p==='/') return new Response(HTML.replace('__HQ_NONCE__',nonce),{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'same-origin','content-security-policy':"default-src 'self'; script-src 'nonce-"+nonce+"'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com"}});
 if(!p.startsWith('/api/'))return new Response('Not found',{status:404});
 try{
 const uid=req.headers.get('oai-authenticated-user-id'),email=(req.headers.get('oai-authenticated-user-email')||'').toLowerCase().trim();
 if(!uid||!email)return fail(401,'Sign in with ChatGPT to access your household.');
 if(method!=='GET' && req.headers.get('origin')!==u.origin)return fail(403,'Invalid request origin.');
 const db=env.DB;if(!db)return fail(503,'Cloud storage is not available.');
 const nameHeader=req.headers.get('oai-authenticated-user-full-name');let display=email.split('@')[0];try{if(nameHeader)display=decodeURIComponent(nameHeader)}catch{}
 // The verified Site owner is configured server-side. Never assign administrator
 // permission to the first visitor (including automated previews).
 const ownerEmail=String(env.HOUSEHOLD_OWNER_EMAIL||'').toLowerCase().trim();
 if(!ownerEmail)return fail(503,'Household administrator configuration is missing. Please contact the Site owner.');
 const isOwner=email===ownerEmail;
 let member=await db.prepare('SELECT * FROM members WHERE email=?').bind(email).first();
 if(isOwner&&(!member||member.role!=='admin'||member.uid!==uid)){
  // Repair stale bootstrap identities without deleting household records or files.
  // Only the authenticated, explicitly configured owner may reclaim this role.
  await db.batch([
   db.prepare("UPDATE members SET role='disabled',uid=NULL WHERE role='admin' AND email<>?").bind(ownerEmail),
   db.prepare("UPDATE members SET uid=NULL WHERE uid=? AND email<>?").bind(uid,ownerEmail),
   db.prepare("INSERT INTO members(email,name,role,uid,created_at) VALUES (?,?,'admin',?,?) ON CONFLICT(email) DO UPDATE SET role='admin',uid=excluded.uid").bind(email,display,uid,now())
  ]);
  member=await db.prepare('SELECT * FROM members WHERE email=?').bind(email).first();
 }else if(!isOwner){
  if(!member||!['adult','member','viewer'].includes(member.role)||member.uid&&member.uid!==uid)return fail(403,'This signed-in account does not have household access. Use the ChatGPT account that owns Family HQ, or ask the administrator to approve your email in Settings & members.');
  if(!member.uid){await db.prepare('UPDATE members SET uid=? WHERE email=? AND uid IS NULL').bind(uid,email).run();member=await db.prepare('SELECT * FROM members WHERE email=?').bind(email).first();if(!member||member.uid!==uid||!['adult','member','viewer'].includes(member.role))return fail(403,'Identity mismatch.');}
 }
 const role=member.role;
 const c={db,env,req,uid,member,role};
 const settings=Object.fromEntries((await rows(db,'SELECT * FROM settings')).map(x=>[x.key,JSON.parse(x.value)]));
 c.zone=settings.timezone||'America/Toronto';
 try{day(c)}catch{c.zone='America/Toronto'}
 settings.timezone=c.zone;
 const vaultInfo=await vaultState(c);
 if(p==='/api/state'&&method==='GET'){
  let backupWarning=false;
  if(admin(c)){
   await protectLegacy(c);
   try{await snapshot(c,'daily')}catch{backupWarning=true;console.error('Daily backup incomplete')}
  }
  if(!trusted(c))delete settings.budget;
  const records=await listRecords(c);
  const docs=new Set(records.filter(x=>x.module==='documents').map(x=>x.id));
  const activity=(await rows(db,'SELECT * FROM activity ORDER BY occurred_at DESC')).filter(x=>canView(role,x.module)&&(x.module!=='documents'||docs.has(x.record_id))).map(x=>({...x,amount:trusted(c)&&bill(x.module)?x.amount:0,day:day(c,x.occurred_at)}));
  const members=(await rows(db,"SELECT email,name,role FROM members WHERE role<>'disabled' ORDER BY created_at")).map(x=>admin(c)?x:{name:x.name,role:x.role,email:x.email===email?email:''});
  return json({member:{name:member.name,email,role},settings,records,members,activity,payments:await ledger(c),vault:vaultInfo,backupWarning})
 }
 if(p.startsWith('/api/vault/')&&method==='POST')return await vault(c,p.split('/')[3]);
 if(p.startsWith('/api/recovery'))return await recovery(c,p);
 if(p==='/api/settings'&&method==='PUT'){
  ensure(admin(c));const data=await req.json(),ops=[];
  if(data.timezone){try{new Intl.DateTimeFormat('en',{timeZone:data.timezone})}catch{ensure(false,'Enter a valid time zone, such as America/Toronto.',400)}}
  if(data.currency)ensure(['CAD','USD','INR','GBP','EUR'].includes(data.currency),'Unsupported currency.',400);
  if(data.currency&&data.currency!==(settings.currency||'CAD'))ensure(!(await ledger(c)).length,'The currency is fixed once payments exist. No exchange conversion was made.',409);
  if(data.budget)cents(data.budget);
  for(const k of ['household','currency','timezone','setup','notifications','budget'])if(k in data){
   ensure(['string','number','boolean'].includes(typeof data[k])&&String(data[k]).length<180,'Invalid setting.',400);
   ops.push(stmt(db,'INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',k,JSON.stringify(data[k])))
  }
  await db.batch([...ops,change(c,'updated preferences','settings')]);return json({ok:true})
 }
 if(p==='/api/members'&&['POST','DELETE'].includes(method)){
  ensure(admin(c));const add=method==='POST',v=add?await req.json():{},e=String(add?v.email||'':u.searchParams.get('email')||'').toLowerCase().trim(),n=String(v.name||'').trim(),r=String(v.role||'');
  ensure(e!==email&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)&&(!add||n&&roles.includes(r)&&r!=='admin'),'Enter a valid name, email and non-admin role.',400);
  const op=add?stmt(db,'INSERT INTO members(email,name,role,created_at) VALUES (?,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,role=excluded.role',e,n.slice(0,100),r,now()):stmt(db,"DELETE FROM members WHERE email=? AND role<>'admin'",e);
  await db.batch([stmt(db,'DELETE FROM vault_sessions WHERE uid IN (SELECT uid FROM members WHERE email=?)',e),op,change(c,add?'set role to '+r:'removed member','members',e)]);
  return json({ok:true})
 }
 if(p==='/api/records'&&method==='POST')return await writeRecord(c);
 let match=p.match(/^\/api\/records\/([a-f0-9-]+)(?:\/(complete|restore|file))?$/);
 if(match)return await writeRecord(c,match[1],match[2]);
 match=p.match(/^\/api\/payments\/([a-f0-9-]+)\/correct$/);
 if(match&&method==='POST')return await correct(c,match[1]);
 return fail(404,'Not found.');
 }catch(e){
 if(e.status>=400&&e.status<=599)return fail(e.status,e.message);
 if(['A title is required.','Invalid due date.','Enter a valid non-negative amount.'].includes(e.message))return fail(400,e.message);
 console.error('Family HQ request failed',e.name);return fail(500,'Unable to save or load. Please try again.')
 }
}};
