function olReceiptForm(){
 modalOpen('Scan a receipt','<form class="form-grid" id="ol-receipt" data-version="'+esc(state.finance.version)+'">'+
 fmsg('Use a straight, well-lit photo with the full total visible, or paste copied text. Only the expense fields below will be saved.')+
 '<label class="labelled span2">Receipt photo<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>'+
 '<canvas id="ol-photo" class="span2" hidden></canvas><label class="labelled span2">Receipt text (optional)<textarea name="raw" rows="3" maxlength="12000" placeholder="Paste text copied from your receipt"></textarea></label>'+
 '<div class="span2">'+olBtn('Read receipt','extract')+'<div id="ol-read" role="status"></div></div>'+
 ftext('title','Merchant')+amountField('amount','Total paid')+fdate('date','Paid on',today(),true)+pfield('category','Category','Other','text','maxlength="80" list="money-categories"')+fmOptions()+
 '<div class="span2">'+rmCheck('checked','I checked the merchant, date and final total.',false,'required')+'</div><div class="inline span2 pend">'+submitBtn('Record expense')+'</div></form>');
 const form=document.getElementById('ol-receipt');
 form.elements.photo.onchange=()=>{form.elements.amount.value='';form.elements.title.value='';olExtract(form).catch(e=>{if(form.isConnected)document.getElementById('ol-read').textContent=e.message})}
}
function olReceiptText(text){
 const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const title=olCleanTitle(lines.find(s=>/[a-z]{2}/i.test(s)&&!/total|visa|debit|credit|mastercard|cardholder|tel:|receipt|[0-9][0-9][0-9]/i.test(s))||'');
 const dates=text.match(/\b\d{4}[./-]\d{1,2}[./-]\d{1,2}\b/g)||[];
 const date=dates.map(d=>olReadDate(d)).find(d=>d&&d<=today())||'';
 const totals=[];
 for(const line of lines){
  if(!/\b(total|amount paid|balance due|grand total|total due)\b/i.test(line)||/sub[\s-]*total|tax total|total tax|savings|change|refund|discount|before tax/i.test(line))continue;
  const amount=line.match(/(?:^|[^\d.,-])(\d[\d,]*\.\d{2})\s*(?:CAD|USD)?$/i);
  if(amount&&olReadMoney(amount[1])>0)totals.push(olReadMoney(amount[1]))
 }
 return {title,date,totals:[...new Set(totals)]}
}
// Local fallback for printed decimal prices. Segment text bands and compare
// normalized glyphs to browser fonts. Offer candidates only for manual review.
function olRaster(canvas){
 const w=canvas.width,h=canvas.height,p=canvas.getContext('2d').getImageData(0,0,w,h).data;
 const ink=new Uint8Array(w*h),lines=new Uint16Array(h);
 for(let y=0;y<h;y++){
  let hi=0,lo=255;
  for(let x=0;x<w;x++){const i=y*w+x,v=(p[4*i]+2*p[4*i+1]+p[4*i+2])>>2;ink[i]=v;hi=Math.max(hi,v);lo=Math.min(lo,v)}
  for(let x=0;x<w;x++){const j=y*w+x;ink[j]=ink[j]<Math.min(205,hi-30,lo+.64*(hi-lo))?1:0;lines[y]+=ink[j]}
 }
 return {w,h,ink,lines}
}
function olBands(count,min){
 const out=[];let start=-1;
 for(let i=0;i<=count.length;i++){
  if(count[i]>=min){if(start===-1)start=i}
  else if(start>=0){out.push([start,i]);start=-1}
 }
 return out
}
function olGlyphs(r,y1,y2){
 const cols=new Uint16Array(r.w);
 for(let y=y1;y<y2;y++)for(let x=0;x<r.w;x++)cols[x]+=r.ink[y*r.w+x];
 return olBands(cols,1).map(([l,right])=>{
  let top=y2,bottom=y1;
  for(let y=y1;y<y2;y++)for(let x=l;x<right;x++)if(r.ink[y*r.w+x]){top=Math.min(top,y);bottom=Math.max(y+1,bottom)}
  return {l,right,top,bottom,width:right-l,height:bottom-top}
 })
}
function olShape(r,g){
 const shape=new Float32Array(140);
 for(let y=0;y<42;y++)for(let x=0;x<30;x++){
  const j=g.top+Math.floor(y*g.height/42),i=g.l+Math.floor(x*g.width/30);
  shape[Math.floor(y/3)*10+Math.floor(x/3)]+=r.ink[j*r.w+i]/9
 }
 return shape
}
function olFonts(){
 const c=document.createElement('canvas');c.width=64;c.height=76;
 const ctx=c.getContext('2d',{willReadFrequently:true}),out=[];
 for(const font of ['monospace','sans-serif','serif'])for(const weight of [400,700])for(let digit=0;digit<10;digit++){
  ctx.fillStyle='white';ctx.fillRect(0,0,64,76);ctx.font=weight+' 56px '+font;ctx.fillStyle='black';ctx.fillText(String(digit),5,60);
  const r=olRaster(c),g=olGlyphs(r,0,76)[0];if(g)out.push({digit,shape:olShape(r,g)})
 }
 return out
}
function olPrices(r,fonts){
 const prices=[];
 function recognize(g){
  const s=olShape(r,g);let best=27,label='';
  for(const t of fonts){
   let score=0;
   for(let i=0;i<s.length&&score<best;i++)score+=(s[i]-t.shape[i])**2;
   if(score<best){label=String(t.digit);best=score}
  }
  return label
 }
 const bands=olBands(r.lines,Math.max(2,Math.round(r.w*.003)));
 for(const [y,h] of bands.slice(-140)){
  if(h-y<8||h-y>155)continue;
  const chars=olGlyphs(r,y,h).filter(g=>g.height>=2);
  for(let k=chars.length-3;k>0;k--){
   const point=chars[k],unit=chars[k+1].height;
   if(unit<8||point.height>unit*.39||point.top<y+(h-y)*.55||point.width>unit*.43)continue;
   let left=k-1;
   while(left>0&&k-left<6&&chars[left].l-chars[left-1].right<unit*.38&&Math.abs(chars[left-1].height-unit)<unit*.26)left--;
   const digits=[...chars.slice(left,k),...chars.slice(k+1,k+3)];
   if(digits.some(g=>g.width>unit||Math.abs(g.height-unit)>unit*.27)||chars[k+1].l-point.right>unit*.48||point.l-chars[k-1].right>unit*.48)continue;
   const labels=digits.map(recognize);
   if(labels.every(Boolean)&&Number(labels.join(''))>0)prices.push({amount:Number(labels.join('')),weight:unit*(1+y/r.h)});
   break
  }
 }
 return [...new Set(prices.sort((a,b)=>b.weight-a.weight).map(p=>p.amount))].slice(0,8)
}
async function olExtract(form){
 const f=form.elements,photo=f.photo.files[0],panel=document.getElementById('ol-read'),canvas=document.getElementById('ol-photo');
 let raw=f.raw.value,candidates=[];
 f.checked.checked=false;panel.textContent='Reading on this device…';canvas.hidden=true;
 if(photo){
  if(photo.size>12000000||!/^image\/(png|jpeg|webp)$/.test(photo.type))throw Error('Use a JPEG, PNG or WebP up to 12 MB, or paste receipt text.');
  let img;
  try{img=await createImageBitmap(photo)}catch{throw Error('Could not read that image. Try a JPEG or paste the text.')}
  if(!form.isConnected||photo!==f.photo.files[0]){img.close();return}
  const scale=Math.min(1,1250/img.width,2100/img.height);
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close();canvas.hidden=false;
  if(typeof TextDetector!=='undefined')try{
   const words=await new TextDetector().detect(canvas);raw+='\n'+words.map(x=>x.rawValue).join('\n')
  }catch{}
  if(!form.isConnected||photo!==f.photo.files[0])return;
  candidates=olPrices(olRaster(canvas),olFonts())
 }
 const {title,date,totals}=olReceiptText(raw);
 if(title)f.title.value=title;if(date)f.date.value=date;
 if(totals.length===1)f.amount.value=finDec(totals[0]);
 const picks=[...new Set([...totals,...candidates])];
 panel.innerHTML=fmHint(picks.length?'Check the final total on your receipt. Select a detected amount or type the correct one.':'No clear total found. Paste receipt text or enter the details below.')+
 '<div class="inline">'+picks.map(n=>olBtn(esc(finAmt(n)),'amount',finDec(n))).join('')+'</div>'
}
