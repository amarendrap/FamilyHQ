const wlBtn=(label,action,key='',cls='')=>button(label,'wl-'+action,'data-key="'+esc(key)+'"',cls);
const wlGo=(label,tab,cls='')=>wlBtn(label,'tab',tab,cls);
const wlEdit=(label,area,id='',cls='')=>wlBtn(label,'edit',area+'|'+id,cls);
const wlCash=n=>n===null?'Unavailable':finAmt(n);
const wlGap=n=>n==null?'Check inputs':n===0?'On target':fmLabel(n,'short','ahead');
const wlGrid=(a,b)=>'<div class="wl-grid"><div>'+a+'</div><div>'+b+'</div></div>';
const wlActions=(...actions)=>'<div class="inline wl-actions">'+actions.join('')+'</div>';
const wlHead=(label,value,note='')=>'<div class="wl-head"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong>'+(note?miText(note):'')+'</div>';
const wlBar=(a,b)=>'<div class="wl-track"><i style="width:'+wlRatio(a,b)+'%"></i></div>';
const wlAmount=(label,n)=>miPair(label,wlCash(n));
const wlSteps=(a,b)=>'<div class="wl-pair">'+a+b+'</div>';
const wlResources={
 Education:['How an RESP works','revenue-agency/services/tax/individuals/topics/registered-education-savings-plans-resps/resp-works.html'],
 Retirement:['Canadian Retirement Income Calculator','services/benefits/publicpensions/cpp/retirement-income-calculator.html'],
 Mortgage:['Mortgage prepayment penalties','financial-consumer-agency/services/mortgages/reduce-prepayment-penalties.html'],
 'Goals & reserve':['Setting up an emergency fund','financial-consumer-agency/services/savings-investments/setting-up-emergency-funds.html']
};
function wlJump(name='Overview'){
 if(!miAccess())return;
 wlTab=wlTabs.includes(name)?name:'Overview';finTab='Wealth';finPeriod='';
 if(page!=='finance')navigate('finance');else{draw();window.scrollTo(0,0)}
}
function wlPage(){
 if(!miAccess())return '';
 const b=wlOverview();
 const header=intro('Family wealth','Long-term plans in '+finCur()+' · Admins and adults only',fgo('Family finances','Overview')+miGo('Money insights','Overview'));
 const tabs='<nav class="mi-tabs wl-tabs" aria-label="Wealth planning">'+wlTabs.map(t=>button(t,'wl-tab','aria-pressed="'+(t===wlTab)+'" data-key="'+esc(t)+'"')).join('')+'</nav>';
 const body=({'Overview':wlSummary,Education:wlSchool,Retirement:wlPension,Mortgage:wlLoans,'Goals & reserve':wlGoals})[wlTab](b);
 const guide=wlResources[wlTab];
 const reference=guide?'<a class="wl-reference" href="https://www.canada.ca/en/'+guide[1]+'" target="_blank" rel="noreferrer noopener">'+esc(guide[0])+' · Canada.ca</a>':'';
 return '<div class="finance mi-root wl-root">'+header+tabs+body+reference+
 '<div class="fm-foot">'+miText('Planning estimates only. Saving a scenario never moves money or changes scheduled payments.')+
 '<div class="inline">'+wlBtn('Export this view CSV','export')+button('Print','print')+'</div></div></div>'
}
function wlBreakdown(b){
 const denom=Math.max(1,b.pool||0,b.total);
 const stack=b.parts.filter(g=>g.amount).map(g=>'<i class="'+g.colour+'" style="width:'+g.amount/denom*100+'%"></i>').join('');
 const parts=b.parts.map(g=>'<button type="button" class="wl-part" data-action="wl-tab" data-key="'+esc(g.tab)+'"><i class="'+g.colour+'"></i><span>'+esc(g.label)+'</span><b>'+esc(finAmt(g.amount))+'</b></button>').join('');
 return '<div class="wl-stack" aria-hidden="true">'+stack+'</div><div class="wl-parts">'+parts+'</div>'
}
function wlOverviewMessage(b){
 return b.left===null?'Set a monthly amount to see what fits.':!b.left?'Your monthly amount is fully allocated.':fmLabel(b.left,'left to allocate','over your monthly limit')
}
function wlSummary(b){
 const w=olWorth(),r=b.reserve;
 const hero='<section class="card wl-hero"><div class="mi-head"><h2>Monthly plan</h2>'+wlEdit(b.pool===null?'Set monthly amount':'Edit amount','pool')+'</div>'+
 wlHead('Planned each month',finAmt(b.total),b.pool===null?'Add the amount available after regular expenses.':'Monthly limit · '+finAmt(b.pool))+
 '<div class="wl-result '+(b.left<0?'warning':'')+'">'+esc(wlOverviewMessage(b))+'</div>'+wlBreakdown(b)+'</section>';
 const notices=[];
 const note=(s,t,tab,label='Review')=>notices.push(miRow(s,t,wlGo(label,tab)));
 if(b.left<0)note('Monthly shortfall',finAmt(-b.left)+' more planned than available. Review expenses before relying on this plan.','Goals & reserve');
 if(r?.changed)note('Emergency fund changed','Recheck the monthly contribution after changing the linked goal.','Goals & reserve');
 if(r?.left&&!r.monthly)note('Emergency fund',finAmt(r.left)+' to reach your target. Set a monthly amount to estimate when you’ll get there.','Goals & reserve');
 for(const v of b.studies){
  if(v.missing||v.periods<=0||v.gap===null||v.gap>0)note(v.x.title,v.missing?'Select a replacement RESP or enter a balance.':v.periods<=0?'Target month reached. Review the balance.':wlGap(v.gap)+' by '+finLabel(v.x.start)+'.','Education')
 }
 for(const m of b.loans)if(m.invalid||m.x.due<today()||m.x.renew<=dateOffset(90))note(m.x.title,m.invalid?'Review the one-time payment.':m.x.due<today()?'Update the next payment and principal.':'Renewal · '+formatDate(m.x.renew),'Mortgage');
 if(b.retire&&!b.retire.planned)note('Retirement assumptions','Check your ages and rates before using this projection.','Retirement');
 if(b.retire?.planned?.short>0)note('Retirement at '+b.retire.x.target,wlGap(b.retire.planned.short)+' in today’s money.','Retirement');
 for(const x of b.goals)if(x.gap>0)note(x.x.title,wlGap(x.gap)+' by '+formatDate(x.x.due)+'.','Goals & reserve');
 const setup=[];
 if(!r)setup.push(miRow('Emergency fund','Measure how long savings could cover essentials.',olAdd('reserve','Set target')));
 if(!b.studies.length)setup.push(miRow('Education','Set a cost and a start month.',wlEdit('Add plan','study')));
 if(!b.retire)setup.push(miRow('Retirement','Compare savings and pension timing.',olAdd('retire','Set up')));
 if(!b.loans.length)setup.push(miRow('Mortgage','Compare payments through renewal.',olAdd('mortgage','Add mortgage')));
 if(!b.goals.length)setup.push(miRow('Family goals','Set dates for upcoming purchases and milestones.',fb('Add goal','goal')));
 const milestones=wlMilestones(b);
 const dates=milestones.length?miCard('Upcoming milestones',milestones.slice(0,4).map(m=>
  '<button type="button" class="wl-date" data-action="wl-tab" data-key="'+esc(m.tab)+'"><span>'+esc(finLabel(m.month,'short'))+'</span><span><b>'+esc(m.title)+'</b><small>'+esc(m.description)+'</small></span></button>').join('')):'';
 const review=notices.length?miCard('Worth a review',notices.join('')):'';
 const start=setup.length?miCard('Build your plan',setup.join('')):'';
 const position=miCard('Household net worth',wlHead('Assets less debts',w.count?finAmt(w.net):'No balances yet')+
 (w.count?wlSteps(wlHead('Assets',finAmt(w.plus)),wlHead('Debts',finAmt(w.minus))):'')+
 miText('Uses your saved accounts and mortgages. Goal balances and projections are kept separate.'),olGo('Accounts','Accounts'));
 const explain=miCard('What counts each month',miText('Use money left after living costs and your regular mortgage payment, including existing extras. The chart includes planned savings and only the new monthly mortgage extra.')+
 (b.lump?miPair('Separate one-time payments',finAmt(b.lump)):'')+miText('Select any category to adjust its plan. Money insights estimates stay separate.')+wlActions(miGo('Check cash flow','Forecast'),wlGo('Review goals','Goals & reserve')));
 return wlGrid(hero+explain,review+position+dates+start+(!review&&!start&&!dates?miCard('Plan check',miText('No funding gaps flagged from the current inputs. Review your balances and dates regularly.')):''))
}
function wlStudyRows(s){
 return wlAmount('Projected education cost',s.needed)+wlAmount('Projected savings',s.future)+miPair('At the start of studies',wlGap(s.gap))+
 (s.pace!==null?wlAmount('Monthly amount needed',s.pace):'')
}
function wlSchool(b){
 const add=wlEdit('Add education plan','study','','primary');
 const content=b.studies.map(s=>{
  const {x,account,capital,missing}=s;
  const title=miRow(x.title,finLabel(x.start)+' · '+(s.periods<=0?'Target month reached':s.months+' contributions remaining'),wlEdit('Edit','study',x.id));
  return '<section class="card mi-card">'+title+
   (missing?miAlert('The linked RESP is unavailable. Edit the plan to restore projections.'):
   wlHead('Projected savings at enrolment',wlCash(s.future),wlGap(s.gap))+
   (s.future!=null&&s.needed!=null?wlBar(s.future,s.needed):'')+
   miPair(account?account.title+' · '+formatDate(account.date):'Current savings',finAmt(capital))+
   miPair('Planned per month',finAmt(s.monthly))+wlStudyRows(s))+
   miText('Cost today '+finAmt(x.cost)+' · Annual cost growth '+x.inflation+'% · Return after fees '+x.growth+'%')+
   wlActions(account?olEdit(account,'Update RESP'):'',wlEdit('Archive','archive',x.id))+'</section>'
 }).join('');
 const archived=finItems().filter(x=>x.kind==='study'&&x.archived);
 return '<div class="wl-toolbar"><h2>Education savings</h2>'+add+'</div>'+
 wlGrid(content||miCard('Plan for school',miText('Enter the total cost you want to cover by the first month of studies. Use a plan nickname and an existing RESP or a separate balance.')),
 miCard('Monthly contributions',wlHead('All active plans',finAmt(wlSum(b.studies)))+miText('Monthly deposits start next month and include the target month. A plan stops counting toward your monthly total when that month arrives.')+
 miText('Update the saved balance when you make deposits. Returns compound monthly using your annual rate. Costs rise with your cost growth estimate. Taxes and future grants are excluded. Check contribution room with your provider.')+
 wlActions(wlBtn('Add RESP','resp'),olGo('All accounts','Accounts')))+
 (archived.length?miCard('Archived plans',archived.map(x=>miRow(x.title,finLabel(x.start),wlEdit('Restore','restore',x.id))).join('')):''))
}
function wlRetireCard(title,a){
 if(!a)return miAlert('The projection is outside the supported range. Check returns, spending and ages.');
 return '<div class="wl-scenario"><b>'+esc(title)+'</b>'+wlAmount('Projected savings',a.fund)+wlAmount('Required savings',a.need)+miPair('At age '+a.age,wlGap(a.short))+
 (a.more>0?wlAmount('Extra per month to close gap',a.more):'')+'</div>'
}
function wlPension(b){
 const t=b.retire;
 if(!t)return miCard('Retirement projection',fmEmpty('When could you retire?','Enter the assets, spending, savings and pension income you expect. You can test different ages and returns.',olAdd('retire','Set up retirement','primary')));
 const {x,baseline,planned,downside,shock,amount,ages}=t;
 const setup=miCard('Your assumptions',miPair('Planning ages',x.age+' to '+x.end)+wlAmount('Invested today',x.capital)+wlAmount('Regular monthly saving',x.save)+
 wlAmount('Extra monthly saving',amount)+wlAmount('Retirement spending per month',x.spend)+wlAmount('Pension per month from age '+x.pensionAge,x.pension)+
 miPair('Annual return after fees',x.growth+'%')+miPair('Annual inflation',x.inflation+'%'),olAdd('retire','Edit assumptions'));
 const summary=miCard('Retire at '+x.target,wlHead('Savings in today’s dollars',planned?finAmt(planned.fund):'Check rates',planned?wlGap(planned.short):'')+
 (planned?wlBar(planned.fund,planned.need):'')+wlRetireCard('Current saving rate',baseline)+wlRetireCard('With planned savings',planned)+
 wlRetireCard('Lower return · '+ +(x.growth-shock).toFixed(4)+'%',downside),wlEdit('Test changes','retire',x.id,'primary'));
 const options=miCard('What if the date changes?',miText('Same planned monthly saving, with your original return. Each scenario estimates spending through age '+x.end+'.')+
 ages.map(a=>a?miRow('Age '+a.age,finAmt(a.fund)+' projected · '+wlGap(a.short),'',a.age===x.target?miTag('Selected'):''):miText('Check projected values.')).join(''));
 return wlGrid(summary,setup+options)+miText('Amounts use today’s buying power. Savings, spending and pension income keep up with inflation. Pensions offset expenses only from the later of pension start and retirement. Taxes, unentered benefits and market swings are excluded. Update your age and balance as time passes.')
}
function wlLoanRows(m){
 if(m.invalid)return miAlert('The one-time payment exceeds the latest principal. Edit the scenario.');
 const {base,alt}=m;
 return wlSteps(wlHead('Interest saved',finAmt(m.saved)),wlHead('Paid off sooner',m.sooner+' months'))+
 '<div class="wl-compare">'+['Current plan','With extras'].map((label,i)=>{
  const a=i?alt:base;
  return '<div><div class="mi-head"><span>'+label+'</span><b>'+esc(finAmt(a.interest))+' interest</b></div>'+wlBar(a.months,base.months)+
   '<small>'+a.months+' payments · Ends '+esc(formatDate(a.finish))+'</small></div>'
 }).join('')+'</div>'+
 (m.renewAt?miPair('Regular payment from '+formatDate(m.renewAt),finAmt(m.renewPay+m.x.extra)+' at '+m.renewal+'%'):miText('The current payment plan ends before renewal.'))
}
function wlLoans(b){
 const add=olAdd('mortgage','Add mortgage','primary');
 const cards=b.loans.map(m=>{
  const x=m.x;
  return miCard(x.title,miText(finAmt(x.amount)+' outstanding on '+formatDate(x.date)+' · '+x.rate+'% · '+x.months+' months remaining')+
  (x.due<today()?miAlert('Next payment is in the past. Update the balance and dates for a current estimate.'): '')+
  wlLoanRows(m)+wlAmount('Added monthly payment',m.amount)+wlAmount('One-time payment',m.lump)+
  (!m.invalid?wlAmount('First instalment with changes',m.rows[0]?.accelerated||0):'')+
  wlActions(wlEdit('Compare payments','mortgage',x.id,'primary'),olEdit(x,'Update mortgage')))
 }).join('');
 const info=miCard('How payments are compared',miText('Both paths use your current balance, payment dates and existing extras. The comparison applies any lump sum before the first instalment.')+
 miText('Rates compound semi-annually with monthly payments. If the rate changes at renewal, both paths use the regular payment calculated from the original plan’s remaining balance and term.')+
 miText('The new rate begins with the first payment on or after renewal. No further changes or fees are included. Check prepayment limits and penalties with your lender.'));
 return '<div class="wl-toolbar"><h2>Mortgage comparison</h2>'+add+'</div>'+wlGrid(cards||miCard('Start with a mortgage',miText('Add your principal, rate, term and next payment. Then try a one-time payment, a larger monthly payment or a new renewal rate.')),
 miCard('Proposed extra payments',wlAmount('Monthly',wlSum(b.loans))+wlAmount('Up front',b.lump)+miText('These estimates leave scheduled payments and net worth unchanged.')+wlGo('Check monthly plan','Overview'))+info)
}
function wlTiming(g){
 if(g.changed)return 'Funding source changed. Recheck the amount.';
 if(!g.left)return 'Target reached';
 if(!g.monthly)return 'No monthly contribution set';
 if(!g.finish)return 'More than 100 years at this rate';
 return 'Estimated completion · '+finLabel(g.finish)
}
function wlGoalRows(g){
 return wlBar(g.balance,g.target)+wlAmount('Saved so far',g.balance)+wlAmount('Target',g.target)+wlAmount('Still needed',g.left)+wlAmount('Planned each month',g.monthly)+
 (g.pace!==null?wlAmount('Needed each month by target',g.pace):'')+
 (g.gap>0?miText(g.periods<=0?'The target is due now or past due.':finAmt(g.gap)+' projected shortfall by '+formatDate(g.x.due)+'.'):'')+
 miText(wlTiming(g))
}
function wlGoals(b){
 const r=b.reserve;
 const fund=miCard('Emergency fund',r?wlHead('Months of essentials covered',r.goal.months.toFixed(1)+' of '+r.x.months,finAmt(r.x.essential)+' per month')+wlGoalRows(r)+
 (r.goal.g?miText('Linked to '+r.goal.g.title+'. This goal is counted only here.'):miText('Using a separate cash balance.'))+
 wlActions(wlEdit('Plan contributions','reserve',r.x.id,'primary'),olAdd('reserve','Edit target')):
 fmEmpty('Choose a cushion','Enter your essential expenses and how many months you want to cover.',olAdd('reserve','Set up reserve','primary')));
 const list=b.goals.map(g=>miCard(g.x.title,(g.x.due?miText('Target · '+formatDate(g.x.due)):miText('No target date'))+wlGoalRows(g)+
 wlActions(wlEdit('Plan contributions','goal',g.x.id),fb('Edit goal','goal',g.x.id)))).join('');
 return '<div class="wl-toolbar"><h2>Goals &amp; reserve</h2>'+fb('Add goal','goal','','primary')+'</div>'+
 wlGrid(fund+miCard('Your monthly plan',wlHead('Across all categories',finAmt(b.total),wlOverviewMessage(b))+
 miText('The first deposit is assumed at the start of next month. Estimates exclude interest. Finished and paused goals use no new monthly funds. Record actual transfers in Savings.')+wlActions(wlGo('Monthly plan','Overview'),fgo('Savings','Savings'))),
 list||miCard('Long-term goals',miText('Save toward a family trip, replacement vehicle or another milestone. Active goals appear here.')))
}
function wlMoney(key,label,n){
 return pfield(key,label,finDec(n),'number','min="0" max="9999999999.99" step=".01" inputmode="decimal" required')
}
const wlRate=(key,label,val,min=0,max=15,optional=false)=>pfield(key,label,val??'','number','min="'+min+'" max="'+max+'" step=".0001" '+(optional?'placeholder="Keep current rate"':'required'));
function wlRelink(x){
 return x&&(olList('study').some(i=>finKey(i.title)===finKey(x.title)||x.linked&&x.linked===i.linked)||
  x.linked&&!olList('account').some(a=>a.type==='RESP'&&a.id===x.linked))
}
function wlFields(area,id){
 const items=finItems(),x=items.find(i=>i.id===id),rule=wlRule(area,id);
 if(area!=='pool'&&(area!=='study'||id)&&!x)throw Error('Reopen the latest plan.');
 const monthly=(caption,amount=rule?.amount??0)=>wlMoney('amount',caption,amount);
 if(area==='pool')return ['Monthly amount',fmsg('Enter the amount you can set aside each month after living costs and regular mortgage payments. Include money already earmarked for savings.')+wlMoney('amount','Available per month',rule?.amount)];
 if(area==='study'||area==='restore'&&wlRelink(x)){
  const options=olList('account').filter(a=>a.type==='RESP'&&!olList('study').some(s=>s.linked===a.id&&s.id!==id));
  const linked=x?.linked&&options.some(a=>a.id===x.linked)?x.linked:'';
  return [area==='restore'?'Restore education plan':x?'Edit education plan':'New education plan',(area==='restore'?fmsg('The original nickname or balance is no longer available. Review the plan before restoring it.'):'')+ftext('title','Plan nickname',x?.title||'','placeholder="College fund"')+
  pfield('start','Start month',x?.start||'','month','min="'+olCurrent()+'" max="2099-12" required')+
  wlMoney('cost','Total cost today',x?.cost)+
  '<label class="labelled span2"><span>Source of existing savings</span><select name="linked"><option value="">Separate balance</option>'+
  options.map(a=>'<option value="'+esc(a.id)+'" '+(linked===a.id?'selected':'')+'>'+esc(a.title+' · '+finAmt(a.amount))+'</option>').join('')+'</select></label>'+
  wlMoney('cash','Already saved',x?.linked&&!linked?null:x?.cash??0)+wlMoney('monthly','Monthly contribution',x?.monthly??0)+
  wlRate('growth','Annual return after fees (%)',x?.growth??0,-10,20)+wlRate('inflation','Annual cost growth (%)',x?.inflation??0)+
  fmsg('Only unassigned RESP accounts appear. Use one plan for a shared balance. Enter your own rates or leave zero for a flat projection. Future grants are excluded.')];
 }
 if(area==='archive'||area==='restore')return [area==='archive'?'Archive education plan':'Restore education plan',fmsg(x.title+' · '+(area==='archive'?'This removes the plan from your monthly total. Its RESP stays in Accounts. You can restore the plan later.':'The plan will return to the active list. Check the linked balance before using this projection.'))];
 if(area==='mortgage')return ['Compare payments',fmsg(x.title+' · '+finAmt(x.amount)+' principal. Existing extra payments of '+finAmt(x.extra)+' per month are already included.')+
 monthly('Additional monthly payment')+wlMoney('lump','One-time payment',rule?.lump??0)+wlRate('renewal','Rate at renewal (%)',rule?.renewal,0,35,true)+fmsg('Leave the renewal rate blank to keep the current rate. Changes here apply to the comparison only.')];
 if(area==='retire')return ['Test retirement changes',fmsg('Your current saving rate is '+finAmt(x.save)+' per month. Try a higher amount and a lower annual return to see how the target changes.')+
 monthly('Additional monthly saving',x.target===x.age?0:rule?.amount??0)+wlRate('shock','Return drop in percentage points',rule?.shock??2,0,10)+
 fmsg(x.target===x.age?'The retirement age is your current age. Monthly saving has ended.':'A 2-point drop turns a 5% return into 3%. Use this to test a lower return.')];
 const g=wlGoal(x,rule,area==='reserve');
 return [area==='reserve'?'Emergency contributions':'Goal contributions',fmsg((area==='reserve'?'Emergency fund':x.title)+' · '+finAmt(g.left)+' remaining. Monthly savings start next month.')+
 monthly('Monthly contribution',g.monthly)+(g.pace?fmsg('To reach the target on time, plan '+finAmt(g.pace)+' per month.'):'')+(!g.left?fmsg('This target has been reached. New allocations are excluded until the balance drops below the target.'):'')]
}
function wlToggle(form){
 if(!form?.elements?.linked)return;
 const use=!!form.elements.linked.value;
 const cash=form.elements.cash;
 cash.disabled=use;cash.closest('label').hidden=use;cash.closest('label').style.display=use?'none':''
}
function wlOpen(key){
 const [area,id]=key.split('|'),[title,fields]=wlFields(area,id);
 modalOpen(title,'<form class="form-grid wl-form" id="wl-form" data-key="'+esc(key)+'" data-version="'+esc(state.finance.version)+'">'+fields+
 '<div class="span2" id="wl-response" aria-live="polite"></div><div class="inline span2 pend" id="wl-buttons">'+submitBtn('Preview plan')+'</div></form>');
 wlToggle(document.getElementById('wl-form'))
}
function wlPreview(area,record,b){
 const x=record.values.source??record.prev?.id;
 let html='';
 if(area==='study'||area==='restore'){
  const g=b.studies.find(i=>i.x.id===x);
  html=wlStudyRows(g)+(g.periods===0?miText('This plan is due this month. No future deposits are counted.'):'')
 }
 if(area==='mortgage')html=wlLoanRows(b.loans.find(i=>i.x.id===x));
 if(area==='retire')html=wlRetireCard('With the adjustment',b.retire.planned)+wlRetireCard('Lower return',b.retire.downside);
 if(area==='goal'||area==='reserve')html=wlGoalRows(area==='goal'?b.goals.find(i=>i.x.id===x):b.reserve);
 return '<div class="wl-preview"><h3>Monthly plan preview</h3>'+wlAmount('Planned each month',b.total)+
 (b.pool===null?'':wlAmount('Monthly limit',b.pool))+miText(wlOverviewMessage(b))+html+miText('Saving updates the shared adult plan. It never transfers money or changes an account.')+'</div>'
}
function wlReset(form){
 const error=document.getElementById('modal-error');if(error)error.innerHTML='';
 if(!form.reviewed)return;
 form.reviewed=null;
 form.querySelector('#wl-response').innerHTML='';
 form.querySelector('#wl-buttons').innerHTML=submitBtn('Preview plan')
}
async function wlSubmit(form,fd,v){
 if(!miAccess()||form.id!=='wl-form')return;
 if(form.dataset.version!==state.finance.version)throw Error('Finances changed. Close and reopen the plan.');
 const [area,key]=form.dataset.key.split('|');
 const body={...v,area,...(['study','archive','restore'].includes(area)?{id:key}:{source:key}),action:'wealth',confirmed:true};
 const plan=wlValidate(body,finItems(),today());
 const signature=JSON.stringify([today(),body]);
 if(form.reviewed!==signature){
  const box=form.querySelector('#wl-response');
  box.innerHTML=wlPreview(area,plan,wlOverview(plan));
  form.querySelector('#wl-buttons').innerHTML=wlBtn('Keep editing','back')+submitBtn(area==='archive'?'Archive plan':area==='restore'?'Restore plan':'Save plan');
  form.reviewed=signature;box.scrollIntoView({block:'nearest'});form.querySelector('button[type=submit]').focus();
  return
 }
 await api('finance','POST',body,form.dataset.version);
 if(area==='study'||area==='restore')wlTab='Education';
 modal.innerHTML='';await refresh();toast('Wealth plan updated. No money moved.')
}
for(const type of ['change','input'])document.addEventListener(type,e=>{
 const form=e.target.form;if(form?.id!=='wl-form')return;
 if(e.target.name==='linked')wlToggle(form);
 wlReset(form)
});

