const wpBtn=(label,cmd,key='',cls='')=>button(label,'wp-'+cmd,'data-key="'+esc(key)+'"',cls);
const wpHint=text=>'<p class="wp-hint">'+esc(text)+'</p>';
const wpBadge=(txt,tone='')=>'<span class="wp-tag '+tone+'">'+esc(txt)+'</span>';
const wpCost=n=>n==null?'Unpriced':finAmt(n);
const wpDateRange=m=>formatDate(m.v.start)+' – '+formatDate(m.days[6].date);
const wpActionBar=body=>'<div class="inline wp-actions">'+body+'</div>';
function wpOpen(m){
 if(!kActive())return kVisit('Meals');
 if(m)wpPlan=m;
 if(!wpPlan)wpPlan=wpFill(wpSnapshot(wpDefaults()));
 modal.innerHTML='';kVisit('Week planner')
}
function wpLaunch(){
 if(!kActive())return '';
 return '<div class="wp-launch">'+lineIcon('week',27)+'<div><b>Plan seven days of meals</b><p>Compare costs and use up pantry ingredients before shopping.</p></div>'+wpBtn(wpPlan?'Resume plan':'Week planner','open','','primary')+'</div>'
}
function wpPreferences(m){
 const v=m.v;
 modalOpen('Plan your week',`<form class="form-grid planform" id="wp-settings">
 ${pfield('start','First day',v.start,'date','required min="'+today()+'" max="'+dateOffset(365)+'"')+pselect('slot','Meal',wpSlots,v.slot)}
 ${pfield('servings','Servings per meal',v.servings,'number','required min="1" max="16"')+pfield('minutes','Maximum minutes',v.minutes,'number','required min="1" max="720"')}
 ${pselect('diet','Menu',wpDiets,v.diet)+pselect('mode','Priority',wpCanPrice()?wpModes:wpModes.filter(x=>x!=='Lowest cost'),v.mode)}
 ${wpCanPrice()?pfield('cap','Ingredient limit ('+finCur()+')',v.cap,'number','min="0" max="9999999" step=".01" placeholder="Optional"',true):''}
 ${pfield('avoid','Leave out ingredients',v.avoid,'text','maxlength="400" placeholder="Eggs, broccoli"',true)}
 <div class="span2">${wpHint('Separate names with commas. The filters only apply to new recipe suggestions. Check all ingredients and package labels for allergies.')+wpHint('Rebuilding replaces this preview, including swaps and locks. Saved meals stay in place.')}</div>
 <div class="span2 inline pend">${submitBtn('Build week')}</div></form>`)
}
function wpBudget(m,t){
 const remain=t.cap==null?null:t.cap-t.amount,unknown=t.unknown||t.manual;
 const msg=t.over?finAmt(t.over)+' over limit':unknown?'Estimate incomplete':remain==null?'No spending limit':finAmt(remain)+' left';
 const ratio=t.cap==null?0:t.cap===0?(t.amount?100:0):Math.min(100,100*t.amount/t.cap);
 const progress=t.cap==null?'':`<div class="wp-gauge"><i style="width:${ratio}%"></i></div>`;
 return `<section class="wp-budget ${t.over?'above':''}">
 <div class="wp-head"><span>${lineIcon('groceries',19)} Ingredient estimate</span>${wpBadge(msg,t.over?'warn':unknown?'sand':'')}</div>
 <div class="wp-total">${esc(finAmt(t.amount))}${t.cap!=null?'<small> of '+esc(finAmt(t.cap))+' '+esc(finCur())+'</small>':''}</div>
 ${progress}
 <p>${t.unknown?esc(t.unknown+' unpriced. '):''}${t.pantryValue?'Using what’s at home reduces estimated ingredient costs by '+esc(finAmt(t.pantryValue))+'.':'Includes only ingredients missing from the pantry.'}</p>
 ${wpBtn('Edit prices','prices')+wpBtn('Set limit','cap')}</section>`
}
function wpCardDay(m,d,i){
 const fixed=d.fixed.length>0,x=d.pick,planned=wpChosen(d);
 const label=fixed?d.fixed.map(x=>x.title).join(' · '):d.off?'No meal planned':x?x.name:'No matching recipe';
 const tags=[];
 if(fixed)tags.push(wpBadge('On calendar'));
 if(planned&&d.locked)tags.push(wpBadge(x.draft?'From draft':'Kept','blue'));
 if(planned&&d.busy)tags.push(wpBadge('Busy schedule','sand'));
 if(planned){
  const exp=wpBefore(m,m.days,d.date).find(s=>x.lines.some(l=>pantryKey(l)===pantryKey(s)));
  if(exp)tags.push(wpBadge(exp.name+' due soon','sand'))
 }
 let meta=fixed?d.fixed.map(x=>done(x)?'Completed':x.recipe?x.recipe.servings+' servings':'No recipe').join(' · '):planned?[x.mins?x.mins+' min':'',x.lines.slice(0,3).map(l=>l.name).join(', ')].filter(Boolean).join(' · '):d.off?'Skipped in this plan':'Try different preferences.';
 const controls=fixed?'':d.off?wpBtn('Include','include',i):!planned?'':wpBtn(d.locked?'Unlock':'Keep','lock',i)+wpBtn('Swap','swap',i)+wpBtn('Skip','skip',i);
 return `<article class="wp-day"><div class="wp-date"><span>${esc(weekday(d.date))}</span><strong>${Number(d.date.slice(-2))}</strong></div>
 <div class="wp-meal">${tags.length?'<div class="wp-tags">'+tags.join('')+'</div>':''}
 ${planned?'<button class="wp-name" data-action="wp-recipe" data-key="'+i+'">'+esc(label)+'</button>':'<b>'+esc(label)+'</b>'}
 ${wpHint(meta)}</div>${controls?'<div class="wp-controls">'+controls+'</div>':''}</article>`
}
function wpLineItem(x,priced){
 const meta=['Need '+kQty(x)];
 if(x.stock)meta.push(foodQty(x.stock,x.unit)+' at home');
 if(x.record)meta.push((x.record.quantity||'No quantity')+' on list');
 if(x.change)meta.push((x.op==='Increase'?'New total ':'Buy ')+foodQty(x.units,x.unit));
 if(x.op==='Check')meta.push('Check units or duplicates manually');
 return `<div class="wp-item"><div><b>${esc(x.name)}</b>${wpHint(meta.join(' · '))}</div><div>${wpBadge(x.op,x.op==='Check'?'warn':x.change?'blue':'')}${priced&&x.missing?'<b>'+esc(wpCost(x.amount))+'</b>':''}</div></div>`
}
function wpShopping(m,t){
 const groups=new Map();
 for(const x of t.lines){
  const group=x.missing?kAisle({title:x.name}):'Already at home';
  if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push(x)
 }
 const breakdown=[...groups].sort(([a],[b])=>Number(a==='Already at home')-Number(b==='Already at home')||a.localeCompare(b));
 const notes='Includes all scheduled recipe meals in these seven days. Earlier recipes reserve stock first. Pantry estimates use matching names and units, earliest dates first.';
 return `<section class="card wp-list">${kSection('Shopping preview',wpBtn('Print','print'))}
 ${wpHint(notes)}
 ${t.manual?'<p class="wp-alert">'+esc(t.manual+' quantities need a manual check. Those items will stay unchanged.')+'</p>':''}
 ${breakdown.map(([group,items])=>'<h3>'+esc(group)+'</h3>'+items.map(x=>wpLineItem(x,wpCanPrice())).join('')).join('')||wpHint('No ingredients to shop for yet.')}
 ${wpCanPrice()?wpHint('Ingredient estimates include missing amounts already on the list. Whole pack prices round up. Default CAD estimates are illustrative and exclude unpriced items, taxes and delivery.')+wpBtn('Edit prices','prices'):''}</section>`
}
function wpSummary(m,t){
 const active=m.days.filter(wpChosen).length,fixed=m.days.filter(d=>d.fixed.length).length;
 const savings=wpCanPrice()?wpSaving(m,t):null;
 const offer=savings?`<div class="wp-offer"><div>${lineIcon('savings',20)}<b>Save ${esc(finAmt(t.amount-savings.amount))}</b></div>
 ${wpHint(weekday(m.days[savings.i].date,'long')+' · Replace '+m.days[savings.i].pick.name+' with '+savings.r.name+'.')}
 ${wpBtn('Review swap','save-swap',savings.i,'subtle')}</div>`:'';
 const counts=[['Proposed meals',active],['Dates already planned',fixed],['Ingredients fully stocked',t.covered+' of '+t.lines.length],['Shopping list changes',t.changes.length]];
 const basket=wpCanPrice()?'<div class="wp-pair"><span>Full list after changes</span><b>'+esc(finAmt(t.basket))+'</b></div>'+wpHint('Includes other groceries on your list.'+(t.pending?' Excludes '+t.pending+' unpriced items.':'')):'';
 return `<aside class="wp-side">${wpCanPrice()?wpBudget(m,t):''}
 <section class="card"><h2>Before you shop</h2>${counts.map(([label,v])=>'<div class="wp-pair"><span>'+esc(label)+'</span><b>'+v+'</b></div>').join('')}${basket}
 ${wpActionBar(wpBtn('Review & save','confirm','','primary')+wpBtn('View list','list'))}
 ${offer}</section>
 <section class="card wp-ai"><h2>${lineIcon('drafts',21)} Plan with ChatGPT</h2>${wpHint('Request new recipes or open a private draft. You review every detail before sharing.')}
 ${wpActionBar(wpBtn('Request recipes','ask')+wpBtn('Recipe drafts','drafts'))}</section></aside>`
}
function wpView(){
 const m=wpPlan;
 if(!m||!kActive())return '';
 const t=wpTotals(m),v=m.v;
 const introBar=intro('Weekly meal planner','Review recipes and groceries before adding them to your kitchen.',kOpen('Meals','Kitchen')+wpBtn('Preferences','settings','','primary'));
 const summary=[wpDateRange(m),v.slot+' for '+v.servings,v.diet,v.minutes+' min max',v.mode].join(' · ');
 const warning=wpStale(m)?'<div class="wp-alert">Your kitchen changed. Recheck this preview before saving. '+wpBtn('Refresh plan','rebase')+'</div>':'';
 const source=m.origin?wpHint('Imported '+m.origin.loaded+' recipes from “'+m.origin.title+'”. '+m.origin.left+' other items stayed in the draft. Quantities are scaled to '+v.servings+'. Verify ingredients, labels and cooking steps. Original draft retained.'):'';
 const info=!m.pool.length?'<p class="wp-alert">No matching suggestions. Adjust your meal type, time or exclusions in Preferences.</p>':'';
 const tools=wpActionBar(wpBtn('Replan unlocked days','redo')+wpBtn('Save private draft','draft')+wpBtn('Review & save','confirm','','primary'));
 return `<div class="kitchen wp">${introBar}${warning}${source}<div class="wp-bar">${lineIcon('week',22)}<b>${esc(summary)}</b></div>
 <div class="wp-grid"><div class="wp-main"><section class="card wp-days">${kSection('Your seven days',wpBtn('Shopping preview','list','', 'subtle'))}
 ${wpHint('Choose a recipe to see instructions. Keep a favourite before replanning.')}${info}
 ${m.days.map((d,i)=>wpCardDay(m,d,i)).join('')}
 ${tools}${wpHint('Your preview stays in this tab. Only saved meals and groceries appear in the shared Kitchen. Check ingredients and package labels for allergies.')}</section>
 ${wpShopping(m,t)}</div>${wpSummary(m,t)}</div></div>`
}

