async function getRecord(db,id){return db.prepare('SELECT * FROM records WHERE id=?').bind(id).first()}
function safeRecord(input,mod){
  const r={}; for(const k of ['title','description','due','time','assignee','status','repeat','priority','category','amount','unit','location','start','end','vendor','reference','remind','duration','rotation','quantity','odometer','reading','budget','link']){if(input[k]!=null)r[k]=String(input[k]).slice(0,k==='description'?6000:500)}
  r.title=(r.title||'').trim();if(!r.title)throw Error('A title is required.');
  if(r.due && !/^\d{4}-\d{2}-\d{2}$/.test(r.due))throw Error('Invalid due date.');
  if(!['Planned','In progress','Done','Paid','Cancelled',...(mod==='routines'?['Waiting']:[])].includes(r.status))r.status='Planned';
  if(r.repeat==='Weekdays'&&mod==='routines')ensure(validDay(r.due)&&![0,6].includes(new Date(r.due+'T12:00:00Z').getUTCDay()),'Select Monday through Friday for a weekday routine.',400);
  else if(!['None','Daily','Weekly','Monthly','Yearly'].includes(r.repeat))r.repeat='None';
  if(r.amount && (!Number.isFinite(Number(r.amount)) || Number(r.amount)<0))throw Error('Enter a valid non-negative amount.');
  return r;
}
function nextDate(date,repeat,anchor){const d=new Date(date+'T12:00:00Z'); if(isNaN(+d))return '';if(repeat==='Weekdays'){do{d.setUTCDate(d.getUTCDate()+1)}while([0,6].includes(d.getUTCDay()))}if(repeat==='Daily')d.setUTCDate(d.getUTCDate()+1);if(repeat==='Weekly')d.setUTCDate(d.getUTCDate()+7);if(repeat==='Monthly'||repeat==='Yearly'){const day=anchor||d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+(repeat==='Monthly'?1:12));const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,end));}return d.toISOString().slice(0,10)}

