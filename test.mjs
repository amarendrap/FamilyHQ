import {run} from './lib/store.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
process.env.HQ_DATA_KEY=randomUUID()
process.env.HQ_VAULT_KEY=randomUUID()
let s={rev:0,people:[{email:'sample@example.org',display:'Owner',uid:'1',level:'admin'}],uid:'1'},objs={}
for(let i=0;i<2;i++){let r=await run(new Request('https://example.org/api/state'),'test',async(op,a)=>{if(op==='save')s.payload=a.payload;if(op==='put')objs[a.key]=a.payload;return s});let b=await r.json();console.log(r.status,b.error,b.member?.role);assert.equal(b.member.role,'admin');assert(s.payload)}
