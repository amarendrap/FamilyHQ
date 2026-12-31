// Imports stay on device until the user selects rows and confirms. Do not
// parse a document tree, expand entities or upload the source file.
const whColumns=['date','time',...Object.keys(whMetrics)];
function whCSV(raw){
 let rows;
 try{rows=olCSVRows(raw)}catch{throw Error('Use a UTF-8 CSV with date, time and at least one measurement column. Check delimiters and quotes.')}
 const keys=rows.shift().map(k=>k.toLowerCase().trim());
 if(!keys.includes('date')||new Set(keys).size!==keys.length||keys.some(k=>!whColumns.includes(k)))throw Error('Use unique column names from the example header. Include date.');
 return rows.map(row=>{
  const x={date:'',time:''};
  if(row.length!==keys.length)return null;
  for(let i=0;i<keys.length;i++){
   const k=keys[i],v=row[i];
   if(k==='date'||k==='time')x[k]=v;
   else if(v!==''){const number=whNumber(k,v);if(number==null)return null;x[k]=number}
  }
  return x
 })
}
const whAppleKinds={
 HKQuantityTypeIdentifierStepCount:'steps',HKQuantityTypeIdentifierAppleExerciseTime:'active',
 HKQuantityTypeIdentifierRestingHeartRate:'pulse',HKQuantityTypeIdentifierBodyMass:'weight',
 HKQuantityTypeIdentifierHeartRateVariabilitySDNN:'hrv',HKCategoryTypeIdentifierSleepAnalysis:'sleep',
 HKQuantityTypeIdentifierBloodPressureSystolic:'sys',HKQuantityTypeIdentifierBloodPressureDiastolic:'dia'
};
function whAppleStamp(raw){
 const match=raw?.match(/^(\d{4}-\d\d-\d\d) ([0-2]\d:[0-5]\d:[0-5]\d) ([+-]\d\d)(\d\d)$/);
 return match?Date.parse(match[1]+'T'+match[2]+match[3]+':'+match[4]):NaN
}
function whAppleSample(devices,tag,start,end){
 const field=k=>tag.match(new RegExp('\\s'+k+'="([^"]*)"'))?.[1]||'';
 const kind=whAppleKinds[field('type')];
 if(typeof kind!=='string')return;
 const from=field('startDate'),until=field('endDate'),date=(kind==='sleep'?until:from).slice(0,10);
 if(date<start||date>end)return;
 const a=whAppleStamp(from),b=whAppleStamp(until),unit=field('unit'),raw=field('value');
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<a||!raw)return;
 let value=Number(raw);
 if(kind==='sleep'){
  if(!/^HKCategoryValueSleepAnalysisAsleep(?:Unspecified|Core|Deep|REM)?$/.test(raw)||b===a||b-a>86400000)return
 }else{
  if(!Number.isFinite(value)||value<0)return;
  if(kind==='weight'&&unit==='lb')value*=0.45359237;
  else if(unit!==({weight:'kg',active:'min',steps:'count',pulse:'count/min',hrv:'ms',sys:'mmHg',dia:'mmHg'})[kind])return;
  value=Number(value.toFixed(whMetrics[kind][4]));
  if(whNumber(kind,value)==null)return
 }
 const source=field('sourceName').slice(0,130)||'Unknown device';
 if(!devices.has(source)){
  if(devices.size>=100)throw Error('Too many sources. Use a smaller export.');
  devices.set(source,{days:new Map(),seen:new Set()})
 }
 const group=devices.get(source),sample=kind+'|'+a+'|'+b+'|'+raw;
 if(group.seen.has(sample))return;
 if(group.seen.size>=150000)throw Error('Too many samples. Try a shorter date range.');
 group.seen.add(sample);
 const id=date+(kind==='sys'||kind==='dia'?'|'+from.slice(11,16):'');
 if(!group.days.has(id))group.days.set(id,{entry:{date,time:id.slice(11)},at:{},sleep:[]});
 const {entry,at,sleep}=group.days.get(id);
 if(kind==='sleep')sleep.push([a,b]);
 else if(kind==='steps'||kind==='active')entry[kind]=(entry[kind]||0)+value;
 else if((at[kind]??-Infinity)<a){at[kind]=a;entry[kind]=value}
}
function whAppleRows(group){
 return [...group.days.values()].map(({entry,at,sleep})=>{
  const row={...entry};
  if(at.sys!==at.dia)return null;
  if(sleep.length){
   let sum=0,until=0;
   for(const [a,b] of sleep.sort((x,y)=>x[0]-y[0])){
    sum+=Math.max(0,b-Math.max(a,until));until=Math.max(until,b)
   }
   row.sleep=Number((sum/3600000).toFixed(2))
  }
  return row
 })
}
async function whReadXML(file,start,end,form){
 const devices=new Map(),reader=file.stream().getReader(),decoder=new TextDecoder();
 let carry='',size=0;
 try{
  while(true){
   const {value,done}=await reader.read();if(done)break;
   if(!form.isConnected)return devices;
   size+=value.length;const chunk=carry+decoder.decode(value,{stream:true});
   const split=chunk.lastIndexOf('>'),complete=chunk.slice(0,split+1);
   carry=chunk.slice(split+1);
   if(carry.length>500000)throw Error('Check that this is an unzipped export.xml file.');
   for(const m of complete.matchAll(/<Record\s[^<>]{1,16000}>/g))whAppleSample(devices,m[0],start,end);
   form.querySelector('[role=status]').textContent='Reading on this device · '+Math.min(100,Math.round(size*100/file.size))+'%'
  }
 }finally{await reader.cancel().catch(()=>{})}
 return devices
}
function whReviewRows(input,existing){
 const taken=new Set(existing.map(x=>x.date+'|'+x.time)),items=[];
 let invalid=0,duplicates=0;
 for(const x of input){
  if(!x||!x.date||x.date< '1900-01-01'||x.date>today()||olReadDate(x.date)!==x.date||
    x.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time)||(x.sys==null)!==(x.dia==null)||
    !Object.keys(whMetrics).some(k=>x[k]!=null)||Object.keys(whMetrics).some(k=>x[k]!=null&&whNumber(k,x[k])==null)){invalid++;continue}
  const key=x.date+'|'+x.time;
  if(taken.has(key)){duplicates++;continue}
  taken.add(key);items.push(x)
 }
 return {items:items.sort((a,b)=>whSort(b,a)),duplicates,invalid}
}
function whImport(){
 const header=whColumns.join(',');
 whForm('Import readings','file',whWide(whHint('Choose an unzipped Apple Health export.xml or a CSV. Processing happens on this device. Only reviewed readings are saved.'))+
 '<label class="labelled span2"><span>Export file</span><input name="file" type="file" accept=".xml,.csv" required></label>'+
 pselect('days','Apple Health period',['7 days','30 days','90 days'],'30 days',true)+
 whWide(whHint('For Apple Health, export your data on your iPhone and unzip the archive. Choose one source at a time. Supports steps, exercise minutes, sleep stages, resting heart rate, HRV, weight and paired blood pressure. XML up to 500 MB.'))+
 whWide('<details class="wh-values"><summary>CSV format and units</summary><p>Use YYYY-MM-DD and 24-hour HH:MM. Leave missing values empty. Use the columns you need.</p><code>'+esc(header)+'</code>'+whHint(Object.keys(whMetrics).map(k=>k+' · '+whUnit(k)).join(' / '))+whHint('CSV up to 1.5 MB and 1,000 rows. Review up to 100 entries at once.')+'</details><p role="status"></p>'),'Read file')
}
async function whReadFile(form,fd){
 const file=fd.get('file');
 if(!file?.size)throw Error('Choose a non-empty file.');
 if(/\.csv$/i.test(file.name)){
  if(file.size>1500000)throw Error('Use a CSV up to 1.5 MB.');
  const rows=whCSV(await file.text());
  if(form.isConnected)whPreview(rows);return
 }
 if(!/\.xml$/i.test(file.name)||file.size>500000000||!file.stream)throw Error('Use an unzipped export.xml up to 500 MB or a CSV.');
 const devices=await whReadXML(file,dateOffset(1-parseInt(fd.get('days'))),today(),form);
 if(!form.isConnected)return;
 if(!devices.size)throw Error('No supported readings in this period. Try another period or a CSV.');
 whForm('Choose a source','source',whWide(whHint('Choose one device or app. Combining step counts across sources could double-count movement.'))+
 '<label class="labelled span2"><span>Source</span><select name="source">'+[...devices].map(([name,g],i)=>'<option value="'+i+'">'+esc(name)+' · '+g.days.size+' entries</option>').join('')+'</select></label>','Preview readings');
 document.getElementById('wh-source').devices=[...devices.values()]
}
function whPreview(input,apple=false){
 const {items,duplicates,invalid}=whReviewRows(input,whData.logs),proposed=items.slice(0,100);
 const hint=duplicates+' matching times and '+invalid+' invalid or incomplete rows skipped.';
 if(!items.length)return modalOpen('No new readings',whHint(hint)+whBtn('Try again','import'));
 const rows=proposed.map((x,i)=>whWide(rmCheck('pick',whWhen(x)+' · '+Object.keys(whMetrics).filter(k=>x[k]!=null).map(k=>whLabel(k)+' '+x[k]+' '+whUnit(k)).join(' · '),false,'value="'+i+'"'))).join('');
 whForm('Review readings','import',whWide(whHint(hint+' Showing '+proposed.length+' of '+items.length+' available. Existing entries are preserved.')+
 (apple?whHint('Uses dates as recorded on the device. Steps and exercise are summed. Sleep intervals are merged by end date. Daily totals can differ from Apple Health. Verify before saving.'):'')+
 whBtn('Select visible','all')+whBtn('Clear','none'))+rows+
 whWide(rmCheck('confirm','I checked the selected dates, units and readings.',false,'required')),'Import selected');
 const form=document.getElementById('wh-import');form.proposed=proposed;
 form.onchange=e=>{if(e.target.name==='pick')form.elements.confirm.checked=false}
}
