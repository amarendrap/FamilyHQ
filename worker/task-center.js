// Read only the authenticated user's encrypted personal task fields, never their journal or wellness entries.
async function tcApi(c,u){
 ensure(['admin','adult','member'].includes(c.role),'Personal tasks require planning access.');
 if(c.req.method==='POST')return await tcMove(c);
 ensure(c.req.method==='GET','Invalid method.',405);
 const from=u.searchParams.get('from'),to=u.searchParams.get('to');
 ensure(validDay(from||'')&&validDay(to||'')&&from>='1900-01-01'&&to<='2100-12-31'&&to>=from&&(Date.parse(to)-Date.parse(from))/86400000<=120,'Choose a date range of up to 121 days.',400);
 const list=await rows(c.db,'SELECT * FROM daybook_weeks WHERE owner_id=? AND week>=? AND week<=? ORDER BY week',c.uid,pdMonday(from),pdMonday(to));
 const tasks=[];
 for(const row of list){
  const bytes=Uint8Array.from(atob(row.body),s=>s.charCodeAt(0));
  const data=JSON.parse(dec.decode(await crypt(c,pdKey(c,row.week,row.revision),bytes,true)));
  for(const [date,d] of Object.entries(data.days||{})){
   if(date<from||date>to)continue;
   for(const t of d.tasks||[])tasks.push({id:t.id,title:t.title,time:t.time,minutes:t.minutes,done:!!t.done,category:t.category||'',priority:t.priority||'Normal',phase:t.phase||'Planned',date,revision:row.revision});
  }
 }
 return json({from,to,tasks})
}
async function tcMove(c){
 const b=await c.req.json(),{from,to,id}=b;
 const valid=d=>typeof d==='string'&&validDay(d)&&d>='1900-01-01'&&d<='2100-12-31';
 ensure(valid(from)&&valid(to)&&from!==to&&typeof id==='string','Choose a valid new date.',400);
 const sw=pdMonday(from),tw=pdMonday(to),source=await pdRead(c,sw),target=sw===tw?source:await pdRead(c,tw);
 ensure(c.req.headers.get('X-HQ-Version')===String(source.revision)&&b.targetRevision===target.revision,'Your tasks changed. Refresh and try again.',409);
 const original=source.days[from]?.tasks?.find(t=>t.id===id);
 ensure(original,'Task not found.',409);
 const destination=target.days[to]||{};
 ensure((destination.tasks||[]).length<36&&!(destination.tasks||[]).some(t=>t.id===id),'The selected day is full or already has this task.',400);
 pdChange(source,{action:'remove',date:from,id},day(c));
 destination.tasks=[...(destination.tasks||[]),{...original}];target.days[to]=destination;
 pdChange(target,{action:'task',date:to,id,title:b.title,time:b.time,minutes:b.minutes,category:b.category,priority:b.priority,status:b.status},day(c));
 const sets=source===target?[source]:[source,target],ops=[],args=[c.uid,c.role,c.member.created_at];let guard='EXISTS(SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?)';
 for(const s of sets){
  const revision=s.revision+1;
  const body=pack64(await crypt(c,pdKey(c,s.week,revision),enc.encode(JSON.stringify({config:s.config,days:s.days}))));
  ops.push(stmt(c.db,'INSERT INTO daybook_weeks(owner_id,week,revision,body) VALUES(?,?,?,?) ON CONFLICT(owner_id,week) DO UPDATE SET revision=excluded.revision,body=excluded.body',c.uid,s.week,revision,body));
  guard+=' AND coalesce((SELECT revision FROM daybook_weeks WHERE owner_id=? AND week=?),0)=?';args.push(c.uid,s.week,s.revision)
 }
 await guarded(c,guard,args,ops);return json({ok:true})
}
