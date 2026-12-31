function hgField(def,x){
 const [k,label,type='text',must,max,min=0]=def,value=x[k]??'',req=must?'required':'';
 if(type==='area')return parea(k,label,value,3,'maxlength="'+max+'"');
 if(Array.isArray(type))return pselect(k,label,type,value||type[0]);
 if(['provider','car','target'].includes(type)){
  let items=type==='provider'?hgList('provider'):type==='car'?hgList('vehicle').filter(r=>x.kind!=='charge'||hgPlug(r)):[...hgList('asset'),...hgList('vehicle')];
  return '<label class="labelled"><span>'+esc(label)+'</span><select name="'+k+'" '+req+'>'+hgPick([['',must?'Select a vehicle':'None'],...items.map(r=>[r.id,r.title])],value)+'</select></label>'
 }
 const name=label+(['money','decimal'].includes(type)&&['rate','power','gas','cost','price','cap','resale','interest','insurance','upkeep'].includes(k)?' ('+finCur()+')':'');
 if(['money','decimal','int'].includes(type)){
  const money=type==='money',s=money?finDec(x[k]):value;
  return pfield(k,name,s,'number',req+' min="'+(money?min/100:min)+'" max="'+(money?(max??1000000000)/100:max)+'" step="'+(money?'0.01':type==='decimal'?'0.00001':'1')+'"')
 }
 const limits=type==='month'?'min="1900-01" max="'+(x.kind==='utility'?today().slice(0,7):'2099-12')+'"':['past','date'].includes(type)?'min="1900-01-01" max="'+(type==='past'?today():'2099-12-31')+'"':'maxlength="'+(max||160)+'"';
 return pfield(k,name,value,type==='past'?'date':type,req+' '+limits,k==='title')
}
function hgModal(title,op,kind,id,fields,save='Save'){
 modalOpen(title,'<form id="hg-form" class="form-grid" data-op="'+op+'" data-kind="'+kind+'" data-id="'+esc(id||'')+'" data-version="'+state.care.version+'">'+fields+'<div class="span2 hg-actions">'+submitBtn(save)+button('Cancel','close')+'</div></form>')
}
const hgInfo=t=>'<div class="span2">'+hgHint(t)+'</div>';
function hgForm(kind,old,defaults={}){
 const notes={
  asset:'Add a warranty end date for a 30-day reminder. Attach a photo or receipt after saving. Keep account passwords, door codes and network keys out of notes.',
  provider:'Contact details are visible to household adults.',
  plan:'Set a date or a vehicle kilometre threshold. When both are set, the first one reached triggers a reminder. Leave repeat fields empty for a one-time task. Repeats start from completion.',
  service:'Use this for work already performed. To advance a scheduled task, use Log completion on the plan. Costs here do not post a payment.',
  utility:'Enter the amount used during the billing month. Use kWh for electricity and m³ for water or gas. Enter one total per utility per month. Payments stay in Utilities.',
  meter:'Use one end-of-day reading per date. Only enter a range when the display represents a full charge. Range is optional.',
  charge:'Enter the delivered energy and either the final price or a rate. If you enter both, the final price takes priority. Use zero for free charging.',
  vehicle:'Lease fields are optional as a group. Use the total distance allowed for the entire term. Add the latest odometer separately after saving.',
  horizon:'All options use these assumptions. The price ceiling includes taxes and fees. Edit estimates for each option when changing the term.',
  scenario:'Use tax-inclusive amounts. Enter total interest for the selected term, or zero for cash. For a plug-in hybrid, enter separate electric and fuel consumption for each driving mode.'
 };
 const x={kind,tool:hgTool,lead:7,mode:'EV',date:['service','meter','charge'].includes(kind)?today():'',month:today().slice(0,7),...defaults,...old};
 if(kind==='charge'&&x.calculated)x.cost=null;
 const content=hgSchema[kind].map(d=>hgField(d,x)).join('');
 hgModal(kind==='horizon'?'Comparison settings':(old?'Edit ':'Add ')+hgKinds[kind].toLowerCase(),'save',kind,old?.id,hgInfo(notes[kind])+content);
 hgUpdateForm()
}
function hgUpdateForm(){
 const f=document.getElementById('hg-form');
 if(!f?.elements)return;
 const k=f.dataset.kind,m=f.elements.namedItem('mode')?.value;
 const show=(name,yes,required=false)=>{
  const input=f.elements.namedItem(name);if(!input)return;
  input.closest('label').hidden=!yes;input.disabled=!yes;input.required=yes&&required
 };
 if(k==='scenario'){
  show('share',m==='Plug-in hybrid',true);
  for(const field of ['kwh','power'])show(field,['EV','Plug-in hybrid'].includes(m),true);
  for(const field of ['litres','gas'])show(field,m!=='EV',true)
 }
 if(['plan','service'].includes(k)&&f.dataset.op==='save'){
  const isCar=hgGet(f.elements.namedItem('target')?.value)?.kind==='vehicle';
  for(const field of ['atKm','interval','km'])show(field,isCar)
 }
}
function hgBundle(car,returning=false){
 const rows=hgTemplates.map((t,index)=>({t,index})).filter(({t})=>returning?t[1]==='Lease return':t[1]!=='Lease return'&&(t[1]!=='Winter tires'||car));
 const content=rows.map(({t,index:i})=>{
  const linked=['Lease return','Winter tires'].includes(t[1]);
  const exists=hgList('plan').some(x=>x.title.toLowerCase()===t[0].toLowerCase()&&x.target===(linked?car.id:null));
  const d=returning?dayPlus(car.end,-t[2]):hgDueFor(t,today());
  return '<div class="span2 hg-template"><label><input type="checkbox" name="pick" value="'+i+'" '+(exists?'disabled':'')+'><b>'+esc(t[0])+'</b></label>'+hgHint(exists?'Already scheduled.':t[4])+(exists?'':'<div class="hg-when" hidden>'+pfield('due'+i,'First date',d,'date','disabled required max="2099-12-31"')+(returning?'':pfield('months'+i,'Repeat months',t[3],'number','disabled min="1" max="120"'))+'</div>')+'</div>'
 }).join('');
 hgModal(returning?'Lease return checklist':'Canadian seasonal checklist','bundle','plan',car?.id,hgInfo((car?'Vehicle tasks apply to '+car.title+'. ':'')+'Select tasks and review dates before saving. Suggestions are adjustable. Follow equipment instructions and contract terms. Leave repeat months blank for one-time work.')+content,'Schedule selected')
}
function hgFinish(x){
 const car=hgGet(x.target)?.kind==='vehicle';
 const fields=hgSchema.service.filter(d=>!['title','target'].includes(d[0])&&(car||d[0]!=='km')).map(d=>hgField(d,{date:today(),provider:x.provider})).join('');
 hgModal('Log completion','finish','plan',x.id,'<b class="span2">'+esc(x.title)+'</b>'+hgInfo((x.months||x.interval?'The next reminder will use this completion date or mileage. ':'This task will move to service history. ')+(x.interval?'Enter the current odometer. ':'')+'This log will not add an expense.')+fields,'Complete & log')
}
function hgFiles(x){
 if(!unlocked()){
  return '<div class="hg-block"><h3>Receipts & photos</h3>'+hgHint('Open the document vault to attach or download a file. Return to this item after unlocking.')+(state.vault.configured?button('Unlock vault','vault-unlock'):isAdmin()?button('Set up vault','vault-setup'):hgHint('Ask the administrator to set up the vault.'))+'</div>'
 }
 const docs=state.records.filter(r=>r.module==='documents'&&r.careRef===x.id);
 return '<div class="hg-block"><div class="hg-head"><h3>Receipts & photos</h3>'+hgBtn('+ Attach','attach',x.id)+'</div>'+docs.map(r=>hgLine(r.title,r.fileName,button('Download','download','data-id="'+esc(r.id)+'"'))).join('')+hgHint('Attachments are stored in Family documents. Archiving the item keeps its documents.')+'</div>'
}
function hgAttachment(x){
 if(!unlocked())return hgShow(x);
 hgModal('Attach to '+x.title,'attach',x.kind,x.id,pfield('title','Document name','','text','required maxlength="100"',true)+'<label class="labelled span2">Receipt or photo (up to 10 MB)<input type="file" required name="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"></label>'+(isAdmin()?'<label class="labelled span2">Vault access<select name="access"><option value="admin">Administrator only</option><option value="adults">Administrator and unlocked adults</option></select></label>':hgInfo('Accessible to the administrator and unlocked household adults.')),'Save to vault')
}
function hgDetail(x){
 const value=(k,type,v)=>{
  if(type==='money')return hgCash(v);
  if(['car','target','provider'].includes(type))return hgTitle(hgGet(v));
  if(['past','date'].includes(type))return formatDate(v);
  if(type==='month')return finLabel(v);
  if(typeof v==='number')return hgNum(v,5);
  return v
 };
 return hgSchema[x.kind].filter(([k])=>!['title','note'].includes(k)&&x[k]!=null).map(([k,label,type])=>hgPair(label,value(k,type,x[k]))).join('')+(x.note?'<p class="hg-note">'+esc(x.note)+'</p>':'')
}
function hgShow(x){
 if(!x||x.archived)throw Error('This item is no longer active.');
 const linkable=['asset','vehicle'].includes(x.kind),history=hgList('service').filter(t=>t.target===x.id||t.provider===x.id||t.finishedPlan===x.id),plans=hgList('plan').filter(t=>t.target===x.id||t.provider===x.id);
 let actions='';
 if(x.kind==='plan')actions+=hgBtn('Log completion','finish',x.id,'primary');
 if(linkable)actions+=hgNew('plan','+ Maintenance',x.id)+hgNew('service','Log work',x.id);
 if(x.kind==='vehicle')actions+=hgBtn('Open garage','car',x.id);
 if(!x.finishedPlan)actions+=hgBtn('Edit','edit',x.id)+hgBtn('Archive','archive',x.id,'subtle');
 const extra=(plans.length?'<h3>Next service</h3>'+hgRows(plans,''):'')+(history.length?'<h3>Service history</h3>'+hgRows(history,'')+hgPair('Recorded costs',hgCash(hgSum(history,'cost'))):'');
 modalOpen(hgTitle(x),'<div class="hg-detail">'+hgTag(hgKinds[x.kind])+hgDetail(x)+hgActions(actions)+extra+(linkable||x.kind==='service'?hgFiles(x):'')+'</div>')
}
async function hgAction(a,el){
 if(!state.care)throw Error('Adult access required.');
 const {id,key}=el.dataset,x=hgGet(id);
 if(a==='tab')return hgGo(id);
 if(a==='sections')return modalOpen('Household sections',hgActions(...['home','utilities','assets','smart','vehicles'].map(m=>button(esc(md(m)[1]),'hg-section',m))));
 if(a==='section'){modal.innerHTML='';return navigate(id)}
 if(a==='car'){hgCar=id;return hgGo('Garage')}
 if(a==='utility'){hgTool=id;return hgGo('Utilities')}
 if(a==='bundle'||a==='return')return hgBundle(x||hgVehicle(),a==='return');
 if(a==='equinox')return hgForm('vehicle',null,{title:'2024 Chevrolet Equinox EV RS',mode:'EV'});
 if(a==='horizon')return hgForm('horizon',hgList('horizon')[0],hgHorizon());
 if(a==='new'){
  if(key==='smart')return hgForm('asset',null,{type:'Smart device'});
  const preset=x?{target:x.id,category:x.kind==='vehicle'?'Vehicle':x.type==='Smart device'?'Smart home':'Home'}:{};
  return hgForm(key,null,preset)
 }
 if(!x)throw Error('Refresh to view this item.');
 if(a==='view')return hgShow(x);
 if(a==='finish')return hgFinish(x);
 if(a==='attach')return hgAttachment(x);
 if(a==='edit')return hgForm(x.kind,x);
 if(a==='archive'||a==='restore'){
  const restore=a==='restore';
  return hgModal(restore?'Restore item':'Archive item',a,x.kind,x.id,hgInfo(hgTitle(x)+(restore?' will return to the active list.':' will be hidden from active lists and calculations. Restore it from Overview. Service history and vault files are kept.')),restore?'Restore':'Archive')
 }
}
async function hgSubmit(form,fd,v){
 const {op:action,id,kind,version}=form.dataset;
 let body={...v,action,kind,id};
 if(action==='bundle')body={action,car:id,rows:fd.getAll('pick').map(i=>({index:Number(i),due:fd.get('due'+i),months:fd.get('months'+i)}))};
 if(action==='attach'){body=fd;body.set('id',id);body.set('action',action)}
 let res;
 try{res=await api('care','POST',body,version)}
 catch(e){if(/changed/.test(e.message)){modal.innerHTML='';await refresh()}throw e}
 if(kind==='vehicle'&&action==='save')hgCar=res.id;
 if(kind==='utility'&&action==='save')hgTool=v.tool;
 if(kind==='asset'&&action==='save'){hgFind='';hgType=''}
 if(kind==='plan')hgStatus='All';
 modal.innerHTML='';await refresh();
 if(action==='attach'&&unlocked())hgShow(hgGet(id));
 if(action==='bundle')hgGo('Maintenance');
 toast(action==='attach'?'Saved in the vault.':action==='finish'?'Service logged.':action==='bundle'?'Maintenance scheduled.':'Home & garage updated.')
}
document.addEventListener('change',e=>{
 const t=e.target;
 if(t.form?.id==='hg-form'){
  if(t.name==='pick'){
   const panel=t.closest('.hg-template').querySelector('.hg-when');
   panel.hidden=!t.checked;panel.querySelectorAll('input').forEach(n=>n.disabled=!t.checked)
  }else if(['target','mode'].includes(t.name))hgUpdateForm();
  return
 }
 if(t.id==='hg-car')hgCar=t.value;
 else if(t.id==='hg-status')hgStatus=t.value;
 else if(t.id==='hg-type')hgType=t.value;
 else return;
 draw()
});
document.addEventListener('input',e=>{
 if(e.target.id!=='hg-find')return;
 hgFind=e.target.value;document.getElementById('hg-found').innerHTML=hgRows(hgFiltered(),'No items match these filters.')
});
