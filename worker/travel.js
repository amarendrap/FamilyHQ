// Shared wishes and protected adult trip details have separate read scopes.
// Bind the audience, id and revision to the encrypted payload.
const jtScope=c=>trusted(c)?'':" WHERE audience='family'";
// The owner's ChatGPT watch writes only to their encrypted, expiring inbox.
// Keep its itinerary out of the public shell, shared trips and household reports.
function jtOwnerAlert(){
 // The private draft subject also scopes results to this version of the fare rule.
 const exclusiveLimit=1200,currency='CAD',month='March 2027';
 const subject='India fare deal · '+month+' · Under '+currency+' '+exclusiveLimit.toLocaleString('en-CA');
 return {title:'India',month,first:'2027-03-01',last:'2027-03-31',
  origin:'YYZ',originName:'Toronto Pearson',routes:{DEL:'Delhi',BOM:'Mumbai',BLR:'Bengaluru'},
  nights:28,exclusiveLimit,currency,subject}
}
async function jtRead(c,records){
 const stored=await rows(c.db,'SELECT * FROM travel_items'+jtScope(c)+' ORDER BY rowid DESC');
 const trips=records&&new Set(records.filter(r=>r.module==='trips').map(r=>r.id));
 const decoded=await Promise.all(stored.map(async({body,id,revision,audience})=>{
  const bytes=Uint8Array.from(atob(body),ch=>ch.charCodeAt(0));
  const data=await crypt(c,'journey:'+audience+':'+id+':'+revision,bytes,true);
  return {...JSON.parse(dec.decode(data)),id,revision}
 }));
 return {version:String(stored.reduce((n,x)=>n+x.revision,0)),items:decoded.filter(x=>!x.removed&&(!trips||!x.trip||trips.has(x.trip)))}
}
function jtParse(b,old,base,at,items,record){
 const bad=(ok,m)=>ensure(ok,m,400);
 const str=(v,max=70,required=true)=>{
  bad(typeof v==='string'&&v.length<=max&&(!required||v.trim())&&!/[\u0000-\u001f]/.test(v),'Check the name or description.');
  return v.trim().replace(/\s+/g,' ')
 };
 const person=v=>{const name=str(v,60);bad(!name.includes(','),'Use one name per person.');return name};
 const date=s=>{bad(typeof s==='string'&&validDay(s)&&s>='1900-01-01'&&s<='2199-12-31','Enter a valid date.');return s};
 const cost=s=>{const n=cents(s);bad(n>0,'Enter a positive amount.');return n};
 const integer=(v,max)=>{const n=Number(v);bad(Number.isInteger(n)&&n>=1&&n<=max,'Check the number.');return n};
 const {kind,trip}=b;
 if(kind==='wish'){
  const title=str(b.title,100),season=str(b.season||'',60,false);
  bad(!items.some(x=>x.kind===kind&&x.id!==old?.id&&jtNorm(x.title)===jtNorm(title)),'That destination is already on your list.');
  return {kind,title,season,visited:b.visited===true}
 }
 if(kind==='check'){
  bad(jtDocs.includes(b.type),'Select the document type.');
  const extraDays=b.extraDays??0;
  bad(/^\d{1,3}$/.test(String(extraDays))&&['number','string'].includes(typeof extraDays)&&Number(extraDays)<=365,'Use a validity buffer of 0 to 365 days.');
  return {kind,trip,type:b.type,extraDays:+extraDays,person:person(b.person),due:date(b.due),expiry:b.expiry?date(b.expiry):'',ready:b.ready===true}
 }
 bad(b.base===base,'Household currency changed. Refresh and try again.');
 if(kind==='flight'){
  if(b.action==='quote'){
   bad(old&&old.quotes.length<150,'Start another watch after 150 prices.');
   return {...old,quotes:[...old.quotes,{date:at,amount:cost(b.amount)}],seen:false,paused:false}
  }
  if(b.action==='seen'){bad(old,'Select a watch.');return {...old,seen:true}}
  const title=str(b.title,100),target=cost(b.target),percent=integer(b.percent,99),interval=integer(b.interval,60);
  const quotes=old?old.quotes:[{date:at,amount:cost(b.amount)}];
  return {kind,trip,base,title,target,percent,interval,quotes,...(b.threeMonths===true?{threeMonths:true}:{}),paused:b.paused===true,seen:false}
 }
 const when=date(b.date);
 bad(when<=at,'Use a date through today.');
 if(kind==='expense'){
  bad(jtCurrencies.includes(b.currency),'Select a supported currency.');
  const rate=b.currency===base?'1':str(b.rate,15),amount=cost(b.amount),total=jtConvert(amount,rate);
  bad(total,'Check the rate and amount. The converted total must be at least one cent.');
  bad(Array.isArray(b.split)&&b.split.length>=1&&b.split.length<=30,'Enter 1 to 30 names to split this cost.');
  const split=b.split.map(person);
  bad(new Set(split.map(jtNorm)).size===split.length,'Use each name only once in the split.');
  const against=b.against??'';
  bad(typeof against==='string'&&(!against||tbLines(record).some(l=>l.id===against)),'Choose an estimate on this trip.');
  return {kind,trip,base,against,finalBill:!!against&&b.finalBill===true,date:when,title:str(b.title,100),paidBy:person(b.paidBy),split,currency:b.currency,amount,rate,total}
 }
 const from=person(b.from),to=person(b.to),total=cost(b.amount);
 const {balances}=jtBalances(items.filter(x=>x.trip===trip));
 const net=s=>balances.find(x=>jtNorm(x.name)===jtNorm(s))?.net||0;
 bad(total<=-net(from)&&total<=net(to),'This repayment exceeds the outstanding balance. Check the names and amount.');
 return {kind,trip,base,date:when,from,to,total}
}
async function jtWrite(c,base){
 ensure(canWrite(c.role,'trips'),'Read-only access.');
 const b=await c.req.json();
 ensure(b&&['wish','check','flight','expense','settlement'].includes(b.kind),'Select a travel entry.',400);
 const shared=b.kind==='wish',audience=shared?'family':'adults';
 ensure(shared||trusted(c),'Household adults only.');
 const {items,version}=await jtRead(c);
 ensure(c.req.headers.get('X-HQ-Version')===version,'Travel plans changed. Refresh before saving.',409);
 const old=items.find(x=>x.id===b.id);
 if(b.id)ensure(old&&old.kind===b.kind&&(shared||old.trip===b.trip),'Entry unavailable.',404);
 const bundle=b.action==='bundle'&&b.kind==='check'&&!b.id;
 ensure(bundle||b.action==='save'||old&&(b.action==='remove'||b.kind==='flight'&&['quote','seen'].includes(b.action)),'Choose a valid action.',400);
 const remove=b.action==='remove';
 ensure(!old||b.kind!=='settlement'||remove,'Remove a repayment to correct it.',400);
 ensure(old||items.length<1500,'Remove old travel entries first.',409);
 let check='(SELECT coalesce(sum(revision),0) FROM travel_items'+jtScope(c)+')=? AND EXISTS(SELECT 1 FROM members WHERE uid=? AND role=? AND created_at=?)';
 const args=[+version,c.uid,c.role,c.member.created_at];
 let record;
 if(!shared){
  ensure(typeof b.trip==='string','Choose a trip.',400);
  const r=await getRecord(c.db,b.trip);
  ensure(r&&r.module==='trips'&&!JSON.parse(r.data).trashed,'Trip unavailable.',404);
  record=JSON.parse(r.data);
  if(b.stamp!==undefined)ensure(b.stamp===r.updated_at,'Trip changed. Reopen it before saving.',409);
  check+=' AND EXISTS(SELECT 1 FROM records WHERE id=? AND updated_at=?)';
  args.push(r.id,r.updated_at);
  if(b.kind!=='check'){
   check+=" AND coalesce((SELECT value FROM settings WHERE key='currency'),?)=?";
   args.push(JSON.stringify('CAD'),JSON.stringify(base))
  }
 }
 let inputs=[b];
 if(bundle){
  let list;
  try{list=tbCheckList(b.people,b.types,items.filter(x=>x.kind==='check'&&x.trip===b.trip))}catch(e){ensure(false,e.message,400)}
  ensure(items.length+list.length<=1500,'Remove old travel entries first.',409);
  inputs=list.map(x=>({...x,kind:'check',trip:b.trip,due:b.due,extraDays:x.type==='Passport'?b.extraDays:0}))
 }
 const values=inputs.map(raw=>remove?{removed:true}:jtParse(raw,old,base,day(c),items,record));
 const ids=values.map(()=>old?.id||uuid()),revision=(old?.revision||0)+1;
 const ops=await Promise.all(values.map(async(item,i)=>{
  const id=ids[i];
  const body=pack64(await crypt(c,'journey:'+audience+':'+id+':'+revision,enc.encode(JSON.stringify(item))));
  return stmt(c.db,'INSERT INTO travel_items(id,audience,body,revision) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,revision=excluded.revision',id,audience,body,revision)
 }));
 await guarded(c,check,args,[...ops,change(c,remove?'removed':old?'updated':'added','travel planner',ids[0])]);
 return json({id:ids[0],ok:true,count:ids.length})
}
// Only a fixed public rates endpoint is contacted, on request. No trip data is sent.
async function jtRates(c){
 ensure(trusted(c),'Household adults only.');
 try{
  const response=await fetch('https://www.bankofcanada.ca/valet/observations/group/FX_RATES_DAILY/json?recent=5',{redirect:'error',signal:AbortSignal.timeout(6500)});
  if(response.ok){
   for(const row of (await response.json()).observations.sort((a,b)=>String(b.d).localeCompare(String(a.d)))){
    if(!validDay(row.d)||row.d>day(c)||jtDays(row.d,day(c))>10)continue;
    const rates={CAD:1};
    for(const key of jtCurrencies){
     const value=Number(row['FX'+key+'CAD']?.v);
     if(key!=='CAD'&&value>0&&Number.isFinite(value))rates[key]=value
    }
    if(jtCurrencies.every(key=>rates[key]))return json({date:row.d,rates})
   }
  }
 }catch{}
 return fail(503,'Reference rates are unavailable. Enter your rate manually.')
}
