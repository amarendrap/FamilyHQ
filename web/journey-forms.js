function jtForm(title,key,body,label,id='',extra=''){
 const trip=tripRecord();
 modalOpen(title,`<form autocomplete="off" id="jt-${key}" class="form-grid planform jt-form" data-id="${esc(id)}" data-version="${esc(state.travel.version)}" data-trip="${esc(trip?.id||'')}" data-stamp="${esc(trip?.updatedAt||'')}">${body}
 <div class="span2 inline pend">${extra}${label?submitBtn(label):''}</div></form>`);
 return document.getElementById('jt-'+key)
}
const jtWide=s=>'<div class="span2">'+s+'</div>';
const jtNote=s=>jtWide(jtHint(s));
const jtText=(k,l,v='',hint='',max=100,req=true)=>pfield(k,l,v,'text',(req?'required ':'')+'maxlength="'+max+'" placeholder="'+esc(hint)+'"');
const jtNum=(k,l,v,min=1,max=1000,step='1')=>pfield(k,l,v,'number',`required min="${min}" max="${max}" step="${step}"`);
const jtCash=(k,l,c)=>jtNum(k,l,finDec(c),.01,9999999999.99,'.01');
const jtDate=(k,l,v,attrs='required')=>pfield(k,l,v,'date',attrs);
function jtEditor(kind,x={}){
 const r=tripRecord(),extra=x.id?jtB('Remove','remove',x.id,'danger'):'',base=finCur();
 const title=x.id?'Edit ':'Add ';
 const form=(label,fields,save)=>jtForm(label,kind,fields,save,x.id,extra);
 if(kind==='wish')return form(title+'bucket list idea',jtText('title','Destination or experience',x.title,'A long weekend by the lake')+
 jtText('season','When (optional)',x.season,'Early summer',60,false)+jtWide(rmCheck('visited','We’ve been here',x.visited))+jtNote('This idea is visible to everyone who can view trips.'),'Save idea');
 if(kind==='check'){
  const start=jtStart(r);
  const due=start&&start>dateOffset(45)?dayPlus(start,-45):today();
  return form(title+'travel check',pselect('type','Review item',jtDocs,x.type||jtDocs[0])+jtText('person','Traveller or group',x.person,'First name or Family',60)+
   jtDate('due','Review by',x.due||due)+jtDate('expiry','Valid through (optional)',x.expiry||'','')+
   jtNum('extraDays','Buffer after return (days)',x.extraDays||0,0,365)+jtWide(rmCheck('ready','I’ve checked this for the trip',x.ready))+
   jtNote('Adults only. Enter dates and a short name. Keep ID numbers, policies and scans in the vault. Set a buffer above zero to require that many extra days of validity. Check official rules separately.'),'Save check')
 }
 if(kind==='flight')return form(x.id?'Edit fare watch':'Watch a route',jtText('title','Route and fare basis',x.title,'Toronto to Delhi · round trip for one')+
  jtCash('target','Target price ('+base+')',x.target)+(x.id?'':jtCash('amount','First quote ('+base+')'))+
  jtNum('percent','Drop from first quote (%)',x.percent||20,1,99)+jtNum('interval','Recheck every (days)',x.interval||7,1,60)+
  jtWide(rmCheck('threeMonths','Start alerts 3 months before departure',x.threeMonths))+
  (x.id?jtWide(rmCheck('paused','Pause this watch',x.paused)):'')+jtNote('Use the same dates, passenger count, taxes and baggage for each quote. Alerts appear when either target is met or a price check is due.'),'Save watch');
 if(kind==='quote')return jtForm('Log a new price','quote',jtNote(x.title+' · First quote '+finAmt(x.quotes[0].amount))+jtCash('amount','Price today ('+base+')'),'Save price',x.id);
 if(kind==='expense'||kind==='convert-money'){
  const exp=kind==='expense',currency=x.currency||(exp?base:base==='USD'?'CAD':'USD');
  const f=form(exp?title+'trip expense':'Convert currency',(exp?jtText('title','Expense',x.title,'Hotel')+jtDate('date','Paid on',x.date||today(),'required max="'+today()+'"'):'')+
   pselect('currency','From currency',jtCurrencies,currency)+jtCash('amount','Original amount',x.amount??(exp?undefined:10000))+
   jtNum('rate',base+' for one unit',x.rate||(currency===base?1:''),.00000001,999999.99999999,'any')+
   '<div class="jt-rate">'+jtB('Get reference rate','rate')+'</div><output class="span2 jt-output" aria-live="polite"></output>'+
   jtNote('Use your card rate or request the latest Bank of Canada daily reference. The reference excludes card fees. The saved rate stays fixed.')+
   (exp?jtText('paidBy','Paid by',x.paidBy||memberName(),'',60)+jtText('split','Split equally among',x.split?.join(', ')||memberName(),'Sam, Ali, Jay',1800)+tbMatchFields(r,x)+jtNote('Use the same names every time. Separate names with commas and include the payer if sharing. The first people listed get any extra cents.'):''),exp?'Save expense':'');
  const {rate,currency:cur,amount}=f.elements,out=f.querySelector('output'),btn=f.querySelector('[data-action="jt-rate"]');
  f.calculate=()=>{
   const same=cur.value===base;
   btn.disabled=same;rate.readOnly=same;
   if(same)rate.value='1';
   const value=jtConvert(Math.round(+amount.value*100),rate.value);
   out.textContent=(value?base+' '+finAmt(value):'Enter an amount and a rate.')+(f.asOf?' · Reference for '+f.asOf:'')
  };
  cur.onchange=()=>{f.asOf='';rate.value='';f.calculate()};
  rate.oninput=()=>{f.asOf='';f.calculate()};amount.oninput=f.calculate;
  f.calculate();return
 }
 if(kind==='budget'){
  const days=jtLen(r),people=new Set((r.tripItems||[]).filter(x=>x.person).map(x=>jtNorm(x.person))).size;
  const {forecast}=tbBudget(r,state.travel.items,today());
  const f=form('Vacation budget',jtNote('Plan in '+base+' for '+days+' day'+(days===1?'':'s')+'. Start with payments and remaining estimates. Match deposits to estimates before budgeting. Use the additional daily amount for meals, tickets or other costs still to plan.')+
   jtNum('people','Travellers',people||1,1,100)+jtNum('fixed','Planned costs for group',finDec(forecast),0,99999999,'.01')+
   jtNum('daily','Extra per person per day',0,0,999999,'.01')+jtNum('cushion','Extra buffer (%)',10,0,100)+
   '<output class="span2 jt-output" aria-live="polite"></output>'+jtNote('Saving replaces the trip budget with this total. Expenses and estimate lines stay unchanged.'),'Set trip budget');
  f.calculate=()=>{
   const v=Object.fromEntries(new FormData(f));
   const total=Math.round((Math.round(+v.fixed*100)+Math.round(+v.daily*100)*days*+v.people)*(1+v.cushion/100));
   f.querySelector('output').textContent=finAmt(total)+' total · '+finAmt(Math.round(total/(days*v.people)))+' per person per day';
   return total
  };
  f.oninput=f.calculate;f.calculate();return
 }
}
function jtPlanForm(action,r){
 const start=jtStart(r),days=jtLen(r);
 if(action==='pack'){
  const group=Object.keys(packs).concat(['Cold weather','Vegetarian meals']);
  return jtForm('Personalize packing','pack',jtWide(jtText('people','Travellers (comma separated)',fpBag,'Leave blank for a shared list',800,false))+
   jtNum('days','Outfits per person',Math.min(days,999),1,999)+jtWide(group.map(k=>rmCheck('kit',k,k==='Every trip','value="'+esc(k)+'"')).join(''))+
   jtNote('Shared gear is listed once. You can deselect suggestions before adding them.'),'Preview packing list')
 }
 if(action==='fit')return jtForm('Fit stops into each day','fit',
  pfield('begin','Earliest start','09:00','time','required')+pfield('end','Finish by','18:00','time','required')+
  jtNum('length','Default stop (minutes)',60,1,720)+jtNum('gap','Travel buffer (minutes)',20,0,240)+
  jtNote('Only untimed, unfinished stops move into open slots on their original day. Existing times stay fixed. Named breakfasts, lunches and dinners use meal windows. Check travel times and opening hours.'),'Find times');
 if(action==='drive'){
  const f=jtForm('Plan a drive','drive',pselect('mode','Vehicle',['EV','Other'],'EV')+jtDate('date','Drive date',start||today(),'required min="'+esc(r.start||'')+'" max="'+esc(r.end||'')+'"')+
  pfield('time','Leave at','08:00','time','required')+jtNum('km','Distance (km)','',1,3000,'.1')+jtNum('speed','Average speed (km/h)',85,5,130)+
  jtNum('breakEvery','Break every (minutes)',120,15,360)+jtNum('pause','Break length (minutes)',15,5,120)+
  '<div class="span2 jt-ev form-grid">'+jtNum('battery','Usable battery (kWh)',80,5,250,'.1')+jtNum('usage','Consumption (kWh/100 km)',22,5,90,'.1')+
  jtNum('charge','Initial charge (%)',90,1,100)+jtNum('reserve','Minimum reserve (%)',20,1,95)+jtNum('target','Recharge to (%)',80,2,100)+jtNum('power','Average charging (kW)',80,1,500)+
  jtNum('margin','Extra consumption (%)',20,1,100)+pfield('price','Optional '+finCur()+' per kWh','','number','min="0" max="100" step=".0001"')+
  pselect('scenario','Use for break preview',['Original consumption','Higher consumption'],'Original consumption',true)+'</div>'+
  '<div class="span2 tb-road" id="tb-road" aria-live="polite"></div>'+
  jtNote('En route cost uses one price for energy added at stops. It excludes initial charge, losses and fees. Higher use may mean buying less en route if you arrive with less charge.')+
  jtNote('Replace the example values with your route and vehicle details. These are estimates. Check weather, actual range, charger locations and availability before leaving.'),'Preview breaks');
  f.elements.mode.onchange=()=>{
   const ev=f.elements.mode.value==='EV',box=f.querySelector('.jt-ev');box.style.display=ev?'grid':'none';for(const el of box.querySelectorAll('input,select'))el.disabled=!ev;
   tbRoadOutput(f)
  };
  f.oninput=()=>tbRoadOutput(f);tbRoadOutput(f);
  return
 }
 if(action==='home'){
  const list=[['Arrange pet or plant care',7],['Arrange mail and deliveries',5],['Check smart lights and thermostat schedule',3],['Use up perishable groceries',2],['Charge devices and save offline directions',1],['Take out rubbish and recycling',1],['Check windows, taps and doors',0],['Confirm alarm and locks',0]];
  const steps=list.filter(([s])=>!r.planSteps?.some(x=>jtNorm(x.title)===jtNorm(s))).map(([title,n])=>({title,due:start?dayPlus(start,-n):''}));
  return jtPreview('home',steps,'Choose steps to share with the family. Dates count back from departure. Edit any past dates on your checklist.')
 }
}


