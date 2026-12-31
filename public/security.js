const reset=location.hash==='#reset'
const form=document.querySelector(reset?'#reset':'#issue')
const note=document.querySelector('#notice')
document.querySelector('#issue').hidden=reset
document.querySelector('#reset').hidden=!reset
document.querySelector('#session').hidden=reset
document.querySelector('#back').hidden=!reset
form.onsubmit=async e=>{
 e.preventDefault()
 const button=form.querySelector('button')
 button.disabled=true
 note.textContent='Please wait…'
 try{
 const r=await fetch(reset?'/api/reset':'/api/recovery',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))})
 const data=await r.json()
 if(!r.ok){note.textContent=data.error;return}
 form.reset()
 form.hidden=true
 note.textContent=reset?'Password changed. Sign in again and generate a new recovery code.':'Save this code in your password manager. It will only appear once. '+data.recovery
 }catch{note.textContent='Could not reach FamilyHQ. Try again.'}
 finally{button.disabled=false}
}
window.addEventListener('pagehide',()=>{note.textContent='';form.reset()})
