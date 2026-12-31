// No vault tokens, approval codes, raw request text or file names go into the centre.
const scSessionGuard="EXISTS(SELECT 1 FROM vault_sessions s JOIN members m ON m.uid=s.uid WHERE s.token=? AND s.uid=? AND s.expires>? AND m.role=? AND m.created_at=?)";
const scSessionArgs=c=>[c.token,c.uid,Date.now(),c.role,c.member.created_at];
const scApproval=(c,event)=>stmt(c.db,'INSERT INTO approval_history VALUES (?,?,?,?)',uuid(),c.uid,event,Date.now());
function scDevice(c){
 const ua=c.req.headers.get('user-agent')||'';
 return /iphone/i.test(ua)?'iPhone':/ipad/i.test(ua)?'iPad':/android/i.test(ua)?'Android':/macintosh/i.test(ua)?'Mac':/windows/i.test(ua)?'Windows':/linux/i.test(ua)?'Linux':'Browser'
}
const scHandle=(c,token)=>sign(c,'session-label:'+token);
async function scSessions(c){
 requireOpen(c);
 return rows(c.db,'SELECT s.*,m.name,l.device,l.started FROM vault_sessions s JOIN members m ON s.uid=m.uid LEFT JOIN session_labels l ON l.session_key=s.token WHERE s.expires>?'+(admin(c)?'':' AND s.uid=?')+' ORDER BY s.expires DESC',Date.now(),...(admin(c)?[]:[c.uid]))
}
async function scReview(c){
 const {db,uid}=c;
 const approvals=await rows(db,'SELECT event,happened FROM approval_history WHERE owner_id=? AND happened>=? ORDER BY happened DESC,rowid DESC LIMIT 100',uid,Date.now()-90*86400000);
 const grant=await requestInfo(c);
 const result={approvals,approvalUntil:grant?.expires||0};
 if(admin(c)){
  result.backups=await rows(db,'SELECT b.id,b.kind,b.stamp,b.items,b.files,t.checked,t.ok FROM backups b LEFT JOIN backup_checks t ON b.id=t.backup_id ORDER BY b.stamp DESC');
  result.events=await rows(db,"SELECT actor,action,area,happened FROM changes WHERE area IN ('vault','documents','members','recovery','security') ORDER BY happened DESC,rowid DESC LIMIT 100");
  result.members=await rows(db,"SELECT name,role,CASE WHEN uid IS NULL THEN 0 ELSE 1 END AS active FROM members WHERE role<>'disabled' ORDER BY created_at")
 }
 if(c.open){
  const sessions=await scSessions(c);
  result.sessions=await Promise.all(sessions.map(async s=>({id:await scHandle(c,s.token),device:s.device||'Browser',name:s.name,current:s.token===c.token,expires:s.expires,started:s.started})));
  if(admin(c)){
   const people=await rows(db,"SELECT * FROM members WHERE uid IS NOT NULL AND role='adult' ORDER BY name");
   result.targets=await Promise.all(people.map(async m=>({id:await boardAccount(c,m),name:m.name,email:m.email})));
   result.shares=await rows(db,"SELECT g.id,g.document_id AS document,g.expires,m.name FROM document_grants g JOIN members m ON g.recipient_id=m.uid JOIN records r ON r.id=g.document_id AND r.updated_at=g.record_version WHERE m.role='adult' AND g.expires>? ORDER BY g.expires",Date.now())
  }
 }
 return json(result)
}
async function scGrant(c,b){
 ensure(admin(c));requireOpen(c);
 const {db}=c;
 ensure(typeof b.document==='string'&&Number.isInteger(b.hours)&&[1,24,168,720].includes(b.hours),'Select a document and duration.',400);
 const doc=await getRecord(db,b.document);
 ensure(doc?.module==='documents'&&doc.updated_at===b.version,'Document changed. Reopen it before granting access.',409);
 const d=await unseal(c,doc);
 ensure(!d.trashed&&d.access==='admin','Choose a document restricted to the administrator.',400);
 const people=await rows(db,"SELECT * FROM members WHERE role='adult' AND uid IS NOT NULL");
 let to;
 for(const m of people)if((await boardAccount(c,m))===b.recipient)to=m;
 ensure(to&&to.uid!==c.uid,'Select an active household adult.',400);
 const id=uuid(),expires=Date.now()+b.hours*3600000;
 const condition=scSessionGuard+" AND EXISTS(SELECT 1 FROM members WHERE uid=? AND email=? AND created_at=? AND role='adult') AND EXISTS(SELECT 1 FROM records WHERE id=? AND updated_at=?) AND NOT EXISTS(SELECT 1 FROM document_grants WHERE document_id=? AND recipient_id=? AND expires>?)";
 await guarded(c,condition,[...scSessionArgs(c),to.uid,to.email,to.created_at,doc.id,doc.updated_at,doc.id,to.uid,Date.now()],[
  stmt(db,'DELETE FROM document_grants WHERE expires<=?',Date.now()),
  stmt(db,'INSERT INTO document_grants(id,document_id,record_version,recipient_id,expires) VALUES(?,?,?,?,?)',id,doc.id,doc.updated_at,to.uid,expires),
  change(c,'granted temporary reading access to '+to.name,'documents',doc.id)
 ]);
 return json({ok:true,expires})
}
async function scEndSession(c,b){
 if(b.others===true){
  const scope=admin(c)?'':' AND uid=?';
  await guarded(c,scSessionGuard,scSessionArgs(c),[
   stmt(c.db,'DELETE FROM vault_sessions WHERE token<>?'+scope,c.token,...(admin(c)?[]:[c.uid])),
   change(c,'locked other sessions','vault')
  ])
 }else{
  let selected;
  for(const s of await scSessions(c))if(await scHandle(c,s.token)===b.id)selected=s;
  ensure(selected&&selected.token!==c.token,'Session unavailable. Refresh and try again.',409);
  await guarded(c,scSessionGuard,scSessionArgs(c),[
   stmt(c.db,'DELETE FROM vault_sessions WHERE token=? AND uid=?',selected.token,selected.uid),
   change(c,'locked a session','vault')
  ])
 }
 return json({ok:true})
}
// Perform a read-only verification of a saved copy. No live records are replaced.
async function scVerify(c,id){
 ensure(admin(c));requireOpen(c);
 const b=await stmt(c.db,'SELECT * FROM backups WHERE id=?',id).first();
 ensure(b,'This backup is unavailable.',404);
 let ok=false;
 try{
  const saved=await readBackup(c,b);
  ensure(Array.isArray(saved.records)&&Array.isArray(saved.files)&&saved.records.length===b.items&&saved.files.length===b.files,'Backup counts do not match.',422);
  for(const t of tables){
   if(saved[t]===undefined)continue; // Older copies predate some modules.
   const list=saved[t],key=fields[t][0];
   ensure(Array.isArray(list)&&list.every(row=>row&&row[key])&&new Set(list.map(row=>row[key])).size===list.length,'Invalid backup rows.',422)
  }
  for(const [t,label] of [['board_items','board'],['money_items','money'],['care_items','care'],['travel_items','journey'],['review_items','review']]){
   for(const x of saved[t]||[]){
    const binding=label+':'+(t==='travel_items'?x.audience+':':'')+x.id+':'+x.revision;
    const bytes=Uint8Array.from(atob(x.body),ch=>ch.charCodeAt(0));
    JSON.parse(dec.decode(await crypt(c,binding,bytes,true)))
   }
  }
  const expected=new Map();
  for(const row of saved.records){
   if(row.module==='documents'){
    const doc=await unseal(c,row);
    if(doc.fileKey)expected.set(row.id,doc.fileKey)
   }else JSON.parse(row.data)
  }
  for(const x of saved.kitchen_items||[])JSON.parse(x.data);
  for(const f of saved.files){
   ensure(expected.has(f.id)&&expected.get(f.id)===f.key&&f.path===b.obj+'/'+f.id,'A file link is missing.',422);
   const copy=await c.env.BUCKET.get(f.path);
   ensure(copy,'File unavailable.',422);
   await crypt(c,'file:'+f.id,await copy.arrayBuffer(),true);
   expected.delete(f.id)
  }
  ok=expected.size===0
 }catch{ok=false}
 const checked=Date.now();
 await guarded(c,scSessionGuard+' AND EXISTS(SELECT 1 FROM backups WHERE id=? AND obj=?)',[...scSessionArgs(c),id,b.obj],[
  stmt(c.db,'INSERT OR REPLACE INTO backup_checks(backup_id,checked,ok) VALUES(?,?,?)',id,checked,Number(ok)),
  change(c,ok?'backup verified':'backup check incomplete','recovery',id)
 ]);
 return json({verified:ok,checked,items:b.items,files:b.files})
}
async function scApi(c,path){
 const {req,db,uid}=c;
 ensure(['admin','adult','member'].includes(c.role),'Unavailable for this role.');
 if(path==='/api/privacy'&&req.method==='GET')return scReview(c);
 if(path==='/api/privacy/status'&&req.method==='GET'){
  ensure(trusted(c));
  return json({expires:c.open||0,hide:!!c.hide,grants:c.open?[...(c.grants?.keys()||[])]:[]})
 }
 ensure(req.method==='POST','Choose an action.',405);
 const b=await req.json();
 ensure(b&&typeof b==='object','Invalid request.',400);
 if(path==='/api/privacy/cancel'){
  const stamp=Date.now();
  await guarded(c,'EXISTS(SELECT 1 FROM assistant_requests WHERE owner_id=? AND expires=? AND expires>? AND role=?)',[uid,b.expires,stamp,c.role],[
   stmt(db,'DELETE FROM assistant_requests WHERE owner_id=? AND expires=?',uid,b.expires),scApproval(c,'Approval cancelled')
  ]);
  return json({ok:true})
 }
 ensure(trusted(c),'Household adults only.');
 if(path==='/api/privacy/preferences'){
  ensure([1,5,10,15].includes(b.minutes)&&typeof b.hide==='boolean','Choose a lock time and tab setting.',400);
  await guarded(c,'EXISTS(SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?)',[uid,c.role,c.member.created_at],[
   stmt(db,'INSERT OR REPLACE INTO security_preferences VALUES(?,?,?)',uid,b.minutes,Number(b.hide)),
   stmt(db,'UPDATE vault_sessions SET expires=min(expires,? + ?) WHERE uid=?',Date.now(),b.minutes*60000,uid),
   change(c,'changed automatic lock settings','vault')
  ]);
  return json({ok:true})
 }
 requireOpen(c);
 if(path==='/api/privacy/grant')return scGrant(c,b);
 if(path==='/api/privacy/revoke'){
  ensure(admin(c));
  const share=await stmt(db,'SELECT g.document_id,m.name FROM document_grants g JOIN members m ON m.uid=g.recipient_id WHERE g.id=?',String(b.id||'')).first();
  ensure(share,'This share has already ended.',409);
  await guarded(c,scSessionGuard,scSessionArgs(c),[stmt(db,'DELETE FROM document_grants WHERE id=?',b.id),change(c,'ended reading access for '+share.name,'documents',share.document_id)]);
  return json({ok:true})
 }
 if(path==='/api/privacy/lock')return scEndSession(c,b);
 if(path==='/api/privacy/check'&&typeof b.id==='string')return scVerify(c,b.id);
 return fail(404,'Action unavailable.')
}
