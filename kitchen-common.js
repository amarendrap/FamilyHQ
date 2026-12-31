// The same quantity and date rules run in the browser preview and the worker.
// Quantities are whole grams, millilitres or counts. A pack never equals a piece.
const kitchenUnits=['g','kg','ml','L','pieces','slices','packs','cans'];
const kitchenPlaces=['Pantry','Fridge','Freezer','Other'];
const foodKey=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
const pantryKey=x=>JSON.stringify([foodKey(x.name),x.unit]);
const kitchenScale=u=>['kg','L'].includes(u)?1000:1;
function foodLine(name,value,unit,zero=false){
 if(typeof name!=='string'||!foodKey(name)||name.length>100||!kitchenUnits.includes(unit))return null;
 if(!['string','number'].includes(typeof value)||!/^\d{1,8}(\.\d{1,3})?$/.test(String(value)))return null;
 const raw=Number(value)*kitchenScale(unit),qty=Math.round(raw);
 if(Math.abs(raw-qty)>1e-6||qty>99999999||qty<(zero?0:1))return null;
 return {name:name.trim().replace(/\s+/g,' '),qty,unit:unit==='kg'?'g':unit==='L'?'ml':unit}
}
function parseFood(name,str){
 const m=String(str||'').trim().match(/^(\d+(?:\.\d{1,3})?)\s*(kg|g|ml|l|pieces?|pcs?|slices?|packs?|cans?)?$/i);
 if(!m)return null;
 const raw=(m[2]||'pieces').toLowerCase(),u=({l:'L',piece:'pieces',pcs:'pieces',pc:'pieces',slice:'slices',pack:'packs',can:'cans'})[raw]||raw;
 return foodLine(name,m[1],u)
}
function foodQty(n,u){return n+' '+(n===1&&u.endsWith('s')?u.slice(0,-1):u)}
function pantryLots(items,at){
 return items.filter(x=>x.kind==='stock'&&!x.archived&&x.qty>0&&(!x.expires||x.expires>=at)).map(x=>({...x})).sort((a,b)=>(a.expires||'9999').localeCompare(b.expires||'9999')||a.id.localeCompare(b.id))
}
function useLots(lots,line,date){
 let remaining=line.qty;
 const used=[];
 for(const x of lots){
  if(!remaining)break;
  if(!x.qty||pantryKey(line)!==pantryKey(x)||x.expires&&x.expires<date)continue;
  const n=Math.min(remaining,x.qty);x.qty-=n;remaining-=n;used.push({id:x.id,quantity:n})
 }
 return {remaining,used}
}
function mealNeeds(days,items,at){
 const lots=pantryLots(items,at),byKey=new Map();
 for(const meal of days.slice().sort((a,b)=>a.date.localeCompare(b.date))){
  for(const line of meal.lines){
   const key=pantryKey(line),{remaining}=useLots(lots,line,meal.date);
   const need=byKey.get(key)||{name:line.name,unit:line.unit,qty:0,stock:0,missing:0};
   need.qty+=line.qty;need.missing+=remaining;need.stock+=line.qty-remaining;byKey.set(key,need)
  }
 }
 return [...byKey.values()]
}
