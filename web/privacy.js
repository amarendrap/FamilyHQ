// Private controls are loaded on demand. Never persist the session list or approval history.
let scData=null,scSeq=0,scTab='Overview',scError='',scFilter='All',scWatching=false,scPolling=false;
const scAllowed=()=>['admin','adult','member'].includes(state.member.role);
const scB=(label,action,id='',css='')=>button(label,'sc-'+action,'data-key="'+esc(id)+'"',css);
const scGo=(label,tab,css='')=>scB(label,'tab',tab,css);
const scHint=s=>'<p class="sc-hint">'+esc(s)+'</p>';
const scBadge=(s,warn=false)=>'<span class="sc-badge'+(warn?' caution':'')+'">'+esc(s)+'</span>';
const scCard=(title,body,actions='')=>'<section class="card sc-card">'+rmTitle(title,actions)+body+'</section>';
const scRow=(title,note,actions='')=>'<div class="sc-row"><div><b>'+esc(title)+'</b>'+scHint(note)+'</div><div class="inline">'+actions+'</div></div>';
const scDoc=id=>state.records.find(x=>x.id===id&&x.module==='documents');
const scVaultAction=()=>unlocked()?button('Lock now','vault-lock'):state.vault.configured?button('Unlock vault','vault-unlock','','primary'):isAdmin()?button('Set up vault','vault-setup','','primary'):'';
function scForget(){scSeq++;scData=null;scError=''}
async function scLoad(render=true){
 const seq=++scSeq,ticket=vaultTicket;
 try{
  const data=await api('privacy');
  if(seq!==scSeq||page!=='security'||ticket!==vaultTicket)return;
  if(ticket&&!data.sessions){forgetVault();return}
  scData=data;scError=''
 }catch(e){
  if(seq!==scSeq||page!=='security'||ticket!==vaultTicket)return;
  scError=e.message;scData=null
 }
 if(render&&!modal.innerHTML)draw()
}
function scSetClock(){
 clearTimeout(vaultTimer);
 if(!vaultTicket)return;
 const expiry=Math.min(state.vault.expires,...state.records.filter(x=>x.module==='documents'&&x.readOnly&&x.sharedUntil).map(x=>x.sharedUntil));
 vaultTimer=setTimeout(()=>{lockVault().catch(()=>{});toast('Your vault has locked.')},Math.max(0,expiry-Date.now()))
}
async function scCheckTab(){
 if(!vaultTicket||scPolling||document.visibilityState!=='visible')return;
 const prior=vaultTicket;
 scPolling=true;
 try{
  const value=await api('privacy/status');
  if(prior!==vaultTicket)return;
  const removed=state.records.some(x=>x.module==='documents'&&x.readOnly&&!value.grants.includes(x.id));
  if(!value.expires||value.expires<=Date.now()||removed){
   if(removed&&value.expires)lockVault().catch(()=>{});else forgetVault();
   toast('Vault access ended.');return
  }
  state.vault.hide=value.hide;
  if(value.expires<state.vault.expires){state.vault.expires=value.expires;scSetClock()}
 }catch{if(prior===vaultTicket){forgetVault();toast('Couldn’t confirm access. Vault locked.')}}
 finally{scPolling=false}
}
function scWatch(){
 if(scWatching)return;
 scWatching=true;
 const background=()=>{
  if(vaultTicket&&state.vault.hide&&!recoveryCode)lockVault().catch(()=>{})
 };
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')background();else scCheckTab()});
 window.addEventListener('pagehide',background);
 setInterval(scCheckTab,15000)
}
function scShield(){
 return `<svg class="sc-shield" viewBox="0 0 192 146" fill="none" aria-hidden="true">
 <circle cx="96" cy="73" r="70" stroke="#a7e0c8" stroke-opacity=".15"/><circle cx="96" cy="73" r="56" stroke="#a7e0c8" stroke-opacity=".32" stroke-dasharray="3 6"/>
 <path d="M96 18c14 10 27 14 43 17v32q0 40-43 61-43-21-43-61V35c16-3 29-7 43-17Z" fill="#b2e6cd"/>
 <path d="M96 18c14 10 27 14 43 17v32q0 40-43 61Z" fill="#8ed5b8"/>
 <path d="M96 29q17 11 34 13v26q0 31-34 49-34-18-34-49V42q17-2 34-13Z" stroke="#346d5f" stroke-width="2"/>
 <path d="M80 71l11 11 22-24" stroke="#154b3d" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M33 34v14m-7-7h14m111 57v16m-8-8h16" stroke="#fbd892" stroke-width="3" stroke-linecap="round"/>
 <circle cx="157" cy="45" r="4" fill="#fff0c4"/><circle cx="33" cy="104" r="3" fill="#b2e6cd"/></svg>`
}
function scProfile(){
 const v=state.vault,open=unlocked();
 const title=!v.configured?'Protect family documents':open?'Vault unlocked':'Vault locked';
 const desc=!v.configured?isAdmin()?'Set a household passphrase before adding private documents.':'The household administrator can set up the vault.':open?'This tab locks by '+fmtLocal(v.expires)+'.':'Your vault locks '+v.minutes+' minute'+(v.minutes===1?'':'s')+' after each unlock.';
 return `<div class="sc-hero"><div><div class="sc-label">Family documents</div><h2>${title}</h2><p>${esc(desc)}</p><div class="inline">${scVaultAction()+scB('Auto-lock','options')}</div></div>${scShield()}</div>`
}
function scOverview(d){
 const backup=d.backups?.[0],active=d.approvalUntil>Date.now(),adults=d.members?.filter(x=>x.role==='adult').length;
 const action=(key,title,caption,icon)=>`<button type="button" class="sc-tile" data-action="sc-tab" data-key="${key}"><span>${lineIcon(icon,23)}</span><b>${esc(title)}</b><small>${esc(caption)}</small></button>`;
 const tiles=(cashAccess()?action('Vault access','Vault sessions',unlocked()?d.sessions?.length+' active · '+(isAdmin()?'household':'your account'):'Unlock to review sessions','security'):'')+
  action('ChatGPT','ChatGPT approvals',active?'One active approval':'No active approvals','assistant')+
  (isAdmin()?action('Backups','Latest backup',backup?(backup.checked?(backup.ok?'Verified':'Check incomplete'):'Unchecked')+' · '+fmtLocal(backup.stamp):'No saved copies','recovery'):'');
 const notes=scCard('What stays private',
  scRow('Device alerts','Notifications use generic text. Open the app for details.')+
  scRow('Shared calendars & Alexa','Document and wellness records are excluded from shared calendar exports and household briefings.')+
  scRow('ChatGPT','The planner can read only text you approve for a request. Approval lasts up to 15 minutes.'));
 const summary=isAdmin()?scCard('Household access',scHint('These are app permissions. Site sharing is managed separately.')+
  d.members.map(m=>scRow(m.name,scRoles[m.role]||m.role,scBadge(m.role==='admin'?'Administrator':m.active?'Signed in before':'Awaiting sign-in',!m.active))).join(''),pnav('Manage','settings')):'';
 return '<div class="sc-tiles">'+tiles+'</div><div class="sc-grid">'+summary+notes+'</div>'
}
const scRoles={admin:'Manages household settings, members, backups and the vault.',adult:'Can manage shared finances and adult records. Vault access requires a passphrase.',member:'Can edit everyday plans. No financial, health or vault access.',viewer:'Can view unrestricted household records. No editing or vault access.',teen:'Limited to the Family board and their own assignments.'};
function scVaultView(d){
 if(!unlocked())return scCard('Private session details',scHint('Unlock to review your vault sessions and document access. Your Family HQ login stays separate.'));
 const sessions=d.sessions||[],others=sessions.filter(x=>!x.current);
 const active=scCard(isAdmin()?'Household vault sessions':'My vault sessions',scHint('Each unlocked browser tab has a separate session. Device labels are approximate.')+
 sessions.map(x=>scRow(x.device+' · '+x.name,(x.started?'Opened '+fmtLocal(x.started)+' · ':'')+'Locks by '+fmtLocal(x.expires),x.current?scBadge('This tab'):scB('Lock session','lock',x.id))).join('')+
 (others.length?scB('Lock all other sessions','others','','danger'):''));
 const shares=(d.shares||[]).filter(x=>x.expires>Date.now());
 const received=state.records.filter(x=>x.module==='documents'&&x.readOnly);
 const docNames=isAdmin()?shares.map(x=>scRow(scDoc(x.document)?.title||'Private document',x.name+' · Until '+fmtLocal(x.expires),scB('End access','revoke',x.id))):received.map(x=>scRow(x.title,'Read-only until '+fmtLocal(x.sharedUntil)));
 const share=scCard('Temporary access',
  scHint(isAdmin()?'Only an existing, signed-in household adult can receive read-only access. Editing a document ends its temporary shares.':'An administrator can let you read selected documents until a specified time.')+
  (docNames.join('')||scHint('No active temporary shares.'))+
  (isAdmin()&&d.targets?.length?scB('Share a document','grant','','primary'):isAdmin()?scHint('No eligible adult accounts yet.'):''),pnav('Documents','documents'));
 const permanent=state.records.filter(x=>x.module==='documents'&&x.access==='adults');
 const all=scCard('Shared with all adults',scHint('These documents can be edited by any adult who unlocks the vault.')+
 (permanent.map(x=>scRow(x.title,'Ongoing access',button('Review','edit','data-id="'+esc(x.id)+'"'))).join('')||scHint('No documents have ongoing adult access.')));
 return '<div class="sc-grid">'+active+'<div>'+share+all+'</div></div>'
}
function scChat(d){
 const active=d.approvalUntil>Date.now();
 return '<div class="sc-grid">'+scCard('Your active approval',active?
  scRow('One approved request','Available until '+fmtLocal(d.approvalUntil),scB('Cancel approval','cancel','','danger'))+scHint('Cancelling blocks future reads. It cannot recall text already read.'):
  scHint('No request is currently available to ChatGPT. Review the exact text in Assistant before approving a request.'),pnav('Assistant','assistant'))+
  scCard('Your approval history',scHint('Up to 100 events from the past 90 days, starting with release 4.3. This history contains no request text or codes.')+
  (d.approvals.map(a=>scRow(a.event,fmtLocal(a.happened))).join('')||scHint('No activity recorded.')))+'</div>'
}
function scBackups(d){
 const rows=d.backups.map(b=>scRow((b.kind==='daily'?'Daily':'Manual')+' · '+fmtLocal(b.stamp),
 b.items+' records · '+b.files+' files'+(b.checked?' · Checked '+fmtLocal(b.checked):''),scBadge(b.ok?'Verified':b.checked?'Incomplete':'Unchecked',!b.ok)+
 (unlocked()?scB(b.checked?'Check again':'Verify copy','check',b.id):'')));
 return scCard('Verify a backup',scHint('Unlock the vault to check a saved copy, including its encrypted records and document files. A check leaves live data untouched. Personal health profiles, ChatGPT drafts and access permissions stay outside household backups.')+
 (rows.join('')||scHint('No backups yet.')),pnav('Backup & recovery','recovery'))
}
function scAudit(d){
 const areas=['All','Vault','Documents','Members','Recovery'];
 const rows=d.events.filter(x=>scFilter==='All'||x.area===scFilter.toLowerCase());
 return scCard('Household security activity',scHint('Filter the last 100 security events. Document names and request contents are omitted.')+
 '<div class="inline sc-picks">'+areas.map(k=>scB(k,'filter',k,k===scFilter?'primary':'')).join('')+'</div>'+
 (rows.map(x=>scRow(x.actor+' · '+x.action,fmtLocal(x.happened),scBadge(x.area,x.action.includes('unsuccessful')||x.action.includes('incomplete')))).join('')||scHint('No matching activity.')))
}
function scPage(){
 const tabs=['Overview',...(cashAccess()?['Vault access']:[]),'ChatGPT',...(isAdmin()?['Backups','Activity']:[])];
 if(!tabs.includes(scTab))scTab='Overview';
 const body=!scData?scCard(scError?'Unable to load security details':'Checking access…',scError?scHint(scError):''):
 ({Overview:scOverview,'Vault access':scVaultView,ChatGPT:scChat,Backups:scBackups,Activity:scAudit})[scTab](scData);
 return '<div class="sc-root">'+intro('Security Centre','Review who has access and when it ends.',scB('Refresh','refresh'))+
 (cashAccess()&&['Overview','Vault access','Backups'].includes(scTab)?scProfile():'')+
 '<nav class="sc-nav" aria-label="Security sections">'+tabs.map(t=>scGo(t,t,scTab===t?'primary':'')).join('')+'</nav>'+body+'</div>'
}

