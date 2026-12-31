async function hgRead(c){
 ensure(trusted(c),'Household adults only.');
 const stored=await rows(c.db,'SELECT * FROM care_items ORDER BY rowid DESC');
 const items=await Promise.all(stored.map(async r=>{
  const bytes=Uint8Array.from(atob(r.body),ch=>ch.charCodeAt(0));
  const payload=await crypt(c,'care:'+r.id+':'+r.revision,bytes,true);
  return {...JSON.parse(dec.decode(payload)),id:r.id,revision:r.revision}
 }));
 return {items,version:String(hgSum(stored,'revision'))}
}
async function hgStmt(c,item){
 const {id,revision=0,...data}=item,next=revision+1,b=enc.encode(JSON.stringify(data));
 ensure(b.length<=30000,'Please shorten this entry.',400);
 const body=pack64(await crypt(c,'care:'+id+':'+next,b));
 return stmt(c.db,'INSERT INTO care_items(id,body,revision) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,revision=excluded.revision',id,body,next)
}
function hgParse(kind,b,at,items){
 ensure(typeof kind==='string'&&Object.hasOwn(hgSchema,kind),'Choose a valid section.',400);
 const data={kind};
 for(const [key,label,type='text',required,max,min=0] of hgSchema[kind]){
  const raw=b[key];
  ensure(raw==null||['number','string'].includes(typeof raw),'Invalid '+label+'.',400);
  const s=String(raw??'').trim();
  if(!s){ensure(!required,'Enter '+label.toLowerCase()+'.',400);data[key]=null;continue}
  if(Array.isArray(type)){ensure(type.includes(s),'Choose a valid '+label.toLowerCase()+'.',400);data[key]=s}
  else if(type==='past'||type==='date')data[key]=financeDate(s,type==='past'?at:'2099-12-31');
  else if(type==='month'){
   financeDate(s+'-01',kind==='utility'?at:'2099-12-31');data[key]=s
  }else if(['decimal','int','money'].includes(type)){
   ensure(/^\d{1,11}(\.\d{1,5})?$/.test(s),'Enter a nonnegative number for '+label+'.',400);
   const n=type==='money'?cents(s):Number(s);
   ensure(n>=min&&n<=(max??1000000000)&&(type!=='int'||Number.isInteger(n)),'Check the range for '+label+'.',400);
   data[key]=n
  }else if(['target','car','provider'].includes(type)){
   const ref=items.find(x=>x.id===s&&!x.archived);
   ensure(ref&&(type==='target'?['asset','vehicle'].includes(ref.kind):ref.kind===(type==='car'?'vehicle':'provider')),'Choose an active '+label.toLowerCase()+'.',400);data[key]=s
  }else{
   ensure(s.length<=(max??160),'Shorten '+label.toLowerCase()+'.',400);
   if(type==='email')ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),'Check the email address.',400);
   data[key]=s
  }
 }
 return data
}
function hgValidate(x,items){
 const others=items.filter(t=>t.id!==x.id&&!t.archived&&t.kind===x.kind);
 const target=items.find(t=>t.id===x.target&&!t.archived);
 const car=target?.kind==='vehicle';
 if(x.target)ensure(target,'Restore the related item first.',409);
 if(x.provider)ensure(items.some(t=>t.id===x.provider&&!t.archived),'Restore the contractor first.',409);
 if(x.kind==='asset'){
  ensure(!x.warranty||!x.date||x.warranty>=x.date,'Warranty end must follow the purchase date.',400)
 }
 if(x.kind==='plan'){
  ensure(x.due||x.atKm,'Enter a due date or odometer threshold.',400);
  ensure(!x.months||x.due,'Add a date for monthly repeats.',400);
  ensure((!x.atKm&&!x.interval)||(car&&x.atKm),'Select a vehicle and a kilometre threshold.',400);
  ensure(!others.some(t=>t.title.toLowerCase()===x.title.toLowerCase()&&t.target===x.target),'This maintenance task is already active.',409);
 }
 if(x.kind==='utility'){
  ensure(!others.some(t=>t.month===x.month&&t.tool===x.tool),'This month is already recorded. Edit its reading instead.',409)
 }
 if(x.kind==='charge'){
  ensure(car&&['EV','Plug-in hybrid'].includes(target.mode),'Select a plug-in vehicle.',400);
  ensure(x.rate!=null||x.cost!=null,'Enter a session cost or price per kWh.',400);
  x.calculated=x.cost==null||x.calculated===true;
  if(x.calculated)x.cost=Number((BigInt(Math.round(x.energy*1e5))*BigInt(Math.round(x.rate*1e5))+50000000n)/100000000n);
  x.title=x.place+' charging'
 }
 if(x.kind==='vehicle'){
  const lease=[x.start,x.initial,x.end,x.limit];
  if(lease.some(t=>t!=null)||x.rate!=null)ensure(lease.every(t=>t!=null)&&x.start<x.end,'Complete the lease dates, starting odometer and total km allowance, or leave all lease fields blank.',400);
  if(!['EV','Plug-in hybrid'].includes(x.mode))ensure(!items.some(t=>!t.archived&&t.target===x.id&&t.kind==='charge'),'This vehicle has charging sessions.',409)
 }
 if(x.kind==='meter'){
  ensure(car,'Choose a vehicle.',400);x.title='Odometer reading';
  ensure(!others.some(t=>t.target===x.target&&t.date===x.date),'Edit the existing reading for this date.',409)
 }
 if(x.kind==='service'&&x.km!=null)ensure(car,'Odometers require a vehicle.',400);
 if(['meter','vehicle','service'].includes(x.kind)&&(car||x.kind==='vehicle')){
  const v=car?target:x;
  const logs=hgOdos(v,[...items.filter(t=>t.id!==x.id),x]);
  for(let i=0;i<logs.length;i++){
   const r=logs[i],p=logs[i-1];
   ensure(!v.start||r.date>=v.start&&r.date<=v.end&&r.km>=v.initial,'Check odometer against the lease dates and starting reading.',400);
   ensure(!p||r.km>=p.km,'Odometer readings must not decrease over time.',400);
   if(r.kind==='meter')ensure(!logs.some(t=>t.kind==='service'&&t.date===r.date&&t.km>r.km),'The end-of-day reading is below the service mileage.',400)
  }
 }
 if(x.kind==='scenario'){
  const plug=x.mode==='Plug-in hybrid',electric=plug||x.mode==='EV',fuel=x.mode!=='EV';
  if(!plug)x.share=null;
  if(!electric)x.kwh=x.power=null;
  if(!fuel)x.litres=x.gas=null;
  ensure((!plug||x.share!=null)&&(!electric||x.kwh!=null&&x.power!=null)&&(!fuel||x.litres!=null&&x.gas!=null),'Complete the energy inputs for this powertrain.',400);
  ensure(x.resale<=x.price,'Check resale value against purchase price.',400)
 }
}
async function hgWrite(c){
 ensure(trusted(c),'Household adults only.');
 const {items,version}=await hgRead(c);
 ensure(c.req.headers.get('X-HQ-Version')===version,'Home & garage changed. Refresh before saving.',409);
 const upload=(c.req.headers.get('Content-Type')||'').startsWith('multipart/form-data');
 if(upload)requireOpen(c);
 const b=upload?Object.fromEntries(await c.req.formData()):await c.req.json();
 ensure(b&&typeof b==='object','Choose an action.',400);
 const a=b.action,at=day(c),stamp=now(),old=items.find(t=>t.id===b.id);
 const writes=[],ops=[];
 let fileKey='',sealedFile;
 if(b.id)ensure(old,'Record not found.',404);
 const edited=(prior,data)=>({...prior,...data,changed:stamp,by:c.member.name});
 const fresh=data=>edited({id:uuid(),created:stamp},data);
 const put=x=>{hgValidate(x,[...items,...writes]);writes.push(x)};
 if(upload){
  ensure(a==='attach'&&old&&!old.archived&&['asset','service','vehicle'].includes(old.kind),'Choose an active item.',400);
  const file=b.file;
  ensure(file&&typeof file.name==='string'&&file.size>0&&file.size<=10485760,'Choose a file up to 10 MB.',400);
  ensure(['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif'].includes(file.type),'Choose a photo or PDF.',400);
  const id=uuid();fileKey='safe/'+id+'/'+uuid();
  const data={title:financeTitle(b.title),category:'Home & garage',careRef:old.id,status:'Planned',repeat:'None',fileKey,fileName:file.name.slice(0,200),access:admin(c)&&b.access!=='adults'?'admin':'adults'};
  sealedFile=await crypt(c,'file:'+id,await file.arrayBuffer());
  ops.push(stmt(c.db,'INSERT INTO records VALUES (?,?,?,?,?)',id,'documents',await seal(c,id,data),stamp,stamp),event(c,id,'documents','created'),change(c,'uploaded','documents',id));
  writes.push({...old})
 }else if(a==='save'){
  const data=hgParse(b.kind,b,at,items);
  if(old&&b.kind==='charge')data.calculated=data.cost==null;
  if(old)ensure(!old.archived&&old.kind===data.kind&&!old.finishedPlan,'This record cannot be edited.',409);
  if(b.kind==='horizon')ensure(!items.some(t=>t.kind==='horizon'&&t.id!==b.id),'Edit the existing settings.',409);
  const x=old?edited(old,data):fresh(data);
  if(x.kind==='plan'&&(!old||x.due!==old.due))x.anchor=x.due?+x.due.slice(8):null;
  put(x)
 }else if(a==='bundle'){
  ensure(Array.isArray(b.rows)&&b.rows.length>=1&&b.rows.length<=hgTemplates.length,'Select at least one suggestion.',400);
  for(const r of b.rows){
   ensure(Number.isInteger(r?.index)&&r.index>=0&&r.index<hgTemplates.length,'Invalid suggestion.',400);
   const [title,category,,,note]=hgTemplates[r.index];
   const d=hgParse('plan',{title,category,note,months:r.months,due:r.due,lead:7,target:['Winter tires','Lease return'].includes(category)?b.car:null},at,items);
   if(['Winter tires','Lease return'].includes(category))ensure(items.some(t=>t.id===d.target&&t.kind==='vehicle'),'Choose a vehicle for tire reminders.',400);
   put(fresh({...d,anchor:d.due?+d.due.slice(8):null}))
  }
 }else if(a==='finish'){
  ensure(old?.kind==='plan'&&!old.archived,'Choose an active plan.',409);
  const data=hgParse('service',{...b,title:old.title,target:old.target},at,items);
  if(old.interval)ensure(data.km!=null,'Enter the odometer to schedule the next service.',400);
  put(fresh({...data,finishedPlan:old.id}));
  const due=old.months?hgLater(data.date,old.months,+data.date.slice(8)):null;
  const atKm=old.interval?data.km+old.interval:null;
  ensure((!due||validDay(due)&&due<='2099-12-31')&&(!atKm||atKm<=9999999),'Next service is outside the supported range.',400);
  writes.push(edited(old,{due,atKm,anchor:due?+due.slice(8):null,archived:!due&&!atKm,finished:!due&&!atKm?data.date:null}))
 }else if(a==='archive'||a==='restore'){
  ensure(old&&old.kind!=='horizon'&&!old.finished&&!old.finishedPlan&&!!old.archived===(a==='restore'),'Record unavailable.',409);
  if(a==='archive'){
   if(['vehicle','asset','provider'].includes(old.kind))ensure(!items.some(t=>t.kind==='plan'&&!t.archived&&(t.target===old.id||t.provider===old.id)),'Reassign or archive open maintenance first.',409);
   writes.push(edited(old,{archived:true}))
  }else put(edited(old,{archived:false}))
 }else ensure(false,'Unknown action.',400);
 for(const x of writes)ops.push(await hgStmt(c,x));
 ops.push(change(c,a,'home and garage',writes[0].id));
 let check='(SELECT coalesce(sum(revision),0) FROM care_items)=? AND EXISTS (SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?)';
 const args=[Number(version),c.uid,c.role,c.member.created_at];
 if(upload){
  check+=' AND EXISTS (SELECT 1 FROM vault_sessions WHERE uid=? AND token=? AND expires>?)';
  await c.env.BUCKET.put(fileKey,sealedFile);args.push(c.uid,c.token,Date.now())
 }
 try{await guarded(c,check,args,ops)}catch(e){if(fileKey&&e.status===409)await c.env.BUCKET.delete(fileKey);throw e}
 return json({ok:true,id:writes[0].id})
}
