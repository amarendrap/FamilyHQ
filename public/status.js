const el=id=>document.getElementById(id)
async function check(){
 const h=el('health')
 try{
  const r=await fetch('/api/health',{cache:'no-store'})
  if(!r.ok||!(await r.json()).storage)throw Error()
  h.className='ok'
  h.textContent='Online · Database and storage connected'
 }catch{h.className='warn';h.textContent='Unable to verify every service. Check again later.'}
 const r=await fetch('/api/operations',{cache:'no-store'})
 if(!r.ok)return
 const data=await r.json()
 for(const [name,value] of Object.entries({'Active accounts':data.accounts,'Database revision':data.rev,'Stored snapshot':(data.bytes/1024).toFixed(1)+' KB','Referenced files':data.objects})){
  const dt=document.createElement('dt'),dd=document.createElement('dd')
  dt.textContent=name;dd.textContent=value;el('usage').append(dt,dd)
 }
 el('ops').hidden=false
 el('latest').textContent=data.latest?'Last saved '+new Date(data.latest).toLocaleString():'Create a backup in Recovery first.'
 el('verify').disabled=!data.latest
}
el('verify').onclick=async()=>{
 el('verify').disabled=true
 el('result').textContent='Checking a temporary copy…'
 try{
  const r=await fetch('/api/verify-backup',{method:'POST'})
  const b=await r.json()
  el('result').textContent=r.ok?'Verified '+b.rows+' rows and '+b.files+' files in a temporary copy.':b.error
 }catch{el('result').textContent='Verification interrupted. Please retry.'}
 finally{el('verify').disabled=false}
}
check().catch(()=>{})
el('monday').onchange=()=>{
 const week=el('monday').value
 el('source').hidden=!week||new Date(week+'T12:00Z').getUTCDay()!==1
 el('source').href='/api/source-week?week='+encodeURIComponent(week)
}
el('transfer').onsubmit=async e=>{
 e.preventDefault()
 try{
  const f=el('file').files[0]
  if(f.size>250000)throw Error()
  const obj=JSON.parse(await f.text())
  if(!obj.week||obj.week!==el('monday').value)throw Error()
  const r=await fetch('/api/import-week',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(obj)})
  const data=await r.json()
  el('imported').textContent=r.ok?'Imported week of '+data.week+'.':data.error
  if(r.ok)e.target.reset()
 }catch{el('imported').textContent='Select a matching My Day JSON file and Monday.'}
}