function scForm(title,key,body,label){
 modalOpen(title,`<form id="sc-${key}" class="form-grid planform sc-form">${body}<div class="span2 inline pend">${button('Cancel','close')+submitBtn(label)}</div></form>`);
 return document.getElementById('sc-'+key)
}
const scSelect=(name,title,options)=>`<label class="labelled span2"><span>${esc(title)}</span><select required name="${name}">${options}</select></label>`;
function scGrantForm(docId=''){
 const targets=scData?.targets||[],docs=state.records.filter(x=>x.module==='documents'&&x.access==='admin');
 if(!targets.length||!docs.length){
  modalOpen('Temporary document access',scHint(!targets.length?'No other signed-in adult is available. Only existing household adults who have signed in can be selected.':'You need an administrator-only document to start a temporary share.')+button('Close','close'));return
 }
 const docChoices=docs.map(x=>`<option value="${esc(x.id)}" ${x.id===docId?'selected':''}>${esc(x.title)}</option>`).join('');
 const choices=targets.map(x=>`<option value="${esc(x.id)}">${esc(x.name)} · ${esc(x.email)}</option>`).join('');
 const f=scForm('Share a document','grant',scSelect('document','Administrator-only document','<option value="">Choose a document</option>'+docChoices)+
 scSelect('recipient','Household adult','<option value="">Choose an adult</option>'+choices)+
 scSelect('hours','Access duration','<option value="1">1 hour</option><option value="24">24 hours</option><option value="168">7 days</option><option value="720">30 days</option>')+
 '<div class="span2">'+scHint('The recipient must unlock the vault. They can read the record and download its file. Downloaded copies cannot be recalled.')+
 rmCheck('confirm','I reviewed the document, recipient and duration.',false,'required')+'</div>','Grant read-only access');
 f.versions=new Map(docs.map(x=>[x.id,x.updatedAt]))
}
function scOptions(){
 const {minutes,hide}=state.vault;
 scForm('Automatic vault lock','options',pselect('minutes','Lock after unlocking (minutes)',['1','5','10','15'],String(minutes),true)+
 '<div class="span2">'+rmCheck('hide','Lock when this tab goes into the background',hide)+scHint('This can close an unsaved form when switching apps or selecting a file. The one-time recovery code stays visible until you save it or the session ends.')+
 scHint('Shorter limits also cap open sessions. Increasing the limit only applies to new unlocks. Your main Family HQ sign-in is unchanged.')+'</div>','Save lock settings')
}
async function scAction(a,el){
 const k=el.dataset.key||'';
 if(a==='tab'){
  scTab=k;scFilter='All';
  if(page!=='security')return navigate('security');
  draw();return scLoad()
 }
 if(a==='refresh')return refresh();
 if(a==='filter'){scFilter=k;return draw()}
 if(a==='options')return scOptions();
 if(a==='grant'){
  if(page!=='security'){
   scTab='Vault access';navigate('security');await scLoad();
   if(!unlocked()||!scData||page!=='security')return
  }
  return scGrantForm(k)
 }
 if(a==='check'){
  if(saving)return;saving=true;el.disabled=true;el.textContent='Checking…';
  try{
   const v=await api('privacy/check','POST',{id:k});
   await scLoad();
   if(unlocked()&&page==='security')modalOpen(v.verified?'Backup verified':'Check incomplete',
    scHint(v.verified?v.items+' household records and '+v.files+' document files passed the check. No records were restored.':'This copy could not be fully verified. Keep other backups and verify another copy before restoring.')+button('Close','close','','primary'))
  }finally{saving=false;el.disabled=false}
  return
 }
 const choices={
  lock:['Lock this session?','That browser tab must unlock the vault again.','Lock session'],
  others:['Lock other sessions?',isAdmin()?'Every other household vault session will end, including sessions belonging to other adults.':'Your other vault sessions will end. This tab stays unlocked.','Lock other sessions'],
  revoke:['End document access?','The recipient will lose access through Family HQ. Copies already downloaded stay on their devices.','End access'],
  cancel:['Cancel approval?','ChatGPT will no longer be able to read this request. Any text already read cannot be recalled.','Cancel approval']
 };
 if(!choices[a])return;
 const [label,message,submit]=choices[a];
 const f=scForm(label,'confirm','<div class="span2">'+scHint(message)+'</div>',submit);
 f.pending={route:a==='others'?'lock':a,payload:a==='cancel'?{expires:scData.approvalUntil}:a==='others'?{others:true}:{id:k}}
}
async function scSubmit(f,fd,v){
 const {route,payload}=f.pending||{};
 if(f.id==='sc-options')await api('privacy/preferences','POST',{minutes:+v.minutes,hide:fd.has('hide')});
 else if(f.id==='sc-confirm'){
  await api('privacy/'+route,'POST',payload);
  if(route==='cancel'){inboxRead++;asRequest=null}
 }else if(f.id==='sc-grant'&&fd.has('confirm')){
  await api('privacy/grant','POST',{document:v.document,recipient:v.recipient,hours:+v.hours,version:f.versions.get(v.document)})
 }else throw Error('Check the access details.');
 modal.innerHTML='';await refresh();toast('Security settings updated.')
}
