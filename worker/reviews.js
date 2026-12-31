// One encrypted family recap per household week. Only explicitly confirmed
// follow-ups become ordinary household tasks, in the same transaction.
async function rvRead(c,week){
 const row=await stmt(c.db,'SELECT * FROM review_items WHERE id=?',week).first();
 if(!row)return {revision:0,week,links:[],win:'',decision:'',focus:''};
 const bytes=Uint8Array.from(atob(row.body),v=>v.charCodeAt(0));
 const opened=await crypt(c,'review:'+week+':'+row.revision,bytes,true);
 return {...JSON.parse(dec.decode(opened)),revision:row.revision,week}
}
async function rvApi(c,week){
 ensure(canView(c.role,'routines'),'Review unavailable.');
 ensure(validDay(week)&&week>='1900-01-01'&&week<=day(c)&&new Date(week+'T12:00Z').getUTCDay()===1,'Choose the Monday of this or an earlier week.',400);
 if(c.req.method==='GET'){
  const current=await rvRead(c,week);
  const weeks=(await rows(c.db,'SELECT id FROM review_items ORDER BY id DESC')).map(r=>r.id);
  return json({current,weeks})
 }
 ensure(c.req.method==='POST','Invalid method.',405);
 ensure(canWrite(c.role,'routines'),'Only household editors can save a review.');
 const b=await c.req.json();
 ensure(b?.confirmed===true&&Array.isArray(b.tasks)&&b.tasks.length<=5,'Review your changes and choose up to five new tasks.',400);
 const old=await rvRead(c,week);
 ensure(c.req.headers.get('X-HQ-Version')===String(old.revision),'This week changed. Refresh and review the latest version.',409);
 const clean=(s,max)=>{
  ensure(typeof s==='string'&&s.trim().length<=max,'Shorten the review or task details.',400);
  return s.trim()
 };
 const notes={win:clean(b.win,800),decision:clean(b.decision,800),focus:clean(b.focus,400)};
 const stamp=now(),revision=old.revision+1,links=old.links.slice(),ops=[];
 ensure(links.length+b.tasks.length<=30,'This review already has too many actions. Add extra tasks directly in Daily routines.',400);
 ensure(notes.win||notes.decision||notes.focus||links.length||b.tasks.length,'Write one note or add a task before saving.',400);
 const seen=new Set();
 let check='EXISTS(SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?) AND coalesce((SELECT revision FROM review_items WHERE id=?),0)=?';
 const args=[c.uid,c.role,c.member.created_at,week,old.revision];
 if(b.tasks.length){
  const existing=await rows(c.db,"SELECT data,updated_at FROM records WHERE module='routines' ORDER BY updated_at DESC");
  for(const row of existing){
   const d=JSON.parse(row.data);
   if(!d.trashed&&!closed(d)&&d.status!=='Cancelled')seen.add(sameSlot('routines',d))
  }
  check+=" AND (SELECT count(*) FROM records WHERE module='routines')=? AND (SELECT coalesce(max(updated_at),'') FROM records WHERE module='routines')=?";
  args.push(existing.length,existing[0]?.updated_at||'')
 }
 for(const item of b.tasks){
  const title=clean(item?.title,150),assignee=clean(item?.assignee,80),due=item?.due;
  ensure(title&&assignee&&typeof due==='string'&&validDay(due)&&due>=day(c)&&due<='2199-12-31','Each task needs a title, an owner and a date from today onward.',400);
  const data={title,assignee,due,category:'Family review',repeat:'None',remind:'0',status:'Planned',reviewWeek:week};
  const key=sameSlot('routines',data);
  ensure(!seen.has(key),'A matching task is already open. Remove the duplicate before saving.',409);
  seen.add(key);
  const id=uuid();links.push(id);
  ops.push(stmt(c.db,'INSERT INTO records VALUES (?,?,?,?,?)',id,'routines',JSON.stringify(data),stamp,stamp),event(c,id,'routines','created'))
 }
 const content=enc.encode(JSON.stringify({...notes,links,updated:stamp,author:c.member.name}));
 const body=pack64(await crypt(c,'review:'+week+':'+revision,content));
 ops.push(stmt(c.db,'INSERT INTO review_items VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,body=excluded.body',week,revision,body),change(c,'saved weekly review','reviews',week));
 await guarded(c,check,args,ops);
 return json({ok:true,revision,added:b.tasks.length})
}
