let kTab='Meals',kDay='',kFilter='All',kSearch='',kPicked=new Set(),kChoices=[],kOrder=null;
const kActive=()=>writable('groceries');
const kBtn=(label,action,key='',cls='')=>button(label,'kit-'+action,`data-key="${esc(key)}"`,cls);
const kOpen=(tab,title,cls='')=>kBtn(title||tab,'open',tab,cls);
const kUi=(label,action,key,cls='')=>kActive()?kBtn(label,action,key,cls):'';
const kSection=(s,action='')=>`<div class="kit-head"><h2>${esc(s)}</h2><div class="inline">${action}</div></div>`;
const kHint=t=>`<p class="kit-help">${esc(t)}</p>`;
const kBlank=(s,t,a='')=>`<div class="kit-empty"><b>${esc(s)}</b>${kHint(t)}${a}</div>`;
const kBadge=(name,tone='')=>`<span class="kit-tag ${tone}">${esc(name)}</span>`;
const kGrocery=()=>state.records.filter(x=>x.module==='groceries'&&!done(x)).sort((a,b)=>a.title.localeCompare(b.title));
const kPrices=()=>!!state.finance;
const kFresh=x=>!x.expires||x.expires>=today();
const kSoon=x=>x.qty>0&&x.expires&&x.expires<=dateOffset(3);
const kByDate=(a,b)=>(a.expires||'9999').localeCompare(b.expires||'9999')||a.name.localeCompare(b.name);
const kExpiring=()=>kitchenStock().filter(kSoon).sort(kByDate);
const kQty=x=>foodQty(x.qty,x.unit);
const kName=(l,qty=l.qty)=>l.name+' · '+foodQty(qty,l.unit);
const kMatch=x=>!kSearch||foodKey(x).includes(foodKey(kSearch));
const kTabBtn=(t,id)=>`<button data-action="kit-tab" data-key="${t}" aria-pressed="${kTab===t}">${lineIcon(id,18)}${t}</button>`;
const kPicker=(name,label,arr,selected)=>`<label class="kit-select"><span>${esc(label)}</span><select name="${name}">${options(arr,selected)}</select></label>`;
const kHoldings=()=>{
 const totals=new Map();
 for(const x of kitchenStock()){
  const key=pantryKey(x),v=totals.get(key)||{id:x.id,name:x.name,qty:0,unit:x.unit,low:0};
  v.low=Math.max(v.low,x.low);if(kFresh(x))v.qty+=x.qty;totals.set(key,v)
 }
 return totals
};
const kIsLow=x=>x.low>0&&x.qty<=x.low;
const kLow=()=>[...kHoldings().values()].filter(kIsLow);
function kMealWeek(){
 const start=dayPlus(kDay,-((new Date(kDay+'T12:00:00Z').getUTCDay()+6)%7)),days=Array.from({length:7},(_,i)=>dayPlus(start,i));
 const meals=state.records.filter(x=>x.module==='meals'&&x.status!=='Cancelled'&&days.includes(x.due)).sort((a,b)=>(a.due+(a.time||'99')).localeCompare(b.due+(b.time||'99')));
 return {start,days,meals}
}
function kVisit(tab){
 kTab=tab;kFilter=tab==='Pantry'?'Active':'All';kSearch='';if(!kDay)kDay=today();
 if(page!=='kitchen')navigate('kitchen');else{draw();window.scrollTo(0,0)}
}
function kitDrawing(){
 return `<svg class="kit-art" viewBox="0 0 282 159" aria-hidden="true" fill="none">
 <ellipse cx="146" cy="143" rx="117" ry="9" fill="#c6d7b6"/>
 <path d="M35 133C8 113 7 97 16 86s26-4 28 10C31 58 43 48 54 49c14 2 15 27 9 49 16-26 30-25 35-16 11 18-17 38-40 51" fill="#70a25d"/>
 <path d="M29 103l25 30m1-65 1 62m23-39-22 42" stroke="#285b42" stroke-width="2.4" stroke-linecap="round"/>
 <g transform="rotate(24 195 85)"><rect x="178" y="-1" width="40" height="129" rx="20" fill="#ca773a"/><rect x="176" y="-1" width="37" height="125" rx="19" fill="#ecaa53"/><path d="M181 28q14 1 25-15m-25 39q14 1 25-15m-25 39q14 1 25-15" stroke="#ffe2a4" stroke-width="6" stroke-linecap="round"/></g>
 <path d="M128 85C75 79 61 40 80 36 76 13 100 17 110 31 116 5 144 11 143 41 171 14 188 43 168 64l-20 29" fill="#27694a"/>
 <path d="M127 85l-23-44m27 44 3-54m2 50 24-32" stroke="#9abd75" stroke-width="2.6" stroke-linecap="round"/>
 <path d="M87 65c-5-15-20-21-25-14 0 8 11 18 25 14m-5-2c-12-30 3-39 10-28 4 6 0 18-10 28" fill="#4d8a48"/>
 <path d="M77 63q10-14 23-3l41 60-25 11Z" fill="#ef833e"/><path d="M88 80l9-6m-4 16 10-6" stroke="#b8531c" stroke-width="3" stroke-linecap="round"/>
 <circle cx="153" cy="80" r="27" fill="#e26749"/><path d="M148 61l-14-7 13 1 6-12 3 12 14 3-13 5-1 10Z" fill="#214c37"/>
 <path d="M70 75h143l-15 57q-3 10-15 10H98q-11 0-14-10Z" fill="#b57b40"/><path d="M76 80h131l-14 52q-2 7-11 7H99q-8-1-10-8Z" fill="#e9b86b"/>
 <path d="M83 98h119m-116 15h112m-108 15h103M99 84l9 55m12-55 5 55m15-55v55m20-55-5 55m27-55-9 55" stroke="#c18b4b" stroke-width="4"/>
 <rect x="63" y="72" width="157" height="14" rx="6" fill="#9c6437"/><rect x="63" y="71" width="157" height="11" rx="5" fill="#f1c683"/>
 <circle cx="214" cy="124" r="23" fill="#c94535"/><circle cx="209" cy="121" r="20" fill="#ec6341"/><path d="M212 106l-14-6 10-1 4-11 4 11 12-2-9 8 1 9Z" fill="#286642"/>
 <path d="M226 134q5-21 28-18 13 2 12 9 4 6-7 14-20 11-33-5" fill="#f2c243"/><path d="M248 116q-8-20-24-17 2 14 24 17" fill="#3b8053"/>
 <circle cx="69" cy="128" r="18" fill="#e96342"/><path d="M68 117l-11-8 11 1 3-10 3 11 9 3-11 3" fill="#225b3f"/>
 </svg>`
}
function kitchenView(){
 if(kTab==='Week planner'&&typeof wpView==='function'&&wpPlan&&kActive())return wpView();
 if(!kDay)kDay=today();
 const count=kGrocery().length,soon=kExpiring().length,low=kLow().length;
 const tools=kTab==='Meals'?pbtn('Plan meals','menu','','primary'):kTab==='Pantry'?kUi('Add food','stock','','primary'):kTab==='Shopping'?button('Add grocery','add','data-module="groceries"','primary'):kUi('Add recipe','recipe','','primary');
 return `<div class="kitchen">${intro('Kitchen','Plan meals, shop together and use what you have.',(kActive()?tools:'')+button('Print','print'))}
 <div class="kit-tabs">${kTabBtn('Meals','meals')}${kTabBtn('Pantry','pantry')}${kTabBtn('Shopping','groceries')}${kTabBtn('Recipes','book')}</div>
 ${kTab==='Meals'?kMealsView(count,soon,low):kTab==='Pantry'?kPantryView():kTab==='Shopping'?kShopView():kRecipeView()}</div>`
}
function kMealsView(count,soon,low){
 const {days,start,meals}=kMealWeek(),active=meals.filter(x=>!done(x)),recipesCount=active.filter(x=>x.recipe).length;
 const onDay=meals.filter(x=>x.due===kDay),standard=['Breakfast','Lunch','Dinner'];
 const cell=x=>`<div class="kit-line"><div class="kit-body"><b>${esc(x.title)}</b><small>${esc([x.time?twelve(x.time):'',x.assignee,x.recipe?x.recipe.servings+' servings':'',x.duration?x.duration+' min':''].filter(Boolean).join(' · '))}</small></div>${done(x)?kBadge('Done'):''}${x.recipe?kBtn('Recipe','show-meal',x.id):''}${!done(x)&&x.recipe?kUi('Cook','cook',x.id,'subtle'):''}${button(kActive()?'Edit':'View','edit',`data-id="${esc(x.id)}"`)}</div>`;
 return `<div class="kit-banner"><div><p class="eyebrow">Week of ${esc(formatDate(start))}</p><h2>${active.length?active.length+' meal'+(active.length===1?'':'s')+' planned':'What’s on the menu?'}</h2><div class="kit-brief">${kOpen('Pantry',soon+' to check · '+low+' low')}${kOpen('Shopping',count+' on the list')}</div></div>${kitDrawing()}</div>
 ${typeof wpLaunch==='function'?wpLaunch():''}
 <div class="kit-layout"><section class="card">${kSection('Weekly meals',kBtn('Previous','week','-7')+kBtn('Today','week','0')+kBtn('Next','week','7'))}
 <div class="weekrail">${days.map(d=>`<button data-action="kit-day" data-key="${d}" aria-pressed="${d===kDay}"><span>${weekday(d)}</span><b>${Number(d.slice(-2))}</b><small>${meals.filter(x=>x.due===d).length||'–'}</small></button>`).join('')}</div>
 <h3 class="kit-day">${weekday(kDay,'long')}, ${esc(formatDate(kDay))}</h3>
 ${standard.concat(onDay.some(x=>!standard.includes(x.category))?['Other']:[]).map(slot=>{
  const meals=onDay.filter(x=>slot==='Other'?!standard.includes(x.category):x.category===slot);
  return `<div class="kit-slot"><div><span>${lineIcon('meals',17)} ${slot}</span>${!meals.length?kUi('Plan '+slot.toLowerCase(),'slot',slot,'subtle'):''}</div>${meals.map(cell).join('')}</div>`
 }).join('')}
 <div class="inline kit-end">${pnav('All meals','meals')}${kActive()&&recipesCount?kBtn('Build shopping list','weekly-list','','primary'):kOpen('Recipes','Browse recipes','subtle')}</div>
 ${recipesCount?kHint('The shopping list combines ingredients from '+recipesCount+' upcoming recipe meals in this week.'):''}</section>
 <aside>${kDatePanel()}${kBudgetPanel()}</aside></div>`
}
function kDatePanel(){
 const list=kExpiring(),low=kLow();
 return `<section class="card">${kSection('Check your pantry',kOpen('Pantry','View pantry','subtle'))}
 ${list.slice(0,5).map(x=>`<div class="kit-line"><div class="kit-body"><b>${esc(x.name)}</b><small>${esc(x.place)} · ${esc(kQty(x))}</small></div>${kBadge(kFresh(x)?dateLabel(x.expires):'Past date',kFresh(x)?'gold':'red')}</div>`).join('')||kHint(kitchenStock().length?'No dates to check in the next three days.':'Save what’s in your fridge, freezer and cupboards.')}
 ${low.length?kHint('Running low on '+low.map(x=>x.name).join(', ')+'.'):''}${!kitchenStock().length?kUi('Add food','stock','','subtle'):''}</section>`
}
function kBudgetPanel(){
 if(!kPrices())return '';
 const cat=finSummary(today().slice(0,7)).categories.find(x=>foodKey(x.name)==='groceries');
 const spent=cat?.spent||0,cap=cat?.limit??null,list=kGrocery(),estimate=list.reduce((a,x)=>a+Math.round(100*(Number(x.amount)||0)),0);
 const unpriced=list.filter(x=>!x.amount).length;
 return `<section class="card">${kSection('Grocery budget',fgo('Budget','Budget','subtle'))}
 <div class="fm-sum"><span>Paid this month</span><b>${finAmt(spent)}</b></div><div class="fm-sum"><span>On your list</span><b>${finAmt(estimate)}</b></div>
 ${cap!=null?fmBar(spent,cap,estimate)+kHint(fmLabel(cap-spent-estimate,'left','over budget')+' after your current list.'):kHint('Set a Groceries limit in Family finances to compare with your list.')}
 ${unpriced?kHint(unpriced+' unpriced items are excluded.'):''}</section>`
}
function kFilters(choices,hint){
 return `<div class="kit-tools"><input id="k-search" type="search" aria-label="${esc(hint)}" placeholder="${esc(hint)}" value="${esc(kSearch)}"><select id="k-filter" aria-label="Filter ${kTab}">${options(choices,kFilter)}</select></div>`
}
function kPantryView(){
 const n=kitchenStock().filter(x=>x.qty>0).length;
 return `<section class="card">${kSection('Pantry stock',kLow().length?kUi('Restock low items','restock','','subtle'):'')}
 ${kHint(n+(n===1?' batch in stock · ':' batches in stock · ')+kExpiring().length+' to check · '+kLow().length+' low. Batches of the same food share a low-stock threshold. Past-date batches are excluded from meal planning.')}
 ${kFilters(['Active','Check dates','Low stock',...kitchenPlaces,'Used up','All'],'Search pantry')}<div id="k-results">${kPantryRows()}</div></section>`
}
function kPantryRows(){
 const amounts=kHoldings();
 const list=kitchenStock().filter(x=>kMatch(x.name)&&(kFilter==='All'||kFilter==='Used up'&&!x.qty||kFilter==='Active'&&(x.qty>0||x.low&&kIsLow(amounts.get(pantryKey(x))))||kFilter===x.place&&x.qty>0||kFilter==='Check dates'&&kSoon(x)||kFilter==='Low stock'&&(x.qty||x.low)&&kIsLow(amounts.get(pantryKey(x))))).sort(kByDate);
 if(!list.length)return kBlank(kSearch||!['Active','All'].includes(kFilter)?'No matches':'Your pantry is empty',kitchenStock().length?'Change the filter to see other batches. You can add new stock from Shopping.':'Add foods individually or bring them in from your grocery list.',kOpen('Shopping','Shopping list'));
 return list.map(x=>`<div class="kit-line"><span class="kit-symbol">${lineIcon('pantry',21)}</span><div class="kit-body"><b>${esc(x.name)}</b><small>${esc(x.place)} · ${x.expires?'Date '+esc(formatDate(x.expires)):'No date'}${x.low?' · Low at '+foodQty(x.low,x.unit):''}</small></div><b>${esc(kQty(x))}</b><div class="inline">${kSoon(x)?kBadge(kFresh(x)?x.expires===today()?'Today':'Use soon':'Past date',kFresh(x)?'gold':'red'):''}${kIsLow(amounts.get(pantryKey(x)))?kBadge('Low','gold'):''}${kUi('Edit','stock',x.id)}</div></div>`).join('')
}
function kRecipeView(){
 return `<section class="card">${kSection('Recipe book',kBtn('Clear filters','reset'))}${kFilters(['All','Family recipes','Breakfast','Lunch','Dinner','Under 20 minutes','Plant-based','Use soon'],'Search recipes and ingredients')}<div id="k-results">${kRecipeRows()}</div></section>`
}
function kRecipeRows(){
 const usable=new Set(kExpiring().filter(kFresh).map(pantryKey));
 const list=kitchenBook().filter(r=>kMatch(r.name+' '+r.ingredients.join(' '))&&(kFilter==='All'||kFilter==='Family recipes'&&r.id||kFilter==='Under 20 minutes'&&r.mins<20||kFilter==='Plant-based'&&r.diet==='Plant-based'||kFilter==='Use soon'&&r.lines.some(l=>usable.has(pantryKey(l)))||['Breakfast','Lunch','Dinner'].includes(kFilter)&&r.slots.includes(kFilter[0]))).sort((a,b)=>Number(!!b.id)-Number(!!a.id)||b.lines.filter(x=>usable.has(pantryKey(x))).length-a.lines.filter(x=>usable.has(pantryKey(x))).length);
 return `<div class="kit-recipes">${list.map(r=>{
  const tags=r.lines.filter(x=>usable.has(pantryKey(x)));
  return `<article><div class="inline">${kBadge(r.id?'Family recipe':r.diet)}<small>${r.mins} min</small></div><h3>${esc(r.name)}</h3>
  ${kHint(r.ingredients.join(', '))}${tags.length?kBadge('Use soon · '+tags.map(x=>x.name).join(', '),'gold'):''}
  <div class="inline kit-end">${kBtn('View recipe','view',r.id||r.index)}${kUi('Plan meal','use',r.id||r.index,'subtle')}</div></article>`
 }).join('')||kBlank('No recipes found','Try a different filter or add your own recipe.')}</div>`
}
function kAisle(r){
 const name=foodKey(r.title);
 if(/apples?|banana|tomato|spinach|carrot|lettuce|berr|potato|broccoli|pepper|cucumber|onion|fruit|vegetable/.test(name))return 'Produce';
 if(/milk|yogurt|egg|cheese|paneer|tofu|butter|cream/.test(name))return 'Chilled';
 if(/bread|tortilla|bagel|bun|pita/.test(name))return 'Bakery';
 if(/rice|bean|chickpea|lentil|pasta|corn|oats|flour|oil|sugar/.test(name))return 'Pantry';
 return 'Other'
}
function kShopView(){
 return `<div class="kit-layout"><section class="card">${kSection('Shopping list',pnav('Manage list','groceries'))}
 ${kFilters(['All','Selected','Produce','Chilled','Bakery','Pantry','Other'],'Find a grocery item')}
 <div id="k-results">${kShopRows()}</div>
 ${kActive()&&kGrocery().length?`<div class="kit-cart" id="k-cart">${kCartBar()}</div>`:''}</section>
 <aside>${kBudgetPanel()}<div class="card">${kSection('In the store')}${kHint('Check off the items in your basket. Review the quantities and storage locations before you finish. Selections stay in this tab.')}
 ${kUi('Add grocery','quick-add','','subtle')}${kLow().length?kUi('Restock low items','restock'):''}</div></aside></div>`
}
function kCartItems(){return kGrocery().filter(x=>kPicked.has(x.id))}
function kCartBar(){
 const list=kCartItems(),unpriced=list.filter(x=>!x.amount).length;
 return `<div><b>${list.length} selected</b>${kPrices()?`<small>${money(sum(list))} estimated${unpriced?' · '+unpriced+' unpriced':''}</small>`:''}</div>${list.length?kBtn('Review basket','checkout','','primary'):kBtn('Select visible','select','','subtle')}`
}
function kShopRows(){
 const list=kGrocery().filter(x=>kMatch(x.title+' '+x.category)&&(kFilter==='All'||kFilter===kAisle(x)||kFilter==='Selected'&&kPicked.has(x.id)));
 if(!list.length)return kBlank('No items here',kGrocery().length?'Try another section.':'Add what you need, or plan a few meals first.',kOpen('Meals','Weekly meals'));
 return ['Produce','Chilled','Bakery','Pantry','Other'].map(group=>{
  const rows=list.filter(x=>kAisle(x)===group);
  if(!rows.length)return '';
  return `<h3 class="kit-group">${group}</h3>`+rows.map(x=>`<div class="kit-line"><label class="kit-check">${kActive()?`<input type="checkbox" data-cart="${x.id}" ${kPicked.has(x.id)?'checked':''}>`:''}<span><b>${esc(x.title)}</b><small>${esc([x.quantity,x.assignee,x.due?formatDate(x.due):''].filter(Boolean).join(' · '))}</small></span></label>${kPrices()&&x.amount?`<b>${money(x.amount)}</b>`:''}${button(kActive()?'Edit':'View','edit',`data-id="${x.id}"`)}</div>`).join('')
 }).join('')
}
function kForm(title,action,body,label,id='',extra=''){
 modalOpen(title,`<form id="kit-form" data-command="${action}" data-key="${esc(id)}" data-version="${esc(state.kitchen.version)}" class="form-grid">${body}<div class="span2 inline pend">${extra}${submitBtn(label)}</div></form>`)
}
function kKnown(){
 const names=new Set([...Object.keys(pantryCosts),...kitchenStock().map(x=>x.name),...kGrocery().map(x=>x.title)]);
 return `<datalist id="k-foods">${[...names].map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist>`
}
const kNumber=(n,s,v='',extra='')=>pfield(n,s,v,'number',`step=".001" min="0" inputmode="decimal" required ${extra}`);
function kFoodForm(x){
 const a=x||{};
 kForm(x?'Edit pantry batch':'Add food','stock',pfield('name','Food name',a.name,'text','required list="k-foods" maxlength="100" placeholder="Rice, milk, apples…"',true)+kKnown()+
 kNumber('qty','Quantity',a.qty??'')+pselect('unit','Unit',kitchenUnits,a.unit||'g')+pselect('place','Storage',kitchenPlaces,a.place||'Pantry')+
 pfield('expires','Date to check (optional)',a.expires,'date')+kNumber('low','Alert at or below',a.low||0)+
 '<p class="span2 kit-help">Use the same unit for the low-stock alert. Zero turns it off for this batch. The highest alert level across matching batches applies. Use whole pieces or decimal kg and litres.</p>',
 'Save food',a.id,x?kBtn('Remove batch','archive',x.id,'danger'):'')
}
function kIngredientFields(x={}){
 return `<div class="kit-ingredient">${pfield('ingredient','Ingredient',x.name||'','text','list="k-foods" maxlength="100" required')}${kNumber('qty','Quantity',x.qty??'')}${pselect('unit','Unit',kitchenUnits,x.unit||'g')}${button('×','kit-remove-line','aria-label="Remove ingredient"','icon')}</div>`
}
function kRecipeForm(r){
 const x=r||{};
 kForm(r?'Edit recipe':'Add a family recipe','recipe',pfield('name','Recipe name',x.name,'text','required maxlength="100"',true)+
 pselect('slot','Meal',['Breakfast','Lunch','Dinner'],x.slot||'Dinner')+pselect('diet','Menu type',['Vegetarian','Egg-free vegetarian','Plant-based','Other'],x.diet||'Vegetarian')+
 pfield('servings','Servings',x.servings||4,'number','required min="1" max="16"')+pfield('minutes','Minutes',x.minutes||20,'number','required min="1" max="720"')+
 `<div class="span2"><h3>Ingredients for all servings</h3>${kKnown()}<div id="k-lines">${(x.lines||[{}]).map(kIngredientFields).join('')}</div>${kBtn('Add ingredient','add-line')}</div>`+
 parea('steps','Preparation',x.steps||'',4,'required maxlength="3000"')+'<p class="kit-help span2">Use matching pantry names for stock checks. Menu labels and preparation are shared with your household.</p>','Save recipe',x.id,r?kBtn('Remove recipe','archive',x.id,'danger'):'')
}
function kRecipeDisplay(r,meal){
 const snapshot=meal?meal.recipe:scaledRecipe(r,r.id?r.servings:4);
 const rows=mealNeeds([{date:meal?.due||today(),lines:snapshot.lines}],kitchenStock(),today());
 const key=r?.id||r?.index;
 modalOpen(meal?.title||r?.name,`<div class="inline">${kBadge(snapshot.servings+' servings')}${kBadge((meal?.duration||r?.mins||'–')+' min')}</div><div class="kit-details">
 ${rows.map(x=>`<div class="kit-line"><div class="kit-body"><b>${esc(x.name)}</b><small>${esc(kQty(x))}</small></div>${kBadge(x.missing?'Need '+foodQty(x.missing,x.unit):'On hand',x.missing?'gold':'')}</div>`).join('')}
 <h3>Preparation</h3><p class="kit-directions">${esc(snapshot.steps)}</p>
 ${kHint('Check ingredient labels, dates and quantities. Everyday staples such as oil and salt may be needed.')}
 <div class="inline">${!meal&&r?.id?kUi('Edit recipe','recipe',r.id):''}${meal?!done(meal)?kUi('Cook','cook',meal.id,'primary'):'':kUi('Plan meal','use',key,'primary')}</div></div>`)
}
function kPlanRecipe(r){
 const slots=['Breakfast','Lunch','Dinner'].filter(x=>r.slots.includes(x[0]));
 kForm('Plan '+r.name,'plan',pfield('start','Date',kDay||today(),'date','required')+pfield('servings','Servings',r.id?r.servings:4,'number','required min="1" max="16"')+pselect('slot','Meal',slots,slots.includes('Dinner')?'Dinner':slots[0])+`<p class="span2 kit-help">Review ingredients and optional groceries before saving. Pantry quantities are deducted only when you cook.</p>`,'Review meal',r.id||r.index)
}
function kCookForm(r){
 const lots=pantryLots(kitchenStock(),today());
 const rows=r.recipe.lines.map(line=>{
  const qty=line.qty-useLots(lots,line,today()).remaining;
  return `<div class="kit-deduct"><div><b>${esc(line.name)}</b><small>${esc(kQty(line))} needed${qty<line.qty?' · '+foodQty(line.qty-qty,line.unit)+' untracked':''}</small></div>${pfield('deduct','Use ('+line.unit+')',qty,'number',`min="0" max="${qty}" step="1" required`)}</div>`
 }).join('');
 kForm('Cook '+r.title,'cook',`<input type="hidden" name="updatedAt" value="${esc(r.updatedAt)}"><div class="span2">
 ${kHint('Confirm how much to take from the pantry. The earliest dates are used first. Enter zero to leave an ingredient untouched.')}
 ${rows}<h3>Preparation</h3><p class="kit-directions">${esc(r.recipe.steps)}</p></div>`,'Mark cooked',r.id)
}
function kCheckout(){
 const list=kCartItems();
 if(!list.length||list.length>30)throw Error('Select 1 to 30 groceries.');
 kOrder=list;
 const lines=list.map((x,i)=>{
  const parsed=parseFood(x.title,x.quantity),group=kAisle(x);
  return `<div class="kit-purchase"><label class="kit-check"><input type="checkbox" data-stock="${i}" ${parsed?'checked':''}><span><b>${esc(x.title)}</b><small>${esc(x.quantity||'No quantity')} · Add to pantry</small></span></label>
  <fieldset class="kit-pack" ${parsed?'':'disabled hidden'}>${kNumber('qty'+i,'Bought',parsed?.qty||1)}${pselect('unit'+i,'Unit',kitchenUnits,parsed?.unit||'pieces')}${pselect('place'+i,'Storage',kitchenPlaces,['Chilled','Produce'].includes(group)?'Fridge':'Pantry')}${pfield('date'+i,'Check date','','date')}</fieldset></div>`
 }).join('');
 kForm('Review basket','checkout',`<div class="span2">${kHint('All '+list.length+' selected groceries will be marked complete. Tick only the foods you want to add to stock and check each purchased amount.')}${lines}
 ${kPrices()?`<div class="kit-receipt"><label class="kit-check"><input type="checkbox" id="k-receipt"><span><b>Record one grocery expense</b><small>Optional · adults only</small></span></label>
 <fieldset class="kit-pack" hidden disabled>${pfield('amount','Receipt total ('+finCur()+')','','number','required min=".01" step=".01"')}${pfield('date','Paid on',today(),'date',`required max="${today()}"`)}${pfield('store','Store (optional)','','text','maxlength="100"',true)}</fieldset>
 ${kHint('Use the actual total after discounts and tax. Leave this off if the purchase is already in expenses.')}</div>`:''}</div>`,'Finish shopping')
}
function kReviewList(low=false){
 const {meals,start}=kMealWeek(),days=meals.filter(x=>!done(x)&&x.recipe).map(x=>({date:x.due,lines:x.recipe.lines}));
 const needs=low?kLow().map(x=>({...x,missing:Math.max(1,x.low*2-x.qty)})):mealNeeds(days,kitchenStock(),today());
 const groceries=kGrocery();
 kChoices=needs.filter(x=>x.missing).map(x=>{
  const found=groceries.filter(r=>foodKey(r.title)===foodKey(x.name)),r=found[0],current=r&&parseFood(r.title,r.quantity);
  const issue=r&&(found.length>1||!current||current.unit!==x.unit||current.qty>=x.missing);
  return {name:x.name,qty:x.missing,unit:x.unit,id:r?.id,updatedAt:r?.updatedAt,due:low||start<today()?today():start,was:r?.quantity,disabled:!!issue,sufficient:found.length===1&&current?.unit===x.unit&&current.qty>=x.missing}
 });
 const rows=kChoices.map((x,i)=>`<label class="pick"><input type="checkbox" name="choose" value="${i}" ${x.disabled?'disabled':'checked'}><span><b>${esc(kName(x))}</b><small>${x.id?x.sufficient?'Already covered by list':x.disabled?'Check units or multiple entries in your list':'Raise existing quantity from '+esc(x.was)+' and rescale its estimate':'Add to list'}</small></span></label>`).join('');
 const allCovered=!kChoices.some(x=>!x.disabled);
 const help=low?'Suggested amounts bring your stock to twice the alert level.':'Combined quantities for this week’s unfinished recipe meals, less usable stock. Existing list quantities are only increased where needed.';
 const body=`<div class="span2">${kHint(help)}${rows||kHint('No additional groceries needed for these recipes.')}</div>`;
 if(allCovered)return modalOpen('Shopping list',body+kOpen('Shopping','Open list','primary'));
 kForm(low?'Restock low items':'Build shopping list','list',body,'Update shopping list')
}
const kFind=key=>kitchenBook().find(x=>String(x.id??x.index)===String(key));
function kResults(){
 const results=document.getElementById('k-results');
 if(results)results.innerHTML=kTab==='Pantry'?kPantryRows():kTab==='Recipes'?kRecipeRows():kShopRows();
 const cart=document.getElementById('k-cart');if(cart)cart.innerHTML=kCartBar()
}
function kReviewRow(el,yes){
 const box=el.closest('label').nextElementSibling;
 box.disabled=!yes;box.hidden=!yes
}
async function kAction(action,el){
 const key=el.dataset.key||'',r=state.records.find(x=>x.id===key),item=kitchenData().find(x=>x.id===key);
 switch(action){
 case 'tab':case 'open':modal.innerHTML='';kVisit(key);break;
 case 'reset':kFilter='All';kSearch='';draw();break;
 case 'week':kDay=Number(key)===0?today():dayPlus(kDay,Number(key));draw();break;
 case 'day':kDay=key;draw();break;
 case 'slot':menuForm(false,{slot:key,start:kDay,days:'1'});break;
 case 'stock':kFoodForm(item);break;
 case 'recipe':kRecipeForm(item);break;
 case 'add-line':{
  const box=document.getElementById('k-lines');if(box.children.length>=24)throw Error('Add up to 24 ingredients.');
  box.insertAdjacentHTML('beforeend',kIngredientFields());box.lastElementChild.querySelector('input').focus();break
 }
 case 'remove-line':el.closest('.kit-ingredient').remove();break;
 case 'view':kRecipeDisplay(kFind(key));break;
 case 'show-meal':kRecipeDisplay(null,r);break;
 case 'use':kPlanRecipe(kFind(key));break;
 case 'cook':kCookForm(r);break;
 case 'restock':kReviewList(true);break;
 case 'weekly-list':kReviewList();break;
 case 'select':{const boxes=[...document.querySelectorAll('[data-cart]')];boxes.slice(0,30).forEach(x=>kPicked.add(x.dataset.cart));kResults();if(boxes.length>30)toast('Selected the first 30 items. Finish these before the next batch.');break}
 case 'quick-add':editForm('groceries');break;
 case 'checkout':kCheckout();break;
 case 'archive':{
  if(!item||saving||!confirm('Remove '+item.name+' from the kitchen? Saved meal plans stay unchanged.'))break;
  saving=true;
  try{await kPost({action:'archive',id:key},el.form.dataset.version)}finally{saving=false}
  break
 }
 }
}
async function kPost(body,version){
 const res=await api('kitchen','POST',body,version);
 if(body.action==='checkout'){kPicked.clear();kOrder=null;kFilter='All';kSearch=''}
 if(body.action==='list'){kTab='Shopping';kFilter='All';kSearch=''}
 if(body.action==='stock'||body.action==='recipe'){kFilter=body.action==='stock'?(Number(body.qty)?'Active':'Used up'):'All';kSearch=''}
 modal.innerHTML='';await refresh();
 const msg={checkout:'Shopping finished. '+res.batches+' batches added.'+(body.receipt?' One expense recorded.':''),list:'Shopping list updated.',cook:'Meal completed. Pantry updated.',stock:'Pantry saved.',recipe:'Recipe saved.',archive:'Removed from kitchen.'};
 toast(msg[body.action]||'Saved.')
}
async function kSubmit(form,fd,v){
 const {command:action,key:id,version}=form.dataset;
 let body={action,id};
 if(action==='plan'){
  const r=kFind(id);
  if(!r)throw Error('Reopen this recipe.');
  menuData=buildMenu({...v,days:'1',diet:'All recipes',exclude:'',pantry:'',useStock:true});
  menuData.slots[0].pick=r.index;
  if(state.records.some(x=>x.module==='meals'&&!done(x)&&x.due===v.start&&foodKey(x.category)===foodKey(v.slot)&&!x.assignee))throw Error('There is already a meal in that slot. Choose another date or meal.');
  showMenu();return
 }
 if(action==='stock')body={...v,action,id};
 if(action==='recipe'){
  const amounts=fd.getAll('qty'),units=fd.getAll('unit');
  body={...v,action,id,lines:fd.getAll('ingredient').map((name,i)=>({name,qty:amounts[i],unit:units[i]}))}
 }
 if(action==='cook')body={action,id,deduct:fd.getAll('deduct').map(Number),updatedAt:v.updatedAt};
 if(action==='checkout'){
  body.lines=kOrder.map((x,i)=>({id:x.id,updatedAt:x.updatedAt,stock:v['qty'+i]!=null,qty:v['qty'+i],unit:v['unit'+i],place:v['place'+i],expires:v['date'+i]}));
  if(v.amount!=null)body.receipt={amount:v.amount,store:v.store,date:v.date}
 }
 if(action==='list'){
  body.lines=fd.getAll('choose').map(i=>{const x=kChoices[i];return {...x,amount:kPrices()?foodCost(x,x.qty):''}});
  if(!body.lines.length)throw Error('Choose a grocery item to continue.')
 }
 await kPost(body,version)
}
function kNotice(){
 const dates=kExpiring().length,low=kLow().length;
 if(!dates&&!low)return '';
 return `<div class="kit-alert"><b>Pantry reminders</b><span>${[dates?dates+' to check':'',low?low+' low on stock':''].filter(Boolean).join(' · ')}</span>${kOpen('Pantry','Review pantry','subtle')}</div>`
}
function kDueCount(){return kExpiring().length+kLow().length}
function kAlerts(){return [...kExpiring().map(x=>({...x,due:x.expires,remind:3})),...kLow().map(x=>({id:'low:'+x.id,due:today()}))]}
function kSearchMatches(){
 if(!query.trim())return '';
 const hit=t=>foodKey(t).includes(foodKey(query));
 const food=kitchenStock().filter(x=>hit(x.name));
 const book=kitchenBook().filter(x=>hit(x.name+' '+x.ingredients.join(' ')));
 if(!food.length&&!book.length)return '';
 return `<section class="card rpanel">${kSection('In the kitchen',kOpen('Pantry','Open pantry'))}
 ${food.slice(0,5).map(x=>`<div class="kit-line"><b>${esc(x.name)}</b><span>${esc(kQty(x))} · ${esc(x.place)}</span>${kUi('Edit','stock',x.id)}</div>`).join('')}
 <div class="inline">${book.slice(0,6).map(x=>kBtn(esc(x.name),'view',x.id||x.index,'subtle')).join('')}</div></section>`
}
document.addEventListener('input',e=>{if(e.target.id==='k-search'){kSearch=e.target.value;kResults()}});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==='k-filter'){kFilter=el.value;kResults()}
 if(el.dataset.cart){
  if(el.checked&&kCartItems().length>=30){el.checked=false;toast('Review these 30 groceries first.');return}
  if(el.checked)kPicked.add(el.dataset.cart);else kPicked.delete(el.dataset.cart);
  if(kFilter==='Selected')kResults();else document.getElementById('k-cart').innerHTML=kCartBar()
 }
 if(el.id==='k-receipt'||el.dataset.stock!=null)kReviewRow(el,el.checked)
});
