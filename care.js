// Shared calculations and input definitions for Home & garage.
// Amounts are integer cents. Rates use currency units so sub-cent pricing is possible.
const hgModes=['EV','Hybrid','Plug-in hybrid','Gas'];
const hgTypes=['Appliance','HVAC','Smart device','Safety equipment','Electronics','Furniture','Other'];
const hgKinds={asset:'Item',provider:'Contractor',plan:'Maintenance',service:'Service record',utility:'Usage',vehicle:'Vehicle',meter:'Odometer',charge:'Charge',horizon:'Comparison settings',scenario:'Vehicle option'};
const hgTasks=['Home','HVAC','Safety','Seasonal','Repair','Smart home','Vehicle','Winter tires','Lease return'];
const hgTools=['Electricity','Water','Natural gas'];
const hgUnits={Electricity:'kWh',Water:'m³','Natural gas':'m³'};
const hgTemplates=[
 ['Review smoke and CO alarm tests','Safety',0,1,'Check the instructions for each device, note its replacement date and adjust the test reminder to match.'],
 ['Check the furnace filter','HVAC',0,1,'Review the filter condition and equipment instructions. Adjust the next reminder for your home.'],
 ['Book heating system service','HVAC',9,12,'Review the service schedule with your contractor before heating season.'],
 ['Check for drafts and leaks','Seasonal',1,12,'Note condensation, drafts and visible signs of water around doors, windows and pipes.'],
 ['Review drainage after the thaw','Seasonal',4,12,'Look for pooling water and visible damage around the foundation.'],
 ['Prepare cooling equipment','HVAC',5,12,'Check the maintenance guide and schedule service if needed.'],
 ['Review roof and gutter condition','Seasonal',6,12,'Check visible damage from ground level and note repairs for a professional.'],
 ['Plan for freezing weather','Seasonal',10,12,'Review outdoor water lines, hoses and winter supplies before freezing weather.'],
 ['Review smart device updates','Smart home',0,3,'Check manufacturer notices, battery indicators and shared access.'],
 ['Plan winter tire change','Winter tires',10,12,'Check tire condition and book a suitable changeover date.'],
 ['Review summer tire change','Winter tires',4,12,'Check the forecast and schedule a changeover when conditions are suitable.'],
 ['Review lease return terms and excess km','Lease return',90,null,'Check your contract allowance, fees and return process.'],
 ['Arrange a pre-return inspection','Lease return',45,null,'Confirm the inspection process with the leasing company and review tire and wear requirements.'],
 ['Gather keys, equipment and documents','Lease return',7,null,'Check the return inventory and plan to remove personal data and paired accounts.'],
 ['Record final mileage and handover','Lease return',0,null,'Keep your final receipt and dated return records in the vault.']
];
function hgLater(d,months,anchor=+d.slice(8)){
 const t=new Date(d+'T12:00Z');t.setUTCDate(1);t.setUTCMonth(t.getUTCMonth()+months);
 t.setUTCDate(Math.min(anchor,new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate()));
 return t.toISOString().slice(0,10)
}
function hgSeason(d){return ['Winter','Spring','Summer','Fall','Winter'][Math.floor((+d.slice(5,7))%12/3)]}
function hgDueFor(t,at){
 if(!t[2]||t[2]===+at.slice(5,7))return at;
 return (+at.slice(0,4)+(t[2]<+at.slice(5,7)?1:0))+'-'+String(t[2]).padStart(2,'0')+'-01'
}
const hgDays=(start,end)=>Math.round((Date.parse(end)-Date.parse(start))/86400000);
const hgSum=(rows,k)=>rows.reduce((n,x)=>n+(x[k]??0),0);
function hgOdos(v,items){
 return [...(v.start?[{date:v.start,km:v.initial,base:true}]:[]),...items.filter(x=>!x.archived&&x.target===v.id&&['meter','service'].includes(x.kind)&&x.km!=null)].sort((a,b)=>a.date.localeCompare(b.date)||a.km-b.km)
}
function hgLease(v,items){
 const rows=hgOdos(v,items),last=rows.at(-1);
 if(!v.end||!last||last.base)return null;
 const elapsed=hgDays(v.start,last.date),remaining=Math.max(0,hgDays(last.date,v.end));
 const used=last.km-v.initial,pace=elapsed>0?used/elapsed:null;
 const projected=pace===null?null:Math.round(used+pace*remaining);
 const left=v.limit-used,over=projected==null?null:Math.max(0,projected-v.limit);
 return {last,used,left,projected,over,remaining,annual:pace===null?null:Math.round(pace*365.25),
  safe:remaining?Math.floor(Math.max(left,0)*30.4375/remaining):null,
  fee:over==null||v.rate==null?null:Math.round(over*v.rate*100)}
}
function hgEnergy(v,items){
 const logs=items.filter(x=>x.target===v.id&&!x.archived),charges=logs.filter(x=>x.kind==='charge');
 const readings=logs.filter(x=>x.kind==='meter').sort((a,b)=>a.date.localeCompare(b.date));
 const first=readings[0],last=readings.at(-1);
 const matched=charges.filter(x=>first&&x.date>first.date&&x.date<=last.date);
 const km=first&&last?last.km-first.km:0,cost=hgSum(matched,'cost');
 const seasons=['Winter','Spring','Summer','Fall'].map(name=>{
  const samples=readings.filter(x=>x.range!=null&&hgSeason(x.date)===name);
  return {name,n:samples.length,avg:samples.length?Math.round(hgSum(samples,'range')/samples.length):null}
 });
 return {first,last,km,matched:matched.length,cost,per100:km>0&&matched.length?Math.round(cost*100/km):null,energy100:km>0&&matched.length?hgSum(matched,'energy')*100/km:null,
  total:hgSum(charges,'cost'),energy:hgSum(charges,'energy'),home:hgSum(charges.filter(x=>x.place==='Home'),'cost'),seasons}
}
function hgTrend(rows,tool){
 const list=rows.filter(x=>!x.archived&&x.kind==='utility'&&x.tool===tool).sort((a,b)=>a.month.localeCompare(b.month));
 const last=list.at(-1),prev=last&&list.find(x=>hgLater(x.month+'-01',1).slice(0,7)===last.month);
 return {list,last,prev,change:prev?.usage>0?(last.usage/prev.usage-1)*100:null,rate:last?.usage>0&&last.cost!=null?last.cost/last.usage/100:null}
}
const hgDefaults={years:5,km:40000,seats:7,cap:6000000,month:'2028-11'};
function hgOwnership(x,h){
 const share=x.mode==='EV'?1:x.mode==='Plug-in hybrid'?x.share/100:0;
 const electricity=share?Math.round(h.km*share*x.kwh*x.power):0;
 const fuel=share<1?Math.round(h.km*(1-share)*x.litres*x.gas):0;
 const annual=electricity+fuel+x.insurance+x.upkeep;
 const capital=x.price-x.resale+x.interest;
 const total=capital+h.years*annual;
 return {electricity,fuel,annual,capital,total,monthly:Math.round(total/(h.years*12)),per100:Math.round(total*100/(h.km*h.years)),fits:x.seats>=h.seats&&x.price<=h.cap}
}
// name, label, type, required, maximum, minimum
const hgText=['title','Name','text',true,100],hgNote=['note','Notes','area',false,1000],hgCost=['cost','Cost','money'],hgDate=['date','Date','past',true],hgKm=['km','Odometer (km)','int',false,9999999];
const hgSchema={
 asset:[hgText,['type','Category',hgTypes,true],['room','Room or location'],['brand','Brand and model'],['serial','Serial number'],['store','Purchased from'],['date','Purchase date','past'],['cost','Purchase price','money'],['warranty','Warranty ends','date'],['platform','Smart platform or hub'],['firmware','Firmware or battery type'],hgNote],
 provider:[['title','Company or contact','text',true],['trade','Trade'],['phone','Phone','tel'],['email','Email','email'],hgNote],
 plan:[['title','Task','text',true],['category','Category',hgTasks,true],['target','Item or vehicle','target'],['provider','Contractor','provider'],['due','Next due date','date'],['months','Repeat every (months)','int',false,120,1],['atKm','Due at (km)','int',false,9999999,1],['interval','Repeat every (km)','int',false,999999,1],['lead','Reminder lead (days)','int',true,365],hgNote],
 service:[['title','Work performed','text',true],hgDate,['target','Item or vehicle','target'],['provider','Contractor','provider'],hgCost,hgKm,hgNote],
 utility:[['tool','Utility',hgTools,true],['month','Billing month','month',true],['usage','Usage in kWh or m³','decimal',true,9999999],['cost','Total bill','money'],hgNote],
 vehicle:[['title','Year, make and model','text',true],['mode','Powertrain',hgModes,true],['start','Lease start','past'],['initial','Starting odometer (km)','int',false,9999999],['end','Lease return date','date'],['limit','Total km allowed over lease','int',false,9999999,1],['rate','Excess charge per km','decimal',false,100],['tires','Tire size and model'],['storage','Winter tire storage'],hgNote],
 meter:[['target','Vehicle','car',true],hgDate,['km','End-of-day odometer (km)','int',true,9999999],['range','Displayed range at full charge (km)','int',false,3000,1],hgNote],
 charge:[['target','Vehicle','car',true],hgDate,['place','Location',['Home','Public','Work','Other'],true],['energy','Energy delivered (kWh)','decimal',true,10000,0.001],['rate','Price per kWh','decimal',false,100],['cost','Session total','money'],hgNote],
 horizon:[['month','Target purchase month','month',true],['years','Ownership years','int',true,25,1],['km','Distance per year (km)','int',true,500000,1],['seats','Minimum seats','int',true,20,1],['cap','All-in price ceiling','money',true,1000000000,1]],
 scenario:[['title','Vehicle or trim','text',true],['mode','Powertrain',hgModes,true],['seats','Seats','int',true,20,1],['price','Price with tax and fees','money',true,1000000000,1],['resale','Estimated resale at end','money',true],['interest','Total interest during ownership','money',true],['insurance','Annual insurance','money',true],['upkeep','Annual maintenance and tires','money',true],['share','Electric share of km (%)','decimal',false,100],['kwh','Electric use (kWh/100 km)','decimal',false,200,0.01],['power','Electricity price per kWh','decimal',false,100],['litres','Fuel use (L/100 km)','decimal',false,100,0.01],['gas','Fuel price per litre','decimal',false,100],hgNote]
};
