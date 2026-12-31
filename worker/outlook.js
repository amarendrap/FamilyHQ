function olValidate(body,items,at){
 const kind=body.kind,schema=olFields(kind,body.type),value={};
 ensure(schema,'Unknown plan.',400);
 for(const [key,spec] of Object.entries(schema)){
  const input=body[key];
  if(kind==='reserve'&&key==='cash'&&body.linked){value.cash=0;continue}
  if(kind==='policy'&&body.mode==='Quote'&&key==='due'){value.due=financeDate(body.renew);continue}
  if(Array.isArray(spec)){
   if(typeof spec[0]==='number'){
    const n=Number(input);
    ensure(['string','number'].includes(typeof input)&&/^-?\d+(?:\.\d{1,4})?$/.test(String(input))&&n>=spec[0]&&n<=spec[1]&&(!spec[2]||Number.isInteger(n)),'Check ages, rates and term lengths.',400);
    value[key]=n
   }else{ensure(spec.includes(input),'Choose a listed option.',400);value[key]=input}
  }else if(spec==='text')value[key]=financeTitle(input);
  else if(spec==='note')value[key]=shortText(input,240);
  else if(spec==='bool')value[key]=input===true||input==='on';
  else if(spec==='past'||spec==='date')value[key]=financeDate(input,spec==='past'?at:undefined);
  else if(spec==='month'){
   ensure(typeof input==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(input),'Choose a month.',400);value[key]=input
  }else if(spec==='link'){
   ensure(input===''||items.some(x=>x.kind==='goal'&&x.id===input),'Choose a savings goal.',400);value[key]=input
  }else value[key]=spec==='optional'&&input===''?null:financeAmount(input,spec!=='positive')
 }
 if(kind==='buy')ensure(value.down<=value.price,'Down payment exceeds the price.',400);
 if(kind==='mortgage')ensure(value.due>=value.date&&value.renew>=value.date,'Check payment and renewal dates.',400);
 if(kind==='retire')ensure(value.age<=value.target&&value.target<value.end,'Check retirement ages.',400);
 if(kind==='policy'&&value.mode==='Quote')value.include=false;
 return value
}
async function olImport(c,lines,at,items,add,ops){
 ensure(Array.isArray(lines)&&lines.length&&lines.length<=40,'Select 1 to 40 transactions.',400);
 const count=(await stmt(c.db,'SELECT count(*) AS n FROM payments').first()).n;
 const payments=await ledger(c),seen=new Set(),totals=new Map(),expenses=[],stamp=now();
 for(const p of payments)totals.set(p.origin,(totals.get(p.origin)||0)+p.cents);
 for(const p of payments)if(p.origin===p.id)for(const n of [p.cents,totals.get(p.id)])seen.add(olKey(p.paid_on,p.title,n,'Expense'));
 for(const x of items)if(x.kind==='income'&&!x.voided)seen.add(olKey(x.date,x.title,x.amount,'Income'));
 for(const r of lines){
  ensure(r&&['Income','Expense'].includes(r.type),'Check transaction types.',400);
  const title=financeTitle(r.title),date=financeDate(r.date,at),amount=financeAmount(r.amount),key=olKey(date,title,amount,r.type);
  ensure(!seen.has(key),'A matching transaction already exists. Remove duplicates before saving.',409);seen.add(key);
  if(r.type==='Income')add('income',{title,date,amount,source:'import'});
  else{
   const category=shortText(r.category,80)||'Other',record=uuid(),id=uuid();
   const data={title,category,due:date,repeat:'None',status:'Paid',amount:(amount/100).toFixed(2),lastCompleted:stamp,completedAt:stamp};
   expenses.push({record,id,title,date,amount,category,data})
  }
 }
 // Chunk statements to limit bound parameters. The complete batch commits atomically.
 function insert(table,rows){
  for(let i=0;i<rows.length;i+=8){
   const part=rows.slice(i,i+8);
   ops.push(stmt(c.db,'INSERT INTO '+table+' VALUES '+part.map(a=>'('+a.map(()=>'?').join(',')+')').join(','),...part.flat()))
  }
 }
 insert('records',expenses.map(x=>[x.record,'expenses',JSON.stringify(x.data),stamp,stamp]));
 insert('payments',expenses.map(x=>[x.id,x.record,'expenses',x.title,x.date,x.amount,x.id,'',c.member.name,stamp]));
 insert('payment_categories',expenses.map(x=>[x.id,x.category]));
 insert('activity',expenses.map(x=>[x.id,'expenses','completed',stamp,x.record,x.amount/100]));
 add('importLog',{date:at,total:lines.length,expenses:expenses.length});
 return count
}
