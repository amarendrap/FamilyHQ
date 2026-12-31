// Parse locally. No raw data or file objects are included in POST bodies.
function olImportPage(){
 return olGrid(olCard('Bank CSV',fmHint('Read a statement locally, choose the date and amount format, and review transactions before saving.')+olBtn('Import bank CSV','bank','','primary')+olBtn('Sample CSV','sample')),
 olCard('Receipt scanner',fmHint('Choose a photo or paste receipt text. Check the suggested total and merchant before recording an expense.')+olBtn('Scan a receipt','receipt','','primary')))+
 olCard('Before you import',fmHint('Use '+finCur()+' only. Remove sensitive identifiers. Skip transfers, card repayments, refunds and any scheduled bills you will mark paid separately. Incoming money is recorded as income.')+
 fmHint('Only selected transactions are saved. Expenses appear in Home expenses and payment reports. Correct a payment or reverse income under Cash flow.')+
 olList('importLog').slice(-5).reverse().map(r=>fmRow(formatDate(r.date),r.expenses+' expenses · '+(r.total-r.expenses)+' income',r.total+' saved')).join(''),fgo('Cash flow','Cash flow'))
}
function olCSVRows(raw){
 const s=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 if(!s.trim()||s.length>1500000||s.includes('\0'))throw Error('Choose a non-empty UTF-8 CSV under 1.5 MB.');
 const header=s.split('\n',1)[0],delimiter=header.includes('\t')?'\t':header.includes(';')?';':',';
 let field='',row=[],quoted=false,after=false;
 const rows=[];
 for(let i=0;i<=s.length;i++){
  const c=s[i]??'\n';
  if(quoted){
   if(c==='"'){if(s[i+1]==='"'){field+='"';i++}else{quoted=false;after=true}}
   else field+=c
  }else if(c===delimiter||c==='\n'){
   row.push(field.trim());field='';after=false;
   if(row.length>80||rows.length>1001)throw Error('Use up to 80 columns and 1,000 transactions.');
   if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
  }else if(c==='"'&&!field.trim()&&!after){quoted=true;field=''}
  else if(after&&c.trim())throw Error('Unexpected text after a quoted field.');
  else field+=c
 }
 if(quoted||!rows.length||rows.length>1001||rows[0].length<3)throw Error('Check quotes and include a date, description and amount. Use up to 1,000 transactions.');
 return rows
}
function olReadDate(s,order='ISO'){
 const m=String(s).trim().match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})$/);
 if(!m)return '';
 const [a,b,c]=m.slice(1);
 const [year,month,d]=a.length===4?[a,b,c]:order==='DMY'?[c,b,a]:order==='MDY'?[c,a,b]:[];
 if(!year||year.length!==4||year<'1900')return '';
 const date=year+'-'+month.padStart(2,'0')+'-'+d.padStart(2,'0');
 return Number.isFinite(Date.parse(date))&&new Date(date+'T12:00Z').toISOString().slice(0,10)===date?date:''
}
function olReadMoney(value){
 const s=String(value??'').trim().replace(/^\((.*)\)$/,'-$1').replace(/^([-+]?)\$\s*/,'$1');
 if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s))return NaN;
 const n=Math.round(Number(s.replaceAll(',',''))*100);
 return Math.abs(n)<=999999999999?n:NaN
}
function olMatchSet(){
 const seen=new Set(finPosted().filter(x=>!x.voided&&x.kind!=='Savings').map(x=>olKey(x.date,x.title,x.amount,x.kind)));
 for(const p of state.payments||[])if(p.id===p.origin)seen.add(olKey(p.paid_on,p.title,p.cents,'Expense'));
 return seen
}
const olCleanTitle=s=>String(s||'').replace(/\s+/g,' ').replace(/\d(?:[ -]?\d){6,}/g,'…').trim().slice(0,100);
function olParseBank(rows,config){
 const multi=config.mode==='split',columns=[config.date,config.title,...(multi?[config.debit,config.credit]:[config.amount])];
 if(columns.some(c=>c===''||c==null)||new Set(columns).size!==columns.length)throw Error('Choose separate columns for each required field.');
 const seen=olMatchSet(),result=[],data=rows.slice(config.header?1:0);
 let invalid=0,dupes=0;
 for(const r of data){
  const title=olCleanTitle(r[config.title]),date=olReadDate(r[config.date],config.order);
  let signed=olReadMoney(r[config.amount])*(config.mode==='reverse'?-1:1);
  if(multi){
   const d=r[config.debit]?olReadMoney(r[config.debit]):0,c=r[config.credit]?olReadMoney(r[config.credit]):0;
   signed=(!Number.isFinite(d)||!Number.isFinite(c)||d&&c||c<0)?NaN:c-Math.abs(d)
  }
  if(!signed||!date||date>today()||!title||r.length!==rows[0].length){invalid++;continue}
  const type=signed>0?'Income':'Expense',amount=Math.abs(signed),key=olKey(date,title,amount,type);
  if(seen.has(key)){dupes++;continue}seen.add(key);
  const category=/(grocer|supermarket|produce|food market)/i.test(title)?'Groceries':/(transit|parking|gas station)/i.test(title)?'Transport':'Other';
  result.push({title,date,amount,type,category,caution:/transfer|refund|credit card|payment received|reversal|cashback|e[- ]?trf/i.test(title)})
 }
 return {result,invalid,dupes}
}
function olMap(rows){
 const header=rows[0],find=re=>header.findIndex(h=>re.test(h.toLowerCase().trim()));
 const mapping={date:find(/date/),title:find(/description|details|merchant|payee|transaction name|memo/),amount:find(/^amount$|transaction amount|^value$/),debit:find(/withdraw|debit|money out/),credit:find(/deposit|credit|money in/)};
 const field=(key,label)=>'<label class="labelled"><span>'+label+'</span><select name="'+key+'"><option value="">Select column</option>'+header.map((s,i)=>'<option value="'+i+'" '+(mapping[key]===i?'selected':'')+'>'+(i+1)+' · '+esc(olCleanTitle(s).slice(0,38))+'</option>').join('')+'</select></label>';
 const split=mapping.credit!==-1&&mapping.debit!==-1;
 modalOpen('Match statement columns','<form class="form-grid" id="ol-map">'+fmsg('Check the first row and amount signs. Only use '+finCur()+'. Dates starting with a four-digit year always use year-month-day.')+
 '<div class="span2">'+rmCheck('header','First row contains column names',mapping.date>=0)+'</div>'+field('date','Date')+field('title','Merchant or description')+
 '<label class="labelled"><span>Date order</span><select name="order"><option value="ISO">Year / Month / Day</option><option value="MDY">Month / Day / Year</option><option value="DMY">Day / Month / Year</option></select></label>'+
 '<label class="labelled"><span>Amounts</span><select name="mode"><option value="signed">Negative expenses</option><option value="reverse">Positive expenses</option><option value="split" '+(split?'selected':'')+'>Separate debit and credit</option></select></label>'+
 field('amount','Signed amount')+field('debit','Debits')+field('credit','Credits')+'<div class="span2 inline pend">'+submitBtn('Preview transactions')+'</div></form>');
 const f=document.getElementById('ol-map');f.rowsData=rows;
 const change=()=>{for(const k of ['amount','debit','credit'])f.elements.namedItem(k).parentElement.style.display=(f.elements.mode.value==='split')===(k==='amount')?'none':''};
 f.elements.mode.onchange=change;change()
}
function olReview(entries,summary='',rows=null){
 modalOpen('Review transactions','<form id="ol-review" class="finance" data-version="'+esc(state.finance.version)+'">'+fmHint(summary)+
 fmHint('Check dates, names, signs and categories. Leave out transfers, refunds and bills already scheduled. Select up to 40 at a time.')+
 '<div class="inline">'+olBtn('Select expenses','select')+olBtn('Clear','clear')+(rows?olBtn('Remap','remap'):'')+'</div>'+fmOptions()+
 '<div class="ol-rows">'+entries.map((r,i)=>'<div class="ol-entry">'+rmCheck('row',r.title,false,'value="'+i+'"')+
 '<div class="ol-check-line">'+esc(formatDate(r.date))+' · '+r.type+' · <b>'+esc(finAmt(r.amount))+'</b>'+(r.caution?olTag('Check transfer','warm'):'')+'</div>'+
 (r.type==='Expense'?'<input aria-label="Category for row '+(i+1)+'" name="cat'+i+'" maxlength="80" list="money-categories" value="'+esc(r.category)+'">':'')+'</div>').join('')+'</div>'+
 '<div class="ol-approve"><b id="ol-count" aria-live="polite"></b>'+submitBtn('Save selected')+'</div></form>');
 const f=document.getElementById('ol-review');f.entriesData=entries;f.rowsData=rows;
 f.onchange=()=>{const picks=[...f.querySelectorAll('input[type=checkbox]:checked')].map(i=>entries[i.value]);
 document.getElementById('ol-count').textContent=picks.length+' selected · '+finAmt(finSum(picks.filter(x=>x.type==='Expense')))+' out · '+finAmt(finSum(picks.filter(x=>x.type==='Income')))+' in';
 f.querySelector('[type=submit]').disabled=!picks.length||picks.length>40};
 f.onchange()
}
function olInputAction(a,el){
 const f=el.form;
 if(a==='bank')return modalOpen('Import a bank statement','<form id="ol-bank" class="form-grid">'+fmsg('Choose a CSV or paste rows below. Include dates, descriptions and either a signed amount or separate debit and credit columns. Your statement stays on this device.')+'<label class="labelled span2">Statement file<input type="file" name="file" accept=".csv,.tsv,text/csv"></label><label class="labelled span2">Paste CSV<textarea name="raw" maxlength="1500000" rows="5" placeholder="Date,Description,Amount"></textarea></label><div class="span2 inline pend">'+submitBtn('Match columns')+'</div></form>');
 if(a==='sample')return downloadFile('Family-HQ-example.csv','Date,Description,Amount\r\n'+today()+',Sample groceries,-50.25\r\n'+today()+',Sample payday,1000.00','text/csv');
 if(a==='remap')return olMap(f.rowsData);
 if(a==='clear'||a==='select'){
  let limit=40;
  for(const n of f.querySelectorAll('input[type=checkbox]')){
   const x=f.entriesData[n.value];n.checked=a==='select'&&x.type==='Expense'&&!x.caution&&limit-->0
  }
  return f.onchange()
 }
 if(a==='receipt')return olReceiptForm();
 if(a==='extract')return olExtract(f);
 if(a==='amount')f.elements.amount.value=el.dataset.key
}
async function olSubmit(form,fd,v){
 if(!state.finance)return;
 if(form.id==='ol-bank'){
  const file=fd.get('file');
  if(file?.size>1500000||file?.size&&v.raw.trim())throw Error('Use one statement under 1.5 MB, either pasted or uploaded.');
  const rows=olCSVRows(file?.size?await file.text():v.raw);if(form.isConnected)olMap(rows);return
 }
 if(form.id==='ol-map'){
  const {result,invalid,dupes}=olParseBank(form.rowsData,v);
  const msg=result.length+' ready · '+invalid+' invalid, future or empty · '+dupes+' matching transactions skipped.';
  if(!result.length)throw Error(msg+' Check the column choices and date order.');
  return olReview(result,msg,form.rowsData)
 }
 const receipt=form.id==='ol-receipt';
 if(!receipt&&form.id!=='ol-review')return;
 const selected=fd.getAll('row').map(Number);
 const lines=receipt?[{title:olCleanTitle(v.title),date:v.date,amount:v.amount,type:'Expense',category:v.category}]:
 selected.map(i=>{const x=form.entriesData[i];return {title:x.title,date:x.date,type:x.type,amount:finDec(x.amount),category:v['cat'+i]||''}});
 if(!lines.length||lines.length>40)throw Error('Choose 1 to 40 transactions.');
 await api('finance','POST',{action:'import',lines},form.dataset.version);
 const left=receipt?[]:form.entriesData.map((x,i)=>({...x,category:v['cat'+i]||x.category})).filter((_,i)=>!selected.includes(i));
 if(!form.isConnected){await refresh();return}
 modal.innerHTML='';await refresh();toast(lines.length+' saved. Review transactions under Cash flow.');
 if(left.length&&!modal.innerHTML)olReview(left,lines.length+' saved. Continue with remaining rows or close to discard them.')
}
