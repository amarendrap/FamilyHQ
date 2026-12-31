const hgVehicle=()=>hgList('vehicle').find(v=>v.id===hgCar)||hgList('vehicle')[0];
const hgPlug=x=>x&&['EV','Plug-in hybrid'].includes(x.mode);
const hgHorizon=()=>hgList('horizon')[0]||{...hgDefaults,cap:finCur()==='CAD'?hgDefaults.cap:null};
function hgLeaseView(v){
 const p=hgLease(v,hgAll());
 if(!v.end)return hgCard('Lease tracking',hgHint('For a leased vehicle, add your actual contract dates, starting odometer and total distance allowance.'),hgBtn('Edit vehicle','edit',v.id));
 let body=hgPair('Return date',formatDate(v.end))+hgPair('Contract allowance',hgDist(v.limit));
 if(p){
  const above=p.over>0;
  body+=hgBar(p.used/v.limit*100)+hgPair('Used through '+formatDate(p.last.date),hgDist(p.used))+hgPair(p.left<0?'Already over':'Remaining',hgDist(Math.abs(p.left)))+
   hgPair('Pace per year',hgDist(p.annual))+hgPair('Remaining per month',hgDist(p.safe))+
   '<div class="hg-result '+(above?'hg-warn':'')+'">'+hgPair('Projected lease distance',hgDist(p.projected))+
   (p.over!=null?hgPair('Projected excess',hgDist(p.over)):'')+(above?hgPair('Estimated excess charge',p.fee==null?'Rate needed':hgCash(p.fee)):'')+'</div>'+
   hgHint('Estimate from the lease start through your latest reading. Assumes steady daily driving. Monthly allowance uses an average month. Enter the contract rate including any applicable taxes.')
 }else body+=hgHint('Enter a dated odometer after the lease start to see the projected distance and possible excess charge.');
 return hgCard('Lease forecast',body+hgActions(hgBtn('Return checklist','return',v.id),hgNav('Compare','Plan replacement')),hgBtn('Terms','edit',v.id,'subtle'))
}
function hgCharging(v,stats){
 const a=stats;
 return hgCard('Charging costs',hgStats([['Total logged',hgCash(a.total)],['Energy',hgNum(a.energy,2)+' kWh']])+hgPair('At home',hgCash(a.home))+hgPair('Away from home',hgCash(a.total-a.home))+
 '<div class="hg-result">'+hgPair('Cost per 100 km',hgCash(a.per100))+hgPair('kWh per 100 km',hgNum(a.energy100,2))+'</div>'+
 hgHint(a.per100==null?'Add two end-of-day odometers showing distance driven and at least one charging session between them.':a.matched+(a.matched===1?' session over ':' sessions over ')+hgDist(a.km)+' from the end of '+formatDate(a.first.date)+' through '+formatDate(a.last.date)+'. Estimates depend on complete logs and similar starting and ending charge levels.')+hgHint('For analysis only. Avoid counting home charging again in Expenses.'),hgNew('charge','+ Charge',v.id))
}
function hgGarage(){
 const cars=hgList('vehicle'),v=hgVehicle();
 const setup=hgCard('Your first vehicle',hgHint('Save a vehicle, then track mileage, maintenance, charging and lease dates. The Equinox shortcut fills in the model and powertrain only.')+hgActions(hgBtn('Set up Equinox EV','equinox','','primary'),hgNew('vehicle','Other vehicle')));
 if(!v)return hgGrid(setup+hgCard('Existing vehicle tasks',hgExisting(),pnav('All tasks','vehicles')),hgCard('Plan your next vehicle',hgHint('Compare ownership costs using your own prices, energy use, driving distance and resale estimates.')+hgNav('Compare','Compare vehicles')));
 const mine=hgAll().filter(x=>!x.archived&&x.target===v.id),last=hgOdos(v,hgAll()).at(-1),stats=hgEnergy(v,hgAll());
 const selector=hgSelect('car','Select vehicle',cars.map(x=>[x.id,x.title]),v.id);
 const info='<section class="hg-hero hg-car"><div><div class="hg-eyebrow">'+esc(v.mode+(v.end?' · Leased':''))+'</div><h2>'+esc(v.title)+'</h2>'+hgStats([['Last odometer',last?hgDist(last.km):'—'],['Reading date',last?formatDate(last.date):'—']])+'</div>'+hgArtwork()+'</section>';
 const range=hgCard('Seasonal range',stats.seasons.map(s=>hgPair(s.name+' · '+s.n+' readings',hgDist(s.avg))).join('')+hgHint('Seasonal averages use your logged full-charge range estimates. Driving conditions affect range.'));
 const actions=hgActions(hgNew('meter','+ Odometer',v.id,'primary'),hgPlug(v)?hgNew('charge','+ Charge',v.id):'',hgNew('plan','+ Service reminder',v.id),hgView(v,'Vehicle details'));
 const list=mine.filter(x=>['meter','charge','service'].includes(x.kind)).sort((a,b)=>b.date.localeCompare(a.date));
 const tire=hgCard('Maintenance & tires',hgPair('Tires',v.tires||'Unspecified')+hgPair('Storage',v.storage||'Unspecified')+hgRows(mine.filter(x=>x.kind==='plan'),'Schedule service by date or kilometres, whichever comes first.')+hgActions(hgBtn('Seasonal checklist','bundle',v.id),hgNew('service','Log service',v.id)),hgBtn('Edit','edit',v.id,'subtle'));
 return '<div class="hg-tools">'+selector+actions+'</div>'+info+hgGrid(hgLeaseView(v)+(hgPlug(v)?hgCharging(v,stats):'')+hgCard('Vehicle history',hgRows(list,'Log readings, visits or charging sessions to build a history.')),tire+(hgPlug(v)?range:'')+hgCard('Existing vehicle tasks',hgExisting(),pnav('All tasks','vehicles')))
}
function hgExisting(){
 return sorted(state.records.filter(x=>x.module==='vehicles'&&!done(x))).map(task).join('')||hgHint('No open vehicle tasks.')
}
function hgCompare(){
 const h=hgHorizon(),list=hgList('scenario').map(x=>({x,...hgOwnership(x,h)})).sort((a,b)=>b.total-a.total).reverse();
 const horizon=hgCard('Comparison settings',hgStats([['Target date',finLabel(h.month,'short')],['Annual distance',hgDist(h.km)],['Ownership',h.years+' years'],['Minimum seats',h.seats],['All-in ceiling',hgCash(h.cap)]])+hgHint((!h.id?'Editable planning assumptions. ':'')+'Use '+finCur()+' for all figures. Include taxes and fees in the price, before trade-in. Update resale and total interest on each option if you change the term.'),hgBtn('Change','horizon'));
 const high=Math.max(1,...list.map(r=>r.total)),best=list.find(r=>r.fits);
 const rank=hgCard(h.years+'-year ownership cost',list.map(r=>{
  const x=r.x;
  return '<div class="hg-block"><div class="hg-head"><b>'+esc(x.title)+'</b><b>'+esc(hgCash(r.total))+'</b></div>'+hgBar(100*r.total/high)+
   hgActions(hgTag(x.mode),hgTag(x.seats+' seats'),hgTag(h.cap==null?'Set price ceiling':r===best?'Lowest cost within limits':r.fits?'Within limits':hgJoin(x.seats<h.seats?'Too few seats':'',x.price>h.cap?'Over price limit':''),r.fits?'':'gold'),hgView(x,'Assumptions'))+'</div>'
 }).join('')||hgHint('Add an EV, hybrid, plug-in hybrid or gas model. Enter estimates from your own quotes. No prices are assumed.'),hgNew('scenario','+ Option'));
 const details=list.length?hgCard('Side by side','<div class="hg-scroll" tabindex="0" role="region" aria-label="Ownership cost comparison"><table><thead><tr><th scope="col">Cost</th>'+list.map(r=>'<th scope="col">'+esc(r.x.title)+'</th>').join('')+'</tr></thead><tbody>'+
 [['Purchase price',r=>r.x.price],['Resale value',r=>r.x.resale],['Interest',r=>r.x.interest],['Electricity / year',r=>r.electricity],['Fuel / year',r=>r.fuel],['Insurance / year',r=>r.x.insurance],['Service / year',r=>r.x.upkeep],['Ownership total',r=>r.total],['Average / month',r=>r.monthly],['Per 100 km',r=>r.per100]].map(([k,f])=>'<tr><th scope="row">'+k+'</th>'+list.map(r=>'<td>'+esc(hgCash(f(r)))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+hgHint('Purchase plus interest and running costs, less resale. Prices held constant. Plug-in hybrid kilometres are split by electric share. Monthly cost averages the whole ownership period.')):'';
 return '<div class="hg-stack">'+horizon+rank+details+'</div>'
}
