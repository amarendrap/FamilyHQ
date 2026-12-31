const prepNotes=[
 'Rinse the lentils and rice separately. Cook each according to its package. Simmer chopped tomatoes with your preferred spices, stir in the cooked lentils and wilt the spinach. Serve over rice.',
 'Mash cooked chickpeas with a little yogurt and seasoning. Add diced cucumber. Warm the tortillas, fill and roll them up.',
 'Cook the rice. Sauté chopped peppers and tomatoes, then fold in cubed paneer. Season and serve over the rice.',
 'Cook the pasta and reserve a little cooking water. Simmer tomatoes until saucy, stir in spinach and toss with the pasta and cheese.',
 'Cook the rice. Pat the tofu dry, cube and brown it in a pan. Add the sliced vegetables, a splash of water and your favourite seasoning. Serve with rice.',
 'Heat cooked beans with corn and seasoning. Warm the tortillas and fill with beans, corn and chopped tomatoes.',
 'Dice the potatoes and carrots. Simmer them with rinsed lentils in seasoned water until tender. Mash a few spoonfuls to thicken and serve with bread.',
 'Prepare rice and warm the cooked chickpeas. Add diced cucumber, grated carrot and your favourite dressing.',
 'Prepare the rice. Sauté the chopped vegetables until tender. Scramble the eggs until fully cooked, then mix with rice and vegetables.',
 'Spread cooked beans and corn over a tortilla. Add grated cheese, fold and warm in a pan until golden on each side.',
 'Combine rolled oats and yogurt. Let the oats soften, then add berries just before serving.',
 'Simmer oats with milk according to the package directions. Stir in half the banana and top with the remaining slices.',
 'Wilt spinach in a pan. Add beaten eggs and cook until fully set. Fold the omelette and serve with toast.',
 'Crumble tofu into a hot pan. Add spinach and seasoning. When heated through, spoon into warmed tortillas and roll.',
 'Cook oats with milk, then stir in grated apple. Add cinnamon or another favourite spice.',
 'Mash cooked chickpeas with seasoning and a splash of water. Spread on toast and top with diced tomatoes.',
 'Dice and sauté potatoes until tender, then add chopped peppers. Add eggs and cook until fully set.',
 'Blend banana, berries and milk until smooth. Add more liquid if you prefer a thinner drink.',
 'Layer sliced tomatoes and cheese on bread. Toast until the cheese has melted.'
];
const kitchenData=()=>state.kitchen?.items||[];
const kitchenStock=()=>kitchenData().filter(x=>x.kind==='stock');
function kitchenBook(){
 const regular=recipes.map(r=>({...r,servings:1,steps:prepNotes[r.index],lines:r.ingredients.map(name=>({name,qty:pantryCosts[name][0],unit:pantryCosts[name][1]})),diet:r.ingredients.includes('Eggs')?'Vegetarian':r.ingredients.some(i=>['Paneer','Milk','Cheese','Yogurt'].includes(i))?'Egg-free vegetarian':'Plant-based'}));
 return regular.concat(kitchenData().filter(x=>x.kind==='recipe').map((r,i)=>({...r,index:regular.length+i,mins:r.minutes,slots:r.slot[0],ingredients:r.lines.map(l=>l.name)})))
}
function scaledRecipe(r,n){
 return {servings:Number(n),steps:r.steps,lines:r.lines.map(x=>({...x,qty:Math.ceil(x.qty*n/r.servings)}))}
}
function mealList(slot,diet,exclude){
 const omit=exclude.split(',').map(foodKey).filter(Boolean);
 if(['Egg-free vegetarian','Plant-based'].includes(diet))omit.push('egg');
 if(diet==='Plant-based')omit.push('cheese','milk','paneer','yogurt','butter','cream','ghee');
 return kitchenBook().filter(x=>x.slots.includes(slot[0])&&(diet==='All recipes'||(x.diet!=='Other'&&(diet==='Vegetarian'||diet===x.diet||x.diet==='Plant-based')))&&!x.ingredients.some(i=>omit.some(k=>foodKey(i).includes(k))))
}
function menuForm(restore=false,preset={}){
 const x=restore&&menuData?menuData.v:preset;
 modalOpen('Plan meals',pform('meals',
 pfield('start','First day',x.start||today(),'date','required')+pselect('days','Number of days',['1','2','3','4','5','6','7'],x.days||'7')+
 pselect('slot','Meal',['Breakfast','Lunch','Dinner'],x.slot||'Dinner')+pfield('servings','Servings per meal',x.servings||4,'number','min="1" max="16" required')+
 pselect('diet','Menu',['Vegetarian','Egg-free vegetarian','Plant-based','All recipes'],x.diet||'Vegetarian')+
 (cashAccess()?pfield('cap','Shopping limit (optional)',x.cap||'','number','min="0" step=".01"'):'')+
 `<label class="inline span2 notecheck"><input type="checkbox" name="useStock" ${x.useStock===false?'':'checked'}>Use saved pantry quantities</label>`+
 pfield('pantry','Also on hand in full',x.pantry||'','text','placeholder="Rice, lentils, oats" maxlength="500"',true)+
 pfield('exclude','Ingredients to leave out',x.exclude||'','text','placeholder="Eggs, milk" maxlength="400"',true)+
 '<p class="small span2">Separate names with commas. Meal suggestions include your saved recipes. Check recipe labels and ingredients for allergies.</p>','Build menu',pbtn('ChatGPT prompt','prompt','meals')))
}
function foodCost(line,n){
 const label=Object.keys(pantryCosts).find(k=>foodKey(k)===foodKey(line.name));
 if(!label||(state.settings.currency||'CAD')!=='CAD'||pantryCosts[label][1]!==line.unit)return '';
 return (Math.round(n*pantryCosts[label][2]/pantryCosts[label][0])/100).toFixed(2)
}
function buildMenu(v){
 const pool=mealList(v.slot,v.diet,v.exclude||'');
 if(!pool.length)throw Error('No recipes fit these filters. Try another meal or fewer exclusions.');
 const staples=new Set((v.pantry||'').split(',').map(foodKey).filter(Boolean));
 const prices=(state.settings.currency||'CAD')==='CAD';
 const at=typeof today==='function'?today():v.start;
 const stocks=v.useStock===false?[]:kitchenStock(),lots=pantryLots(stocks,at);
 const slots=[],seen=new Set();
 for(let i=0;i<+v.days;i++){
  const date=dayPlus(v.start,i);
  if(seen.size===pool.length)seen.clear();
  const ranked=pool.filter(r=>!seen.has(r.index)).map(r=>{
   let benefit=0,cost=0;
   for(const line of scaledRecipe(r,v.servings).lines){
    const remain=useLots(lots.map(x=>({...x})),line,date);
    if(staples.has(foodKey(line.name))){benefit+=1;continue}
    benefit+=(1-remain.remaining/line.qty);
    if(remain.used.some(x=>lots.find(l=>l.id===x.id)?.expires&&lots.find(l=>l.id===x.id).expires<=dayPlus(date,3)))benefit+=2;
    const price=foodCost(line,remain.remaining);
    cost+=remain.remaining&&price===''?99999:Number(price)
   }
   return {r,benefit,cost}
  }).sort((x,y)=>(v.cap&&prices?x.cost-y.cost:0)||y.benefit-x.benefit);
  const r=ranked[0].r;
  slots.push({date,pick:r.index});seen.add(r.index);
  for(const line of scaledRecipe(r,v.servings).lines)useLots(lots,line,date)
 }
 return {v,pool,slots,staples,prices,custom:Object.create(null),skip:new Set(),stocks,at,version:state.kitchen?.version}
}
function chosenMeal(m,x){return m.pool.find(r=>r.index===x.pick)}
function groceryRows(ctx){
 const days=ctx.slots.filter(x=>!x.off).map(x=>({date:x.date,lines:scaledRecipe(chosenMeal(ctx,x),ctx.v.servings).lines}));
 return mealNeeds(days,ctx.stocks,ctx.at).map(line=>{
  const {name:title,unit,missing,stock}=line,existing=state.records.find(r=>r.module==='groceries'&&!done(r)&&foodKey(r.title)===foodKey(title));
  const key=pantryKey(line);
  return {title,key,quantity:foodQty(missing,unit),stock:stock?foodQty(stock,unit):'',existing:!!existing,listed:existing?.quantity,covered:missing===0,skip:!missing||ctx.staples.has(foodKey(title))||ctx.skip.has(key),amount:ctx.custom[key]??foodCost(line,missing)}
 })
}
function menuEstimate(ctx){
 const rows=groceryRows(ctx).filter(x=>!x.skip),total=rows.reduce((a,r)=>a+Math.round(Number(r.amount)*100),0)/100;
 const gap=ctx.v.cap!==''&&ctx.v.cap!=null?Number(ctx.v.cap)-total:null;
 const missing=rows.filter(x=>x.amount==='').length;
 return `<b>${money(total)} estimated</b><span>${missing?missing+' items unpriced':gap===null?'For selected meals':money(Math.abs(gap))+(gap<0?' over limit':' remaining')}</span>`
}
function menuItems(m,shop){
 const {v}=m;
 const items=m.slots.filter(x=>!x.off).map(x=>{
  const r=chosenMeal(m,x),recipe=scaledRecipe(r,v.servings);
  return {module:'meals',title:r.name,category:v.slot,time:({Breakfast:'07:30',Lunch:'12:00',Dinner:'18:30'})[v.slot],duration:r.mins,due:x.date,recipe,description:`${v.servings} servings · ${r.mins} min\n${recipe.lines.map(l=>l.name+' '+foodQty(l.qty,l.unit)).join(', ')}`}
 });
 if(!items.length)throw Error('Choose at least one available meal.');
 if(shop){
  const names=new Set();
  for(const x of groceryRows(m).filter(x=>!x.skip&&!x.existing)){
   if(names.has(foodKey(x.title)))throw Error('Some ingredients have different units. Choose one quantity to buy for each name.');
   names.add(foodKey(x.title));
   items.push({module:'groceries',due:v.start,category:'Meal plan',title:x.title,quantity:x.quantity,amount:cashAccess()?x.amount:''})
  }
 }
 if(items.length>40)throw Error('Choose up to 40 meals and groceries. Save just the meals and use Build shopping list to add groceries in batches.');
 return items
}
