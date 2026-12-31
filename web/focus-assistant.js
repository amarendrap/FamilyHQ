// On-device, read-only priority synthesis. Never send personal counts or record content to ChatGPT.
let afWindow='7 days',afScope='All';
const afWindows=['Today','7 days','30 days'],afScopes=['All','Shared','Private'];
const afBtn=(label,key,css='')=>asBtn(label,'focus',key,css);
const afDay=(due,at)=>due<=at?0:due<=exShift(at,7)?1:2;
const afLabels=['Review now','Next 7 days','Days 8–30'];
function afRows(at=today()){
 const rows=[],end=exShift(at,30);
 const add=(id,title,detail,items,scope,action)=>{
  const groups=[[],[],[]];
  for(const item of items)if(item.due&&item.due<=end)groups[afDay(item.due,at)].push(item);
  for(let tier=0;tier<3;tier++)if(groups[tier].length)rows.push({id,title,detail,scope,action:id==='agenda'&&tier>0?(tier===1?'agenda-week':'agenda-month'):action,tier,count:groups[tier].length});
 };
 const s=paSchedule(fpCurrentMinutes(),Array.from({length:31},(_,i)=>exShift(at,i)));
 // Count only dated visible agenda occurrences, exclude the private reservations and submitted work.
 // Distinguish overdue unique entries from future occurrences; projected repeating entries are estimates.
 const unique=new Map();
 for(const x of s.late.concat(s.work))if(x.due&&!noShare(x.module)&&!isBill(x.module)&&!x.privateEvent&&x.status!=='In review'&&!done(x))unique.set([x.module,x.id,x.due,x.time||''].join('|'),x);
 add('agenda','Dated shared plans','Check timing and ownership; repeated plans may be projected.',[...unique.values()],'Shared','agenda');
 // Conflicts are limited to the seven-day existing overlap calculation and count pairs, not people.
 const conflicts=paSchedule();
 add('overlap','Schedule overlaps','Same assigned name; review overlapping times (up to 40 pairs).',conflicts.pairs.filter(x=>!isBill(x.a.module)&&!isBill(x.b.module)).map(x=>({due:x.b.due})),'Shared','balance');
 const goals=fgItems().filter(x=>fgIsGoal(x)&&!x.archived&&!x.closed);
 add('goals','Shared goal targets','Review goal targets not yet reached.',goals.filter(x=>fgStatus(x,at)!=='Reached target'),'Shared','goals');
 add('milestones','Shared goal milestones','Review unfinished milestones, including goals whose targets are reached.',goals.flatMap(x=>(x.milestones||[]).filter(m=>!m.done)),'Shared','goals');
 if(fgManage())add('reviews','Submissions awaiting approval','Review submitted Family Board responsibilities.',bdEvents().filter(x=>x.kind==='work'&&x.status==='In review').map(x=>({due:at})),'Shared','board');
 if(state.care)add('home','Home and garage checks','Review maintenance, lease and warranty dates.',hgEvents(),'Private','care');
 if(state.travel&&cashAccess())add('travel','Travel checks ready','Review current trip and fare-check reminders; no claim that a fare is available.',jtAlerts().map(()=>({due:at})),'Private','travel');
 if(state.health)add('health','Personal reminders','Review in My health; details are not shown here.',(state.health.due||[]).map(()=>({due:at})),'Private','health');
 if(wfAllowed())add('workflow','Workflows ready to review','Preview a private draft or skip; nothing runs automatically.',wfDue().map(()=>({due:at})),'Private','workflow');
 if(cashAccess()&&state.finance){
  const m=paMoney();
  if(m&&(m.room<0||m.over.length))add('budget','Budget review','Planned expenses exceed a recorded budget or category limit.',[{due:at}],'Private','savings');
 }
 if(allowed('documents')&&unlocked())add('renew','Document renewals','Review in the unlocked vault; document names are hidden.',state.records.filter(x=>x.module==='documents'&&!done(x)),'Private','renew');
 return rows.sort((a,b)=>a.tier-b.tier||['overlap','reviews','milestones','goals','agenda','workflow','health','home','travel','budget','renew'].indexOf(a.id)-['overlap','reviews','milestones','goals','agenda','workflow','health','home','travel','budget','renew'].indexOf(b.id));
}
function afVisible(rows,window=afWindow,scope=afScope){
 const tier=afWindows.indexOf(window);
 return rows.filter(x=>x.tier<=tier&&(scope==='All'||x.scope===scope));
}
function afPrompt(rows=afRows()){
 const shared=afScope==='Private'?[]:afVisible(rows,afWindow,'Shared');
 const counts=shared.map(x=>x.title+' · '+afLabels[x.tier]+' · '+x.count).join('\n');
 return 'Suggest a practical family planning checklist for the selected time window ('+afWindow+'). Use only these aggregate shared planning counts, which may overlap; do not invent commitments, people or dates. Ask for details if needed. Suggest up to three next actions and a short check-in. Nothing should be booked, sent or changed.\n'+(counts||'No shared categories flagged within this window.');
}
function afPanel(){
 const rows=afRows(),scope=rows.filter(x=>afScope==='All'||x.scope===afScope),visible=afVisible(rows);
 const totals=afLabels.map((_,k)=>scope.filter(x=>x.tier===k).length);
 const pills=(values,selected,prefix)=>values.map(v=>'<button type="button" class="btn '+(v===selected?'primary':'')+'" aria-pressed="'+(v===selected)+'" data-action="as-focus" data-key="'+esc(prefix+v)+'">'+esc(v)+'</button>').join('');
 const sections=afLabels.map((label,tier)=>{
  const list=visible.filter(x=>x.tier===tier);
  return list.length?'<section class="af-section"><h3>'+label+'</h3>'+list.map(x=>'<div class="af-row"><span class="af-count '+(tier===0?'af-now':'')+'">'+x.count+'</span><div><b>'+esc(x.title)+'</b><p>'+esc(x.detail)+'</p><small>'+esc(x.scope==='Private'?'Private · only your authorized view':'Shared · visible records')+'</small></div>'+afBtn('Review','open:'+x.action)+'</div>').join('')+'</section>':'';
 }).join('');
 return '<div class="af-root">'+asHead('Priority assistant','A focused review of your visible Family HQ records · '+dateLabel(today()))+
 '<div class="af-metrics">'+afLabels.map((label,i)=>'<div><strong>'+totals[i]+'</strong><span>'+label+'</span><small>categories</small></div>').join('')+'</div>'+
 '<div class="af-filters"><div><b>Time window</b><div>'+pills(afWindows,afWindow,'window:')+'</div></div><div><b>Visibility</b><div>'+pills(afScopes,afScope,'scope:')+'</div></div></div>'+
 (sections||'<p class="af-empty">No categories flagged in this view. Check the daily brief or add dated plans.</p>')+
 asActions(asTopic('brief','Daily brief'),asEdit()&&afScope!=='Private'?afBtn('Review a ChatGPT planning request','prompt','primary'):'')+
 asNote('Counts are not a unique task total: categories can overlap. Review now means due today, overdue, or ready to review—not an emergency. Shared schedule overlap alerts use the existing seven-day window. Private categories are never included in the ChatGPT starter. No new background alerts, automatic actions or external sync.')+'</div>';
}
function afAction(key){
 if(key.startsWith('window:')&&afWindows.includes(key.slice(7))){afWindow=key.slice(7);return draw()}
 if(key.startsWith('scope:')&&afScopes.includes(key.slice(6))){afScope=key.slice(6);return draw()}
 if(key==='prompt'&&asEdit())return asPrepare('custom',afPrompt());
 if(!key.startsWith('open:'))return;
 switch(key.slice(5)){
 case 'agenda':return navigate('today');
 case 'agenda-week':return navigate('week');
 case 'agenda-month':return navigate('calendar');
 case 'balance':return asShow('balance');
 case 'goals':return fgOpen();
 case 'board':if(fgManage()){bdTab='Responsibilities';bdWho='';return navigate('board')}return;
 case 'care':if(state.care)return navigate('care');return;
 case 'travel':if(state.travel&&cashAccess())return navigate('journey');return;
 case 'health':if(state.health)return navigate('health');return;
 case 'workflow':if(wfAllowed())return rmGo('Workflows');return;
 case 'savings':if(cashAccess())return asShow('savings');return;
 case 'renew':if(allowed('documents')&&unlocked())return asShow('renew');return;
 }
}
