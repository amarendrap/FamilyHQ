import {createPrivateKey,sign} from 'node:crypto'
export async function bridge(op,args={}){
 const body=JSON.stringify({...args,op,at:Date.now()})
 const key=createPrivateKey({key:Buffer.from(process.env.HQ_SERVICE_KEY,'base64'),type:'pkcs8',format:'der'})
 const signature=sign(null,Buffer.from(body),key).toString('base64')
 const r=await fetch(process.env.SUPABASE_URL+'/functions/v1/familyhq',{method:'POST',headers:{authorization:'Bearer '+process.env.SUPABASE_ANON_KEY,'content-type':'application/json','x-bridge':process.env.HQ_BRIDGE,'x-hq-signature':signature},body})
 if(!r.ok)throw Object.assign(Error('Request failed'),{status:r.status})
 return op==='get'?r.arrayBuffer():r.json()
}
