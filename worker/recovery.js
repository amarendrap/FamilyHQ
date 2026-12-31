const fields={review_items:['id','revision','body'],travel_items:['id','audience','body','revision'],care_items:['id','body','revision'],board_items:['id','revision','body'],kitchen_items:['id','kind','data','revision'],money_items:['id','body','revision'],payment_categories:['payment_id','category'],records:['id','module','data','updated_at','created_at'],settings:['key','value'],activity:['id','module','action','occurred_at','record_id','amount'],payments:['id','record_id','module','title','paid_on','cents','origin','reason','actor','created_at']};
const tables=Object.keys(fields);
async function snapshot(c,kind){
 const date=day(c),id=kind==='daily'?'daily-'+date:uuid(),obj='backups/'+uuid();
 if(kind==='daily'&&await stmt(c.db,'SELECT 1 FROM backups WHERE id=?',id).first())return;
 if(kind==='daily')await c.db.batch([stmt(c.db,'DELETE FROM document_grants WHERE expires<=?',Date.now()),stmt(c.db,'DELETE FROM vault_sessions WHERE expires<=?',Date.now()),stmt(c.db,'DELETE FROM approval_history WHERE happened<?',Date.now()-90*86400000),stmt(c.db,'DELETE FROM health_shares WHERE expires<=?',Date.now()),stmt(c.db,'DELETE FROM assistant_requests WHERE expires<=?',Date.now()),stmt(c.db,'DELETE FROM planner_drafts WHERE expires<=?',Date.now())]);
 const list=await c.db.batch(tables.map(t=>c.db.prepare('SELECT * FROM '+t)));
 const saved=Object.fromEntries(tables.map((t,i)=>[t,list[i].results]));
 saved.files=[];
 for(const r of saved.records.filter(x=>x.module==='documents')){
  const d=await unseal(c,r);
  if(!d.fileKey)continue;
  const source=await c.env.BUCKET.get(d.fileKey);
  ensure(source,'Backup stopped because a document is missing.',409);
  const path=obj+'/'+r.id;
  await c.env.BUCKET.put(path,source.body);
  saved.files.push({id:r.id,key:d.fileKey,path})
 }
 const bytes=await crypt(c,'backup:'+id,enc.encode(JSON.stringify(saved)));
 await c.env.BUCKET.put(obj,bytes);
 const out=await stmt(c.db,'INSERT OR IGNORE INTO backups VALUES (?,?,?,?,?,?,?)',id,kind,date,now(),saved.records.length,saved.files.length,obj).run();
 if(!out.meta.changes){await c.env.BUCKET.delete([obj,...saved.files.map(f=>f.path)]);return}
 await change(c,kind+' backup','recovery',id).run();
 const stale=await rows(c.db,"SELECT * FROM backups WHERE kind='daily' ORDER BY day DESC LIMIT -1 OFFSET 14");
 for(const b of stale){
  const prior=await readBackup(c,b);
  await c.db.batch([stmt(c.db,'DELETE FROM backup_checks WHERE backup_id=?',b.id),stmt(c.db,'DELETE FROM backups WHERE id=?',b.id)]);
  await c.env.BUCKET.delete([b.obj,...prior.files.map(f=>f.path)])
 }
}
async function readBackup(c,b){
 const obj=await c.env.BUCKET.get(b.obj);ensure(obj,'This backup is unavailable.',404);
 return JSON.parse(dec.decode(await crypt(c,'backup:'+b.id,await obj.arrayBuffer(),true)))
}
async function recover(c,id,apply){
 requireOpen(c);
 const b=await stmt(c.db,'SELECT * FROM backups WHERE id=?',id).first();ensure(b,'Backup unavailable.',404);
 const s=await readBackup(c,b),ops=[],summary={},missing=[],restoredDocs=new Set();
 for(const t of tables){
  const keys=fields[t],key=keys[0],existing=new Map((await rows(c.db,'SELECT * FROM '+t)).map(x=>[x[key],x]));
  summary[t]=0;
  for(const row of s[t]||[]){
   const prior=existing.get(row[key]);
   if(prior){
    if(t==='kitchen_items'){
     const item=JSON.parse(prior.data);
     if(item.archived&&!JSON.parse(row.data).archived){
      delete item.archived;
      ops.push(stmt(c.db,'UPDATE kitchen_items SET data=?,revision=revision+1 WHERE id=? AND revision=?',JSON.stringify(item),prior.id,prior.revision));
      summary[t]++
     }
     continue
    }
    if(t!=='records')continue;
    const doc=row.module==='documents',a=doc?await unseal(c,prior):JSON.parse(prior.data),z=doc?await unseal(c,row):JSON.parse(row.data);
    if(doc&&a.fileKey&&a.fileKey===z.fileKey)restoredDocs.add(row.id);
    if(!a.trashed||z.trashed)continue;
    delete a.trashed;
    ops.push(stmt(c.db,'UPDATE records SET data=?,updated_at=? WHERE id=? AND updated_at=?',doc?await seal(c,row.id,a):JSON.stringify(a),now(),row.id,prior.updated_at))
   }else{
    if(t==='records'&&row.module==='documents')restoredDocs.add(row.id);
    ops.push(stmt(c.db,'INSERT OR IGNORE INTO '+t+' ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')',...keys.map(k=>row[k])))
   }
   summary[t]++
  }
 }
 for(const f of s.files){
  if(restoredDocs.has(f.id)&&!(await c.env.BUCKET.head(f.key))){
   const source=await c.env.BUCKET.get(f.path);ensure(source,'A file copy is missing. Restore cancelled.',422);
   await crypt(c,'file:'+f.id,await source.arrayBuffer(),true);
   missing.push(f)
  }
 }
 summary.files=missing.length;
 if(apply){
  const body=await c.req.json();
  ensure(body.confirm===id&&JSON.stringify(body.counts)===JSON.stringify(summary),'Preview the backup again before restoring.',409);
  for(const f of missing){const obj=await c.env.BUCKET.get(f.path);await c.env.BUCKET.put(f.key,obj.body,{onlyIf:{etagDoesNotMatch:'*'}})}
  await c.db.batch([...ops,change(c,'recovered missing data','recovery',id)])
 }
 return json({summary})
}
async function recovery(c,path){
 ensure(admin(c));const method=c.req.method;
 if(path==='/api/recovery'&&method==='GET'){
  const backups=await rows(c.db,'SELECT id,kind,stamp,items,files FROM backups ORDER BY stamp DESC'),changes=await rows(c.db,'SELECT actor,action,area,happened FROM changes ORDER BY happened DESC LIMIT 80');
  return json({backups,changes,trash:await listRecords(c,true)})
 }
 ensure(method==='POST','Invalid operation.',405);
 if(path==='/api/recovery/backup'){await snapshot(c,'manual');return json({ok:true})}
 const match=path.match(/^\/api\/recovery\/([a-z0-9-]+)\/(preview|restore)$/);
 ensure(match,'Unknown backup.',404);return recover(c,match[1],match[2]==='restore')
}
