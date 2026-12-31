let vaultTicket='',vaultTimer,historyPage={trash:[],backups:[],changes:[]},previewCounts={},recoveryCode='',backupTab='Backups',reading=0;
const isAdmin=()=>state.member.role==='admin',unlocked=()=>!!vaultTicket&&state.vault?.expires>Date.now();
const isBill=m=>['expenses','utilities'].includes(m);
const noShare=m=>['documents','wellness'].includes(m);
const canSeeField=k=>allowed('expenses')||!['budget','reference','amount'].includes(k);
const fmtLocal=value=>new Date(value).toLocaleString('en-CA',{dateStyle:'medium',timeStyle:'short',timeZone:state.settings.timezone||'America/Toronto'});
function localToday(){return new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:state.settings.timezone||'America/Toronto'}).format(new Date())}
const startOf=period=>period==='Daily'?today():period==='Weekly'?dateOffset(-6):today().slice(0,7)+'-01';
const within=(d,period)=>d>=startOf(period)&&d<=today();
function ledgerRows(period,mod){
 let list=state.payments||[],groups=new Map();
 for(const p of list)if((!period||within(p.paid_on,period))&&(!mod||p.module===mod)){
   if(!groups.has(p.origin))groups.set(p.origin,{total:0,adjustments:[]});
   const g=groups.get(p.origin);g.total+=p.cents;
   if(p.origin===p.id)g.parent=p;else g.adjustments.push(p)
 }
 return Array.from(groups.values()).filter(x=>x.parent).sort((a,b)=>b.parent.paid_on.localeCompare(a.parent.paid_on)||b.parent.created_at.localeCompare(a.parent.created_at))
}
function paidTotal(period,mod){return ledgerRows(period,mod).reduce((n,g)=>n+g.total,0)/100}
function paymentList(period,mod){
 let list=ledgerRows(period,mod);
 return '<section class="card rpanel"><div class="card-head"><div><h2>Payment history</h2><p class="small">'+(period?esc(formatDate(startOf(period)))+' – '+esc(formatDate(today())):'All payments in this section')+' · Adjustments use the original payment date</p></div><b class="rprice">'+money(paidTotal(period,mod))+'</b></div>'+
 (list.length?list.map(({parent:p,total,adjustments})=>'<div class="task"><div class="info"><b>'+esc(p.title)+'</b><div class="meta">'+formatDate(p.paid_on)+' · '+esc(md(p.module)[1])+(adjustments.length?' · '+adjustments.length+' adjusted':'')+'</div></div><b class="rprice">'+money(total/100)+'</b>'+button('Review','review-payment','data-id="'+p.id+'"')+'</div>').join(''):'<p class="muted">Record a payment from Home expenses or Utilities to see it here.</p>')+'</section>'
}
function reviewPayment(id){
 const {parent:p,total,adjustments}=ledgerRows().find(x=>x.parent.id===id);
 modalOpen('Review payment','<h3>'+esc(p.title)+'</h3><p class="small">Paid on '+esc(formatDate(p.paid_on))+' · '+esc(md(p.module)[1])+'</p>'+
 [p,...adjustments.slice().reverse()].map(x=>'<div class="task"><div class="info"><b>'+esc(x.reason||'Original payment')+'</b><div class="meta">'+esc(x.actor)+' · '+esc(fmtLocal(x.created_at))+'</div></div><b>'+money(x.cents/100)+'</b></div>').join('')+
 '<div class="divider"></div><h3>Correct the total</h3><p>Enter the new total after a refund or a correction. The next bill stays unchanged. Use zero to reverse this payment.</p><form id="adjust-form" data-id="'+id+'" data-previous="'+total+'" class="form-grid"><label class="labelled">New total<input name="amount" type="number" min="0" step=".01" required value="'+(total/100).toFixed(2)+'"></label><label class="labelled">Reason<input name="reason" maxlength="240" required placeholder="e.g. Billing credit"></label><div class="span2">'+submitBtn('Save adjustment')+'</div></form>')
}
function paymentForm(r){
 modalOpen('Record payment','<h3>'+esc(r.title)+'</h3><p class="muted">Due '+esc(formatDate(r.due))+(r.repeat!=='None'&&r.due?' · The next bill will use the scheduled amount.':'')+'</p><form id="pay-form" data-id="'+r.id+'" data-version="'+esc(r.updatedAt)+'" class="form-grid"><label class="labelled">Amount paid<input required type="number" min="0.01" step=".01" name="paidAmount" value="'+esc(r.amount)+'"></label><label class="labelled">Payment date<input required type="date" name="paidOn" max="'+today()+'" value="'+today()+'"></label><div class="span2">'+submitBtn('Record payment')+'</div></form>')
}
function reportCSV(){
 const period=reportPeriod,activity=state.activity.filter(a=>within(a.day,period)&&!noShare(a.module));
 const result=[['Family HQ',period,startOf(period),today(),state.settings.timezone],['Health and document sections excluded from this export'],['Section','Created','Completions','Open now','Overdue now','Net paid ('+(state.settings.currency||'CAD')+')']];
 for(const [m,label] of modules.filter(([m])=>allowed(m)&&!noShare(m))){
  const counts=activity.filter(a=>a.module===m),open=state.records.filter(r=>r.module===m&&!done(r));
  result.push([label,counts.filter(a=>a.action==='created').length,counts.filter(a=>a.action==='completed').length,open.length,open.filter(r=>r.due&&r.due<today()).length,isBill(m)?paidTotal(period,m).toFixed(2):''])
 }
 if(allowed('expenses')){
  result.push(['Net paid','','','','',paidTotal(period).toFixed(2)],[],['Payment date','Section','Title','Original','Adjustments','Net paid']);
  for(const {parent:p,total} of ledgerRows(period))result.push([p.paid_on,md(p.module)[1],p.title,(p.cents/100).toFixed(2),((total-p.cents)/100).toFixed(2),(total/100).toFixed(2)])
 }
 if(state.finance&&allowed('expenses')){
  const t=finTotals(startOf(period),today());
  result.push([],['Income received',finDec(t.income)],['Net cash flow',finDec(t.net)],['Net savings transfers',finDec(t.saved)],['After savings',finDec(t.available)])
 }
 downloadFile('Family-HQ-'+period+'-'+today()+'.csv',result.map(a=>a.map(x=>csvValue(x)).join(',')).join('\r\n'),'text/csv')
}
function submitBtn(label){return '<button class="btn primary" type="submit">'+esc(label)+'</button>'}
function vaultIntro(){
 const ready=state.vault?.configured;
 return intro('Family documents','Keep private documents and renewal dates together.',pnav('Security Centre','security'))+'<section class="card lockbox"><div class="vshield"><svg width="36" height="36" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="13" width="20" height="15" rx="3"/><path d="M10 13V9a6 6 0 0 1 12 0v4M16 19v4"/></svg></div><h2>'+(ready?'Your vault is locked':'Protect your family documents')+'</h2><p>'+(ready?'Unlock for '+(state.vault.minutes||15)+' minute'+(state.vault.minutes===1?'':'s')+' on this tab. Lock again when you’re finished.':isAdmin()?'Choose a household passphrase and save the recovery code. Existing documents are private to the administrator.':'Ask the household administrator to set up the vault first.')+'</p><div class="inline">'+(ready?button('Unlock vault','vault-unlock','','primary')+(isAdmin()?button('Use recovery code','vault-recover'):''):isAdmin()?button('Set up vault','vault-setup','','primary'):'')+'</div><div class="small">Server-side encryption · Document reminders appear while unlocked</div></section>'
}
function vaultControls(){
 return '<div class="notice inline">Unlocked until '+esc(new Date(state.vault.expires).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))+button('Lock now','vault-lock')+scGo('Manage access','Vault access')+(isAdmin()?button('Change passphrase','vault-change'):'')+'</div>'
}
function vaultForm(action){
 const setup=action==='setup',recover=action==='recover',unlock=action==='unlock';
 const password=(label,k,isNew)=>'<label class="labelled span2">'+label+'<input type="password" name="'+k+'" autocomplete="'+(isNew?'new-password':'current-password')+'" required '+(isNew?'minlength="14"':'')+'></label>';
 const title=setup?'Set up vault':recover?'Recover vault':unlock?'Unlock vault':'Change passphrase';
 modalOpen(title,'<form id="vault-form" data-mode="'+action+'" class="form-grid">'+(recover?password('One-time recovery code','code',false):setup?'':password('Vault passphrase','current',false))+(unlock?'':'<p class="span2 muted">Use at least 14 characters. Save the new recovery code separately. Losing both can lock you out of your documents.</p>'+password('New passphrase','next',true)+password('Repeat new passphrase','confirm',true))+'<div class="span2">'+submitBtn(title)+'</div></form>')
}
const toHex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
async function proofOf(pass,salt){
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveBits']);
 return toHex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),hash:'SHA-256',iterations:600000},key,256))
}
function forgetVault(){
 if(typeof scForget==='function')scForget();
 clearTimeout(vaultTimer);vaultTicket='';recoveryCode='';modal.innerHTML='';
 if(state.vault)state.vault.expires=0;
 state.records=state.records.filter(r=>r.module!=='documents');
 state.activity=state.activity.filter(a=>a.module!=='documents');
 historyPage.trash=historyPage.trash.filter(r=>r.module!=='documents');query='';draw();if(page==='security')scLoad()
}
async function lockVault(){
 const req=api('vault/lock','POST',{});forgetVault();await req;await refresh()
}
async function vaultSubmit(mode,v){
 const body={};if(v.current)body.proof=await proofOf(v.current,state.vault.salt);
 if(v.code)body.code=v.code;
 if(mode!=='unlock'){
  if(v.next!==v.confirm||v.next.trim().length<14)throw Error('Use matching passphrases of at least 14 characters.');
  body.salt=toHex(crypto.getRandomValues(new Uint8Array(16)));body.next=await proofOf(v.next,body.salt)
 }
 const result=await api('vault/'+mode,'POST',body);
 vaultTicket=result.session;modal.innerHTML='';recoveryCode=result.code||'';
 clearTimeout(vaultTimer);vaultTimer=setTimeout(()=>{forgetVault();toast('Your vault has locked.')},Math.max(0,result.expires-Date.now()));
 if(recoveryCode)modalOpen('Save your recovery code','<p>This code is shown once. Save it outside Family HQ in a password manager. It replaces any previous code.</p><code class="recoverycode">'+esc(recoveryCode)+'</code><p>Only the household administrator can use this code.</p><div class="inline">'+button('Copy code','copy-code')+button('I saved it','saved-code','','primary')+'</div>');
 await refresh(false);draw()
}
function recoveryView(){
 const b=historyPage.backups,trash=historyPage.trash,a=historyPage.changes;
 const tabs='<div class="tabs rpanel">'+['Backups','Trash','Activity'].map(t=>button(t,'history-tab','data-tab="'+t+'"',backupTab===t?'active':'')).join('')+'</div>';
 const tools=unlocked()?button('Lock vault','vault-lock'):button(state.vault.configured?'Unlock vault':'Set up vault',state.vault.configured?'vault-unlock':'vault-setup');
 let body='';
 if(backupTab==='Backups')body='<h2>Available backups</h2><p class="muted">Encrypted copies stay in this Site. The first administrator visit each day creates a backup. The latest 14 daily copies are kept. Manual copies are saved separately.</p><div class="notice">Unlock the vault to preview a restore. Recovery fills gaps and leaves current records, household access and vault credentials in place.</div>'+b.map(x=>'<div class="task">'+icon('documents')+'<div class="info"><b>'+esc(fmtLocal(x.stamp))+'</b><div class="meta">'+esc(x.kind)+' · '+x.items+' records · '+x.files+' files</div></div>'+button('Preview','preview-restore','data-id="'+x.id+'"')+'</div>').join('');
 if(backupTab==='Trash')body='<h2>Recently removed</h2><p class="muted">Restore items here. Unlock the vault to include documents. Payment history stays intact.</p>'+(trash.map(x=>'<div class="task"><div class="info"><b>'+esc(x.title)+'</b><div class="meta">'+esc(md(x.module)[1])+' · '+esc(fmtLocal(x.trashed))+'</div></div>'+button('Restore','restore-item','data-id="'+x.id+'"')+'</div>').join('')||'<p class="notice">No removed items in view.</p>');
 if(backupTab==='Activity')body='<h2>Latest changes</h2><p class="muted">Up to 80 actions across your household.</p>'+a.map(x=>'<div class="task"><div class="info"><b>'+esc(x.actor)+'</b> · '+esc(x.action)+'<div class="meta">'+esc(md(x.area)[1])+' · '+esc(fmtLocal(x.happened))+'</div></div></div>').join('');
 return intro('Backup & recovery','Manage your household’s records and review changes.',tools+scGo('Verify backups','Backups')+button('Back up now','backup-now','','primary'),'Administrator')+tabs+'<section class="card rpanel">'+body+'</section>'
}
async function previewRestore(id){
 if(!unlocked()){vaultForm(state.vault.configured?'unlock':'setup');return}
 const {summary}=await api('recovery/'+id+'/preview','POST',{});previewCounts=summary;
 const n=Object.values(summary).reduce((n,a)=>n+a,0);
 modalOpen('Restore preview','<p>Only missing or removed items can return. Existing versions, family permissions and vault settings stay unchanged.</p>'+Object.entries(summary).map(([k,v])=>'<div class="task"><div class="info">'+esc(({review_items:'Weekly reviews',travel_items:'Travel planner',care_items:'Home & garage',board_items:'Family board',kitchen_items:'Pantry and recipes',money_items:'Financial entries',payment_categories:'Payment categories',activity:'Activity entries',records:'Records',payments:'Payment entries',files:'Files',settings:'Preferences'})[k])+'</div><b>'+v+'</b></div>').join('')+(n?'<div class="modal-foot">'+button('Cancel','close')+button('Restore missing data','apply-restore','data-id="'+id+'"','primary')+'</div>':'<div class="notice">Nothing is missing from this backup.</div>'))
}
async function releaseAction(action,el,r){
 const id=el.dataset.id;
 if(action==='retry'){location.reload();return true}
 if(action==='review-payment'){reviewPayment(id);return true}
 if(action==='complete'&&r&&isBill(r.module)){paymentForm(r);return true}
 if(action==='copy-code'){await navigator.clipboard.writeText(recoveryCode);toast('Recovery code copied.');return true}
 if(action==='saved-code'){recoveryCode='';closeModal();return true}
 if(action==='vault-lock'){await lockVault();return true}
 if(action.startsWith('vault-')){vaultForm(action.slice(6));return true}
 if(action==='history-tab'){backupTab=el.dataset.tab;draw();return true}
 if(action==='preview-restore'){await previewRestore(id);return true}
 if(action==='print'){window.print();return true}
 if(action==='download'&&r){
  const res=await fetch('/api/records/'+r.id+'/file',{headers:{'X-HQ-Vault':vaultTicket}});
  if(!res.ok)throw Error('Unable to download. Check your vault access.');
  downloadFile(r.fileName,await res.blob(),'application/octet-stream');return true
 }
 if(['backup-now','restore-item','apply-restore'].includes(action)){
  if(saving)return true;saving=true;el.disabled=true;
  try{
   if(action==='backup-now')await api('recovery/backup','POST',{});
   if(action==='restore-item')await api('records/'+id+'/restore','POST',{},historyPage.trash.find(x=>x.id===id)?.updatedAt);
   if(action==='apply-restore')await api('recovery/'+id+'/restore','POST',{confirm:id,counts:previewCounts});
   modal.innerHTML='';await refresh();toast(action==='backup-now'?'Encrypted backup saved.':'Recovery complete.')
  }finally{saving=false;el.disabled=false}
  return true
 }
 return false
}
async function api(path,method='GET',body,version){
 const headers={};if(vaultTicket)headers['X-HQ-Vault']=vaultTicket;
 if(version)headers['X-HQ-Version']=version;
 const opts={method,credentials:'same-origin',headers};
 if(body instanceof FormData)opts.body=body;
 else if(body!==undefined){headers['Content-Type']='application/json';opts.body=JSON.stringify(body)}
 const res=await fetch('/api/'+path,opts);
 const data=await res.json();
 if(!res.ok){
  if(res.status===423&&vaultTicket)forgetVault();
  if((res.status===401||res.status===403)&&path==='state'&&state.member.role)location.reload();
  throw Error(data.error||'Request failed')
 }
 return data
}
async function refresh(render=true){
 const seq=++reading,prior=vaultTicket;
 const data=await api('state');
 if(seq!==reading||prior!==vaultTicket)return;
 if(state.member.role&&data.member.role!==state.member.role){location.reload();return}
 const firstLoad=!state.member.role;
 state=data;
 if(firstLoad&&data.member.role!=='teen'&&page==='dashboard')page=typeof pdLanding==='function'?pdLanding():dyStart();
 if(page==='myday'&&!modal.innerHTML)await pdLoad(false);
 if(page==='task-center'&&!modal.innerHTML)await tcLoad(false);
 if(page==='life-os'&&!modal.innerHTML){if(render&&!loData)draw();await loLoad(false)}
 if(page==='executive'&&!modal.innerHTML)await exLoad(false);
 if(page==='coach'&&!modal.innerHTML)await coLoad(false);
 if(page==='life-goals'&&!modal.innerHTML)await lgLoad(false);
 if(page==='career'&&!modal.innerHTML)await crLoad(false);
 if(page==='habits'&&!modal.innerHTML)await htLoad(false);
 if(seq!==reading||prior!==vaultTicket)return;
 if(page==='health'&&data.health&&!modal.innerHTML&&typeof whLoad==='function')await whLoad(false);
 if(prior&&!data.vault.expires)forgetVault();
 if(vaultTicket&&typeof scSetClock==='function')scSetClock();
 if(page==='security')await scLoad(false);
 if(page==='reports'&&typeof rvTab!=='undefined'&&rvTab==='Sunday review'&&!modal.innerHTML)await rvLoad(false);
 if(page==='recovery'&&isAdmin()){
  const h=await api('recovery');
  if(seq!==reading||prior!==vaultTicket)return;
  historyPage=h
 }
 if(render&&!modal.innerHTML)draw();
 checkNotifications()
}
function chores(){
 const relevant=sorted(state.records.filter(x=>x.module==='routines'&&!done(x))).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||(a.time||'99').localeCompare(b.time||'99'));
 const people=[...new Set(relevant.map(x=>x.assignee||'Unassigned'))];
 return intro('Family chore chart','Finish a repeating chore to pass it to the next person in its rotation.',button('Print chart','print')+button('All routines','navigate','data-page="routines"')+(writable('routines')?button('Add chore','add','data-module="routines"','primary'):''),formatDate(today()))+
 (people.length?'<div class="record-list">'+people.map((p,i)=>{
 const items=relevant.filter(r=>(r.assignee||'Unassigned')===p);
 return '<section class="card duty tone'+i%3+'"><div class="card-head"><h2>'+esc(p)+'</h2><span class="pill">'+items.length+' open</span></div>'+items.map(r=>'<div class="task">'+(writable(r.module)?button('✓','complete','data-id="'+r.id+'" aria-label="Complete '+esc(r.title)+'"','icon'):'')+'<div class="info"><button data-action="edit" data-id="'+r.id+'">'+esc(r.title)+'</button><div class="meta">'+esc(formatDate(r.due))+(r.time?' · '+esc(r.time):'')+(r.repeat!=='None'?' · '+esc(r.repeat):'')+'</div>'+(r.rotation?'<div class="meta">Rotation · '+esc(r.rotation)+'</div>':'')+'</div></div>').join('')+'</section>'
 }).join('')+'</div>':empty('Create your first chore','Assign it to someone, set a date and choose how often it repeats.',writable('routines')?'Add chore':'','routines'))
}