function wlExport(b){
 if(!miAccess())return;
 const rows=[['Family HQ','Family wealth',wlTab,finCur(),today()],['Estimates only. No transactions.'],['Available monthly',finDec(b.pool)],['Planned monthly',finDec(b.total)],['Unallocated',finDec(b.left)],[]];
 if(wlTab==='Overview'){
  rows.push(['Category','Monthly'],...b.parts.map(p=>[p.label,finDec(p.amount)]),['One-time mortgage payments',finDec(b.lump)],[],['Month','Milestone','Type'],...wlMilestones(b).map(m=>[m.month,m.title,m.description]))
 }else if(wlTab==='Education'){
  rows.push(['Plan','Start','Linked RESP','Current balance','Monthly','Return %','Cost growth %','Target','Projected','Gap','Monthly needed']);
  for(const g of b.studies)rows.push([g.x.title,g.x.start,g.missing?'Missing':g.account?.title||'Manual',finDec(g.capital),finDec(g.monthly),g.x.growth,g.x.inflation,...[g.needed,g.future,g.gap,g.pace].map(finDec)])
 }else if(wlTab==='Retirement'&&b.retire){
  const t=b.retire,x=t.x;
  rows.push(['Today’s dollars','Current age',x.age,'End age',x.end],['Current balance',finDec(x.capital),'Spending',finDec(x.spend)],['Pension',finDec(x.pension),'Starts',x.pensionAge],['Inflation %',x.inflation],['Scenario','Age','Return %','Monthly','Projected','Required','Gap','Extra needed per month']);
  for(const [label,r,rate,save] of [['Current',t.baseline,x.growth,x.save],['Lower return',t.downside,x.growth-t.shock,t.monthly],...t.ages.map(a=>['Planned',a,x.growth,x.save+t.amount])]){
   if(r)rows.push([label,r.age,rate,finDec(save),...[r.fund,r.need,r.short,r.more].map(finDec)])
  }
 }else if(wlTab==='Mortgage'){
  for(const m of b.loans){
   if(m.invalid){rows.push([m.x.title,'Check payment amount']);continue}
   rows.push([m.x.title,'Principal',finDec(m.x.amount),'As of',m.x.date],['Monthly extra',finDec(m.amount),'One-time payment',finDec(m.lump)],['Interest saved',finDec(m.saved),'Months saved',m.sooner],['Date','Rate %','Payment','With changes','Balance','New balance','Cumulative interest','New cumulative interest']);
   for(const r of m.rows)rows.push([r.date,r.rate,...[r.regular,r.accelerated,r.base,r.alt,r.interest,r.alternativeInterest].map(finDec)])
   rows.push([])
  }
 }else if(wlTab==='Goals & reserve'){
  rows.push(['Goal','Target','Balance','Needed','Monthly','Target date','Monthly needed','Completion']);
  for(const g of [b.reserve,...b.goals].filter(Boolean))rows.push([g.reserve?'Emergency fund':g.x.title,...[g.target,g.balance,g.left,g.monthly].map(finDec),g.x.due||'',finDec(g.pace),wlTiming(g)])
 }
 downloadFile('Family-HQ-wealth-'+wlTab.split(' ')[0]+'-'+today()+'.csv',rows.map(r=>r.map(csvValue).join(',')).join('\r\n'),'text/csv')
}
function wlAct(action,el){
 if(!miAccess())return;
 switch(action){
  case 'tab':return wlJump(el.dataset.key);
  case 'edit':return wlOpen(el.dataset.key);
  case 'back':{const form=el.form;wlReset(form);return form.querySelector('input:not(:disabled),select')?.focus()}
  case 'resp':return olForm('account',{type:'RESP'});
  case 'export':return wlExport(wlOverview())
 }
}