const bill=mod=>mod==='expenses'||mod==='utilities', closed=r=>['Done','Paid'].includes(r.status);
const cents=s=>{const n=String(s||'0').trim();ensure(/^\d{1,10}(\.\d{1,2})?$/.test(n),'Use a nonnegative amount with up to two decimal places.',400);return Math.round(Number(n)*100)};
const validDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
function day(c,date=now()){c.formatter ||= new Intl.DateTimeFormat('sv-SE',{timeZone:c.zone,year:'numeric',month:'2-digit',day:'2-digit'});return c.formatter.format(new Date(date))}
const privateFields=['budget','amount','reference','costs','guests','rsvpBy','estimates'];
const accessible=(c,d,id)=>admin(c)||d.access==='adults'||c.grants?.get(id)>Date.now();
async function listRecords(c,trash=false){
 const list=[];
 for(const row of await rows(c.db,'SELECT * FROM records ORDER BY updated_at DESC')){
  if(!canView(c.role,row.module))continue;
  const doc=row.module==='documents';
  if(doc&&!c.open)continue;
  const r=doc?await unseal(c,row):JSON.parse(row.data);
  if(!!r.trashed!==trash||doc&&!accessible(c,r,row.id))continue;
  if(!trusted(c))for(const k of privateFields)delete r[k];
  if(doc&&!admin(c)&&r.access!=='adults'){r.readOnly=true;r.sharedUntil=c.grants.get(row.id)}
  delete r.fileKey;
  list.push({...r,id:row.id,module:row.module,updatedAt:row.updated_at,createdAt:row.created_at})
 }
 return list
}
function event(c,id,mod,action,amount=0,eid=uuid()){return stmt(c.db,'INSERT INTO activity VALUES (?,?,?,?,?,?)',eid,mod,action,now(),id,amount)}
function entry(c,p){return stmt(c.db,'INSERT INTO payments VALUES (?,?,?,?,?,?,?,?,?,?)',p.id,p.record_id,p.module,p.title,p.paid_on,p.cents,p.origin,p.reason,c.member.name,now())}
async function ledger(c){
 if(!trusted(c))return [];
 const out=await rows(c.db,"SELECT p.*,coalesce(pc.category,nullif(trim(json_extract(r.data,'$.category')),''),CASE WHEN p.module='utilities' THEN 'Utilities' ELSE 'Other' END) AS category FROM payments p LEFT JOIN payment_categories pc ON pc.payment_id=p.origin LEFT JOIN records r ON r.id=p.record_id ORDER BY p.created_at DESC");
 const previous=await rows(c.db,"SELECT a.*,json_extract(r.data,'$.title') AS title,coalesce(pc.category,json_extract(r.data,'$.category')) AS category FROM activity a LEFT JOIN payment_categories pc ON pc.payment_id=a.id LEFT JOIN records r ON r.id=a.record_id WHERE a.action='completed' AND a.module IN ('expenses','utilities') AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.id=a.id)");
 for(const p of previous)out.push({id:p.id,origin:p.id,record_id:p.record_id,title:p.title||'Earlier payment',category:p.category||(p.module==='utilities'?'Utilities':'Other'),module:p.module,paid_on:day(c,p.occurred_at),created_at:p.occurred_at,cents:Math.round(Number(p.amount||0)*100),reason:'',actor:'Earlier version'});
 return out
}
async function correct(c,id){
 ensure(trusted(c));const d=await c.req.json(),all=await ledger(c),p=all.find(x=>x.id===id&&x.origin===id);
 ensure(p,'Payment not found.',404);
 const reason=String(d.reason||'').trim().slice(0,240),cur=all.filter(x=>x.origin===id).reduce((a,b)=>a+b.cents,0);
 ensure(reason&&String(d.amount??'').trim(),'Enter an amount and a reason.',400);
 const delta=cents(d.amount)-cur;ensure(delta!==0,'The amount has not changed.',400);
 ensure(cur===d.previous,'This payment changed. Refresh to check it.',409);
 const newId=uuid();
 await guarded(c,'(SELECT coalesce(sum(cents),0) FROM payments WHERE origin=? AND id<>origin)=?',[id,cur-p.cents],[
   entry(c,{...p,id:newId,cents:delta,reason}),event(c,p.record_id,p.module,'corrected',delta/100,newId),change(c,'corrected payment',p.module,id)
 ]);
 return json({ok:true})
}
async function writeRecord(c,id,action){
 const {req,db,env,role}=c,m=req.method,create=!id,raw=(create||m==='PUT'||m==='POST'&&(action==='complete'||action==='family'))?await req.json():{};
 const row=create?null:await getRecord(db,id);
 if(!create)ensure(row,'Item not found.',404);
 const mod=create?raw.module:row.module,doc=mod==='documents',financial=bill(mod);
 ensure(allowed.has(mod)&&canView(role,mod),'You cannot open this section.');
 if(doc)requireOpen(c);
 const old=row?(doc?await unseal(c,row):JSON.parse(row.data)):{};
 if(doc&&row){
  ensure(accessible(c,old,id),'Document not shared.',403);
  if(!admin(c)&&old.access!=='adults')ensure(action==='file'&&m==='GET','This document is read-only.',403)
 }
 if(action==='restore'){ensure(admin(c));ensure(old.trashed,'Already restored.',409)}
 else ensure(!old.trashed,'This item is in the trash.',404);
 if(action==='file'&&m==='GET'){
  ensure(doc&&old.fileKey,'No file attached.',404);
  const obj=await env.BUCKET.get(old.fileKey);ensure(obj,'File unavailable.',404);
  const file=await crypt(c,'file:'+id,await obj.arrayBuffer(),true);
  const limited=!admin(c)&&old.access!=='adults';
  await guarded(c,scSessionGuard+' AND EXISTS(SELECT 1 FROM records WHERE id=? AND updated_at=?)'+(limited?' AND EXISTS(SELECT 1 FROM document_grants WHERE document_id=? AND recipient_id=? AND record_version=? AND expires>?)':''),
   [...scSessionArgs(c),id,row.updated_at,...(limited?[id,c.uid,row.updated_at,Date.now()]:[])],[change(c,'downloaded',mod,id)]);
  return new Response(file,{headers:{'content-type':'application/octet-stream','content-disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(old.fileName||'document'),'cache-control':'no-store','x-content-type-options':'nosniff'}})
 }
 ensure(canWrite(role,mod),'Read-only access.');
 if(row)ensure(req.headers.get('X-HQ-Version')===row.updated_at,'This item has changed. Refresh before editing.',409);
 id=id||uuid();
 const updatedAt=new Date(Math.max(Date.now(),row?Date.parse(row.updated_at)+1:0)).toISOString();
 const ops=[];
 let data={...old},verb='updated',complete=false,check=row?'EXISTS(SELECT 1 FROM records WHERE id=? AND updated_at=?)':'1',args=row?[id,row.updated_at]:[];
 if(action==='file'&&m==='POST'){
  ensure(doc,'Only documents support files.',400);const f=(await req.formData()).get('file');
  ensure(f&&typeof f.name==='string'&&f.size>0&&f.size<=10*1024*1024,'Choose a file up to 10 MB.',400);
  data.fileKey='safe/'+id+'/'+uuid();data.fileName=f.name.slice(0,250);
  await env.BUCKET.put(data.fileKey,await crypt(c,'file:'+id,await f.arrayBuffer()));verb='uploaded'
 }else if(action==='complete'&&m==='POST'){
  ensure(!closed(old)&&old.status!=='Cancelled','This item is closed.',409);complete=true
 }else if(action==='family'&&m==='POST'){
  familyPatch(c,mod,data,raw);verb='updated family plan'
 }else if(action==='restore'&&m==='POST'){delete data.trashed;verb='restored'}
 else if(!action&&m==='DELETE'){data.trashed=updatedAt;verb='moved to trash'}
 else if(!action&&(create||m==='PUT')){
  data={...old,...safeRecord(raw,mod)};
  if(!trusted(c))for(const k of privateFields){if(k in old)data[k]=old[k];else delete data[k]}
  if(create&&raw.family)familyPatch(c,mod,data,raw.family);
  if(doc)data.access=admin(c)?(raw.access==='adults'?'adults':'admin'):'adults';
  for(const k of ['due','start','end'])if(data[k])ensure(validDay(data[k]),'Invalid date.',400);
  if(data.time)ensure(/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time),'Invalid time.',400);
  if(mod==='trips')checkTripDates(data);
  if(data.duration)ensure(/^\d{1,4}$/.test(data.duration)&&Number(data.duration)>0&&Number(data.duration)<=1440,'Use 1 to 1440 minutes.',400);
  if(financial&&row&&old.category!==data.category){
   const prior=String(old.category||'').trim()||(mod==='utilities'?'Utilities':'Other');
   ops.push(stmt(db,"INSERT OR IGNORE INTO payment_categories SELECT id,? FROM activity WHERE action='completed' AND record_id=?",prior,id))
  }
  if(data.due!==old.due||data.repeat!==old.repeat)delete data.anchor;
  if(data.amount)cents(data.amount);if(data.budget)cents(data.budget);
  if(closed(old)&&financial)ensure(closed(data)&&cents(data.amount)===cents(old.amount),'Use payment history to correct a paid amount.',409);
  complete=closed(data)&&!closed(old);
  if(financial&&(!row||!closed(old))){
   check+=" AND NOT EXISTS(SELECT 1 FROM records WHERE id<>? AND module IN ('expenses','utilities') AND json_extract(data,'$.trashed') IS NULL AND lower(trim(json_extract(data,'$.title')))=lower(?) AND coalesce(json_extract(data,'$.due'),'')=? AND lower(coalesce(json_extract(data,'$.vendor'),''))=lower(?) AND round(coalesce(json_extract(data,'$.amount'),0)*100)=? AND json_extract(data,'$.status')<>'Cancelled')";
   args.push(id,data.title,data.due||'',data.vendor||'',cents(data.amount));
   if(complete&&data.repeat!=='None'&&data.due){
    check+=" AND NOT EXISTS(SELECT 1 FROM records WHERE id<>? AND module IN ('expenses','utilities') AND json_extract(data,'$.trashed') IS NULL AND lower(trim(json_extract(data,'$.title')))=lower(?) AND json_extract(data,'$.due')=? AND lower(coalesce(json_extract(data,'$.vendor'),''))=lower(?) AND round(coalesce(json_extract(data,'$.amount'),0)*100)=? AND json_extract(data,'$.status')<>'Cancelled')";
    args.push(id,data.title,nextDate(data.due,data.repeat,data.anchor),data.vendor||'',cents(data.amount))
   }
   if(!(await stmt(db,'SELECT ('+check+') AS ok',...args).first()).ok)ensure(false,'A matching bill already exists. Check the title, date, vendor and amount.',409)
  }
  if(create){verb='created';ops.push(event(c,id,mod,'created'))}
 }else ensure(false,'Invalid operation.',405);
 if(complete){
  const eid=uuid();data.completedAt=data.lastCompleted=updatedAt;
  let amount=0;
  if(financial){
   const paid_on=raw.paidOn||day(c),n=cents(raw.paidAmount??data.amount);
   ensure(n>0&&validDay(paid_on)&&paid_on<=day(c),'Enter a positive payment and a date through today.',400);
   amount=n/100;ops.push(categoryStmt(c,eid,data.category,mod),entry(c,{id:eid,record_id:id,module:mod,title:data.title,paid_on,cents:n,origin:eid,reason:''}));
   if(data.repeat==='None'||!data.due)data.amount=amount.toFixed(2)
  }
  ops.push(event(c,id,mod,'completed',amount,eid));verb=financial?'paid':'completed';
  if(data.repeat!=='None'&&data.due){
   if(['routines','schedule','education','meals','smart','vehicles','home','celebrations'].includes(mod))data.completedDates=[...new Set([...(data.completedDates||[]),data.due])].slice(-90);
   data.anchor=data.anchor||Number(data.due.slice(-2));const previous=data.due;data.due=nextDate(data.due,data.repeat,data.anchor);if(familyModules.includes(mod)){
    if(mod==='celebrations'&&(data.guests?.length||data.rsvpBy))ensure(trusted(c),'An adult must close this recurring celebration and reset its replies.');
    familyRollover(mod,data,previous)
   }
   data.status='Planned';
   if(mod==='routines'&&data.rotation){const names=data.rotation.split(',').map(x=>x.trim()).filter(Boolean);if(names.length)data.assignee=names[(names.indexOf(data.assignee)+1)%names.length]}
  }else data.status=financial?'Paid':'Done'
 }
 if(familyModules.includes(mod)){
  if(!data.trashed)familyDates(mod,data);
  check+=" AND EXISTS(SELECT 1 FROM members WHERE uid=? AND role=?)";args.push(c.uid,c.role)
 }
 if(doc){
  check+=' AND '+scSessionGuard;args.push(...scSessionArgs(c));
  if(row)ops.push(stmt(db,'DELETE FROM document_grants WHERE document_id=?',id))
 }
 const packed=doc?await seal(c,id,data):JSON.stringify(data);
 ops.push(row?stmt(db,'UPDATE records SET data=?,updated_at=? WHERE id=?',packed,updatedAt,id):stmt(db,'INSERT INTO records VALUES (?,?,?,?,?)',id,mod,packed,updatedAt,updatedAt),change(c,verb,mod,id));
 if(verb==='moved to trash'||verb==='restored')ops.push(event(c,id,mod,verb));
 try{await guarded(c,check,args,ops)}catch(e){
  if(doc&&action==='file'&&data.fileKey&&data.fileKey!==old.fileKey&&e.status===409)await env.BUCKET.delete(data.fileKey);
  throw e
 }
 if(action==='file'&&old.fileKey)await env.BUCKET.delete(old.fileKey);
 return json({id,updatedAt})
}
