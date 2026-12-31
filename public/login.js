const form=document.querySelector('form'),note=document.querySelector('#notice')
form.onsubmit=async e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(form))
 if(data.code&&data.password.length<12){note.textContent='Use at least 12 characters.';return}
 form.querySelector('button').disabled=true
 note.textContent='Signing in…'
 try{
 const r=await fetch('/api/signin',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)})
 if(r.ok){form.reset();location.replace('/dashboard');return}
 note.textContent=(await r.json()).error
 }catch{note.textContent='Unable to sign in. Try again.'}
 form.querySelector('button').disabled=false
}
