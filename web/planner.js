
const glyphs={
 security:'M12 2L3 6V11Q3 18 12 22Q21 18 21 11V6ZM8 12L11 15L16 9',
 health:'M3 13C-2 6 6 1 12 7C18 1 26 6 21 13L12 22L5 15M2 12H8L10 9L13 15L15 12H21',
 care:'M2 21V9l10-6 10 6v12M6 21v-9h12v9M7 15h10M7 18h10',
 board:'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM7 8v8m5-8v4m5-4v6',
 automations:'M4 5h16M4 12h16M4 19h16M8 3v4M16 10v4M10 17v4',
 assistant:'M3 4l18 8-18 8 3-8zM6 12h15',
 family:'M3 5h18v16H3zM7 3v4M17 3v4M3 10h18M8 15l3 3 5-5',
 kitchen:'M3 10h18c0 6-4 9-9 9s-9-3-9-9M8 21h8M12 10C8 10 5 7 6 3c4 0 6 3 6 7M12 10C12 5 16 2 20 3c0 3-3 7-8 7',
 pantry:'M4 4h16v16H4zM4 11h16M8 7v1M8 14v2',
 book:'M5 3h14v18H6a2 2 0 0 1-2-2V5q0-2 1-2M4 18h15M9 7h6M9 11h4',
 finance:'M3 8h18M5 8V5l12-2v5M3 8v12h18V8M21 12h-6v4h6M18 14h.2',
 savings:'M5 21h14M12 21v-8C12 8 16 4 22 4c0 6-4 10-10 10M12 16C5 16 2 12 2 7c6 0 10 4 10 9',
 dashboard:'M3 3h7v8H3z M14 3h7v5h-7z M3 15h7v6H3z M14 12h7v9h-7z',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2z M7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m3 0h.1M7 17h2',
 week:'M3 4h18v16H3z M3 9h18M9 9v11M15 9v11M7 2v4M17 2v4',
 routines:'M20 12a8 8 0 1 1-2-5M20 3v5h-5M12 8v5l3 2',
 chores:'M6 4h12q2 0 2 2v15H4V6q0-2 2-2z M9 3h6v3H9zM8 13l3 3 5-6',
 meals:'M3 3v5q0 3 3 3t3-3V3M6 3v18M19 3q-6 3-5 11h5M19 3v18',
 groceries:'M3 8h18l-2 12H5z M7 8c0-7 10-7 10 0M9 12v4m6-4v4',
 trips:'M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2z M9 7V4h6v3M7 7v13M17 7v13M7 21v.5M17 21v.5',
 education:'M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1zM12 6v15M5 9l4 1M5 13l4 1',
 note:'M3 5h18v14H3zM3 6l9 7 9-7',
 voice:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4m-4 0h8',
 drafts:'M11 3q-1 8-9 9 8 1 9 9 1-8 9-9-8-1-9-9zM19 2v5m-2.5-2.5h5',
 reports:'M3 3v18h18M8 16V9m5 7V4m5 12v-5',
 expenses:'M4 6l13-3v4M3 6v13q0 1 2 1h16V7H5q-2 0-1-1 M21 11h-6v5h6M17 13.5h.2',
 utilities:'M14 2 4 14h7l-1 8 10-12h-7z',
 home:'M2 11 12 2l10 9m-17-2v12h14V9m-9 12v-7h4v7',
 vehicles:'M3 12l3-7h12l3 7v7H3zM3 12h18M6 16h2m8 0h2M6 19v2m12-2v2',
 smart:'M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16q3-3 6 0M12 20h.1',
 assets:'M3 7 12 2l9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
 documents:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h6',
 celebrations:'M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9Q3 8 6 4q4-3 6 5 2-8 6-5 3 4-6 5z',
 wellness:'M12 21 4 13C-3 4 7 0 12 7 17 0 27 4 20 13z',
 recovery:'M4 10a8.5 8.5 0 1 1 2 8M4 4v6h6M12 7v6l3 2',
 settings:'M3 6h6m4 0h8M3 18h11m4 0h3M3 12h2m4 0h12M9 4h4v4H9zM5 10h4v4H5zM14 16h4v4h-4z',
 bell:'M5 17h14l-2-4V9a5 5 0 0 0-10 0v4zM10 20q2 3 4 0M12 2v2',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
 check:'M4 12l5 5L20 6'
};
function lineIcon(m,size=20){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${glyphs[m==='schedule'?'calendar':m]||glyphs.check}"/></svg>`}
let weekDay='',whoWeek='',privateDrafts=[],draftReady=false,openTrip='',travelTab='Itinerary',activeDraft=null,planBlock=null,menuData=null;
const pbtn=(s,a,key='',cls='')=>button(s,'plan-'+a,`data-key="${esc(key)}"`,cls);
const pnav=(s,p,cls='')=>button(s,'navigate',`data-page="${p}"`,cls);
const cashAccess=()=>allowed('expenses');
const dayPlus=(s,n)=>{const dt=new Date(s+'T12:00:00Z');dt.setUTCDate(dt.getUTCDate()+n);return dt.toISOString().slice(0,10)};
const weekday=(s,opt='short')=>new Date(s+'T12:00:00').toLocaleDateString('en-CA',{weekday:opt});
const dateLabel=s=>s?weekday(s)+', '+formatDate(s):'No date';
const tmin=t=>t?Number(t.slice(0,2))*60+Number(t.slice(3,5)):0;
const clock=n=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');
const twelve=t=>!t?'Anytime':(Number(t.slice(0,2))%12||12)+t.slice(2)+' '+(Number(t.slice(0,2))<12?'am':'pm');
const pfield=(name,label,value='',type='text',atts='',wide=false)=>`<label class="labelled${wide?' span2':''}"><span>${esc(label)}</span><input name="${name}" type="${type}" value="${esc(value)}" ${atts}></label>`;
const pselect=(name,label,choices,value,wide=false)=>`<label class="labelled${wide?' span2':''}"><span>${esc(label)}</span><select name="${name}">${options(choices,value)}</select></label>`;
const parea=(name,label,value='',n=3,atts='')=>`<label class="labelled span2"><span>${esc(label)}</span><textarea name="${name}" rows="${n}" ${atts}>${esc(value)}</textarea></label>`;
const pform=(type,body,label,more='')=>`<form class="form-grid planform" id="plan-${type}">${body}<div class="span2 inline pend">${more}${submitBtn(label)}</div></form>`;
const personField=(value='',label='Assigned to')=>pfield('assignee',label,value,'text','list="plan-people" maxlength="80" placeholder="Anyone"')+`<datalist id="plan-people">${state.members.map(m=>`<option value="${esc(m.name)}"></option>`).join('')}</datalist>`;
const planTools=[
 ['meals','Plan meals','menu'],['routines','Build routine','routine'],['education','Study help','study'],['trips','Plan a trip','tour'],['note','Write a message','compose'],['voice','Voice & Alexa','voice']
];
function quickTools(){
 if(!writable('routines'))return '';
 return `<div class="shortcuts" aria-label="Planning shortcuts">${planTools.map(([g,label,a])=>`<button class="short sc-${g}" data-action="plan-${a}"><span>${lineIcon(g,23)}</span>${esc(label)}</button>`).join('')}</div>`
}
function moduleExtras(m){
 if(!writable(m))return '';
 const mapp={education:['Study help','study'],meals:['Plan meals','menu'],groceries:['Build from meals','menu'],schedule:['Build a routine','routine'],routines:['Create routine','routine'],smart:['Voice & Alexa','voice'],celebrations:['Write invitation','invite'],trips:['Trip planner','tour']};
 const pair=mapp[m];
 return (pair?pbtn(pair[0],pair[1]):'')+(m==='education'?pbtn('School email','teacher'):'')
}
function groceryTotal(rows){
 if(!cashAccess())return '';
 const counted=rows.filter(x=>x.amount!==''&&x.amount!=null);
 return `<div class="card rpanel"><div class="bar-label"><b>Shopping estimate</b><b>${money(sum(counted))}</b></div><p class="small">${counted.length} of ${rows.length} open items priced. Edit each item’s total to match your store. Use Shopping in Kitchen to stock purchases and optionally record the receipt.</p></div>`
}
function readyToNotify(r,date,time){
 if(done(r)||!r.due)return false;
 if(r.due===date&&r.time)return time>=r.time;
 return r.due<=dateOffset(Number(r.remind||0))
}
function projection(r,d){
 if(!r.due||r.due>d||done(r))return null;
 if(r.due===d)return r;
 let offset=Math.round((Date.parse(d)-Date.parse(r.due))/86400000);
 const weekdays=r.repeat==='Weekdays',dayIndex=new Date(d+'T12:00:00Z').getUTCDay();
 if(weekdays&&(dayIndex===0||dayIndex===6))return null;
 const matches=weekdays||r.repeat==='Daily'||(r.repeat==='Weekly'&&offset%7===0)||
 (['Monthly','Yearly'].includes(r.repeat)&&(r.repeat!=='Yearly'||d.slice(5,7)===r.due.slice(5,7))&&Number(d.slice(8))===Math.min(Number(r.anchor||r.due.slice(8)),new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7),0)).getUTCDate()));
 if(!matches)return null;
 let assignee=r.assignee;
 if(r.rotation){
  const names=r.rotation.split(',').map(x=>x.trim()).filter(Boolean);
  const months=(+d.slice(0,4)- +r.due.slice(0,4))*12 + +d.slice(5,7)- +r.due.slice(5,7);
  const weekStart=(new Date(r.due+'T12:00:00Z').getUTCDay()+6)%7;
  const count={Daily:offset,Weekdays:offset-Math.floor((weekStart+offset)/7)*2,Weekly:offset/7,Monthly:months,Yearly:months/12}[r.repeat];
  if(names.length)assignee=names[(names.indexOf(assignee)+count)%names.length]
 }
 return {...r,due:d,assignee,projected:true}
}
function agendaFor(d,all=false){
 const events=[];
 for(const r of state.records){
  if(done(r)||!['schedule','meals','routines','education','celebrations','trips','home','smart','vehicles','groceries'].includes(r.module))continue;
  const hit=projection(r,d);if(hit)events.push(hit);

 }
 for(const row of fpEvents()){const hit=projection(row,d);if(hit)events.push(hit)}
 const list=events.filter(x=>all||!whoWeek||x.assignee===whoWeek).map(x=>({...x})).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
 for(const [i,x] of list.entries())for(const y of list.slice(i+1)){
  if(x.time&&y.time&&x.assignee?.trim()&&x.assignee.trim().toLowerCase()===y.assignee?.trim().toLowerCase()&&tmin(y.time)<tmin(x.time)+Number(x.duration||1)){x.clash=true;y.clash=true}
 }
 return list
}
function readablePerson(s){return s?`<span class="namechip">${esc(s)}</span>`:''}
function weekView(){
 if(!weekDay)weekDay=today();
 const first=dayPlus(weekDay,-((new Date(weekDay+'T12:00:00Z').getUTCDay()+6)%7));
 const week=Array.from({length:7},(_,i)=>dayPlus(first,i));
 const rows=agendaFor(weekDay),people=[...new Set(state.records.filter(x=>!noShare(x.module)).flatMap(x=>[x.assignee,x.driver,...(x.planSteps||[]).map(t=>t.assignee),...(x.rotation||'').split(','),...(x.tripItems||[]).map(t=>t.person)]).map(s=>s?.trim()).filter(Boolean))];
 const conflict=rows.some(x=>x.clash);
 return intro('Family week','See shared plans, rotating duties and school activities together.',pbtn('Print day','print')+(writable('routines')?pbtn('Build routine','routine','','primary'):''))+
 `<section class="card rpanel"><div class="card-head"><h2>${formatDate(first)} – ${formatDate(week[6])}</h2><div class="inline"><select aria-label="Filter week by person" id="week-person"><option value="">Everyone</option>${options(people,whoWeek)}</select>${pbtn('Previous','week','-7')+pbtn('Today','week','0')+pbtn('Next','week','7')}</div></div>
 <div class="weekrail">${week.map(d=>`<button data-action="plan-day" data-key="${d}" aria-pressed="${d===weekDay}"><span>${weekday(d)}</span><b>${Number(d.slice(8))}</b><small>${agendaFor(d).length||'–'}</small></button>`).join('')}</div></section>
 <section class="card rpanel"><div class="card-head"><div><h2>${weekday(weekDay,'long')}, ${formatDate(weekDay)}</h2><p class="small">Upcoming repeats are previews. Complete each item on its scheduled occurrence.</p></div>${writable('schedule')?pbtn('Add event','event',weekDay,'primary'):''}</div>
 ${conflict?'<div class="error">Overlapping activities for the same person. Select an item to adjust its time.</div>':''}
 ${rows.length?rows.map(x=>`<div class="slot"><time>${twelve(x.time)}</time><span class="tile sc-${x.module}">${lineIcon(x.module)}</span><div><button class="linkbtn" data-action="${x.trip?'plan-trip':x.parent?'fp-open':'edit'}" data-id="${x.parent||x.id}" data-key="${x.parent||x.id}">${esc(x.title)}</button><div class="small">${esc([md(x.module)[1],x.location,x.duration?x.duration+' min':'',x.projected?'Repeat preview':''].filter(Boolean).join(' · '))}</div></div><div class="inline">${x.clash?'<span class="pill red">Overlap</span>':''}${readablePerson(x.assignee)}${!x.projected&&!x.parent&&writable(x.module)?button(lineIcon('check'),'complete',`aria-label="Complete ${esc(x.title)}" data-id="${x.id}"`,'icon'):''}</div></div>`).join(''):empty('This day is open','Add an event or build a routine to see it here.')}</section>`+quickTools()
}
const routineSets={
 'School morning':['Get dressed','Breakfast and water','Brush teeth','Pack lunch and backpack','Leave for school'],
 'After school':['Put bags away','Snack and quiet break','Homework focus','Pack for tomorrow'],
 'Wind down':['Prepare tomorrow’s clothes','Brush teeth','Read together','Lights out'],
 'Sunday reset':['Review the calendar','Plan dinners','Check the pantry','Assign weekly chores'],
 'Evening reset':['Clear the table','Load the dishwasher','Wipe counters','Check tomorrow’s plans'],
 'Personal time':['Stretch','Quiet reading','Plan the day']
};
function routineForm(kind='School morning'){
 const start=['07:00','15:30','20:00','10:00','19:00','06:30'][Object.keys(routineSets).indexOf(kind)];
 modalOpen('Build a routine',pform('routine',
 pselect('routineType','Starting template',Object.keys(routineSets),kind,true)+pfield('due','First day',today(),'date','required')+pfield('time','Start time',start,'time','required')+
 pselect('repeat','Repeat',['None','Daily','Weekdays','Weekly'],kind==='Sunday reset'?'Weekly':['School morning','After school'].includes(kind)?'Weekdays':'Daily')+pfield('gap','Minutes per step',kind==='School morning'?5:10,'number','min="1" max="180" required')+personField()+pfield('rotation','Rotation (optional)','','text','placeholder="Names, separated by commas"')+
 parea('steps','Steps, one per line',routineSets[kind].join('\n'),5,'required maxlength="1800"')+'<p class="small span2">Each step becomes a timed reminder. Weekdays skip Saturdays and Sundays. A rotation changes the person when a step is completed.</p>','Preview routine',pbtn('Alexa setup','alexa',kind)))
}
function routineRows(v){
 const steps=v.steps.split(/\n/).map(s=>s.trim()).filter(Boolean);
 if(!steps.length||steps.length>20)throw Error('Enter 1 to 20 steps.');
 const people=v.rotation.split(',').map(s=>s.trim()).filter(Boolean);
 return steps.map((title,i)=>{
  const min=tmin(v.time)+i*Number(v.gap);
  let due=dayPlus(v.due,Math.floor(min/1440));
  if(v.repeat==='Weekdays'){
   if(min>=1440)throw Error('Keep weekday routines within one day or create a second routine.');
   const dow=new Date(due+'T12:00:00Z').getUTCDay();
   due=dayPlus(due,dow===0?1:dow===6?2:0)
  }
  return {module:'routines',category:v.routineType,title,assignee:v.assignee||people[0]||'',rotation:v.rotation,due,time:clock(min%1440),duration:v.gap,repeat:v.repeat,remind:0}
 })
}
function planLine(r,i,checked=true){
 const label=[r.category||md(r.module)[1],r.due?dateLabel(r.due):'',r.time?twelve(r.time):'',r.duration?r.duration+' min':'',r.assignee,r.quantity,r.amount&&cashAccess()?money(r.amount):'',r.repeat&&r.repeat!=='None'?r.repeat:''].filter(Boolean).join(' · ');
 return `<label class="pick"><input type="checkbox" name="selected" value="${i}" ${checked?'checked':''}><span><b>${esc(r.title)}</b><small>${esc(label)}</small>${r.description?`<small>${esc(r.description)}</small>`:''}${r.tripItems?.map(x=>`<small>${esc([x.kind==='pack'?'Pack':x.date,x.time,x.title,x.place,x.person,x.notes].filter(Boolean).join(' · '))}</small>`).join('')||''}</span></label>`
}
function reviewPlan(items,title,target='week',back='',draft=''){
 planBlock={items,title,target,draft};
 modalOpen(title,pform('review',`<div class="span2"><p class="muted">Choose what to add to your shared household. Matching open items are skipped.</p>${items.map((x,i)=>planLine(x,i)).join('')}</div>`,'Save selected',back?pbtn('Back',back):''))
}
async function commitPlan(items,target,draft='',kitchenVersion){
 if(!items.length)throw Error('Select one or more items.');
 const res=await api('planner/save','POST',{items,draft,kitchenVersion});
 if(!res.created.length)throw Error('These items are already planned. Existing entries were left unchanged.');
 if(draft)privateDrafts=privateDrafts.filter(x=>x.id!==draft);
 modal.innerHTML='';await refresh(false);
 if(target==='week'){weekDay=items.find(x=>x.due)?.due||today();whoWeek=''}
 if(target==='trips'&&items[0]?.module==='trips'&&items.length===1){openTrip=res.created[0];fpBag='';fpUnpacked=false;travelTab=state.travel?'Trip brief':'Itinerary';target='tour'}
 if(kitchenVersion!=null&&target==='meals'){kDay=items[0].due;kTab='Meals';target='kitchen'}
 navigate(target);toast(`${res.created.length} added to Family HQ.`+(res.skipped?' '+res.skipped+' already planned.':''))
}

