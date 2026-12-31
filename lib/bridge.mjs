export async function bridge(op,args={}){
 const r=await fetch(process.env.SUPABASE_URL+'/functions/v1/familyhq',{method:'POST',headers:{authorization:'Bearer '+process.env.SUPABASE_ANON_KEY,'content-type':'application/json','x-bridge':process.env.HQ_BRIDGE},body:JSON.stringify({...args,op})})
 if(!r.ok)throw Object.assign(Error('Request failed'),{status:r.status})
 return op==='get'?r.arrayBuffer():r.json()
}
