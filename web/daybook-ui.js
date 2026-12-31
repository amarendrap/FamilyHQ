const pdBtn=(label,act,key='',css='',attrs='')=>`<button type="button" class="${css}" data-action="pd-${act}" data-key="${esc(key)}" ${attrs}>${label}</button>`;
const pdLabel=s=>'aria-label="'+esc(s)+'" title="'+esc(s)+'"';
const pdIcon=(s,n=20)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${({
 pencil:'M15 5l4 4M4 20l5-1L21 7a1 1 0 0 0 0-2l-2-2a1 1 0 0 0-2 0L5 15z',
 left:'M14.5 5l-7 7 7 7',right:'M9 5l7 7-7 7',
 tick:'M3 12l6 6L21 5',add:'M5 12h14M12 5v14',
 glass:'M12 2C9 7 5 11 5 15a7 7 0 1 0 14 0c0-4-4-8-7-13z',
 walk:'M13 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4M4 12l5-4 4 1 3 4h5M12 9l-2 6 5 2 1 5M9 14l-2 5-5 1',
 phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M11 18h2',
 care:'M6 3h8v5H6zM7 8v2l-3 3v8h12v-8l-3-3V8M8 16h4M20 4v6m-3-3h6',
 moon:'M14 3a9 9 0 1 0 7 12A10 10 0 0 1 14 3zM5 3v4M3 5h4',
 book:'M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1zM12 6v15',
 star:'M12 2l3 6.4 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1z',
 circle:'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0',
 team:'M9 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8M2 20a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8m1 2q5 1 5 6'
 })[s]}"/></svg>`;