// Recipes use approximate portions per person. Example CAD amounts are editable.
const pantryCosts={
 'Rice':[75,'g',30],'Lentils':[65,'g',37],'Tomatoes':[100,'g',55],'Spinach':[55,'g',68],'Yogurt':[100,'g',65],
 'Tortillas':[2,'pieces',80],'Chickpeas':[120,'g',60],'Cucumber':[75,'g',45],'Paneer':[90,'g',155],
 'Bell peppers':[85,'g',75],'Pasta':[90,'g',46],'Cheese':[40,'g',65],'Eggs':[2,'pieces',84],
 'Tofu':[115,'g',95],'Broccoli':[100,'g',70],'Beans':[130,'g',68],'Corn':[65,'g',32],
 'Oats':[50,'g',20],'Milk':[150,'ml',36],'Bananas':[1,'pieces',35],'Berries':[65,'g',75],
 'Bread':[2,'slices',35],'Potatoes':[140,'g',42],'Carrots':[75,'g',25],'Apples':[1,'pieces',70]
};
const recipes=[
 ['Dal with rice and spinach','Lentils,Rice,Spinach,Tomatoes',30,'LD'],
 ['Chickpea wraps','Tortillas,Chickpeas,Cucumber,Yogurt',15,'LD'],
 ['Paneer and pepper rice','Paneer,Bell peppers,Tomatoes,Rice',25,'LD'],
 ['Spinach pasta','Pasta,Tomatoes,Spinach,Cheese',20,'LD'],
 ['Tofu and broccoli stir-fry','Tofu,Broccoli,Rice,Carrots',25,'LD'],
 ['Bean and corn tacos','Beans,Corn,Tortillas,Tomatoes',20,'LD'],
 ['Potato and lentil soup','Potatoes,Carrots,Lentils,Bread',30,'LD'],
 ['Chickpea rice bowls','Chickpeas,Rice,Cucumber,Carrots',20,'LD'],
 ['Egg fried rice','Eggs,Rice,Carrots,Broccoli',15,'LD'],
 ['Vegetable quesadillas','Tortillas,Cheese,Bell peppers,Corn',15,'LD'],
 ['Yogurt and berry oats','Oats,Yogurt,Berries',5,'B'],
 ['Banana porridge','Bananas,Milk,Oats',10,'B'],
 ['Spinach omelette and toast','Eggs,Spinach,Bread',15,'BL'],
 ['Tofu breakfast wraps','Tofu,Spinach,Tortillas',15,'BL'],
 ['Apple and oat bowl','Oats,Apples,Milk',10,'B'],
 ['Chickpea toast','Chickpeas,Bread,Tomatoes',10,'BL'],
 ['Breakfast potatoes with eggs','Potatoes,Eggs,Bell peppers',20,'B'],
 ['Banana and berry smoothie','Bananas,Berries,Milk',5,'B'],
 ['Tomato and cheese toast','Bread,Tomatoes,Cheese',10,'BL']
].map(([name,ingredients,mins,slots],index)=>({name,ingredients:ingredients.split(','),mins,slots,index}));
function showMenu(){
 const m=menuData,v=m.v;
 for(const x of m.slots)x.occupied=state.records.some(r=>r.module==='meals'&&!done(r)&&r.due===x.date&&r.category?.toLowerCase()===v.slot.toLowerCase()&&!r.assignee);
 for(const x of m.slots)if(x.occupied)x.off=true;
 const meals=m.slots.map((x,i)=>`<div class="menurow"><label class="inline"><input type="checkbox" data-pickday="${i}" ${x.off?'':'checked'} ${x.occupied?'disabled':''}><b>${dateLabel(x.date)}</b></label>${x.occupied?'<span class="small">Already planned</span>':`<select data-recipe="${i}" aria-label="${v.slot} on ${x.date}">${m.pool.map(r=>`<option value="${r.index}" ${r.index===x.pick?'selected':''}>${esc(r.name)} · ${r.mins} min</option>`).join('')}</select>`}</div>`).join('');
 const rows=groceryRows(m);
 const groceries=rows.map(x=>`<div class="gline"><label class="inline"><input type="checkbox" data-buy="${esc(x.key)}" data-food="${esc(x.title)}" ${!x.skip?'checked':''} ${x.covered?'disabled':''}><span>${esc(x.title)} <small>${esc(x.covered?'Covered by pantry':x.quantity)}${x.stock?' · '+esc(x.stock)+' on hand':''}${x.existing?' · Listed '+esc(x.listed||'already'):''}</small></span></label>${cashAccess()&&!x.covered?`<input aria-label="Total for ${esc(x.title)}" data-price="${esc(x.key)}" type="number" min="0" step="0.01" placeholder="Cost" value="${esc(x.amount)}">` :''}</div>`).join('');
 modalOpen('Review your menu',pform('menu-save',`<div class="span2"><div class="bar-label"><b>${v.slot} · ${v.servings} servings</b>${pbtn('Change options','menu-back')}</div>
 ${meals}
 <div class="divider"></div><h3>Shopping list</h3>
 ${cashAccess()?`<div class="notice bar-label" id="menu-total">${menuEstimate(m)}</div>`:''}
 <p class="small">Untick anything you already have. Quantities cover selected meals. This preview uses stock for these meals only. Existing list quantities stay unchanged. Use Build shopping list in Kitchen to check the whole week.${cashAccess()?(m.prices?' Sample CAD costs are editable line totals, excluding staples such as oil and salt. Changing meals resets line totals.':' Enter estimated totals in your household currency.') :''}</p>
 ${groceries}<label class="inline notecheck"><input type="checkbox" name="shop" ${m.shop===false?'':'checked'}>Add selected groceries to the shared list</label></div>`,'Save meal plan'))
}
const packs={
 'Every trip':['Clothes and layers','Toiletries','Phone and charging cables','Travel documents','Refillable bottles','Snacks','Personal essentials'],
 'Road trip':['Roadside kit','Offline maps','Charging stops and adapters','Car games','Travel pillows','Cooler'],
 'Flight':['Boarding passes','Passport and entry documents','Carry-on essentials','Baggage labels','Plug adapter'],
 'EV journey':['Charging cable','Charging adapter','Charging cards','Tyre kit','Backup route'],
 'Children':['Favourite toy','Books and games','Change of clothes','Snacks','Water bottle'],
 'Photography':['Camera and lens','Charged spare battery','Memory cards','Rain cover','Lens cloth'],
 'Outdoors':['Rain jacket','Walking shoes','Day pack','Sun protection','First-aid kit']
};
function tripSummary(r){
 const all=r.tripItems||[],n=all.filter(x=>x.kind==='pack'),k=n.filter(x=>x.done).length;
 return `<div class="triphead"><span class="small">${all.length-n.length} stops · ${k}/${n.length} packed</span>${pbtn('Open trip','trip',r.id)}</div>`
}
const tripRecord=()=>state.records.find(x=>x.module==='trips'&&x.id===openTrip);
function tourForm(){
 modalOpen('Plan a trip',pform('tour',
 pfield('title','Trip name','','text','required maxlength="150" placeholder="Weekend getaway"',true)+pfield('start','Departure',today(),'date','required')+pfield('end','Return',dateOffset(2),'date','required')+
 pfield('location','Destination','','text','maxlength="160"')+pselect('pack','Packing starter',['None',...Object.keys(packs)],'Every trip')+
 (cashAccess()?pfield('budget','Trip budget','','number','min="0" step=".01"'):'')+
 parea('stops','Places to visit, one per line','','3','placeholder="Science museum&#10;River walk&#10;Market square" maxlength="1600"')+
 '<p class="span2 small">Stops are spread across your trip. Adjust times, people and places after saving. Leave document numbers in the vault.</p>','Create trip',pbtn('ChatGPT prompt','prompt','trips')))
}
function tourView(){
 const r=tripRecord();if(!r)return section('trips');
 if(state.travel)return jtView(r);
 const items=r.tripItems||[],stops=items.filter(x=>x.kind==='stop').sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)),bags=items.filter(x=>x.kind==='pack'),packed=bags.filter(x=>x.done).length,edit=writable('trips');
 const itinerary=travelTab==='Itinerary',list=itinerary?stops:bags;
 const total=(Object.values(r.costs||{}).reduce((t,n)=>t+Math.round(Number(n)*100),0)+(r.estimates||[]).reduce((t,x)=>t+Math.round(Number(x.amount)*100),0))/100;
 return intro(r.title,[r.location,r.start?formatDate(r.start)+(r.end?' – '+formatDate(r.end):''):formatDate(r.due)].filter(Boolean).join(' · '),fpB('Trip overview','open',r.id,'','subtle')+pnav('All trips','trips')+button(edit?'Edit trip':'View trip','edit',`data-id="${r.id}"`)+pbtn('Print','print'),'Travel & trips')+
 `<div class="card rpanel"><div class="bar-label"><b>${packed} of ${bags.length} packed</b><span>${stops.length} scheduled stops</span></div><div class="progress" style="margin:12px 0"><div style="width:${100*packed/Math.max(bags.length,1)}%"></div></div>${cashAccess()?`<p class="muted">Total estimated costs ${money(total)}${r.budget?' · '+money(Math.abs(Number(r.budget)-total))+(total>+r.budget?' over budget':' left in trip budget'):''}</p>`:''}</div>
 <div class="card rpanel"><div class="card-head"><div class="tabs">${['Itinerary','Packing list'].map(t=>pbtn(t,'travel-tab',t,travelTab===t?'active':'')).join('')}</div><div class="inline">${itinerary&&list.length?pbtn('Export stops','stops-ics'):''}${edit?(!itinerary?pbtn('Use checklist','pack-template'):'')+pbtn(itinerary?'Add stop':'Add item','part','','primary'):''}</div></div>
 ${fpTripList(r,stops,bags,edit,itinerary)}</div>`
}
function partForm(key,kind='',date=''){
 const r=tripRecord(),x=r.tripItems?.find(a=>a.id===key)||{kind:kind||(travelTab==='Itinerary'?'stop':'pack')},stop=x.kind==='stop';
 modalOpen((key?'Edit ':'Add ')+(stop?'stop':'packing item'),pform('part',`<input type="hidden" name="key" value="${esc(key)}"><input type="hidden" name="kind" value="${x.kind}">`+
 pfield('title',stop?'Activity':'What to pack',x.title,'text','required maxlength="150"',true)+
 (stop?pfield('date','Date',x.date||date||r.start||r.due||today(),'date',`required min="${esc(r.start)}" max="${esc(r.end)}"`)+pfield('time','Time',x.time||'10:00','time')+pfield('place','Place',x.place)+pfield('duration','Minutes',x.duration||'','number','min="1" max="1440"')+pselect('category','Stop type',['Activity','Travel','Meal','Stay','Charging','Other'],x.category||'Activity')+
 (cashAccess()?pfield('cost','Estimated total',r.costs?.[key]||'','number','min="0" step=".01"'):'')+parea('notes','Details',x.notes,2,'maxlength="850"'):pfield('quantity','Quantity',x.quantity||1,'number','required min="1" max="999"'))+
 personField(x.person||(stop?'':fpBag),'Responsible person')+`<input type="hidden" name="version" value="${esc(r.updatedAt)}">`,'Save',key?pbtn('Remove','remove-part',key,'danger'):''))
}
async function saveTripParts(items,costs,version){
 const r=tripRecord();await api('planner/trips/'+r.id,'PUT',{items,costs},version||r.updatedAt);
 modal.innerHTML='';await refresh()
}

