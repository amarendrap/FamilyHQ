// Household calendar dates, independent of the browser's time zone.
const wpDate=(s,n)=>new Date(Date.parse(s)+86400000*n).toISOString().slice(0,10);
const wpDates=s=>Array.from({length:7},(_,i)=>wpDate(s,i));
function wpOccurs(x,date){
 if(!x.due||x.status==='Cancelled'||x.due>date)return false;
 if(x.due===date)return true;
 if(['Done','Paid'].includes(x.status))return false;
 const d=new Date(date+'T12:00Z');
 if(x.repeat==='Daily')return true;
 if(x.repeat==='Weekdays')return d.getUTCDay()>0&&d.getUTCDay()<6;
 if(x.repeat==='Weekly')return (Date.parse(date)-Date.parse(x.due))%604800000===0;
 if(x.repeat==='Monthly'||x.repeat==='Yearly'&&date.slice(5,7)===x.due.slice(5,7)){
  const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  return Number(date.slice(8))===Math.min(last,Number(x.anchor||x.due.slice(8)))
 }
 return false
}
const wpIsOpen=x=>!['Cancelled','Done','Paid'].includes(x.status);
const wpRecords=rows=>rows.filter(x=>!x.trashed&&(x.module==='meals'||x.module==='groceries'));
function wpVersion(rows){
 return JSON.stringify(wpRecords(rows).map(r=>[r.id,r.updatedAt]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0))
}
const wpSlots=['Dinner','Lunch','Breakfast'],wpTime={Dinner:'18:30',Lunch:'12:00',Breakfast:'07:30'};
const wpDiets=['Vegetarian','Egg-free vegetarian','Plant-based','All recipes'];
const wpModes=['Balanced','Lowest cost','Use pantry first'];