function jtPacking(r,v,kits){
 const names=v.people.split(',').map(n=>n.trim()).filter(Boolean);
 if(names.some(n=>n.length>60)||names.length>15)throw Error('Use up to 15 short names.');
 if(!names.length)names.push('');
 const extras={'Cold weather':['Warm coat','Thermal layers','Gloves','Hat'],'Vegetarian meals':['Vegetarian snacks','Meal containers','Reusable utensils']};
 const add=[],has=new Set((r.tripItems||[]).filter(x=>x.kind==='pack').map(x=>JSON.stringify([jtNorm(x.title),jtNorm(x.person)])));
 for(const kit of kits)for(const title of packs[kit]||extras[kit]||[]){
  const shared=['Road trip','EV journey','Vegetarian meals'].includes(kit)||['First-aid kit','Snacks'].includes(title);
  for(const person of shared?['']:names){
   const key=JSON.stringify([jtNorm(title),jtNorm(person)]);
   if(has.has(key))continue;
   has.add(key);
   add.push({kind:'pack',person,title,quantity:title==='Clothes and layers'?+v.days:1})
  }
 }
 return add
}
function jtPreview(mode,rows,note){
 const r=tripRecord();
 if(!rows.length)throw Error(note.includes('No room')?note:mode==='fit'?'Add a stop without a time, then try again.':'No new items to add. Check your existing list or choose more options.');
 const busy=mode==='drive'||mode==='fit'?tbSchedule(r,'').all:[];
 const chargeChoice=mode==='drive'&&tbAdult()&&rows.some(x=>x.estimateCents>0)?jtWide(rmCheck('addEstimates','Add estimates for selected charging stops to Trip money')):'';
 const lines=rows.map((x,i)=>{
  const detail=mode==='home'?dateLabel(x.due):x.kind==='pack'?(x.person||'Shared')+' · Qty '+x.quantity:
   [dateLabel(x.date),twelve(x.time),x.duration+' min',x.notes,chargeChoice&&x.estimateCents?finAmt(x.estimateCents)+' estimated':''].filter(Boolean).join(' · ');
  const conflict=busy.length>0&&tbOverlaps(x,busy).length>0;
  return `<label class="pick"><input type="checkbox" name="include" value="${i}" ${conflict?'':'checked'}><span>${esc(x.title)}<small>${esc(detail)}</small>${conflict?rmFlag('Overlaps a stop or calendar event','late'):''}</span></label>`
 });
 const form=jtForm('Review suggestions','apply',jtNote(note)+jtWide(lines.join(''))+chargeChoice,'Apply selected','',jtB('Back',mode));
 form.proposal={rows,mode}
}
async function jtPost(data,version=state.travel.version){
 await api('travel','POST',{base:finCur(),...data},version);
 modal.innerHTML='';await refresh();toast('Travel planner updated.')
}
async function jtAction(a,el){
 const key=el.dataset.key,x=state.travel.items.find(x=>x.id===key),r=tripRecord();
 if(a==='alert'){
  openTrip=x.trip;travelTab=x.kind==='flight'?'Flights':'Before you go';return navigate('tour')
 }
 if(a==='convert'){
  tourForm();const f=modal.querySelector('form');
  f.elements.title.value=f.elements.location.value=x.title;return
 }
 if(a==='rate'){
  const form=el.closest('form'),cur=form.elements.currency.value;
  el.disabled=true;el.textContent='Looking up…';
  try{
   const data=await api('travel/rates');
   if(form.elements.currency.value!==cur||!form.isConnected)return;
   form.elements.rate.value=(data.rates[cur]/data.rates[finCur()]).toFixed(8);
   form.asOf=data.date;form.calculate();document.getElementById('modal-error').textContent=''
  }finally{el.textContent='Get reference rate';el.disabled=form.elements.currency.value===finCur()}
  return
 }
 if(a==='remove'||a==='seen'){
  if(!x)throw Error('Refresh before updating this entry.');
  if(a==='remove'&&!confirm('Remove this entry? Any related trip totals will be recalculated.'))return;
  return jtPost({action:a,id:x.id,kind:x.kind,trip:x.trip},el.closest('form')?.dataset.version)
 }
 if(a==='settle'){
  const t=jtBalances(state.travel.items.filter(x=>x.trip===r.id)).transfers[+key];
  const f=jtForm('Record repayment','settlement',jtNote(t.from+' paid '+t.to+' · Up to '+finAmt(t.total)+'. This records a past payment only.')+
   jtNum('amount','Repaid ('+finCur()+')',finDec(t.total),.01,finDec(t.total),'.01')+jtDate('date','Date',today(),'required max="'+today()+'"'),'Record repayment');
  f.transfer=t;return
 }
 if(['fit','drive','pack','home'].includes(a))return jtPlanForm(a,r);
 return jtEditor(a,x)
}
async function jtSubmit(f,fd,v){
 const kind=f.id.slice(3),{id,version,trip,stamp}=f.dataset,r=tripRecord();
 if(kind!=='wish'&&(!r||trip!==r.id||stamp!==r.updatedAt))throw Error('Reopen this trip to see the latest changes.');
 if(kind.startsWith('tb-'))return tbSubmit(kind,f,fd,v,r);
 if(kind==='convert-money')return f.calculate();
 if(kind==='budget'){
  const amount=f.calculate();
  if(!amount)throw Error('Enter a cost or daily amount to set a budget.');
  return fpPatch(r,{budget:finDec(amount)},stamp)
 }
 if(kind==='pack')return jtPreview(kind,jtPacking(r,v,fd.getAll('kit')),'Existing items for the same person have been skipped.');
 if(kind==='drive'){
  const report=tbRoad(v),chosen=v.scenario==='Higher consumption'?report.alternate:report.base;
  if(!chosen)throw Error(report.error||'Check your consumption settings.');
  const rows=chosen.stops,prior=r.tripItems||[];
  return jtPreview(kind,rows.filter(x=>!prior.some(y=>y.date===x.date&&x.time===y.time&&x.title===y.title)),'Distances are cumulative from your starting point. Add confirmed stops and locations before relying on the route. Overlaps are deselected.')
 }
 if(kind==='fit'){
  if(v.begin>=v.end)throw Error('Finish time must follow start time.');
  const {planned,skipped}=jtPlanDays((r.tripItems||[]).filter(x=>x.kind==='stop'),tmin(v.begin),tmin(v.end),+v.length,+v.gap);
  return jtPreview('fit',planned,skipped.length?'No room for '+skipped.join(', ')+'. These will stay untimed.':'Review the proposed times. Other stops stay fixed.')
 }
 if(kind==='apply'){
  const {mode,rows}=f.proposal,selected=fd.getAll('include').map(i=>rows[+i]);
  if(!selected.length)throw Error('Choose at least one item.');
  if(mode==='home')return fpPatch(r,{planSteps:[...(r.planSteps||[]),...selected]},stamp);
  const list=r.tripItems||[];
  const drive=mode==='drive'?tbDriveSelection(selected,r.costs,tbAdult()&&fd.has('addEstimates')):null;
  const next=mode==='fit'?list.map(x=>selected.find(y=>y.id===x.id)||x):list.concat(drive?.stops||selected);
  if(next.length>180)throw Error('A trip holds 180 stops and packing items in total. Choose fewer suggestions.');
  if(mode==='pack'){fpBag='';fpUnpacked=false}
  await saveTripParts(next,drive?.costs||r.costs,stamp);toast('Trip updated.');return
 }
 if(kind==='settlement')Object.assign(v,{from:f.transfer.from,to:f.transfer.to});
 if(kind==='expense')v.split=v.split.split(',').map(n=>n.trim());
 for(const k of ['ready','visited','paused','threeMonths','finalBill'])v[k]=fd.has(k);
 await jtPost({...v,stamp,action:kind==='quote'?'quote':'save',kind:kind==='quote'?'flight':kind,trip:kind==='wish'?'':trip,id},version)
}
