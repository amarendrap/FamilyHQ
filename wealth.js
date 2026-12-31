// This allowlist runs in the preview and again on the server.
// Only input assumptions are saved. Calculated totals are never authoritative.
function wlValidate(raw,items,todayISO){
 const requireValue=(ok,message)=>{if(!ok)throw Error(message)};
 const text=(s)=>typeof s==='string'?s.trim().replace(/\s+/g,' '):'';
 const cents=v=>{
  requireValue(['string','number'].includes(typeof v)&&/^\d{1,10}(?:\.\d{1,2})?$/.test(String(v)),'Use a nonnegative amount with up to two decimal places.');
  return Math.round(Number(v)*100)
 };
 const rate=(v,min,max)=>{
  requireValue(['string','number'].includes(typeof v)&&/^-?\d{1,2}(?:\.\d{1,4})?$/.test(String(v))&&+v>=min&&+v<=max,'Choose a percentage between '+min+' and '+max+'.');
  return +v
 };
 const {area,id,source}=raw;
 const current=items.find(i=>i.id===id&&i.kind==='study');
 const find=(kind,key)=>items.find(x=>x.kind===kind&&x.id===key&&!x.archived);
 if(area==='study'||area==='restore'||area==='archive'){
  requireValue(!id||current,'Education plan not found.');
  if(area==='archive'||area==='restore'){
   requireValue(current&&!!current.archived===(area==='restore'),'The plan status changed.');
   if(area==='archive')return {prev:current,kind:'study',values:{archived:true}}
  }else requireValue(!current?.archived,'Restore the plan first.');
  const restoring=area==='restore'&&raw.title===undefined,x=restoring?current:raw;
  const active=items.filter(i=>i.kind==='study'&&!i.archived&&i!==current);
  const title=text(x.title);
  requireValue(title&&title.length<=80,'Use a plan nickname up to 80 characters.');
  requireValue(!active.some(i=>text(i.title).toLowerCase()===title.toLowerCase()),'Use a different plan nickname.');
  const linked=x.linked;
  requireValue(linked===''||find('account',linked)?.type==='RESP','Choose an active RESP or enter a separate balance.');
  requireValue(!linked||!active.some(i=>i.linked===linked),'This RESP is already counted in another plan.');
  if(restoring)return {prev:current,kind:'study',values:{archived:false}};
  const start=x.start;
  requireValue(typeof start==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(start)&&start>=todayISO.slice(0,7),'Choose this month or a later start month.');
  const cost=cents(x.cost);
  requireValue(cost>0,'Enter the total education cost in today’s dollars.');
  return {kind:'study',prev:current,values:{title,start,linked,cost,archived:false,cash:linked?0:cents(x.cash),monthly:cents(x.monthly),growth:rate(x.growth,-10,20),inflation:rate(x.inflation,0,15)}}
 }
 requireValue(['pool','goal','reserve','retire','mortgage'].includes(area),'Unknown planning group.');
 const item=area==='pool'?null:find(area,source);
 requireValue(area==='pool'?source==='':!!item,'The selected plan is no longer available.');
 const amount=cents(raw.amount),values={area,source,amount};
 if(area==='mortgage'){
  values.lump=cents(raw.lump);
  requireValue(values.lump<=item.amount,'A one-time payment cannot exceed the principal.');
  values.renewal=raw.renewal===''?null:rate(raw.renewal,0,35)
 }
 if(area==='goal'){
  requireValue(!item.paused&&!items.some(x=>x.kind==='reserve'&&x.linked===source),'Choose an active goal outside the emergency fund.')
 }
 if(area==='reserve')values.linked=item.linked;
 if(area==='retire'){
  requireValue(item.target>item.age||amount===0,'Set extra saving to zero when retirement starts now.');
  values.shock=rate(raw.shock,0,10)
 }
 const prev=items.find(i=>i.kind==='wealth'&&i.area===area&&i.source===source);
 return {kind:'wealth',prev,values}
}
