const dyIcon=(id,size=20)=>['star','plus','tune','sheet','clock','sun','more'].includes(id)?`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${({star:'M12 3l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9Z',plus:'M12 5v14M5 12h14',tune:'M3 6h6m4 0h8M3 12h10m4 0h4M3 18h4m4 0h10M9 4h4v4H9zM13 10h4v4h-4zM7 16h4v4H7z',sheet:'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4',clock:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18M12 7v5l3 2',sun:'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',more:'M4 6h16M4 12h16M4 18h16'})[id]}"/></svg>`:lineIcon(id==='journey'?'trips':id,size);
const dyB=(label,act,key='',css='',more='')=>button(label,'dy-'+act,'data-key="'+esc(key)+'" '+more,css);
const dyAt=d=>new Date(d+'T12:00Z').toLocaleDateString('en-CA',{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'});
const dyColor=x=>({meals:'clay',routines:'mint',school:'blue',education:'blue',schedule:'indigo',board:'gold',celebrations:'pink',trips:'blue'})[x.module]||'gold';
const dyFmt=x=>x.time?twelve(x.time):'Anytime';
const dyPressed=b=>'aria-pressed="'+!!b+'"';
const dyBar=(value,limit)=>'<i class="dy-meter"><i style="width:'+Math.round(value/limit*100)+'%"></i></i>';
function dyScene(){
 // A hand-drawn neighbourhood. Reuse the windows and foliage at different scales.
 const tree=(x,y,s,leaf,shade)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 0l-2-67h7L3 0" fill="#46523c"/><path d="M-28-42C-42-59-20-111-5-121C11-131 26-88 31-69Q43-26 1-28Q-18-27-28-42" fill="${leaf}"/><path d="M2-112Q0-57-23-38Q-6-22 20-34Q44-47 22-89L13-108Q14-88 2-65Z" fill="${shade}" opacity=".68"/><path d="M0-8v-73m-1 31-15-16m17 8 15-20" fill="none" stroke="#264d3f" stroke-width="3" stroke-linecap="round"/></g>`;
 const windowPane=(x,y,w,h)=>`<g transform="translate(${x} ${y})"><path d="M0 0h${w}v${h}H0z" fill="#27574f" stroke="#fff1cc" stroke-width="3"/><path d="M${w/2} 0v${h}M0 ${h/2}h${w}" stroke="#f7dca7" stroke-width="2"/></g>`;
 const house=(x,y,s,roof,wall)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-59 0v-67l45-49h104l35 49V0Z" fill="#dba977"/><path d="M-14-116H93l42 55H22Z" fill="${roof}"/><path d="M-59 0v-66l45-49 45 49V0Z" fill="${wall}"/><path d="M-68-61l54-59 54 59h96" fill="none" stroke="#244e47" stroke-width="6" stroke-linejoin="round"/><path d="M81-101v-29h14v46Z" fill="#b77050"/><path d="M78-131h20" stroke="#275149" stroke-width="5"/><path d="M-28 0v-30a13 13 0 0 1 26 0V0z" fill="#306452"/><circle cx="-8" cy="-16" r="2" fill="#ffca72"/>${windowPane(-24,-78,19,22)}${windowPane(50,-46,21,27)}${windowPane(89,-46,21,27)}<path d="M-32-1H2" stroke="#f4deae" stroke-width="5"/></g>`;
 return `<svg class="dy-scene" viewBox="0 0 600 260" preserveAspectRatio="none" aria-hidden="true">
 <circle cx="388" cy="93" r="69" fill="#ffefbf" opacity=".62"/><circle cx="388" cy="93" r="55" fill="#ffcd71"/>
 <g fill="#fffef4" opacity=".87"><path d="M90 80q7-13 25-10 13-26 40-4 23-5 30 14Z"/><path d="M453 66q5-11 17-10 14-25 39-2 16-3 23 12Z"/></g>
 <path d="M235 56q8-2 12 6 2-8 11-9m17 18q5-2 10 4 2-7 8-7m-25-30q6-1 9 4 3-6 8-6" fill="none" stroke="#357867" stroke-width="2.7" stroke-linecap="round"/>
 <path d="M12 209Q151 90 245 120T402 123Q535 57 610 95V260H0Z" fill="#9fcab2"/>
 <path d="M0 220Q104 136 258 153Q409 176 600 112V260H0Z" fill="#74ac8b"/>
 ${tree(460,188,.82,'#508b73','#377862')}${house(195,186,.46,'#527869','#ffe6b5')}${tree(143,196,.6,'#639655','#497f57')}
 <path d="M0 228Q174 141 385 195T610 189V260H0Z" fill="#a7c97f"/>
 ${tree(306,219,.92,'#5a966a','#38795b')}${tree(492,211,1.05,'#588d5a','#447450')}
 ${house(388,214,.94,'#c96b48','#ffedc7')}
 <path d="M0 236Q91 250 224 219Q343 193 600 225V260H0Z" fill="#729e5a"/>
 <path d="M366 212C410 234 305 225 281 260H385C369 241 433 226 384 212" fill="#ffe3a4"/>
 ${tree(554,224,1.59,'#357b5b','#25624f')}${tree(597,225,1.15,'#7eaa55','#589547')}${tree(227,226,.95,'#2e7659','#245b4b')}
 <path d="M-5 269Q118 212 186 236Q202 206 233 218Q260 201 269 227Q296 217 316 238Q273 243 251 266Z" fill="#397958"/>
 <path d="M395 260Q419 221 456 228Q471 201 507 219Q531 188 567 209Q585 187 608 197V265Z" fill="#225d4b"/>
 <path d="M150 260Q169 230 193 239Q225 224 243 260M468 260Q491 231 526 244Q537 216 563 237Q588 208 607 231V260" fill="#194d41"/>
 <path d="M335 218v-28m0 12 8-9M329 189h13v8h-13z" fill="#cd644d" stroke="#654d3e" stroke-width="2"/>
 </svg>`
}
function dyHero(d){
 const {next,day,now,at}=d;
 const first=memberName().trim().split(/\s+/)[0],name=first&&!first.includes('@')&&!/^(family|owner|admin)$/i.test(first)?', '+first:'';
 const hello=at?(at===1?'Tomorrow':weekday(day,'long')):'Good '+(now<720?'morning':now<1020?'afternoon':'evening')+name;
 const intro=next?dyB('<b>'+esc(!at&&next.start<=now?'Now':'Next up')+'</b><span>'+esc(twelve(next.time)+' · '+next.title)+'</span>','open',next.ref,'dy-next'):
  '<p>'+esc(d.visible.length?paCount(d.visible.length,'open item')+' on your plan.':d.person?'No plans for this person.':'No plans for this day yet.')+'</p>';
 return `<section class="dy-hero">${dyScene()}<div class="dy-copy"><span>${esc(dyAt(day))}</span><h1>${esc(hello)}</h1>${intro}<div class="inline">
 ${dyB(dyIcon('clock',17)+'Find time','time','','primary')}
 ${dyB(dyIcon('sheet',17)+'Day sheet','sheet')}</div></div></section>`
}
function dyRibbon(d){
 return '<div class="dy-ribbon" role="group" aria-label="Choose a day">'+d.dates.map((day,i)=>{
  const n=d.counts[i],date=+day.slice(-2);
  return dyB('<span>'+(i?weekday(day):'Today')+'</span><b>'+date+'</b><small class="'+(n?'':'free')+'">'+(n?paCount(n,'item'):'No items')+'</small>','date',day,'dy-day',dyPressed(d.day===day)+' aria-label="'+esc(dyAt(day)+' · '+paCount(n,'open item'))+'"')
 }).join('')+'</div>'
}
function dyLinks(){
 const list=dyShortcuts();
 const short={assistant:'Ask',calendar:'Dates',reports:'Report',week:'Week',board:'Board',journey:'Travel',family:'Plans',automations:'Alerts',chores:'Chores',groceries:'Shop',meals:'Meals',education:'School',schedule:'Events',routines:'Routine',finance:'Money',care:'Home',health:'Health',drafts:'Drafts'};
 const labels=k=>'<span class="dy-wide">'+esc(dyLabels[k])+'</span><span class="dy-narrow">'+esc(short[k]||dyLabels[k])+'</span>';
 return '<nav class="dy-quick" aria-label="My shortcuts">'+list.map(k=>button(dyIcon(k,18)+labels(k),'navigate','data-page="'+k+'" aria-label="'+esc(dyLabels[k])+'"','dy-link')).join('')+
 dyB(dyIcon('tune',17)+'<span class="dy-wide">Customize</span><span class="dy-narrow">Edit</span>','settings','','dy-custom','aria-label="Customize"')+'</nav>'
}
function dyPeople(d,any=false){
 return '<option value="">Everyone</option>'+(any?'<option value="*" '+(d.person==='*'?'selected':'')+'>Unassigned</option>':'')+
 [...d.people].sort((a,b)=>a[1].localeCompare(b[1])).map(([k,label])=>'<option value="'+esc(k)+'" '+(d.person===k?'selected':'')+'>'+esc(label)+'</option>').join('')
}
function dyStar(x,on){
 const name=on?'Unstar ':'Star ';
 return dyB(dyIcon('star',20),'star',x.ref,'dy-star',dyPressed(on)+' aria-label="'+esc(name+x.title)+'" title="'+(on?'Remove priority':'Add to my top 3')+'"')
}
function dyRowUI(x,d){
 const pinned=d.focus.some(y=>y.ref===x.ref);
 const canTick=!x.preview&&!x.readonly&&writable(x.module)&&x.source!=='board'&&(x.source==='step'||x.source==='record'&&['routines','meals','education','home','smart','vehicles'].includes(x.module));
 const tick=canTick?button('<span></span>',x.step?'fp-tick':'complete','data-id="'+esc(x.parent||x.id)+'" data-key="'+esc(x.step)+'" aria-label="Complete '+esc(x.title)+'"','dy-tick'):'';
 const tag=[x.label,x.name,x.review?'In review':'',x.preview?'Repeat preview':'',x.clash?'Overlap':''].filter(Boolean).map(esc).join(' · ');
 const when=x.due<d.first?formatDate(x.due):x.time?dyFmt(x):'';
 const tile=when?'<span class="dy-when'+(x.due<d.first?' late':'')+'">'+esc(when)+'</span>':'';
 return `<article class="dy-row ${dyColor(x)}">${tile}<span class="dy-icon">${dyIcon(x.module,20)}</span>
 ${dyB('<b>'+esc(x.title)+'</b><small class="'+(x.clash?'conflict':'')+'">'+tag+'</small>','open',x.ref,'dy-item')}
 <div class="dy-rowtools">${tick}${dyStar(x,pinned)}</div></article>`
}
function dyAgenda(d){
 if(!Object.hasOwn(d.tabs,dyFilter))dyFilter='All';
 const visible=d.tabs[dyFilter],rest=visible.length-dyLimit;
 const tabs=Object.entries(d.tabs).map(([k,v])=>dyB(esc(k)+' <span>'+v.length+'</span>','filter',k,k==='Overdue'&&v.length?'dy-late':'',dyPressed(dyFilter===k))).join('');
 const add=writable('schedule')?dyB(dyIcon('plus',18)+'Add','add','','subtle'):'';
 const heading=d.at===0?'Today’s plan':d.at===1?'Tomorrow’s plan':weekday(d.day,'long')+'’s plan';
 const rows=visible.slice(0,dyLimit).map(x=>dyRowUI(x,d)).join('');
 const overdue=dyFilter==='Overdue';
 const hint=overdue?'All caught up':dyFilter==='Timed'?'No timed plans':dyFilter==='To-dos'?'No to-dos':'No open plans';
 const blank=`<div class="dy-blank">${dyIcon('sun',30)}<h3>${hint}</h3><p>${d.person?'Choose Everyone to see the whole household.':overdue?'There are no overdue items to review.':'Add a family activity or a routine for this day.'}</p>${d.person?dyB('Show everyone','reset'):(!overdue&&writable('routines')?dyB('Add routine','routine','','subtle'):'')}</div>`;
 return `<section class="dy-panel dy-plan" id="dy-plan"><div class="dy-head"><h2>${esc(heading)}</h2><div class="inline"><select id="dy-person" aria-label="Filter plan by person">${dyPeople(d,true)}</select>${add}</div></div>
 <div class="dy-tabs" role="group" aria-label="Filter open items">${tabs}</div>
 ${d.clashes.length&&!overdue?'<div class="dy-alert">'+esc(paCount(d.clashes.length,'item')+(d.clashes.length===1?' overlaps':' overlap')+' another plan for the same person.')+'</div>':''}
 ${rows||blank}${rest>0?dyB('Show more · '+rest+' left','more','','dy-more'):''}
 ${!overdue&&visible.some(x=>x.preview)?'<p class="dy-hint">Repeat previews follow the current rotation. Complete the earlier occurrence first.</p>':''}
 </section>`
}

function dyTop(d){
 return `<section id="dy-focus" tabindex="-1" class="dy-panel dy-focus"><div class="dy-head"><h2>${dyIcon('star',20)}My top 3</h2><small>${d.focus.length} of 3</small></div>
 ${dyBar(d.focus.length,3)}
 ${d.focus.map(x=>'<div class="dy-pin">'+dyB('<b>'+esc(x.title)+'</b><small>'+esc((x.due<d.first?'Overdue · '+formatDate(x.due):dyFmt(x))+(x.name?' · '+x.name:''))+'</small>','open',x.ref,'dy-item')+dyStar(x,true)+'</div>').join('')}
 <p class="dy-hint">${d.focus.length?'Private to you. Finished items leave this list.':'Star up to three items in the day plan. Only you see these priorities.'}</p></section>`
}
function dyHouse(d){
 const item=(icon,title,summary,action,key='',color='mint')=>dyB('<span class="dy-icon">'+dyIcon(icon,19)+'</span><span><b>'+esc(title)+'</b><small>'+esc(summary)+'</small></span>','link',action+(key?'|'+key:''),'dy-house-item '+color);
 const dinner=d.all.filter(x=>x.due===d.day&&x.module==='meals'&&x.source==='record');
 const meal=dinner.find(x=>/dinner|supper/i.test(x.label))||dinner[0];
 const groceries=kGrocery().length,pantry=state.kitchen?kDueCount():0;
 const travel=state.travel&&jtTrips().find(jtOpen);
 const bills=state.finance&&state.records.filter(x=>isBill(x.module)&&!done(x)&&x.due&&x.due<=dateOffset(7));
 const due=state.care&&hgEvents().filter(x=>x.due<=dateOffset(x.remind));
 const personal=state.health?.due?.length;
 return `<section class="dy-panel dy-house"><div class="dy-head"><h2>Around the house</h2></div>
 ${item('meals',meal?meal.label:'Meals',meal?meal.title:'Plan meals for '+formatDate(d.day),'meals',d.day,'clay')}
 ${item('groceries','Grocery list',paCount(groceries,'item')+(pantry?' · '+paCount(pantry,'pantry alert'):''),'groceries')}
 ${bills?item('finance','Upcoming bills',bills.length?paCount(bills.length,'bill')+' due or overdue':'Nothing due in the next 7 days','finance','','gold'):''}
 ${typeof iaVisible==='function'&&iaVisible()?item('trips',state.fareAlert.title+' flight alerts',state.fareAlert.month+' · View deals','india','','blue fp-private'):''}
 ${travel?item('trips',travel.title,jtCount(travel)+' · Open trip brief','tour',travel.id,'blue'):''}
 ${due?item('care','Home & garage',due.length?due.length+' to review':'Maintenance and warranties','care'):''}
 ${personal||state.health?.unavailable?item('health','My health',personal?paCount(personal,'private reminder'):'Private reminders unavailable','health','','pink'):''}
 </section>`
}
function dyView(){
 if(state.member.role==='teen')return '';
 const d=dyBuild(dyDate,dyWho);dyWho=d.person;dyDate=d.at?d.day:'';
 const setup=!state.settings.setup&&isAdmin()?'<div class="banner"><div><h2>Make Family HQ yours</h2><p>Set up your household and add starter routines.</p></div>'+button('Set up household','setup')+'</div>':'';
 const capture=asEdit()?paBtn('Capture','capture'):'';
 return '<div class="dy">'+setup+dyHero(d)+dyLinks()+dyRibbon(d)+
 (d.focus.length?dyB(dyIcon('star',17)+'My top 3 · '+d.focus.length+' starred','focus','','dy-jump'):'')+
 '<div class="dy-layout"><div>'+dyAgenda(d)+
 '<div class="dy-panel dy-tail"><div class="dy-head"><h2>Family planning</h2></div><div class="inline">'+capture+paBtn('Daily brief','brief')+rmNav('Reminders')+pnav('All tools','dashboard')+'</div></div>'+rvHome()+'</div><div>'+dyTop(d)+dyHouse(d)+'</div></div></div>'
}
function dyDock(){
 const tab=(k,label)=>button(dyIcon(['today','myday','life-os'].includes(k)?'home':k,21)+'<span>'+label+'</span>','navigate','data-page="'+k+'"'+(page===k?' aria-current="page"':''),'dy-dock-tab');
 return '<nav class="dy-dock" aria-label="Quick navigation">'+(typeof pdAllowed==='function'&&pdAllowed()?(state.reminders?.home?.start==='life-os'||page==='life-os'?tab('life-os','Life OS'):tab('myday','My day')):tab('today','Today'))+tab('week','Week')+
 (state.member.role!=='viewer'?button(dyIcon('plus',22)+'<span>Add</span>','add','aria-label="Add item"','dy-dock-tab add'):'')+
 tab('kitchen','Kitchen')+button(dyIcon('more',22)+'<span>More</span>','menu','aria-label="More sections"','dy-dock-tab')+'</nav>'
}
