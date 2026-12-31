const enc=new TextEncoder(),dec=new TextDecoder(),uuid=()=>crypto.randomUUID();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const admin=c=>c.role==='admin', trusted=c=>admin(c)||c.role==='adult';
const stmt=(db,q,...args)=>args.length?db.prepare(q).bind(...args):db.prepare(q);
async function rows(db,q,...args){return (await stmt(db,q,...args).all()).results}
function ensure(test,message='Administrator access required.',status=403){if(!test)throw Object.assign(Error(message),{status})}
function change(c,action,area,target=''){return stmt(c.db,'INSERT INTO changes VALUES (?,?,?,?,?,?)',uuid(),c.member.name,action,area,target,now())}
async function guarded(c,check,args,ops){
 const g=stmt(c.db,'INSERT INTO write_guards(ok) SELECT CASE WHEN ('+check+') THEN 1 ELSE 0 END',...args);
 try{await c.db.batch([g,...ops,stmt(c.db,'DELETE FROM write_guards')])}
 catch(e){if(/CHECK constraint|UNIQUE constraint/i.test(e.message))ensure(false,'This item changed on another device. Refresh and try again.',409);throw e}
}
function secret(c,key){
 const s=c.env[key];ensure(s&&s.length>=32,'Private storage is unavailable.',503);return enc.encode(s)
}
async function sign(c,s){
 const k=await crypto.subtle.importKey('raw',secret(c,'HQ_VAULT_KEY'),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',k,enc.encode(s)))
}
async function crypt(c,label,body,open=false){
 const raw=await crypto.subtle.digest('SHA-256',secret(c,'HQ_DATA_KEY'));
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
 const bytes=new Uint8Array(body),iv=open?bytes.slice(0,12):crypto.getRandomValues(new Uint8Array(12)),alg={name:'AES-GCM',iv,additionalData:enc.encode(label)};
 if(open){try{return new Uint8Array(await crypto.subtle.decrypt(alg,key,bytes.subarray(12)))}catch{ensure(false,'The encrypted copy could not be verified. No data was restored.',422)}}
 const cipher=await crypto.subtle.encrypt(alg,key,bytes),out=new Uint8Array(12+cipher.byteLength);out.set(iv);out.set(new Uint8Array(cipher),12);return out
}
async function seal(c,id,data){return JSON.stringify({sealed:btoa(String.fromCharCode(...await crypt(c,'doc:'+id,enc.encode(JSON.stringify(data)))))})}
async function unseal(c,row){
 const data=JSON.parse(row.data);if(!data.sealed)return data;
 const bytes=Uint8Array.from(atob(data.sealed),x=>x.charCodeAt(0));
 return JSON.parse(dec.decode(await crypt(c,'doc:'+row.id,bytes,true)))
}
async function vaultState(c){
 if(!trusted(c))return {};
 const v=await c.db.prepare('SELECT * FROM vault_config WHERE id=1').first();
 c.v=v;
 const prefs=await stmt(c.db,'SELECT minutes,hide FROM security_preferences WHERE owner_id=?',c.uid).first();
 c.minutes=prefs?.minutes||15;c.hide=!!prefs?.hide;
 const token=c.req.headers.get('X-HQ-Vault');
 if(v&&token){
  c.token=await sign(c,'session:'+token);
  const session=await stmt(c.db,'SELECT expires FROM vault_sessions WHERE uid=? AND token=? AND expires>?',c.uid,c.token,Date.now()).first();
  c.open=session?.expires||0;
  if(c.open&&c.role==='adult'){
   const grants=await rows(c.db,'SELECT g.document_id,g.expires FROM document_grants g JOIN records r ON r.id=g.document_id AND r.updated_at=g.record_version WHERE g.recipient_id=? AND g.expires>?',c.uid,Date.now());
   c.grants=new Map(grants.map(g=>[g.document_id,g.expires]))
  }
 }
 return {minutes:c.minutes,hide:c.hide,configured:!!v,salt:v?.salt||'',expires:c.open||0}
}
function requireOpen(c){ensure(trusted(c)&&c.open>Date.now(),'Unlock Family documents first.',423)}
async function vault(c,action){
 ensure(trusted(c),'Access denied.');const {db,v,uid}=c;
 if(action==='lock'){
  if(c.open)await db.batch([stmt(db,'DELETE FROM vault_sessions WHERE uid=? AND token=?',uid,c.token),change(c,'locked','vault')]);
  return json({ok:true})
 }
 const d=await c.req.json(),setup=action==='setup',recover=action==='recover',rotate=action==='change',reset=setup||recover||rotate;
 ensure(reset||action==='unlock','Unknown vault action.',400);
 if(reset)ensure(admin(c));
 ensure(setup?!v:!!v,'Vault settings changed. Reload this page.',409);
 if(rotate)requireOpen(c);
 if(!setup){
  ensure(v.blocked<=Date.now(),'Too many attempts. Wait 15 minutes.',429);
  let valid=recover?await sign(c,'recover:'+String(d.code||'').trim().toLowerCase())===v.recovery:await sign(c,'proof:'+d.proof)===v.verifier;
  if(!valid){
   await db.batch([change(c,'unsuccessful unlock','vault'),stmt(db,'UPDATE vault_config SET failures=(failures+1)%5, blocked=CASE WHEN failures>=4 THEN ? ELSE blocked END WHERE id=1',Date.now()+900000)]);
   ensure(false,'Incorrect passphrase or recovery code.',403)
  }
 }
 const session=random(),started=Date.now(),expires=started+c.minutes*60000,ops=[stmt(db,'DELETE FROM vault_sessions WHERE expires<=?',Date.now())];
 let code;
 if(reset){
  ensure(/^[a-f0-9]{64}$/.test(d.next)&&/^[a-f0-9]{32}$/.test(d.salt),'Invalid vault setup.',400);
  code=random();
  ops.push(stmt(db,'DELETE FROM vault_sessions'),stmt(db,'INSERT OR REPLACE INTO vault_config VALUES (1,?,?,?,0,0)',d.salt,await sign(c,'proof:'+d.next),await sign(c,'recover:'+code)))
 }else ops.push(stmt(db,'UPDATE vault_config SET failures=0,blocked=0 WHERE id=1'));
 const key=await sign(c,'session:'+session);
 ops.push(stmt(db,'INSERT INTO vault_sessions(token,uid,expires) VALUES (?,?,?)',key,uid,expires),
  stmt(db,'INSERT INTO session_labels VALUES (?,?,?)',key,scDevice(c),started),change(c,action,'vault'));
 await guarded(c,setup?'NOT EXISTS(SELECT 1 FROM vault_config)':'EXISTS(SELECT 1 FROM vault_config WHERE verifier=? AND blocked<=?)',setup?[]:[v.verifier,Date.now()],ops);
 return json({session,expires,code})
}
async function protectLegacy(c){
 const old=await rows(c.db,"SELECT * FROM records WHERE module='documents' AND json_extract(data,'$.sealed') IS NULL");
 for(const row of old){
  const data=JSON.parse(row.data),prev=data.fileKey;data.access='admin';
  if(prev){
   const obj=await c.env.BUCKET.get(prev);ensure(obj,'A previous file is missing. Check private storage.',503);
   data.fileKey='safe/'+row.id+'/'+uuid();
   await c.env.BUCKET.put(data.fileKey,await crypt(c,'file:'+row.id,await obj.arrayBuffer()))
  }
  const result=await stmt(c.db,'UPDATE records SET data=? WHERE id=? AND data=?',await seal(c,row.id,data),row.id,row.data).run();
  if(prev&&result.meta.changes)await c.env.BUCKET.delete(prev)
 }
}