function pdShell(side,content,alerts){
 const nav=(label,id)=>`<button type="button" data-action="navigate" data-page="${id}" ${id==='myday'?'aria-current="page"':''}>${label}</button>`;
 const headBtn=(s,a,l)=>`<button type="button" data-action="${a}" class="pd-mini" ${pdLabel(l)}>${s}</button>`;
 return `<div class="pd-root">${side}<header class="pd-bar"><div class="pd-bound">
 <div class="pd-brand">${headBtn(dyIcon('more',24),'menu','Household menu')}<span class="pd-logo">${lineIcon('home',24)}</span>Family HQ</div>
 <nav aria-label="Dashboard pages">${nav('Life OS','life-os')+nav('My day','myday')+nav('Agenda','today')+nav('Family week','week')+nav('Overview','dashboard')}</nav>
 <div class="pd-tools">${headBtn(lineIcon('search',22),'pd-search','Search Family HQ')}${headBtn(lineIcon('bell',23)+(alerts?'<i>'+Math.min(99,alerts)+'</i>':''),'alerts','Reminders')}${pdBtn(esc(initials(memberName())),'home','','pd-avatar',pdLabel('Home settings for '+memberName()))}</div>
 </div></header><main class="pd-bound pd-main">${state.backupWarning?'<p class="error">The daily backup couldn’t finish. Check Backup &amp; recovery.</p>':''}${content}</main></div>`
}
function pdSun(){
 return '<svg class="pd-sun" viewBox="0 0 80 80" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" aria-hidden="true"><g transform="rotate(-12 40 40)"><circle cx="40" cy="40" r="23" fill="var(--lemon)"/><path d="M33 33v5m14-5v5M30 45q10 13 20 0M40 3v7m0 60v7M3 40h7m60 0h7M14 14l5 5m42 42 5 5M14 66l5-5m42-42 5-5"/></g></svg>'
}
function pdHeading(d){
 const date=new Date(d.date+'T12:00Z').toLocaleDateString('en-CA',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'});
 const step=n=>pdBtn(pdIcon(n<0?'left':'right',17),'day',dayPlus(d.date,n),'pd-mini',pdLabel(n<0?'Previous day':'Next day'));
 return `<div class="pd-heading"><h1>My day${pdSun()}</h1>
 <div class="pd-picker">${step(-1)}<label>${lineIcon('calendar',20)}<span>${esc(date)}</span><input id="pd-date" type="date" value="${d.date}" min="1900-01-08" max="2100-12-28" aria-label="Choose day"></label>${step(1)}${d.date!==d.at?pdBtn('Today','day',d.at,'pd-home') :''}</div>
 <div class="pd-actions">${pdBtn(dyIcon('tune',21),'edit','config','pd-adjust',pdLabel('Customize my trackers'))}${pdBtn(pdIcon('add',21)+'Add task','add','','pd-action')}</div></div>`
}
const pdPencil=(key,title)=>pdBtn(pdIcon('pencil',18),'edit',key,'pd-mini pd-pencil',pdLabel('Edit '+title));
const pdHead=(title,side='')=>'<div class="pd-h"><h2>'+esc(title)+'</h2>'+side+'</div>';
function pdTime(n,compact=false){
 if(n<60)return n+(compact?'m':' min');
 return Math.floor(n/60)+'h'+(n%60?' '+n%60+'m':'')
}
function pdTaskRow(x,d){
 const on=d.top.includes(x),disabled=d.future||!x.mine&&(!x.checkable||x.done);
 const blurb=x.mine?'Personal task':x.label+(x.preview?' · repeat preview':'')+(x.name?' · '+x.name:'');
 const title=(x.mine?'':pdIcon('team',16))+'<span>'+esc(x.title)+'</span>';
 const time=x.time?'<small>'+esc(twelve(x.time))+'</small>':'';
 const label=x.title+' · '+blurb+(x.time?' · '+twelve(x.time):'');
 const star=pdBtn(pdIcon('star',17),'star',x.ref,'pd-star',dyPressed(on)+' '+pdLabel((on?'Remove from top 3 · ':'Add to top 3 · ')+x.title));
 const right=x.done?pdIcon('tick',22):disabled?pdIcon('right',19):pdIcon('circle',22);
 const check=pdBtn(right,disabled?'open':'check',x.ref,'pd-check',pdLabel((disabled?x.done?'Completed · ':'View · ':x.done?'Reopen · ':x.mine?'Complete · ':'Complete shared task · ')+x.title)+(disabled?'':' '+dyPressed(x.done)));
 return `<div class="pd-task${x.done?' is-done':''}">${star}${pdBtn(title+time,'open',x.ref,'pd-task-name',pdLabel(label))}<span class="pd-duration">${!x.mine&&!x.minutes?'—':pdTime(x.minutes)}</span>${check}</div>`
}
function pdTasks(d){
 const rows=d.list.length?d.list.map(t=>pdTaskRow(t,d)).join(''):pdSuggestions.map(([title,n],i)=>
  pdBtn('<span>'+esc(title)+'</span><span class="pd-duration">'+pdTime(n)+'</span>'+pdIcon('add',18),'suggest',i,'pd-suggest',pdLabel('Add '+title))).join('');
 const side=d.list.length?'<span class="pd-tally">'+d.count+' / '+d.list.length+' done</span>':'<span class="pd-tally">Starter ideas</span>';
 return `<section class="pd-card pd-yellow pd-tasks">${pdHead(d.date===d.at?'Today’s tasks':'Day’s tasks',side)}
 <div class="pd-table"><div class="pd-col"><span>${d.list.length?'Task':'Choose a task'}</span><span>Time</span></div>
 <div class="pd-rows" data-date="${d.date}" tabindex="0" aria-label="Tasks and planned minutes">${rows}</div></div>
 <div class="pd-task-foot">${d.list.length?pdBtn(pdIcon('add',18)+'Add task','add'):pdBtn('Use starter plan','starter','','pd-dark') }${pdBtn(pdIcon('team',18)+'Shared routine','shared')}</div></section>`
}
function pdGoal(d){
 const title=d.date===d.at?'Today’s goal':'Day’s goal';
 const value=d.total?pdTime(d.minutes,true):d.count,desc=d.total?'of '+pdTime(d.total,true)+' planned':'of '+d.list.length+' tasks done';
 const copy=d.entry.goal||d.top[0]?.title||'Set one focus for the day';
 return `<section class="pd-card pd-blue pd-goal">${pdHead(title,pdPencil('goal','goal'))}
 <div class="pd-big"><b>${value}</b><span>${desc}</span></div>
 <div class="pd-progress" role="progressbar" aria-label="Daily progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(d.progress*100)}"><div style="width:${d.progress*100}%"></div></div>
 ${pdBtn(esc(copy),'edit','goal','pd-prompt'+(d.entry.goal||d.top.length?'':' is-empty'))}</section>`
}
function pdMood(d){
 const face=i=>`<svg viewBox="0 0 54 54" stroke="currentColor" fill="none" stroke-linecap="round" stroke-width="2.6" aria-hidden="true"><circle cx="27" cy="27" r="24"/>${i===0?'<path d="M14 23q4-9 8 0m10 0q4-9 8 0"/>':'<g fill="currentColor" stroke="none"><circle cx="18.5" cy="22" r="2.7"/><circle cx="35.5" cy="22" r="2.7"/></g>'}<path d="${['M15 32q12 17 24 0','M17 35h20','M16 39q11-14 22 0'][i]}"/></svg>`;
 return `<section class="pd-card pd-pink pd-mood"><div><h2>Mood</h2><p>${d.future?'Check in that day':d.past?'How was your day?':'How’s your day?'}</p></div><div class="pd-faces">${['Great','Good','Meh'].map((t,i)=>pdBtn(face(i)+'<span>'+t+'</span>','mood',t,'',dyPressed(d.entry.mood===t)+(d.future?' disabled':''))).join('')}</div></section>`
}
function pdWater(d){
 const n=d.entry.water||0,k=d.config.cups;
 const glass=i=>`<svg viewBox="0 0 34 48" aria-hidden="true"><path d="M3 3H31L27 45H7Z" fill="none" stroke="currentColor" stroke-width="2.5"/>${i<=n?'<path fill="currentColor" d="M7.5 15q5-3 10 0t9 0L24 42H10Z"/>':''}</svg>`;
 return `<section class="pd-card pd-green pd-water"><div><h2>Water</h2><p><b>${n} / ${k}</b> glasses</p></div><div class="pd-glasses" style="--cups:${k}">${Array.from({length:k},(_,j)=>pdBtn(glass(j+1),'water',j+1,'',dyPressed(j<n)+' '+pdLabel(n===j+1?'Remove glass '+(j+1):'Set water to '+(j+1)+(j?' glasses':' glass'))+(d.future?' disabled':''))).join('')}</div></section>`
}
function pdSchedule(d){
 return `<section class="pd-card pd-pink pd-week">${pdHead(pdMonday(d.at)===pdWeek.week?'This week':'Week of '+formatDate(pdWeek.week),pdBtn('Family week','week','','pd-week-link'))}
 <div class="pd-events">${d.schedule.map(({day,items,log},i)=>{
  const date=new Date(day+'T12:00Z'),t=items.find(x=>log?.top?.includes(x.ref)&&!x.done)||items.find(x=>x.time&&!x.done&&(!x.repeat||x.repeat==='None'))||items.find(x=>x.time&&!x.done)||items.find(x=>!x.done)||items[0];
  const detail=t?esc((t.time?twelve(t.time)+' · ':'')+t.title):'No plans yet';
  return pdBtn(`<b>${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]}</b><i>${date.getUTCDate()}</i><span class="${t?'':'is-empty'}">${detail}</span>${items.length>1?'<small>+'+(items.length-1)+'</small>':''}`,'day',day,'pd-event',dyPressed(day===d.date)+' '+pdLabel(dyAt(day)+(t?' · '+t.title:'')))
 }).join('')}</div></section>`
}
function pdHabits(d){
 const names=['Water',...d.config.habits],icons=['glass','walk','book','phone','care','moon'];
 const heads=d.schedule.map(({day},i)=>pdBtn('MTWTFSS'[i],'day',day,'pd-letter',pdLabel(dyAt(day))+' '+dyPressed(day===d.date))).join('');
 const grid=names.map((name,i)=>{
  const cells=d.schedule.map(({day,log})=>{
   const on=i?!!(log.habit&(1<<(i-1))):(log.water||0)>=d.config.cups;
   const attr=pdLabel(name+' · '+dyAt(day)+(i===0?' · '+(log.water||0)+' glasses · Edit water':''))+' '+dyPressed(on)+(day>d.at?' disabled':'');
   return pdBtn('<i></i>',i?'habit':'water-day',i?i-1+'|'+day:day,'pd-dot'+(day===d.date?' pd-current':''),attr)
  }).join('');
  return '<div class="pd-tr"><span>'+pdIcon(icons[i],18)+'<span>'+esc(name)+'</span></span>'+cells+'</div>'
 }).join('');
 return `<section class="pd-card pd-blue pd-habits"><div class="pd-tr pd-tr-head"><div class="pd-h"><h2>Habit tracker</h2>${pdPencil('config','trackers')}</div>${heads}</div>${grid}</section>`
}
function pdBase(d){
 const care=d.config.care.map((t,i)=>{
  const yes=!!(d.entry.care&(1<<i));
  return pdBtn('<span>'+esc(t)+'</span>'+pdIcon(yes?'tick':'circle',21),'care',i,'pd-care-row',dyPressed(yes)+(d.future?' disabled':''))
 }).join('');
 const picks=Array.from({length:3},(_,i)=>{
  const t=d.top[i];
  return pdBtn('<b>'+(i+1)+'</b><span>'+esc(t?.title||(d.list.length?'Choose a priority':'Add a task'))+'</span>'+(t?.done?pdIcon('tick',19):''),t?'open':'edit',t?t.ref:'top','pd-pin'+(!t?' is-empty':''))
 }).join('');
 return `<div class="pd-base"><section class="pd-card pd-green">${pdHead('Self-care',pdPencil('config','self-care'))+care}</section>
 <section class="pd-card pd-yellow">${pdHead('Top 3',pdPencil('top','priorities'))+picks}</section>
 <section class="pd-card pd-pink pd-notes">${pdHead('Notes',pdPencil('note','notes'))}${pdBtn(esc(d.entry.note||'Write a private note…'),'edit','note','pd-paper'+(d.entry.note?'':' is-empty'))}</section></div>`
}
function pdView(){
 if(!pdAllowed())return '';
 if(pdError)return '<div class="pd-fail"><h1>My day</h1><p>'+esc(pdError)+'</p>'+pdBtn('Try again','reload','','pd-action')+'</div>';
 if(!pdWeek||pdWeek.week!==pdMonday(pdDate()))return '<div role="status" class="pd-fail">Opening your day…</div>';
 const d=pdModel();
 return pdHeading(d)+'<div class="pd-layout">'+pdTasks(d)+'<div class="pd-side">'+pdGoal(d)+pdMood(d)+pdWater(d)+'</div>'+pdSchedule(d)+pdHabits(d)+'</div>'+pdBase(d)+
 '<footer class="pd-bottom">'+pdBtn(dyIcon('tune',18)+'Customize home','home')+pnav('Life OS','life-os')+pnav('Today’s agenda','today')+pnav('Habits & routines','habits')+pnav('Career & learning','career')+pnav('Life goals','life-goals')+pnav('Personal coach','coach')+button('Action planner','co-planner')+pnav('Executive dashboard','executive')+button('Weekly review & alerts','ex-review')+pnav('All tools','dashboard')+(!state.settings.setup&&isAdmin()?button('Set up household','setup'):'')+'</footer>'
}