function wpRecipe(m,d){
 const r=d.pick,recipe=scaledRecipe(r,m.v.servings);
 modalOpen(r.name,`<p>${esc([weekday(d.date,'long'),recipe.servings+' servings',r.mins?r.mins+' min':''].filter(Boolean).join(' · '))}</p>
 <div class="wp-detail">${recipe.lines.map(l=>'<div class="wp-pair"><span>'+esc(l.name)+'</span><b>'+esc(kQty(l))+'</b></div>').join('')}</div>
 <h3>Preparation</h3><p class="kit-directions">${esc(recipe.steps)}</p>
 ${wpHint('Check ingredient labels, dates and directions before cooking. Quantities are rounded up. Allow for seasonings and oil.') }`)
}
function wpSwap(m,i,save){
 const d=m.days[i],t=wpTotals(m);
 const options=wpAlternatives(m,i).filter(x=>x.r!==d.pick&&(!save||x.repeat<2&&!x.manual&&!x.unknown&&x.amount<t.amount));
 if(save)options.sort((a,b)=>a.unknown-b.unknown||a.amount-b.amount);
 const html=options.map(x=>{
  const diff=t.amount-x.amount;
  const price=!wpCanPrice()?'':x.unknown?' · Incomplete estimate':' · '+finAmt(x.amount)+' for the week'+(t.unknown||!diff?'':diff>0?' · Save '+finAmt(diff):' · '+finAmt(-diff)+' more');
  return `<div class="wp-item"><div><b>${esc(x.r.name)}</b>${wpHint(x.r.mins+' min'+price+(x.repeat?' · Already planned '+x.repeat+'×':''))}${x.early?wpBadge('Uses ingredients due soon','sand'):''}</div>${wpBtn('Choose','choose',i+'|'+x.r.index)}</div>`
 }).join('');
 modalOpen('Swap '+weekday(d.date,'long')+'’s meal',wpHint('Replacing '+d.pick.name+'. Your replacement will be kept during replanning.')+(html||wpHint('No other recipes fit the current preferences.')))
}
function wpPrices(m){
 const lines=wpTotals(m).lines.filter(x=>x.missing);
 if(!lines.length)throw Error('No missing ingredients to price.');
 const body=lines.map((l,i)=>{
  const q=m.quotes.get(l.key);
  return `<fieldset class="wp-price"><legend>${esc(l.name)}</legend>
  ${wpHint('Missing '+foodQty(l.missing,l.unit)+' · '+(l.amount==null?'No default price':wpCost(l.amount)+' · '+l.source))}
  ${pfield('qty'+i,'Pack size ('+l.unit+')',q?.size??l.missing,'number','min="1" max="99999999" step="1"')}
  ${pfield('cost'+i,'Pack price ('+m.currency+')',q?finDec(q.cents):'','number','min="0" max="999999" step=".01" placeholder="Default"')}
  </fieldset>`
 }).join('');
 modalOpen('Price your groceries','<form id="wp-prices">'+wpHint('Enter the price and size of one pack. The list rounds up to whole packs. Clear a price to restore the default. These rates apply to this preview only.')+body+wpActionBar(submitBtn('Update estimates'))+'</form>');
 document.getElementById('wp-prices').lines=lines
}
function wpConfirm(m){
 if(wpStale(m))throw Error('The kitchen changed. Refresh the plan first.');
 const t=wpTotals(m),meals=wpMeals(m),n=t.changes.length;
 if(!meals.length&&!n)throw Error('There are no new meals or groceries to save.');
 const list=meals.map(x=>'<div class="wp-pair"><span>'+esc(formatDate(x.due))+'</span><b>'+esc(x.title)+'</b></div>').join('');
 const selection=n&&n<=40?`<label class="wp-check"><input type="checkbox" name="shop" checked ${meals.length?'':'required'}>Add or increase ${n} grocery ${n===1?'item':'items'}</label>
 ${t.changes.map(x=>wpLineItem(x,wpCanPrice())).join('')}`:n>40?wpHint('More than 40 grocery changes. Save meals first and add groceries in batches from the Kitchen.'):'';
 if(!meals.length&&n>40)throw Error('Add groceries in batches from the Kitchen.');
 const warnings=[];
 if(t.manual)warnings.push(t.manual+' manual checks will stay out of this update.');
 if(wpCanPrice()){
  if(t.over)warnings.push('The ingredient estimate is '+finAmt(t.over)+' over your limit.');
  if(t.unknown)warnings.push(t.unknown+' unpriced ingredients are excluded.');
 }
 modalOpen('Review your week',`<form id="wp-confirm">
 ${wpHint(wpDateRange(m)+' · '+meals.length+(meals.length===1?' new meal.':' new meals.')+' This shares the selections below with household members who have Kitchen access.')}
 ${list}${selection}${warnings.length?'<p class="wp-alert">'+esc(warnings.join(' '))+'</p>':''}
 ${wpHint('Increases replace an existing quantity with the displayed total and move later grocery due dates to the start of this plan. Nothing is purchased. Pantry amounts change only when you cook or update stock.')}
 ${wpCanPrice()?wpHint('Ingredient estimate '+finAmt(t.amount)+' · Full shopping list if included '+finAmt(t.basket)+(t.pending?' · '+t.pending+' unpriced items excluded.':'')):''}
 <div class="inline pend">${wpBtn('Keep editing','cancel')+submitBtn('Save to Kitchen')}</div></form>`)
}
async function wpDraftList(){
 await loadInbox();
 const cards=privateDrafts.filter(d=>d.items.some(x=>x.module==='meals'&&x.recipe?.steps)).map(d=>`<div class="wp-item"><div><b>${esc(d.title)}</b>${wpHint(d.source+' · '+d.items.filter(x=>x.recipe?.steps).length+' recipes')}</div>${wpBtn('Preview','import',d.id)}</div>`).join('');
 modalOpen('Private recipe drafts',wpHint('Preview the first seven days for one meal type. Other items and the original draft stay in My drafts. Opening a draft replaces this preview.')+(cards||wpHint('No recipe drafts yet. Request recipes with ingredients and steps, or save a week here for later.'))+pbtn('All drafts','inbox'))
}
function wpRebase(m){
 const next=wpSnapshot({...m.v,start:m.v.start<today()?today():m.v.start});
 if(next.currency===m.currency)next.quotes=m.quotes;
 for(const d of next.days){
  const was=m.days.find(x=>x.date===d.date);
  if(was&&!was.fixed.length&&!d.fixed.length)Object.assign(d,{off:was.off,pick:was.pick,locked:was.locked});
  if(!was||was.fixed.length&&!d.fixed.length)d.off=!d.fixed.length
 }
 next.origin=m.origin;
 return next
}
async function wpAct(cmd,el){
 if(!kActive())return;
 const key=el.dataset.key||'',m=wpPlan,i=Number(key);
 if(cmd==='open')return wpOpen();
 if(cmd==='next'){
  if(wpPlan&&!confirm('Replace your current meal preview with next week’s dinners? Your saved meals and drafts will stay unchanged.'))return;
  return wpOpen(wpFill(wpSnapshot({...wpDefaults(),start:key})))
 }
 if(cmd==='import'){
  const draft=privateDrafts.find(x=>x.id===key);
  if(!draft)throw Error('Refresh your drafts.');
  return wpOpen(wpFromDraft(draft))
 }
 if(!m)return;
 const day=m.days[i];
 switch(cmd){
  case 'settings':return wpPreferences(m);
  case 'lock':day.locked=!day.locked;break;
  case 'include':day.off=false;if(!day.pick)day.pick=wpAlternatives(m,i)[0]?.r;break;
  case 'skip':day.off=true;break;
  case 'swap':case 'save-swap':return wpSwap(m,i,cmd==='save-swap');
  case 'choose':{
   const [n,pick]=key.split('|'),d=m.days[+n];
   d.pick=m.pool.find(x=>String(x.index)===pick);d.locked=true;modal.innerHTML='';break
  }
  case 'recipe':return wpRecipe(m,day);
  case 'redo':{
   const old=m.days;
   wpFill(m);
   if(old.every((x,i)=>x.pick===m.days[i].pick)){
    const idx=m.days.findIndex(d=>wpChosen(d)&&!d.locked);
    const opt=idx<0?null:wpAlternatives(m,idx).find(x=>x.r!==m.days[idx].pick&&x.repeat<2);
    if(opt)m.days[idx].pick=opt.r;
    else toast('No other unlocked recipes fit. Try different preferences.')
   }
   break
  }
  case 'print':return window.print();
  case 'prices':if(wpCanPrice())return wpPrices(m);return;
  case 'cap':if(wpCanPrice())return modalOpen('Ingredient limit','<form id="wp-cap">'+pfield('cap','Limit ('+finCur()+')',m.v.cap,'number','min="0" max="9999999" step=".01" placeholder="No limit"')+wpHint('Applies to missing ingredients for this week. The monthly budget stays unchanged.')+wpActionBar(submitBtn('Apply limit'))+'</form>');return;
  case 'confirm':return wpConfirm(m);
  case 'rebase':return wpOpen(wpRebase(m));
  case 'list':return document.querySelector('.wp-list').scrollIntoView({block:'start'});
  case 'cancel':return closeModal();
  case 'draft':{
   if(!wpMeals(m).length)throw Error('Choose at least one new meal.');
   return modalOpen('Save a private draft','<form id="wp-draft">'+pfield('title','Draft title',m.v.slot+' · '+wpDateRange(m),'text','maxlength="150" required')+wpHint('Keep the proposed recipes in My drafts for seven days. You can reopen them on another device. Meal preferences are kept. Prices and grocery rows are recalculated when you return.')+wpActionBar(submitBtn('Save draft'))+'</form>')
  }
  case 'drafts':return wpDraftList();
  case 'ask':{
   await loadInbox();
   if(asWaiting())return modalOpen('Another request is active',wpHint('Finish your previous ChatGPT request or wait until it expires before requesting new recipes. No new request has been created.')+asPending()+pbtn('My drafts','inbox'));
   return modalOpen('Get new recipes',`<form id="wp-ask">${wpHint('Create an optional request using the open dates, portions, diet, exclusions, cooking time and ingredient limit. Preview and edit the exact text next.')}
   <label class="wp-check"><input type="checkbox" name="stock">Include up to 20 pantry batches with quantities and dates</label>
   ${wpHint('Use the Family HQ plugin in ChatGPT to return a private draft. Import it here to check costs and availability before saving.')+wpActionBar(submitBtn('Review request'))}</form>`)
  }
 }
 draw()
}
async function wpSubmit(form,fd,v){
 const m=wpPlan;
 if(!kActive()||!m)throw Error('Reopen your meal planner.');
 switch(form.id){
  case 'wp-settings':{
   const plan=wpSnapshot(v);plan.quotes=m.currency===plan.currency?m.quotes:new Map();
   return wpOpen(wpFill(plan))
  }
  case 'wp-cap':if(wpCanPrice())m.v=wpInputs({...m.v,cap:v.cap});break;
  case 'wp-prices':{
   if(!wpCanPrice())return;
   const quotes=new Map(m.quotes);
   for(const [n,x] of form.lines.entries()){
    const cost=v['cost'+n],size=Number(v['qty'+n]);
    if(!cost){quotes.delete(x.key);continue}
    if(!Number.isSafeInteger(size)||size<=0||Math.ceil(x.missing/size)*size>99999999||!Number.isFinite(+cost)||+cost<0||Number(cost)*Math.ceil(x.missing/size)>9999999999)throw Error('Check the pack size and price for '+x.name+'.');
    quotes.set(x.key,{size,cents:Math.round(Number(cost)*100)})
   }
   m.quotes=quotes;break
  }
  case 'wp-draft':{
   const items=wpMeals(m);
   await api('planner/drafts','POST',{title:v.title,items,weekOptions:{...m.v,currency:m.currency}});
   toast('Saved privately in My drafts for seven days.');break
  }
  case 'wp-ask':
   if(wpStale(m))throw Error('Refresh the meal plan before preparing a request.');
   return asPrepare('meals',wpAsk(m,fd.has('stock')));
  case 'wp-confirm':{
   if(wpStale(m))throw Error('Refresh this plan before saving.');
   const result=await api('kitchen','POST',wpPayload(m,fd.has('shop')),m.version);
   modal.innerHTML='';wpPlan=null;kTab='Meals';kDay=m.v.start;await refresh();
   window.scrollTo(0,0);toast('Saved '+result.meals+' meals and '+result.groceries+' grocery changes.');return
  }
 }
 modal.innerHTML='';draw()
}
