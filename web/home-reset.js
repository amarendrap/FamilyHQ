// Family HQ 5.1 — existing routine records remain the source of truth.
const hrPrefix='Home reset: ';
const hrZones=['Daily reset','Kitchen','Bedrooms','Closets','Bathrooms','Living room','Laundry','Home office','Garage & car','Digital','Donations'];
const hrTemplates=[
 ['Daily reset','Morning reset','Make beds and put away personal items.',5,'Daily',null,'07:30'],
 ['Daily reset','Evening kitchen reset','Wash dishes, clear counters and empty the sink.',10,'Daily',null,'20:00'],
 ['Daily reset','10-minute family tidy','Return items to their homes and clear the entryway.',10,'Daily',null,'20:30'],
 ['Daily reset','Prepare tomorrow','Check the calendar, pack bags and prepare clothes.',5,'Daily',null,'21:00'],
 ['Bathrooms','Bathroom reset','Clean sink, toilet, mirror and replace towels as needed.',15,'Weekly',1],
 ['Kitchen','Fridge and pantry reset','Check food condition and dates; plan meals and remove spoiled food.',20,'Weekly',2],
 ['Bedrooms','Bedroom reset','Change bedding as needed and clear nightstands.',20,'Weekly',3],
 ['Living room','Living room reset','Clear surfaces, vacuum and put remotes and blankets away.',15,'Weekly',4],
 ['Home office','Paperwork reset','File important documents; shred only records no longer needed.',15,'Weekly',5],
 ['Garage & car','Garage and car reset','Put tools and sports equipment away; remove loose items from the car.',20,'Weekly',6],
 ['Daily reset','Sunday family planning','Review the coming week, meal plan, priorities and responsibilities.',20,'Weekly',0],
 ['Kitchen','Declutter cookware','Review duplicate pots, utensils and appliances; keep what the family uses.',15,'None'],
 ['Kitchen','Match food containers','Match lids, recycle accepted damaged containers and organize cupboards.',15,'None'],
 ['Kitchen','Declutter one drawer','Sort essentials, relocate stray items and clean the drawer.',10,'None'],
 ['Bedrooms','Clear bedside tables','Keep only useful daily essentials; relocate remaining items.',10,'None'],
 ['Bedrooms','Under-bed review','Sort stored items without discarding anyone else’s belongings.',15,'None'],
 ['Closets','Review clothing','Set aside unworn clothing for a family-approved donation.',20,'None'],
 ['Closets','Organize shoes and coats','Keep seasonal essentials; review duplicates with their owners.',15,'None'],
 ['Bathrooms','Sort toiletries','Remove empty containers; return unwanted medicines to a pharmacy.',15,'None'],
 ['Living room','Clear one surface','Return books, remotes and decorations to suitable homes.',10,'None'],
 ['Laundry','Laundry reset','Fold and put away clean laundry; review empty supplies.',15,'Weekly',3],
 ['Laundry','Sort unmatched socks','Check for matches before recycling worn textiles where accepted.',10,'None'],
 ['Home office','Organize cables','Label useful cables and recycle unwanted electronics through an approved program.',15,'None'],
 ['Garage & car','Review duplicate tools','Decide what to keep, repair, sell or donate.',15,'None'],
 ['Garage & car','Review household hazardous waste','Set aside paint and chemicals for an approved municipal disposal program.',15,'None'],
 ['Digital','Digital photo review','Back up important photos before removing confirmed duplicates.',15,'Weekly',5],
 ['Digital','Apps and notifications','Review unused apps and notification settings; avoid deleting important data.',10,'Monthly'],
 ['Digital','Document backup check','Verify important files are backed up and can be recovered.',15,'Monthly'],
 ['Donations','Donation box review','Ask owners before donating; separate suitable items and plan a drop-off.',15,'Monthly'],
 ['Donations','Review items to sell or donate','Decide what to keep, sell, donate or recycle; record the next action.',15,'None']
];
let hrZone='All',hrStatus='Open',hrTab='Tasks';
function hrRecords(){return (state.records||[]).filter(r=>r.module==='routines'&&(r.category||'').startsWith(hrPrefix))}
function hrDate(weekday,day=today()){
 if(weekday==null)return day;
 const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+(weekday-d.getUTCDay()+7)%7);return d.toISOString().slice(0,10)
}
function hrPreset(template,day=today()){
 const [zone,title,description,duration,repeat,weekday,time]=template;
 return {module:'routines',title,description,category:hrPrefix+zone,duration:String(duration),repeat,due:hrDate(weekday,day),time:time||'',status:'Planned',priority:'Normal',remind:'0'}
}
function hrMetrics(records,activity,day){
 const ids=new Set(records.map(r=>r.id)),from=new Date(day+'T12:00:00Z');from.setUTCDate(from.getUTCDate()-6);
 const week=from.toISOString().slice(0,10);
 return {open:records.filter(r=>!done(r)).length,late:records.filter(r=>!done(r)&&r.due&&r.due<day).length,today:records.filter(r=>!done(r)&&r.due===day).length,completed:activity.filter(a=>ids.has(a.record_id)&&a.action==='completed'&&a.day>=week&&a.day<=day).length}
}
function hrStrip(){
 if(!allowed('routines'))return '';
 const m=hrMetrics(hrRecords(),state.activity||[],today());
 return '<section class="card hr-strip"><div><h2>Home &amp; life reset</h2><p class="small">'+m.open+' open · '+m.completed+' completions in the last 7 days</p></div>'+pnav('Open home reset','home-reset')+'</section>'
}
function hrView(){
 const list=hrRecords(),m=hrMetrics(list,state.activity||[],today()),can=writable('routines');
 const tabs=['Tasks','Room checklist','Weekly plan','Donation tracker'];
 const tabHtml='<div class="tabs hr-tabs">'+tabs.map((t,i)=>button(t,'hr-tab','data-index="'+i+'" aria-pressed="'+(t===hrTab)+'"',t===hrTab?'active':'')).join('')+'</div>';
 const metrics='<div class="hr-stats">'+[['Open tasks',m.open],['Due today',m.today],['Overdue',m.late],['Completed · 7 days',m.completed]].map(([l,n])=>'<section class="card"><span class="small">'+l+'</span><strong>'+n+'</strong></section>').join('')+'</div>';
 const items=hrTab==='Donation tracker'?list.filter(r=>r.category===hrPrefix+'Donations'):list;
 const chips='<div class="hr-chips">'+['All',...hrZones].map((z,i)=>button(esc(z),'hr-zone','data-index="'+i+'" aria-pressed="'+(z===hrZone)+'"',z===hrZone?'active':'')).join('')+'</div>';
 const statuses='<div class="tabs">'+['Open','Completed','All'].map((s,i)=>button(s,'hr-status','data-index="'+i+'" aria-pressed="'+(s===hrStatus)+'"',s===hrStatus?'active':'')).join('')+'</div>';
 const filtered=sorted(items.filter(r=>(hrTab==='Donation tracker'||hrZone==='All'||r.category===hrPrefix+hrZone)&&(hrStatus==='All'||(hrStatus==='Completed'?r.status==='Done':!done(r)))));
 const history=(state.activity||[]).filter(a=>a.action==='completed'&&items.some(r=>r.id===a.record_id&&(hrTab==='Donation tracker'||hrZone==='All'||r.category===hrPrefix+hrZone))).slice(0,20);
 const historyPanel=hrStatus==='Completed'?'<section class="card"><h2>Recent completion history</h2>'+(history.map(a=>{const r=items.find(r=>r.id===a.record_id);return '<div class="task"><div class="info"><b>'+esc(r.title)+'</b><div class="meta">'+esc(formatDate(a.day))+' · '+esc(r.category.slice(hrPrefix.length))+'</div></div><span class="pill">Completed</span></div>'}).join('')||'<p class="small">No completion history yet.</p>')+'</section>':'';
 const cards=filtered.map(r=>'<div class="hr-record"><div class="small hr-zone">'+esc(r.category.slice(hrPrefix.length))+(r.repeat!=='None'?' · '+esc(r.repeat):'')+'</div>'+task(r)+(r.description?'<p class="small hr-note">'+esc(r.description)+'</p>':'')+'</div>').join('');
 const row=(t,i)=>{
  const existing=list.find(r=>r.title===t[1]&&r.category===hrPrefix+t[0]&&r.status!=='Cancelled');
  return '<div class="hr-template"><div><b>'+esc(t[1])+'</b><p class="small">'+esc(t[2])+'</p><span class="small">'+t[3]+' min · '+(t[4]==='None'?'One-time':esc(t[4]))+'</span></div>'+(existing?button('View','edit','data-id="'+esc(existing.id)+'"'):can?button('Plan','hr-plan','data-index="'+i+'"','primary'):'')+'</div>'
 };
 let body='';
 if(hrTab==='Tasks'||hrTab==='Donation tracker'){
  body=(hrTab==='Tasks'?chips:'<p class="muted">Track items or boxes you plan to donate, sell or recycle. Mark a task complete after it has left the household.</p>')+statuses+'<section class="card"><div class="card-head"><h2>'+ (hrTab==='Donation tracker'?'Donation & sale tasks':'Your home reset tasks')+'</h2>'+(can?button(hrTab==='Donation tracker'?'Add item':'Add task','hr-add','','primary'):'')+'</div>'+(cards||'<div class="empty"><strong>No matching tasks</strong><p>Choose a room checklist or weekly plan to get started.</p></div>')+'</section>';
  body+=historyPanel;
  if(hrTab==='Donation tracker')body+='<section class="card"><h2>Donation ideas</h2>'+hrTemplates.map((t,i)=>t[0]==='Donations'?row(t,i):'').join('')+'</section>';
 }else if(hrTab==='Room checklist'){
  body=chips+'<div class="hr-grid">'+hrZones.filter(z=>hrZone==='All'||z===hrZone).map(z=>'<section class="card"><div class="card-head"><h2>'+esc(z)+'</h2></div>'+hrTemplates.map((t,i)=>t[0]===z?row(t,i):'').join('')+'</section>').join('')+'</div>'
 }else{
  body='<section class="card"><h2>Daily baseline</h2>'+hrTemplates.map((t,i)=>t[4]==='Daily'?row(t,i):'').join('')+'</section><div class="hr-grid">'+[1,2,3,4,5,6,0].map(d=>'<section class="card"><h2>'+['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d]+'</h2><p class="small">Next '+esc(formatDate(hrDate(d)))+'</p>'+hrTemplates.map((t,i)=>t[4]==='Weekly'&&t[5]===d&&i<11?row(t,i):'').join('')+'</section>').join('')+'</div>'
 }
 return intro('Home & life reset','A little organization each day. Plan room-by-room tasks, repeat routines and track donations.',can?button('Add custom task','hr-add','','primary'):'','Home organization')+metrics+tabHtml+body+'<p class="small hr-footer">Tasks are saved as Family HQ routines. Assign or rotate responsibilities, set reminders and edit schedules before saving. Recurring tasks advance when completed; no tasks are added without your review.</p>'
}
function hrAction(action,el){
 if(!allowed('routines'))return;
 const i=Number(el.dataset.index);
 if(action==='tab'){hrTab=['Tasks','Room checklist','Weekly plan','Donation tracker'][i]||'Tasks';hrZone='All';hrStatus='Open';draw();return}
 if(action==='zone'){hrZone=['All',...hrZones][i]||'All';draw();return}
 if(action==='status'){hrStatus=['Open','Completed','All'][i]||'Open';draw();return}
 if(!writable('routines'))return;
 if(action==='plan'&&hrTemplates[i]){editForm('routines',null,hrPreset(hrTemplates[i]));return}
 if(action==='add'){editForm('routines',null,{category:hrPrefix+(hrTab==='Donation tracker'?'Donations':hrZone==='All'?'Daily reset':hrZone),due:today(),duration:'15',repeat:'None'});}
}
