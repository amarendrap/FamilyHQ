let hgTab='Overview',hgCar='',hgTool='Electricity',hgFind='',hgType='',hgStatus='All';
const hgTabs=['Overview','Maintenance','Inventory','Utilities','Garage','Compare'];
const hgAll=()=>state.care?.items||[],hgList=k=>hgAll().filter(x=>x.kind===k&&!x.archived);
const hgGet=id=>hgAll().find(x=>x.id===id);
const hgTitle=x=>x?.title||(x?.kind==='utility'?x.tool+' · '+finLabel(x.month):hgKinds[x?.kind]||'');
const hgNum=(n,places=1)=>n==null?'—':Number(n).toLocaleString('en-CA',{maximumFractionDigits:places});
const hgCash=n=>n==null?'—':finAmt(n);
const hgDist=n=>n==null?'—':hgNum(n,0)+' km';
const hgBtn=(label,action,id='',style='',key='')=>button(label,'hg-'+action,'data-id="'+esc(id)+'" data-key="'+esc(key)+'"',style);
const hgNew=(kind,label,ref='',style='')=>hgBtn(label||'+ '+hgKinds[kind],'new',ref,style,kind);
const hgNav=(t,label=t,css='')=>hgBtn(label,'tab',t,css);
const hgHint=t=>'<p class="hg-hint">'+esc(t)+'</p>';
const hgActions=(...args)=>'<div class="hg-actions">'+args.join('')+'</div>';
const hgCard=(label,body,tools='')=>'<section class="card hg-card"><div class="hg-head"><h2>'+esc(label)+'</h2>'+tools+'</div>'+body+'</section>';
const hgGrid=(a,b)=>'<div class="hg-grid"><div class="hg-stack">'+a+'</div><div class="hg-stack">'+b+'</div></div>';
const hgTag=(s,kind='')=>'<span class="hg-tag '+kind+'">'+esc(s)+'</span>';
const hgPair=(label,val)=>'<div class="hg-pair"><span>'+esc(label)+'</span><strong>'+esc(val)+'</strong></div>';
const hgStats=rows=>'<div class="hg-stats">'+rows.map(([k,v])=>'<div><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>').join('')+'</div>';
const hgBar=n=>'<div class="hg-bar" aria-hidden="true"><i style="width:'+Math.min(100,Math.max(0,n))+'%"></i></div>';
const hgLine=(title,meta,action,icon='')=>'<div class="hg-line">'+(icon?'<span class="hg-icon">'+lineIcon(icon,20)+'</span>':'')+'<div class="hg-name"><b>'+esc(title)+'</b><span>'+esc(meta)+'</span></div>'+action+'</div>';
const hgJoin=(...a)=>a.filter(x=>x!==''&&x!=null&&x!==false).join(' · ');
const hgPick=(opts,selected)=>opts.map(([k,v])=>'<option value="'+esc(k)+'"'+(k===selected?' selected':'')+'>'+esc(v)+'</option>').join('');
const hgSelect=(id,label,values,sel)=>'<select aria-label="'+esc(label)+'" id="hg-'+id+'">'+hgPick(values,sel)+'</select>';
const hgFilter=(id,label,choices,sel)=>hgSelect(id,label,choices.map(x=>[x,x]),sel);
const hgUnitsFor=x=>x.tool&&hgUnits[x.tool];
const hgView=(x,label='View')=>hgBtn(label,'view',x.id);
function hgGo(t){hgTab=t;modal.innerHTML='';navigate('care')}
function hgDue(x){
 if(x.kind==='asset')return x.warranty;
 if(x.kind==='vehicle')return x.end;
 if(x.kind!=='plan')return null;
 const car=hgGet(x.target),hit=x.atKm&&car&&hgOdos(car,hgAll()).find(t=>t.km>=x.atKm);
 return hit&&(!x.due||hit.date<x.due)?hit.date:x.due
}
function hgEvents(){
 if(!state.care)return [];
 const out=[];
 for(const x of hgAll()){
  if(x.archived)continue;
  const due=hgDue(x);
  if(!due||x.kind!=='plan'&&due<today())continue;
  const title=(x.kind==='vehicle'?'Lease return · ':x.kind==='asset'?'Warranty ends · ':'')+x.title;
  out.push({id:x.id,title,due,care:true,module:'care',remind:x.kind==='vehicle'?90:x.kind==='asset'?30:x.lead})
 }
 return sorted(out)
}
function hgEventRow(r){
 const x=hgGet(r.id);
 return hgLine(r.title,hgJoin(dateLabel(r.due),hgTitle(hgGet(x.target)),x.atKm&&hgDist(x.atKm)),hgView(x,r.due<today()?'Overdue':'Review'),hgIcon(x))
}
function hgIcon(x){
 if(x.kind==='asset')return x.type==='Smart device'?'smart':'assets';
 if(['vehicle','charge','meter','scenario'].includes(x.kind)||hgGet(x.target)?.kind==='vehicle')return 'vehicles';
 return x.kind==='utility'?'utilities':x.kind==='provider'?'family':'home'
}
function hgMeta(x){
 const relation=hgTitle(hgGet(x.target)),car=hgGet(x.target);
 if(x.kind==='plan'){
  const k=x.atKm&&car&&hgOdos(car,hgAll()).at(-1)?.km;
  return hgJoin(relation||x.category,x.due&&dateLabel(x.due),x.atKm&&('At '+hgDist(x.atKm)),x.atKm&&k!=null&&k>=x.atKm?'Mileage reached':'',x.months&&('Every '+x.months+' mo'),x.interval&&('Every '+hgDist(x.interval)))
 }
 if(x.kind==='asset')return hgJoin(x.type,x.room,x.brand,x.warranty&&(x.warranty<today()?'Expired ':'Warranty to ')+formatDate(x.warranty));
 if(x.kind==='provider')return hgJoin(x.trade,x.phone,x.email);
 if(x.kind==='vehicle')return hgJoin(x.mode,x.end?'Lease ends '+formatDate(x.end):'',x.tires);
 if(x.kind==='utility')return hgJoin(hgNum(x.usage,3)+' '+hgUnitsFor(x),x.cost!=null&&hgCash(x.cost));
 if(x.kind==='scenario')return hgJoin(x.mode,x.seats+' seats',hgCash(x.price));
 return hgJoin(relation,x.date&&formatDate(x.date),x.km!=null&&hgDist(x.km),x.range&&hgDist(x.range)+' range',x.energy&&hgNum(x.energy,3)+' kWh',x.cost!=null&&hgCash(x.cost),hgTitle(hgGet(x.provider)))
}
function hgRow(x){
 const action=x.archived?hgBtn('Restore','restore',x.id):hgView(x);
 return hgLine(hgTitle(x),hgMeta(x),action,hgIcon(x))
}
const hgRows=(xs,hint)=>xs.length?xs.map(x=>hgRow(x)).join(''):hgHint(hint);
const hgMatches=(x,q)=>[hgTitle(x),hgMeta(x),x.note,x.serial,x.platform,x.firmware,x.store,x.storage].join(' ').toLowerCase().includes(q.trim().toLowerCase());
function hgSearchMatches(){
 const found=query.trim()&&hgAll().filter(x=>!x.archived&&x.kind!=='horizon'&&hgMatches(x,query));
 return found?.length?hgCard('Home & garage',found.map(x=>hgRow(x)).join(''),hgNav('Overview','Open')):''
}
function hgStrip(){
 const count=hgEvents().filter(x=>x.due<=dateOffset(x.remind)).length;
 return '<button type="button" class="hg-strip" data-action="hg-tab" data-id="Overview">'+lineIcon('care',23)+'<b>Home & garage</b><span>'+esc(count?count+' to review':'Maintenance, warranties and vehicle costs')+'</span></button>'
}
function hgRelated(m){
 const t=({home:'Maintenance',vehicles:'Garage',assets:'Inventory',smart:'Inventory',utilities:'Utilities'})[m];
 return '<div class="hg-strip"><b>Home & garage</b>'+hgNav(t,t==='Utilities'?'Usage trends':t)+(m==='vehicles'?hgNav('Compare','Compare costs'):m==='smart'?hgNew('smart','Add smart device'):'')+'</div>'
}
function hgPage(){
 const tools=({'Overview':hgBtn('Seasonal checklist','bundle')+hgNew('plan','+ Maintenance','','primary'),Maintenance:hgBtn('Seasonal checklist','bundle')+hgNew('plan','+ Plan task','','primary'),Inventory:hgNew('smart','+ Smart device')+hgNew('asset','+ Add item','','primary'),Utilities:pnav('Bills','utilities')+hgNew('utility','+ Log usage','','primary'),Garage:hgNew('vehicle','+ Add vehicle','','primary'),Compare:hgNew('scenario','+ Add option','','primary')})[hgTab];
 const head=intro('Home & garage','Plan upkeep, check usage and track what your vehicles cost.',tools,'Household adults');
 return '<div class="hg-page">'+head+'<nav class="hg-tabs" aria-label="Home and garage">'+hgTabs.map(k=>hgNav(k,k,k===hgTab?'hg-on':'')).join('')+'</nav>'+({Overview:hgHome,Maintenance:hgMaintenance,Inventory:hgInventory,Utilities:hgUtilities,Garage:hgGarage,Compare:hgCompare})[hgTab]()+'</div>'
}
function hgArtwork(){
 return '<svg class="hg-scene" aria-hidden="true" viewBox="0 0 380 184" fill="none"><circle cx="267" cy="77" r="67" fill="#f5cb7b"/><path fill="#5b9981" d="M0 179Q56 64 190 101T380 61v123H0"/><path fill="#34765f" d="M0 179q82-77 221-46t159-17v68H0"/><g fill="#194c42"><path d="M330 111l21-66 22 66h-9l15 30h-54l14-30zM45 109l15-53 20 53H70l15 28H35l15-28z"/><rect x="55" y="121" width="8" height="33"/><rect x="348" y="122" width="9" height="33"/></g><path fill="#fff2d9" d="M81 87l62-56 62 56v66H81z"/><path d="M73 91l70-65 70 65" stroke="#162f32" stroke-width="10" stroke-linejoin="round"/><path d="M101 95h24v26h-24zM134 60h18v18h-18z" fill="#e5a450"/><path d="M113 95v26m-12-13h24" stroke="#fff2d9" stroke-width="3"/><path fill="#28634f" d="M142 97h31v56h-31z"/><circle cx="164" cy="125" r="2" fill="#ffe5aa"/><path fill="#dfdac3" d="M191 87h114v66H191z"/><path fill="#173e39" d="M178 91l12-27h106l18 27z"/><path fill="#86ad99" d="M206 100h84v53h-84z"/><path stroke="#d0e2cf" stroke-width="3" d="M211 110h73m-73 10h73m-73 10h73"/><path stroke="#173e39" stroke-width="5" stroke-linecap="round" d="M34 154h293"/><path d="M224 147l23-29h43l24 22 20 6 4 16H201v-12z" fill="#f7b875"/><path d="M252 124h16v15h-29zm22 0h13l16 15h-29z" fill="#244944"/><path d="M201 156h137" stroke="#df8951" stroke-width="4"/><circle cx="228" cy="162" r="13" fill="#162f32"/><circle cx="310" cy="162" r="13" fill="#162f32"/><circle cx="228" cy="162" r="5" fill="#dbdfce"/><circle cx="310" cy="162" r="5" fill="#dbdfce"/><path d="M47 29q13-12 26 0 13-12 26 0" stroke="#cce4c9" stroke-width="4" stroke-linecap="round"/></svg>'
}
function hgHome(){
 const all=hgEvents(),soon=all.filter(r=>r.due<=dateOffset(r.remind)),overdue=soon.filter(x=>x.due<today()).length;
 const assets=hgList('asset'),cars=hgList('vehicle'),plans=hgList('plan');
 const legacy=sorted(state.records.filter(x=>['home','assets','smart','vehicles','utilities'].includes(x.module)&&!done(x)));
 const hero='<section class="hg-hero"><div><div class="hg-eyebrow">'+esc(hgSeason(today())+' · '+finLabel(today().slice(0,7)))+'</div><h2>'+esc(soon.length?soon.length+(soon.length===1?' item needs attention':' items need attention'):'Your upkeep at a glance')+'</h2>'+hgStats([[ 'Overdue',overdue],['Items',assets.length],['Vehicles',cars.length]])+'</div>'+hgArtwork()+'</section>';
 const calendar=hgCard('Coming up',all.slice(0,6).map(hgEventRow).join('')||hgHint('Plan a task or add a warranty or lease date to see your next deadlines.'),pnav('Calendar','calendar','subtle'));
 const older=hgCard('Other household records',legacy.slice(0,5).map(task).join('')||hgHint('Existing tasks, assets and unpaid utility bills will appear here.'),hgBtn('Sections','sections','','subtle'));
 const insights=[];
 for(const x of assets){
  if(x.warranty&&x.warranty>=today()&&x.warranty<=dateOffset(30))insights.push(hgLine(x.title,'Warranty ends '+formatDate(x.warranty)+'. Check for unresolved repairs.',hgView(x)));
  const repairs=hgList('service').filter(t=>t.target===x.id&&t.date>=dateOffset(-365));
  if(repairs.length>=2)insights.push(hgLine(x.title,repairs.length+' logged visits in 12 months. Review repair costs and warranty coverage.',hgView(x)))
 }
 for(const v of cars){
  const l=hgLease(v,hgAll());
  if(l?.over>0)insights.push(hgLine(v.title,hgDist(l.over)+' projected over the lease allowance.',hgBtn('Check','car',v.id)));
  if(v.end&&v.end>=today()&&v.end<=dateOffset(90))insights.push(hgLine(v.title,'Plan an inspection and return documents.',hgBtn('Checklist','return',v.id)))
 }
 for(const tool of hgTools){
  const t=hgTrend(hgAll(),tool);
  if(t.change>=20)insights.push(hgLine(tool,hgNum(t.change)+'% higher usage than the previous month. Check the billing period and meter.',hgBtn('Review','utility',tool)))
 }
 const shortcuts=[['Maintenance','Seasonal tasks & service history','home'],['Inventory','Assets, devices & warranties','assets'],['Utilities','Water, power & gas usage','utilities'],['Garage','Mileage, charging & tires','vehicles'],['Compare','Vehicle ownership costs','reports']];
 const explore=hgCard('Plan by area',shortcuts.map(([k,msg,icon])=>'<button class="hg-jump" type="button" data-action="hg-tab" data-id="'+k+'"><span class="hg-icon">'+lineIcon(icon)+'</span><span><b>'+k+'</b><small>'+msg+'</small></span></button>').join(''));
 const archived=hgAll().filter(x=>x.archived&&!x.finished);
 const archive=archived.length?'<details class="card hg-card"><summary>Archived entries ('+archived.length+')</summary>'+hgRows(archived,'')+'</details>':'';
 return hero+hgGrid(calendar+older+archive,explore+hgCard('Worth checking',insights.join('')||hgHint(plans.length?'No current flags for usage increases, repeat repairs or lease overages.':'Review seasonal suggestions for HVAC, alarms and Canadian winters. Choose your own dates and intervals.')) )
}
function hgMaintenance(){
 const plans=hgList('plan'),log=hgList('service').sort((a,b)=>b.date.localeCompare(a.date));
 const providers=hgList('provider');
 const active=plans.filter(x=>hgStatus==='All'||(hgStatus==='Vehicle')===(hgGet(x.target)?.kind==='vehicle')).sort((a,b)=>(hgDue(a)||'9999').localeCompare(hgDue(b)||'9999'));
 const open=hgCard('Maintenance plans',active.map(x=>{
  const d=hgDue(x);
  return '<div class="hg-block">'+(d&&d<=dateOffset(x.lead)?hgTag(d<today()?'Overdue':d===today()?'Due today':'Due soon',d<today()?'red':'gold'):'')+hgRow(x)+hgActions(hgBtn('Log completion','finish',x.id),hgBtn('Edit','edit',x.id,'subtle'))+'</div>'
 }).join('')||hgHint('Add a plan or choose tasks from the seasonal checklist.'),hgFilter('status','Filter maintenance',['All','Home','Vehicle'],hgStatus));
 const history=hgCard('Service history',hgHint('Costs are for your records. Log actual payments in Expenses only once.')+hgRows(log,'Completed tasks and one-off repairs appear here.'),hgNew('service','+ Log work'));
 const costs=log.filter(x=>x.date>=dateOffset(-365)),spent=hgSum(costs,'cost');
 const summary=hgCard('Past 12 months',hgStats([['Service visits',costs.length],['Known costs',hgCash(spent)]])+hgHint(costs.filter(x=>x.cost==null).length+' visits without a recorded cost.'));
 return hgGrid(open+history,summary+hgCard('Contractors',hgRows(providers,'Save a trusted contact, then link them to a repair or a planned visit.'),hgNew('provider','+ Contact'))+hgCard('Existing lists',hgActions(pnav('Home tasks','home'),pnav('Vehicle tasks','vehicles'),pnav('Expenses','expenses'))))
}
function hgFiltered(){
 return hgList('asset').filter(x=>hgMatches(x,hgFind)&&(!hgType||x.type===hgType||hgType==='Ending soon'&&x.warranty&&x.warranty>=today()&&x.warranty<=dateOffset(30)||hgType==='Expired'&&x.warranty&&x.warranty<today()))
}
function hgInventory(){
 const list=hgList('asset'),w=list.filter(x=>x.warranty&&x.warranty>=today());
 const filter='<div class="hg-tools"><input id="hg-find" type="search" value="'+esc(hgFind)+'" placeholder="Find by name, room or model" aria-label="Search inventory">'+hgSelect('type','Filter inventory',[['','All items'],...[...hgTypes,'Ending soon','Expired'].map(k=>[k,k])],hgType)+'</div>';
 return hgGrid(hgCard('Your items',filter+'<div id="hg-found">'+hgRows(hgFiltered(),'No matching items. Add an appliance, valuable or smart device.')+'</div>'),hgCard('Warranty watch',hgStats([['Active',w.length],['Ends in 30 days',w.filter(x=>x.warranty<=dateOffset(30)).length]])+hgRows(w.sort((a,b)=>a.warranty.localeCompare(b.warranty)).slice(0,4),'Add an end date for a 30-day reminder.'))+hgCard('Purchase records',hgPair('Recorded prices',hgCash(hgSum(list,'cost')))+hgHint('Open an item to log repairs and attach receipts or photos through Family documents. Smart device tracking is manual.')+hgActions(pnav('Assets & warranties','assets'),pnav('Smart home','smart'))))
}
function hgUtilities(){
 const t=hgTrend(hgAll(),hgTool),u=hgUnits[hgTool],x=t.last;
 const series=x?Array.from({length:6},(_,i)=>hgLater(x.month+'-01',i-5).slice(0,7)):[];
 const max=Math.max(1,...t.list.filter(r=>series.includes(r.month)).map(r=>r.usage));
 const chart='<div class="hg-chart">'+series.map(m=>{
  const r=t.list.find(y=>y.month===m);
  return '<div><strong>'+esc(r?hgNum(r.usage,3):'—')+'</strong><span><i style="height:'+(r?r.usage/max*100:0)+'%"></i></span><small>'+esc(finLabel(m,'short').split(' ')[0])+'</small></div>'
 }).join('')+'</div>';
 const control=hgActions(...hgTools.map(k=>hgBtn(k,'utility',k,hgTool===k?'hg-on':'')));
 const usage=hgCard(hgTool+' · '+u,control+(x?chart+hgHint('Six months ending '+finLabel(x.month)+'. A dash means no reading.')+hgPair('Change from prior month',t.change==null?'Unavailable':(t.change>0?'+':'')+hgNum(t.change)+'%')+hgPair('Latest cost per '+u,t.rate==null?'—':finCur()+' '+hgNum(t.rate,4))+hgHint('Average includes all recorded fees. Compare similar billing periods.'):hgHint('Enter monthly consumption in '+u+' from a bill. Use the consumption shown on your bill.')));
 const bills=state.records.filter(r=>r.module==='utilities');
 return hgGrid(usage+hgCard('Monthly history',hgRows(t.list.slice().reverse(),'Monthly usage entries will appear here.')),hgCard('Usage & spending',hgHint('Usage logs are independent of payment history. Record each payment once in Utilities. Home charging may already be included in your electricity bill.')+hgActions(hgNew('utility','Log '+hgTool.toLowerCase()),pnav('Utility bills','utilities')))+hgCard('Existing bills',sorted(bills.filter(r=>!done(r))).slice(0,5).map(task).join('')||hgHint('No open utility bills.'),button('+ Bill','add','data-module="utilities"')))
}
