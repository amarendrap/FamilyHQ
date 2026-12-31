import {createServer} from 'node:http'
import {instance} from './fixture.mjs'
const {call,app,env,sql}=instance()
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})
await call('settings',{household:'Demo family',setup:true,budget:3000},{method:'PUT'})
for(const r of [
 {title:'Electricity',module:'utilities',amount:'125.15',status:'Paid',repeat:'Monthly'},
 {title:'Internet',module:'expenses',amount:'86.23',status:'Paid'},
 {title:'Water bill',module:'utilities',amount:'53.25'},
 {title:'Kitchen clean-up',module:'routines',time:'19:15',assignee:'Ali',repeat:'Daily',rotation:'Ali, Sam'},
 {title:'Walk the dog',module:'routines',time:'08:00',assignee:'Sam',repeat:'Daily'},
 {title:'Pack school lunch',module:'routines',time:'07:30',assignee:'Ali',repeat:'Daily'},
 {title:'Library visit',module:'schedule',assignee:'Sam',due:new Date(Date.now()+86400000).toISOString().slice(0,10)}
])await call('records',{due:date,...r});
// Preview-only finance records live in the in-memory fixture.
for(const sample of [
 {action:'income',title:'Paycheque',date,amount:'2850'},
 {action:'schedule',kind:'allowance',title:'Ali',due:date,amount:'15',repeat:'Weekly'},
 {action:'goal',title:'Family holiday',target:'2500',initial:'875'},
 {action:'budget',month:date.slice(0,7),limit:'1900',opening:'3150',lines:[{name:'Groceries',amount:550},{name:'Utilities',amount:300}]}
])await call('finance',sample,{version:(await call()).finance.version})
await call('records',{title:'Groceries',module:'expenses',amount:'215.23',category:'Groceries',due:date,status:'Paid'})
// Kitchen data is only used by the disposable local household.
for(const item of [
 {name:'Rice',qty:'0.8',unit:'kg',low:0.2},
 {name:'Spinach',qty:100,unit:'g',place:'Fridge',expires:date},
 {name:'Lentils',qty:200,unit:'g',low:250},
 {name:'Apples',qty:4,unit:'pieces',place:'Fridge'}
])await call('kitchen',{action:'stock',...item},{version:(await call()).kitchen.version})
await call('planner/save',{items:[{module:'groceries',title:'Milk',quantity:'1 L',amount:'3.99',due:date},{module:'groceries',title:'Oats',quantity:'500 g',amount:'4.25',due:date}]})
// Only this disposable preview database gets sample plans.
const after=n=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
await call('records',{module:'schedule',title:'Choir practice',assignee:'Sam',due:after(1),time:'16:40',duration:'40'})
await call('records',{module:'education',title:'Science fair display',category:'Science',assignee:'Sam',due:after(5),family:{planSteps:[{title:'Sketch the layout',due:after(1),assignee:'Sam',time:'16:30',duration:30},{title:'Choose photos',due:after(2),assignee:'Sam'}]}})
await call('records',{module:'celebrations',title:'Birthday brunch',due:after(18),time:'11:00',location:'Garden room',family:{budget:'100',rsvpBy:after(10),guests:[{name:'Alex',count:2,response:'Awaiting reply'}]}})
await call('planner/save',{items:[{module:'trips',title:'Lake weekend',location:'Lakefront',due:after(6),start:after(6),end:after(8),budget:'400',tripItems:[{kind:'stop',title:'Nature walk',date:after(6),time:'10:00',duration:60,place:'Pine trailhead'},{kind:'stop',title:'Canoe lesson',date:after(6),time:'10:45',duration:45,place:'South dock'},{kind:'stop',title:'Birdwatching',date:after(7),time:'08:30',duration:75},{kind:'stop',title:'Return home',date:after(8),time:'11:00',duration:90},{kind:'stop',title:'Lunch',date:after(6),time:'',duration:30},{kind:'pack',person:'Sam',title:'Socks',quantity:3},{kind:'pack',person:'Ali',title:'Jacket',quantity:1}]}]})
let lake=(await call()).records.find(x=>x.title==='Lake weekend')
const prepared=await call('records/'+lake.id+'/family',{estimates:[{title:'Cabin stay',amount:'215'}],planSteps:[{title:'Water the plants',due:after(5)}]},{version:lake.updatedAt})
if(prepared.status!==200)throw Error(prepared.error)
lake=(await call()).records.find(x=>x.id===lake.id)
for(const item of [
 {kind:'wish',title:'Maritime road trip',season:'Late summer'},
 {kind:'wish',title:'Birdwatching at Point Pelee',season:'Spring migration'},
 {kind:'flight',title:'Toronto to Vancouver',amount:'525',target:'410',percent:20,interval:7},
 {kind:'check',type:'Travel insurance',person:'Family',due:after(2),ready:false},
 {kind:'expense',title:'Cabin deposit',against:'item-'+lake.estimates[0].id,paidBy:'Ali',split:['Sam','Ali'],date,currency:'CAD',amount:'125.15'}
]){
 const response=await call('travel',{action:'save',base:'CAD',trip:lake.id,...item},{version:(await call()).travel.version})
 if(!response.ok)throw Error(response.error)
}
// Financial planning examples are confined to the disposable household.
for(const item of [
 {action:'schedule',kind:'payday',title:'Salary',due:after(10),amount:'2350',repeat:'Every two weeks'},
 {action:'outlook',kind:'account',date,title:'Daily account',type:'Cash',amount:'5050'},
 {action:'outlook',kind:'account',date,title:'Family investments',type:'TFSA',amount:'32400',target:'5000',contributed:'2200',year:+date.slice(0,4)},
 {action:'outlook',kind:'account',date,title:'Card',type:'Credit card',amount:'750'},
 {action:'outlook',kind:'forecast',otherIn:'0',otherOut:'3450',save:'500',oneIn:'0',oneOut:'2300',month:after(67).slice(0,7)},
 {action:'outlook',kind:'reserve',essential:2500,cash:4300,months:4,linked:''},
 {action:'outlook',kind:'subscription',title:'Streaming',due:after(2),amount:16,cycle:'Monthly',decision:'Review',include:true}
]){
 const status=await call('finance',item,{version:(await call()).finance.version});
 if(status.status!==200)throw Error(status.error)
}
// Fictional preview household. Never deployed as part of the worker.
await call('members',{role:'teen',name:'Sam',email:'sam@example.test'})
const person=(await call('state',undefined,{user:'sam'})).board.me
async function postBoard(body){
 const out=await call('board',body,{version:(await call()).board.version})
 if(out.status!==200)throw Error(out.error)
 return out.id
}
const profile=await postBoard({action:'profile',title:'Ali'})
const sampleWork={action:'work',person,due:date,category:'Chore',minutes:20,time:'16:20'}
const task=await postBoard({...sampleWork,title:'Empty the dishwasher',points:5,reward:'3.50',repeat:'Daily'})
await postBoard({action:'submit',id:task})
await postBoard({...sampleWork,title:'Finish the science poster',minutes:35,category:'Homework',time:'17:30'})
await postBoard({...sampleWork,title:'Pick up library books',category:'Pickup',person:profile,time:'18:00'})
await postBoard({...sampleWork,title:'Math quiz',category:'Exam',time:'09:00',due:new Date(Date.now()+4*86400000).toISOString().slice(0,10)})
await postBoard({action:'post',kind:'Poll',title:'Saturday plans',options:'Trail walk\nGame night'})
await postBoard({action:'post',kind:'Thanks',title:'For making dinner together',recipient:'Ali'})
// These example readings, prices and contract terms only exist in this local preview.
async function demoCare(kind,values){
 const result=await call('care',{action:'save',kind,...values},{version:(await call()).care.version})
 if(result.status!==200)throw Error(result.error)
 return result.id
}
const shifted=d=>new Date(Date.parse(date)+d*86400000).toISOString().slice(0,10)
const meter=await demoCare('asset',{title:'Hall thermostat',type:'Smart device',room:'Hall',warranty:shifted(17)})
await demoCare('plan',{title:'Review furnace filter',due:shifted(2),months:1,lead:7,category:'HVAC'})
await demoCare('plan',{title:'Check device updates',due:shifted(11),months:3,lead:7,target:meter,category:'Smart home'})
const car=await demoCare('vehicle',{title:'Demo electric SUV',mode:'EV',start:shifted(-365),initial:50,end:shifted(410),limit:60000,rate:.19})
await demoCare('meter',{target:car,date:shifted(-4),km:31700,range:355})
await demoCare('meter',{target:car,date,km:32050,range:345})
await demoCare('charge',{target:car,place:'Home',energy:68,rate:.15,date:shifted(-2)})
await demoCare('plan',{target:car,title:'Review winter tires',category:'Winter tires',due:shifted(5),lead:7})
for(const [i,usage] of [440,504,370,330,425,465].entries()){
 const d=new Date(date+'T12:00Z');d.setUTCMonth(d.getUTCMonth()+i-5,1);
 await demoCare('utility',{tool:'Electricity',usage,month:d.toISOString().slice(0,7),cost:Math.round(usage*.15)})
}
for(const mode of ['EV','Hybrid','Plug-in hybrid'])await demoCare('scenario',{title:'Example '+mode,mode,seats:7,price:mode==='EV'?59000:51000,insurance:1900,upkeep:1050,interest:2900,resale:19000,gas:1.6,power:.16,share:50,kwh:25,litres:7})
// Fictional health data in the disposable in-memory demo only.
async function demoHealth(body){
 const res=await call('health',body,{version:(await call('health')).revision})
 if(!res.ok)throw Error(res.error)
}
await demoHealth({action:'import',confirmed:true,items:Array.from({length:14},(_,i)=>({date:after(-i),time:'07:15',sleep:6.5+(i%4)*0.5,steps:5750+(i%5)*630,active:24+(i%4)*7,sys:122+i%4,dia:76+i%3})).filter((_,i)=>i!==3)})
await demoHealth({action:'save',kind:'visit',name:'Annual eye exam',type:'Vision',date:after(2),time:'10:30',duration:45,repeat:'Yearly',lead:7})
await demoHealth({action:'save',kind:'goal',start:after(-4),metric:'steps',target:6500,span:7})
await demoHealth({action:'save',kind:'med',name:'Sample prescription',start:after(-3),time:'08:00',lead:5,refill:after(12)})
await demoHealth({action:'sheet',name:'Demo adult',contact:'Alex Example',phone:'555-0100',instructions:'Please call the primary contact.'})
// Only synthetic controls in the disposable preview. No external request is sent.
await call('members',{role:'adult',name:'Ari Example',email:'ari@example.test'})
await call('state',undefined,{user:'ari'})
await call('planner/request',{kind:'plan',text:'A short weekend plan for a fictional household',approved:true})
// Sample historical completions in the disposable preview database only.
const examples=[['routines','Water the plants'],['schedule','Library drop-off'],['meals','Pasta dinner'],['education','Review homework'],['groceries','Fresh fruit']]
for(const [offset,total] of [3,1,4,2,5,3,4,2,2,3,1,3,2,1,0,0,2,0,1,3,2,1,1,3,0,2,0,0,1,0,2,1,3,2,1,1,0,0,3].entries()){
 for(let i=0;i<total;i++){
  const [module,title]=examples[(i+offset)%examples.length],due=after(-offset)
  const r=await call('records',{module,title,due,status:'Done'})
  if(!r.id)throw Error(r.error)
  sql.prepare('UPDATE activity SET occurred_at=? WHERE record_id=?').run(due+'T17:00:00.000Z',r.id)
 }
}
// The isolated preview needs past months and future obligations for the charts.
for(let n=6;n>=0;n--){
 const stamp=new Date(date.slice(0,7)+'-01T00:00Z')
 stamp.setUTCMonth(stamp.getUTCMonth()-n)
 for(const [title,category,amount,day] of [
  ['Music membership','Entertainment',n?10.99:14.99,1],
  ['Community centre','Health',42,2],
  ['Market basket','Groceries',[321,256,420,245,305,279,375][n],n%2?3:13],
  ['Home supplies','Household',[74,195,85,154,90,260,150][n],n%2?16:5]
 ]){
  const due=stamp.toISOString().slice(0,8)+String(day).padStart(2,'0')
  if(due<=date)await call('records',{module:'expenses',title,amount,category,due,paidOn:due,status:'Paid'})
 }
}
for(const [title,category,amount,d] of [['Rent','Housing',1450,4],['Phone','Utilities',64,9],['Car insurance','Insurance',145,21]]){
 await call('records',{module:'expenses',title,amount,category,due:after(d),repeat:'Monthly'})
}
// Only the disposable preview has these fictional savings assumptions.
const previewFinance=async data=>{
 const result=await call('finance',data,{version:(await call()).finance.version})
 if(result.status!==200)throw Error(result.error)
 return result.id
}
const youth=await previewFinance({action:'outlook',kind:'account',title:'College savings',type:'RESP',date,amount:14250,year:+date.slice(0,4),target:3000,contributed:1800})
await previewFinance({action:'outlook',kind:'account',title:'Home',type:'Home',date,amount:505000})
const loan=await previewFinance({action:'outlook',kind:'mortgage',title:'Home mortgage',date,amount:245000,months:215,rate:4.5,extra:0,due:after(11),renew:after(420),include:false})
const retire=await previewFinance({action:'outlook',kind:'retire',age:41,target:65,end:90,capital:155000,save:775,spend:3540,pension:1850,pensionAge:65,growth:5,inflation:2})
const plans=(await call()).finance.items
const pickId=kind=>plans.find(i=>i.kind===kind).id
for(const item of [
 {area:'study',id:'',linked:youth,title:'College fund',start:after(1730).slice(0,7),cost:35400,monthly:275,inflation:3,growth:4},
 {area:'pool',source:'',amount:1925},
 {area:'mortgage',source:loan,amount:125,lump:2500,renewal:4.25},
 {area:'retire',source:retire,amount:100,shock:2},
 {area:'reserve',source:pickId('reserve'),amount:210},
 {area:'goal',source:pickId('goal'),amount:120}
])await previewFinance({action:'wealth',confirmed:true,...item})
// Synthetic household for the Today page and isolated phone preview.
for(const row of [
 {module:'schedule',title:'Library book club',time:'16:00',assignee:'Sam',duration:'45',family:{driver:'Ali',pickup:'16:50'}},
 {module:'education',title:'Photography practice',time:'17:00',assignee:'Sam',duration:'35'},
 {module:'meals',title:'Chickpea curry & rice',category:'Dinner',time:'18:30'},
 {module:'routines',title:'Water the plants',assignee:'Ali'},
 {module:'routines',title:'Put up the hallway shelf',assignee:'Ali',due:after(-1)}
])await call('records',{due:date,...row})
await call('recovery/backup',{})
createServer(async(req,res)=>{
 if(['/teen','/adult'].includes(req.url)){
  res.writeHead(302,{'Set-Cookie':'preview='+req.url.slice(1)+'; HttpOnly; SameSite=Lax; Path=/','Location':'/#board'});res.end();return
 }

 if(req.url==='/phone'){
  res.setHeader('content-type','text/html');res.end('<iframe title="Phone" width="390" height="830" src="/#today"></iframe>');return
 }
 const headers=new Headers(req.headers);
 const user=req.headers.cookie?.includes('preview=teen')?'sam':'owner';
 headers.set('oai-authenticated-user-id',user);headers.set('oai-authenticated-user-email',user+'@example.test');
 headers.set('origin','https://example.test');
 const method=req.method; const request=new Request('https://example.test'+req.url,{method,headers,...(method==='GET'||method==='HEAD'?{}:{body:req,duplex:'half'})})
 const r=await app.fetch(request,env);res.writeHead(r.status,Object.fromEntries(r.headers));if(req.url==='/'){res.end((await r.text()).replace('</body>','<a href="/phone" style="margin-left:26%">Preview phone layout</a> · <a href="/teen">Preview teen view</a> · <a href="/adult">Preview parent view</a></body>'))}
 else res.end(Buffer.from(await r.arrayBuffer()))
}).listen(Number(process.argv.includes('--port')?process.argv[process.argv.indexOf('--port')+1]:process.env.PORT||3000),'127.0.0.1')
