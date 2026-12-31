// Personal health is never part of the household record set, backup, activity
// feed or assistant. Recipients can read only an explicitly approved snapshot.
const whMemberGate="EXISTS (SELECT 1 FROM members WHERE uid=? AND email=? AND role IN ('admin','adult'))";
const whBlank=()=>({logs:[],meds:[],visits:[],goals:[],checks:[],sheet:null});
async function whSeal(c,label,value){
 const payload=enc.encode(JSON.stringify(value));
 ensure(payload.length<=600000,'Personal storage is full. Remove older entries before adding more.',400);
 return pack64(await crypt(c,'health:'+label,payload))
}
async function whUnseal(c,label,body){
 const bytes=Uint8Array.from(atob(body),x=>x.charCodeAt(0));
 return JSON.parse(dec.decode(await crypt(c,'health:'+label,bytes,true)))
}
async function whSummary(c){
 const row=await stmt(c.db,'SELECT revision,signals FROM health_profiles WHERE owner_id=?',c.uid).first();
 if(!row)return {revision:'new',due:[],busy:[]};
 let data;
 try{data=await whUnseal(c,c.uid+':'+row.revision+':alerts',row.signals)}
 catch{return {revision:row.revision,due:[],busy:[],unavailable:true}}
 const time=new Intl.DateTimeFormat('en-GB',{timeZone:c.zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(new Date());
 const {due,busy}=whNotices(data,day(c),time);
 return {revision:row.revision,due:due.map(k=>k.replace(/-daily$/,'-1').replace(/-visit$/,'-2').replace(/-refill$/,'-3')),busy}
}
const whText=(v,max=120,required=false)=>{
 ensure(v==null||typeof v==='string','Enter plain text.',400);
 const s=(v||'').trim();
 ensure((!required||s)&&s.length<=max,'Check required fields and text length.',400);return s
};
function whDate(v,latest='2099-12-31'){
 ensure(typeof v==='string'&&validDay(v)&&v>='1900-01-01'&&v<=latest,'Check the date. Logs cannot be in the future.',400);
 return v
}
function whTime(v){
 ensure(!v||typeof v==='string'&&planTime(v),'Check the time.',400);return v||''
}
function whInt(v,min,max){
 ensure(['number','string'].includes(typeof v)&&/^\d{1,5}$/.test(String(v))&&+v>=min&&+v<=max,'Check the number entered.',400);return +v
}
function whLog(b,today){
 const x={date:whDate(b.date,today),time:whTime(b.time),note:whText(b.note,600)};
 let found=false;
 for(const key of Object.keys(whMetrics))if(b[key]!=null&&b[key]!==''){
  x[key]=whNumber(key,b[key]);ensure(x[key]!=null,'Check '+whMetrics[key][0].toLowerCase()+' and its units.',400);found=true
 }
 ensure(found||x.note,'Enter a reading or a journal note.',400);
 ensure((x.sys==null)===(x.dia==null),'Enter both blood pressure numbers.',400);
 return x
}
function whMutate(d,b,today){
 const {kind,id}=b;
 const list={log:'logs',med:'meds',visit:'visits',goal:'goals'}[kind];
 if(b.action==='checks'){
  ensure(Array.isArray(b.items)&&b.items.length<=whReadyList.length,'Check the selected items.',400);
  d.checks=[...new Set(b.items.map(n=>whInt(n,0,whReadyList.length-1)))];return
 }
 if(b.action==='sheet'){
  d.sheet=Object.fromEntries(Object.keys(whSheetFields).map(k=>[k,whText(b[k],['details','instructions','medications','allergies'].includes(k)?700:140,['name','contact','phone'].includes(k))]));
  d.sheet.updated=today;return
 }
 if(b.action==='clearSheet'){d.sheet=null;return}
 if(b.action==='import'){
  ensure(b.confirmed===true&&Array.isArray(b.items)&&b.items.length&&b.items.length<=100,'Review up to 100 entries at a time.',400);
  const seen=new Set(d.logs.map(x=>x.date+'|'+x.time));
  const additions=b.items.map(raw=>{
   ensure(raw&&typeof raw==='object','Check import rows.',400);
   const x=whLog(raw,today),k=x.date+'|'+x.time;
   ensure(!seen.has(k),'A reading already exists for that date and time. Review your selection.',409);
   seen.add(k);return {...x,id:uuid()}
  });
  d.logs.push(...additions);return
 }
 ensure(typeof list==='string'&&Array.isArray(d[list]),'Unknown health section.',400);
 const old=id?d[list].find(x=>x.id===id):null;
 ensure(!id||old,'Entry unavailable. Refresh and try again.',409);
 if(b.action==='remove'){
  ensure(old&&b.confirmed===true,'Confirm removal first.',400);
  d[list]=d[list].filter(x=>x.id!==id);return
 }
 if(b.action==='dose'){
  ensure(old&&kind==='med'&&old.start<=today&&!old.paused,'Schedule not active.',400);
  const date=whDate(b.date,today);
  ensure(date>=old.start&&['Taken','Skipped','Clear'].includes(b.status),'Check the log date and status.',400);
  if(b.status==='Clear')delete old.history[date];
  else old.history[date]=b.status;
  return
 }
 if(b.action==='complete'){
  ensure(kind==='visit'&&old&&!old.done&&old.date<=today,'Visit no longer open.',409);
  const next=whNext(old);
  old.done=true;old.completed=today;
  if(next)d.visits.push({...old,id:uuid(),done:false,completed:'',date:whDate(next)});
  return
 }
 ensure(b.action==='save','Unknown action.',400);
 let x;
 if(kind==='log'){
  x=whLog(b,today);
  ensure(!d.logs.some(y=>y.id!==id&&x.date===y.date&&x.time===y.time),'Choose another time or edit the existing reading.',409)
 }else if(kind==='med'){
  const start=whDate(b.start);
  ensure(!old||!Object.keys(old.history).some(t=>t<start),'The start date must include your logged days.',400);
  x={name:whText(b.name,120,true),details:whText(b.details,350),start,time:whTime(b.time),refill:b.refill?whDate(b.refill):'',lead:whInt(b.lead,0,90),paused:b.paused===true,history:old?.history||{}}
 }else if(kind==='visit'){
  ensure(whCareTypes.includes(b.type)&&whRepeats.includes(b.repeat),'Choose the visit type and repeat schedule.',400);
  ensure(!old?.done,'Completed appointments cannot be changed.',409);
  const date=whDate(b.date);
  x={name:whText(b.name,120,true),type:b.type,date,time:whTime(b.time),duration:whInt(b.duration,1,1440),repeat:b.repeat,lead:whInt(b.lead,0,90),details:whText(b.details,350),anchor:old?.date===date?old.anchor:Number(date.slice(-2))}
 }else{
  ensure(whHabits.includes(b.metric)&&whNumber(b.metric,b.target)>0,'Choose a metric and positive target in the stated units.',400);
  x={metric:b.metric,target:+b.target,start:whDate(b.start),span:whInt(b.span,1,90)}
 }
 x.id=old?.id||uuid();
 if(old)d[list][d[list].indexOf(old)]=x;else d[list].push(x)
}
async function whPeople(c){
 const people=await rows(c.db,"SELECT uid,name,email FROM members WHERE role IN ('admin','adult') AND uid IS NOT NULL AND uid<>?",c.uid);
 return Promise.all(people.map(async p=>({...p,key:await sign(c,JSON.stringify(['health-access',c.uid,p.uid,p.email]))})))
}
const whSharedQuery="SELECT h.*,m.name FROM health_shares h JOIN members m ON m.uid=h.owner_id AND m.role IN ('admin','adult') WHERE h.recipient_id=? AND h.expires>?";
async function whApi(c,path){
 ensure(trusted(c),'Personal health is available to approved adults only.');
 const {db,req,uid}=c,method=req.method,stamp=Date.now();
 if(path!=='/api/health'){
  const m=path.match(/^\/api\/health\/sheet\/([a-f0-9-]{36})$/);
  ensure(m&&method==='GET','Sheet unavailable.',404);
  const row=await stmt(db,whSharedQuery+' AND h.id=?',uid,stamp,m[1]).first();
  ensure(row,'This emergency sheet is unavailable or expired.',404);
  return json({sheet:await whUnseal(c,'share:'+row.id+':'+uid+':'+row.expires,row.body),expires:row.expires})
 }
 const row=await stmt(db,'SELECT * FROM health_profiles WHERE owner_id=?',uid).first();
 const revision=row?.revision||'new',data=row?await whUnseal(c,uid+':'+revision,row.body):whBlank();
 if(method==='GET'){
  const people=await whPeople(c),incoming=(await rows(db,whSharedQuery,uid,stamp)).map(({id,name,expires})=>({id,name,expires}));
  const outgoing=(await rows(db,'SELECT id,recipient_id,expires FROM health_shares WHERE owner_id=? AND expires>?',uid,stamp)).map(({id,recipient_id,expires})=>({id,expires,name:people.find(p=>p.uid===recipient_id)?.name||'Household adult'}));
  return json({revision,...data,people:people.map(({key,name,email})=>({key,name,email:admin(c)?email:email[0]+'…@'+email.split('@').pop()})),incoming,outgoing})
 }
 ensure(method==='POST','No such health action.',405);
 ensure(req.headers.get('X-HQ-Version')===revision,'Health data changed on another device. Refresh before editing.',409);
 const b=await req.json();
 ensure(b&&typeof b.action==='string','Invalid action.',400);
 let guard=whMemberGate+" AND coalesce((SELECT revision FROM health_profiles WHERE owner_id=?),'new')=?";
 const args=[uid,c.member.email,uid,revision],ops=[stmt(db,'DELETE FROM health_shares WHERE owner_id=? AND expires<=?',uid,stamp)];
 if(b.action==='share'){
  const person=(await whPeople(c)).find(p=>p.key===b.recipient);
  ensure(person&&person.uid!==uid&&data.sheet&&b.confirmed===true&&[1,7,30].includes(b.days),'Confirm the sheet, a signed-in adult and the duration.',400);
  const expires=stamp+b.days*86400000,id=uuid(),body=await whSeal(c,'share:'+id+':'+person.uid+':'+expires,data.sheet);
  guard+=' AND '+whMemberGate;args.push(person.uid,person.email);
  ops.push(stmt(db,'DELETE FROM health_shares WHERE owner_id=? AND recipient_id=?',uid,person.uid),stmt(db,'INSERT INTO health_shares VALUES (?,?,?,?,?)',id,uid,person.uid,expires,body))
 }else if(b.action==='revoke'){
  const id=whText(b.id,36,true);ops.push(stmt(db,'DELETE FROM health_shares WHERE owner_id=? AND id=?',uid,id))
 }else{
  whMutate(data,b,day(c));
  if(['sheet','clearSheet'].includes(b.action))ops.push(stmt(db,'DELETE FROM health_shares WHERE owner_id=?',uid))
 }
 const next=uuid(),signals={
  meds:data.meds.map(({id,time,history,start,refill,paused,lead})=>({id,time,history,start,refill,paused,lead})),
  visits:data.visits.filter(x=>!x.done).map(({id,time,date,duration,lead})=>({id,time,date,duration,lead}))
 };
 const body=await whSeal(c,uid+':'+next,data),alerts=await whSeal(c,uid+':'+next+':alerts',signals);
 ops.push(stmt(db,'INSERT INTO health_profiles VALUES (?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET revision=excluded.revision,body=excluded.body,signals=excluded.signals',uid,next,body,alerts));
 await guarded(c,guard,args,ops);
 return json({ok:true,revision:next})
}