const prompts={
 meals:'Plan 7 vegetarian dinners for 4 people, including dal and rice. Keep prep under 30 minutes. Use a CAD 90 budget and assume rice is in the pantry. Start today. Send one dated meal per day with steps and consolidated groceries with quantities and estimated line totals.',
 study:'Teach a Grade 9 student how to solve a linear equation. Show one worked example, then ask two practice questions with hints. Send the explanation as draft text and a short study plan as education items.',
 trips:'Plan a three-day family road trip. Ask me for destination and dates if missing. Send one trip with dated stops, travel buffers and a packing checklist. Mark any opening hours that I should check.',
 routine:'Plan a realistic 30-minute school morning, with times, a quiet break and a five-minute warning. Send the steps as recurring routines.',
 compose:'Draft a short, courteous email to a teacher requesting a meeting next week. Keep the subject and body together as private draft text. Do not send email.',
 invite:'Help me write a friendly birthday invitation, include RSVP details and suggest a simple plan within my budget. Ask for missing details first.',
 voice:'Prepare a short, non-sensitive spoken reminder and a voice trigger for my evening routine. Send it as a text draft for me to copy into the Alexa app.'
};
function draftPrompt(which='meals'){
 const txt='Use the Family HQ plugin. '+prompts[which]+' Send the result to my private Family HQ inbox using send_planner_draft for review.';
 modalOpen('Plan with ChatGPT',`<p>Open ChatGPT, select the Family HQ plugin and use the prompt below. Return to My drafts to review the result. You choose what becomes a shared item.</p>
 <label class="labelled">Choose a starting point<select id="which-prompt">${Object.keys(prompts).map(k=>`<option value="${k}" ${which===k?'selected':''}>${({meals:'Meal plan',study:'Homework',trips:'Travel',routine:'Routine',compose:'Email or reply',invite:'Invitation',voice:'Alexa reminder'})[k]}</option>`).join('')}</select></label>
 <label class="labelled">Edit your prompt<textarea id="plan-copy" rows="7">${esc(txt)}</textarea></label>
 <p class="small">This example contains no saved household information. Keep names, confidential documents and personal details out of prompts.</p><div class="inline">${pbtn('Copy prompt','copy','','primary')}<a class="btn" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT</a>${pbtn('My drafts','inbox')}</div>`)
}
async function loadInbox(){
 const seq=++inboxRead,{drafts,request}=await api('planner/drafts');
 if(seq!==inboxRead)return;
 asRequest=request;privateDrafts=drafts;draftReady=true;
 if((page==='drafts'||page==='assistant'||page==='india')&&!modal.innerHTML&&document.activeElement?.name!=='question')draw()
}
function inbox(){
 return intro('My drafts','Only you can see these suggestions and saved messages.',pbtn('Refresh','reload')+pbtn('Write a message','compose')+pnav('Assistant','assistant','primary'),'Private inbox')+asPending()+
 `<div class="card rpanel"><div class="card-head"><h2>Ready for review</h2><span class="pill">Up to 20 drafts · 7 days</span></div>
 ${!draftReady?'<p>Checking for drafts…</p>':privateDrafts.length?privateDrafts.map(d=>`<div class="task"><span class="tile sc-${d.source==='ChatGPT'?'drafts':'note'}">${lineIcon(d.source==='ChatGPT'?'drafts':'note')}</span><div class="info"><b>${esc(d.title)}</b><div class="meta">${d.fromAssistant?'Assistant reply':esc(d.source)} · ${d.items.length?d.items.length+' items · ':''}Expires ${esc(fmtLocal(d.expires))}</div></div>${pbtn('Review','draft',d.id)}</div>`).join(''):'<div class="empty">'+lineIcon('drafts',32)+'<strong>No drafts yet</strong><p>Choose a prompt below or save a personal message here.</p></div>'}</div>
 <div class="card rpanel"><h2>Ask ChatGPT for a plan</h2><p class="muted">Choose a prompt to edit and copy. The Family HQ plugin accepts drafts from your chat. It can’t read your household records.</p><div class="promptgrid">${[['meals','Budget-friendly dinners'],['study','Homework coaching'],['trips','Day-by-day trip'],['routine','School morning'],['invite','Birthday invitation'],['compose','Polite reply']].map(([k,s])=>pbtn(s,'prompt',k)).join('')}</div></div><p class="small">Drafts are encrypted on the server and excluded from backups. Saving selected items shares them with people who can access those sections. Message drafts stay private.</p>`
}
function viewDraft(id){
 const d=privateDrafts.find(x=>x.id===id);if(!d)throw Error('Refresh your drafts.');
 activeDraft=id;planBlock={items:d.items,target:d.items.some(x=>x.module==='trips')?'trips':d.items.some(x=>x.module==='meals')?'meals':'week',draft:id};
 const subject=d.items.length?'':pfield('subject','Subject',d.title,'text','id="plan-subject" data-version="'+d.created+'" required maxlength="150"',true);
 const words=d.text?subject+`<label class="labelled">Draft text<textarea id="plan-copy" maxlength="6000" rows="7">${esc(d.text)}</textarea></label><div class="inline">${pbtn('Copy text','copy')+pbtn('Open email','mail','')+pbtn('Save as new draft','clone-text',id)+(d.items.length?'':asBtn('Refine with ChatGPT','refine')+asBtn('Save edits','save-edits',id,'primary'))}</div>`:'';
 const remove=pbtn('Discard','discard',id,'danger');
 const recipeLink=typeof wpBtn==='function'&&d.items.some(x=>x.module==='meals'&&x.recipe?.steps)?'<div class="wp-import">'+wpBtn('Preview in week planner','import',d.id,'subtle')+'<small>Review recipe ingredients, stock and costs before sharing. This keeps your draft.</small></div>':'';
 modalOpen(d.title,recipeLink+words+(d.items.length?pform('review',`<div class="span2"><p>Check dates, estimates and details before sharing. Saving selected items removes this draft, including any unselected items and draft text.</p>${d.items.map((x,i)=>planLine(x,i,false)).join('')}</div>`,'Save selected',remove):'<div class="modal-foot">'+remove+'</div>'))
}
const letters=['School email','Polite reply','Invitation','Decline politely','Request a change','Caregiver note','School absence','Follow-up','Thank you','Pickup request','Accept invitation'];
function composeForm(kind=letters[0],r={}){
 const invitation=kind==='Invitation';
 modalOpen('Write a message',pform('compose',pselect('kind','Template',letters,kind)+pselect('tone','Tone',['Warm','Professional','Brief'],'Warm')+pselect('format','Format',['Email','Short message'],'Email',true)+
 pfield('to','Name or group',r.recipient||'','text','maxlength="100" placeholder="Optional"')+pfield('from','Your name',memberName(),'text','maxlength="100"')+
 pfield('subject',invitation?'Occasion':'Topic',r.title||'','text','required maxlength="140"',true)+
 (invitation?pfield('date','Date',r.due||today(),'date','required')+pfield('time','Time',r.time||'15:00','time','required')+pfield('place','Location',r.location||'','text','required maxlength="180"')+pfield('rsvp','RSVP by',r.rsvpBy||r.due||today(),'date','required'):'')+
 parea('details',invitation?'Extra details':'What would you like to say?',r.description||'',4,'maxlength="2000"')+
 '<p class="small span2">Built-in templates are editable. Review the result before opening your email app.</p>','Prepare draft',pbtn('ChatGPT prompt','prompt',invitation?'invite':'compose')))
}
function renderLetter(v){
 const warm=v.tone==='Warm',formal=v.tone==='Professional',short=v.format==='Short message';
 const hello=(formal?'Dear ':'Hi ')+(v.to.trim()||'there')+',';
 const words={
  'School absence':`I’m writing to let you know about an absence for ${v.subject}. ${v.details}\n\nCould you please share any work we should catch up on?`,
  'Follow-up':`I’m following up on ${v.subject}. ${v.details}\n\nWhen you have a moment, could you please send an update?`,
  'Thank you':`Thank you for ${v.subject}. ${v.details}\n\nI really appreciate it.`,
  'Pickup request':`Would you be able to help with pickup for ${v.subject}? ${v.details}\n\nPlease confirm when you can so I can make arrangements.`,
  'Accept invitation':`Thank you for inviting me to ${v.subject}. I’d be happy to attend! ${v.details}`,
  'School email':`I’m writing about ${v.subject}. ${v.details}\n\nCould you please let me know what next steps you recommend?`,
  'Polite reply':`Thank you for your message about ${v.subject}. ${v.details}`,
  'Invitation':`Please join us for ${v.subject}!\n\n${dateLabel(v.date)} at ${twelve(v.time)}\n${v.place}\n\n${v.details}\nPlease RSVP by ${formatDate(v.rsvp)}.`,
  'Decline politely':`Thank you for inviting me to ${v.subject}. I’m sorry I won’t be able to make it. ${v.details}\n\nI hope it goes well!`,
  'Request a change':`Would it be possible to adjust ${v.subject}? ${v.details}\n\nPlease let me know what works for you.`,
  'Caregiver note':`Thank you for helping out. Here are the details for ${v.subject}.\n\n${v.details}\n\nPlease contact me if anything is unclear.`
 };
 if(short)return [hello,words[v.kind].trim().replace(/\s+/g,' '),warm?'Thanks!':'',v.from?'— '+v.from:''].filter(Boolean).join(' ');
 return [hello,warm?'I hope you’re doing well.':'',words[v.kind].trim(),(formal?'Kind regards,':warm?'Warmly,':'Thanks,')+'\n'+v.from].filter(Boolean).join('\n\n').trim()
}
function textPreview(title,body){
 modalOpen('Review message',pform('letter',pfield('subject','Subject',title,'text','id="plan-subject" required maxlength="150"',true)+parea('body','Message',body,9,'id="plan-copy" required maxlength="6000"')+
 '<p class="small span2">No message is sent by Family HQ. Personal drafts are private for up to seven days.</p>','Save privately',pbtn('Copy','copy')+pbtn('Open email','mail')+asBtn('Refine with ChatGPT','refine')))
}
async function saveText(title,text){
 await api('planner/drafts','POST',{title,text});modal.innerHTML='';navigate('drafts');toast('Private draft saved.')
}
const lessons={
 'Linear equations':['Leave the variable on one side. Undo addition first, then divide both sides by the coefficient.','For 3x + 4 = 19, subtract 4 from each side. Now 3x = 15. Divide by 3 to get x = 5. Check that 3 × 5 + 4 = 19.','Solve for x by undoing the same operations on both sides.'],
 'Percentages':['A percentage is a number out of 100. Multiply the amount by the percentage and divide by 100.','25% of 80 is 80 × 25 ÷ 100 = 20. One quarter of 80 gives the same result.','Convert the percentage to a fraction out of 100.'],
 'Fractions':['A denominator gives the number of equal parts. A numerator tells you how many parts to use.','To find 3/4 of 24, divide 24 into four groups of 6. Take three groups to get 18.','Divide by the denominator, then multiply by the numerator.'],
 'Reading comprehension':['Read once for the main idea. Read again for evidence. Separate what the text says from what you infer.','“The trees bent and Maya held her hat tight.” A reasonable inference is that it was windy. The bending trees are evidence.','Write the main idea in one sentence. Quote one short phrase that supports it. Then explain the connection.'],
 'Science investigation':['Ask a testable question, change one variable, measure an outcome and keep the other conditions consistent.','When investigating how light affects a plant’s growth, change the light exposure, measure height, and keep soil and water consistent.','Name the variable you will change, the outcome you will measure and two controls.'],
 'Writing a paragraph':['Build a paragraph around one claim. Add a concrete example, explain it and finish by connecting it to the claim.','“Daily reading builds vocabulary. I learned three words in one chapter yesterday. The story showed how to use each one.”','Choose a topic. Write a clear claim, a specific example and a closing sentence.']
};
let studyData=null;
function studyForm(r={}){
 modalOpen('Homework help',pform('study',pselect('topic','Practice topic',Object.keys(lessons),Object.keys(lessons)[0],true)+
 pfield('title','Assignment or question',r.title||'','text','maxlength="155" placeholder="Optional"',true)+personField(r.assignee||'','Student')+pfield('due','Study date',r.due||today(),'date','required')+pfield('time','Start time',r.time||'16:30','time','required')+pselect('minutes','Study length',['15','25','40','60'],'25')+
 '<p class="small span2">Try a built-in lesson and practice questions. Use ChatGPT for help with a particular problem.</p>','Start practice',pbtn('ChatGPT prompt','prompt','study')))
}
function quiz(topic,n){
 const k=n+2,m=n+3;
 if(topic==='Linear equations')return [`${k}x + ${m} = ${k*(m+1)+m}. What is x?`,m+1,`Subtract ${m}, then divide by ${k}.`];
 if(topic==='Percentages')return [`What is ${k*5}% of ${m*20}?`,k*m,`Multiply ${m*20} by ${k*5}, then divide by 100.`];
 if(topic==='Fractions')return [`What is ${k}/${m} of ${m*(m+1)}?`,k*(m+1),`Divide ${m*(m+1)} by ${m}, then multiply by ${k}.`];
 return null
}
function practice(){
 const w=studyData,v=w.v,[lesson,example,hint]=lessons[v.topic],question=quiz(v.topic,w.index);
 modalOpen(v.topic,`${v.title?`<h3>${esc(v.title)}</h3>`:''}<p>${lesson}</p><div class="notice">${example}</div>
 ${question?`<form class="planform" id="plan-answer"><p class="eyebrow">Practice ${w.index+1} of 3</p>${pfield('answer',question[0],'','number','required step="any"')}<details><summary>Show a hint</summary><p>${question[2]}</p></details><div class="inline">${submitBtn('Check answer')}${w.index<2?pbtn('Next question','quiz-next'):pbtn('Practice again','quiz-reset')}</div><div id="quiz-result" role="status"></div></form>`:`<h3>Your turn</h3><p>${hint}</p><label class="labelled">Practice notes<textarea id="practice-response" rows="4"></textarea></label>`}
 <div class="divider"></div><div class="inline">${pbtn('Schedule study','schedule-study','','primary')}${pbtn('Change topic','study')}${pbtn('Ask ChatGPT','prompt','study')}</div><p class="small">${esc(dateLabel(v.due))} · ${twelve(v.time)} · ${esc(v.minutes)} min. Practice answers stay on this screen.</p>`)
}
function voicePanel(){
 const speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 modalOpen('Voice & Alexa',pform('command',pfield('words','Type or dictate a command','','text','id="voice-words" required maxlength="220" placeholder="Add bananas to groceries"',true)+
 `<div class="span2 small">Try “Plan dinners”, “Open my week”, “Homework help” or “Remind me to pack lunch”. Review before saving.</div>
 <div class="span2 small" id="voice-feedback" aria-live="polite">${speech?'Microphone input starts only when you tap Speak. Your browser may process audio online.':'Use keyboard dictation or type your request.'}</div>`,'Review command',speech?pbtn(lineIcon('voice')+'Speak','listen'):'')+
 `<div class="divider"></div><h3>Set up an Alexa routine</h3><p>Prepare a trigger and announcement for the Alexa app. No Amazon account or device is connected here.</p><div class="inline">${pbtn('Create routine card','alexa','School morning','primary')}${pbtn('ChatGPT prompt','prompt','voice')}${rmNav('My Alexa cards','Alexa')}</div>`)
}
function interpret(words){
 const s=words.trim().replace(/[.!?]+$/,'');
 const item=s.match(/^add (.+?) to (?:my |the )?(?:groceries|(?:grocery|shopping) list)$/i);
 if(item)return ['groceries',item[1]];
 const reminder=s.match(/^(?:remind me to|new reminder|add a reminder to) (.+)$/i);if(reminder)return ['routines',reminder[1]];
 if(/^(?:open |plan |show )?(?:my |the )?(week|weekly schedule)$/i.test(s))return ['week'];
 if(/^(?:plan |open )?(?:meals|dinners|meal planner)$/i.test(s))return ['menu'];
 if(/^(?:open |start )?(?:homework help|study|study help)$/i.test(s))return ['study'];
 if(/^(?:open |plan )?(?:a |my )?(?:trip|trips|packing list)$/i.test(s))return ['trips'];
 return []
}
function listen(){
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition,rec=new Recognition(),el=document.getElementById('voice-words'),note=document.getElementById('voice-feedback');
 rec.lang='en-CA';rec.continuous=false;rec.interimResults=false;
 rec.onresult=e=>{el.value=e.results[0][0].transcript;note.textContent='Check the words and select Review command.'};
 rec.onerror=()=>note.textContent='Voice input unavailable. Type or use keyboard dictation.';
 const mic=modal.querySelector('[data-action="plan-listen"]');mic.disabled=true;
 rec.onend=()=>{mic.disabled=false;if(note.textContent==='Listening…')note.textContent='Type a command or tap Speak again.'};
 rec.start();note.textContent='Listening…';modal.stopListening=()=>rec.abort()
}
function alexaCard(name='School morning',steps='',time=''){
 const label=name||'School morning';
 const announcement=(steps||(routineSets[label]||[label]).join('. ')).replace(/\n/g,'. ').slice(0,300);
 modalOpen('Alexa routine card',pform('alexa',
 pfield('title','Routine name',label,'text','required maxlength="120"',true)+pfield('phrase','Voice phrase','start '+label.toLowerCase(),'text','id="alexa-phrase" required maxlength="130"')+pfield('time','Optional scheduled time',time,'time')+
 parea('words','Announcement',announcement,4,'id="plan-copy" required maxlength="300"')+
 `<div class="span2"><p>In the Alexa app, open Routines and create a routine. Use the voice phrase or a schedule as the trigger. Add a spoken announcement, choose the device, save and test.</p><p class="small">Only copy words safe for everyone nearby. This is a manual setup. Saving here stores the card in My drafts.</p></div>`,'Save card privately',pbtn('Copy announcement','copy')+rmBtn('Use in Automations','al-transfer')))
}

// Derived calendar rows keep the linked plan as the only editable source.
function fpEvents(records=state.records){
 const rows=[];
 for(const r of records){
  if(done(r))continue;
  const base={parent:r.id,module:r.module,status:'Planned',remind:0};
  for(const x of r.planSteps||[])if(!x.done&&x.due)rows.push({...base,...x,id:r.id+'-'+x.id,step:x.id,title:x.title+' · '+r.title});
  if(r.due&&r.pickup)rows.push({...base,id:r.id+'-pickup',title:'Pickup · '+r.title,assignee:r.driver,due:r.due,time:r.pickup,duration:15,repeat:r.repeat,anchor:r.anchor});
  if(r.rsvpBy&&r.guests?.some(g=>g.response==='Awaiting reply'))rows.push({...base,id:r.id+'-rsvp',privateEvent:true,due:r.rsvpBy,title:'Check replies · '+r.title});
  for(const x of r.tripItems||[])if(x.kind==='stop'&&!x.done)rows.push({...base,id:x.id,due:x.date,time:x.time,duration:x.duration,assignee:x.person,location:x.place,title:x.title,trip:true})
 }
 return rows
}
