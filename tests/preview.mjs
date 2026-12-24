import {createServer} from 'node:http'
import {instance} from './fixture.mjs'
const {call,app,env}=instance()
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})
await call('settings',{household:'Demo family',setup:true,budget:3000},{method:'PUT'})
for(const r of [
 {title:'Electricity',module:'utilities',amount:'125.15',status:'Paid',repeat:'Monthly'},
 {title:'Internet',module:'expenses',amount:'86.23',status:'Paid'},
 {title:'Water bill',module:'utilities',amount:'53.25'},
 {title:'Kitchen clean-up',module:'routines',time:'19:15',assignee:'Ali',repeat:'Daily',rotation:'Ali, Sam'},
 {title:'Walk the dog',module:'routines',time:'08:00',assignee:'Sam',repeat:'Daily'},
 {title:'Pack school lunch',module:'routines',time:'07:30',assignee:'Ali',repeat:'Daily'},
 {title:'Library visit',module:'schedule',assignee:'Sam',due:new Date(Date.now()+86400000).toISOString().slice(0,10)}
])await call('records',{due:date,...r});
createServer(async(req,res)=>{
 const headers=new Headers(req.headers);
 headers.set('oai-authenticated-user-id','owner');headers.set('oai-authenticated-user-email','owner@example.test');
 headers.set('origin','https://example.test');
 const method=req.method; const request=new Request('https://example.test'+req.url,{method,headers,...(method==='GET'||method==='HEAD'?{}:{body:req,duplex:'half'})})
 const r=await app.fetch(request,env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
}).listen(Number(process.argv.includes('--port')?process.argv[process.argv.indexOf('--port')+1]:process.env.PORT||3000),'127.0.0.1')
