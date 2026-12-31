import test from 'node:test'
import assert from 'node:assert/strict'
import {instance} from './fixture.mjs'
import {runInNewContext} from 'node:vm'
import fs from 'node:fs'
const f=instance()
const html=await (await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const client=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(state,expression){
 const ctx={document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},data:state};
 return JSON.parse(JSON.stringify(runInNewContext(client+'\nstate=data;\n'+expression,ctx)))
}
const calc=(s,data={})=>runInNewContext(fs.readFileSync('care.js','utf8')+'\n'+s,data)
const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})
const ok=r=>{assert.equal(r.status,200,r.error);return r.id}
async function fixture(){
 const h=instance(),read=async(options={})=>h.call('state',undefined,options)
 const send=async(payload,options={})=>h.call('care',payload,{version:options.version??(await read()).care.version,...options})
 const save=(kind,b,options)=>send({action:'save',kind,...b},options)
 const items=async()=> (await read()).care.items
 await read()
 return {...h,read,send,save,items}
}
const vehicle={title:'Test vehicle',mode:'EV',start:'2024-01-01',initial:300,end:'2025-01-01',limit:10000,rate:.18}
const plan={title:'Filter',due:today,months:3,category:'HVAC',lead:7}
const asset={title:'Air purifier',type:'Appliance',warranty:today}
test('3.9 area is adult-only, encrypted, origin checked and protected against stale writes',async()=>{
 const {call,read,send,save,sql}=await fixture()
 const id=ok(await save('asset',{...asset,serial:'Private serial'}))
 assert.doesNotMatch(sql.prepare('select body from care_items').get().body,/Air purifier|Private serial/)
 assert.equal((await send({id,action:'archive'},{version:'0'})).status,409)
 assert.equal((await send({id,action:'archive'},{origin:'https://other.test'})).status,403)
 for(const user of ['member','teen','viewer','adult']){
  ok(await call('members',{email:user+'@example.test',name:user,role:user}))
  const s=await read({user})
  if(user==='adult'){assert.equal(s.care.items[0].id,id);continue}
  assert.equal(s.care,undefined);assert.doesNotMatch(JSON.stringify(s),/Air purifier|Private serial/)
  assert.equal((await send({action:'archive',id},{user})).status,403)
 }
 assert.equal((await call('settings',{currency:'USD'},{method:'PUT'})).status,409)
 assert.equal((await save('asset',{...asset,id,serial:'Changed'})).status,200)
})
test('Lease forecast offsets initial km, uses observed pace, and never invents missing fees or readings',async()=>{
 const {save,read,items}=await fixture()
 const target=ok(await save('vehicle',vehicle))
 const expr='hgLease(hgVehicle(),hgAll())'
 assert.equal(ui(await read(),expr),null)
 ok(await save('meter',{target,km:6300,date:'2024-07-02'}))
 const result=ui(await read(),expr)
 assert.equal(result.used,6000);assert.equal(result.projected,12000);assert.equal(result.over,2000);assert.equal(result.fee,36000);assert.equal(result.left,4000)
 ok(await save('vehicle',{...vehicle,id:target,rate:''}))
 assert.equal(ui(await read(),expr).fee,null)
 assert.equal((await save('meter',{target,km:6299,date:'2024-07-03'})).status,400)
 assert.equal((await save('meter',{target,km:6300,date:'2024-07-02'})).status,409)
 assert.equal((await save('meter',{target,km:6800,date:'2025-01-03'})).status,400)
 assert.equal((await save('vehicle',{...vehicle,id:target,initial:8000})).status,400)
 assert.equal((await items()).length,2)
})
test('Charging analysis matches closed odometer periods and reports only observed seasonal averages',async()=>{
 const {save,read}=await fixture()
 const target=ok(await save('vehicle',vehicle)),charge={target,place:'Home',energy:30,rate:.1275}
 ok(await save('meter',{target,date:'2024-02-10',km:1200,range:300}))
 ok(await save('charge',{...charge,date:'2024-02-10'}))
 ok(await save('charge',{...charge,date:'2024-02-11'}))
 ok(await save('charge',{...charge,date:'2024-02-12',place:'Public',cost:7.17}))
 ok(await save('charge',{...charge,date:'2024-02-13',cost:0}))
 assert.equal(ui(await read(),'hgEnergy(hgVehicle(),hgAll()).per100'),null)
 ok(await save('meter',{target,date:'2024-02-12',km:1400,range:320}))
 const s=await read(),a=ui(s,'hgEnergy(hgVehicle(),hgAll())')
 assert.equal(a.matched,2);assert.equal(a.cost,1100);assert.equal(a.per100,550);assert.equal(a.energy100,30)
 assert.equal(a.seasons[0].avg,310);assert.equal(a.seasons[1].avg,null)
 assert.equal(a.total,1483);assert.equal(a.home,766);assert.equal(s.payments.length,0)
 assert.equal((await save('charge',{...charge,rate:'',date:today})).status,400)
 assert.equal((await save('charge',{...charge,energy:-1,date:today})).status,400)
})
test('Preventive service triggers by odometer, logs once, and advances from completion date and km',async()=>{
 const {save,read,send,items}=await fixture()
 const target=ok(await save('vehicle',{title:'Test',mode:'Hybrid'}))
 const provider=ok(await save('provider',{title:'Workshop'}))
 const id=ok(await save('plan',{...plan,due:'2090-01-01',target,category:'Vehicle',atKm:10000,interval:8000,provider}))
 ok(await save('meter',{target,km:10100,date:'2024-01-30'}))
 assert.equal(ui(await read(),'hgEvents()[0].due'),'2024-01-30')
 assert.equal((await send({action:'archive',id:provider})).status,409)
 assert.equal((await send({action:'finish',id,date:'2024-01-31'})).status,400)
 const version=(await read()).care.version;
 const result=await Promise.all([1,2].map(()=>send({action:'finish',id,date:'2024-01-31',km:10150,cost:'89.75',provider},{version})))
 assert.deepEqual(result.map(r=>r.status).sort(),[200,409])
 const rows=await items(),task=rows.find(r=>r.id===id),log=rows.find(r=>r.kind==='service')
 assert.equal(task.atKm,18150);assert.equal(task.due,'2024-04-30')
 assert.equal(log.cost,8975);assert.equal(log.provider,provider);assert.equal(log.finishedPlan,id)
 assert.equal((await read()).payments.length,0)
})
test('Seasonal checklist is opt-in and atomic, duplicates blocked, one-time work retires, reminders and calendar respect archives',async()=>{
 const {send,save,read,items}=await fixture()
 const row={index:0,due:today,months:''}
 assert.equal((await send({action:'bundle',rows:[row,row]})).status,409)
 assert.equal((await items()).length,0)
 const id=ok(await send({action:'bundle',rows:[row]}))
 const a=ok(await save('asset',asset))
 let s=await read()
 assert.match(ui(s,'calendar()'),/Air purifier/);assert.match(ui(s,"rmRows().filter(x=>x.type==='care').map(rmItem).join('')"),/smoke and CO/)
 ok(await send({action:'finish',id,date:today}))
 ok(await send({action:'archive',id:a}));s=await read()
 assert.equal(ui(s,'hgEvents().length'),0);assert.equal(ui(s,"hgList('service').length"),1)
 ok(await send({action:'restore',id:a}));assert.equal(ui(await read(),'hgEvents().length'),1)
 assert.equal(ui(await read(),"calOptions({range:'7 days',start:today()}).length"),0)
})
test('Utility trends separate units, respect gaps, distinguish zero and prevent duplicates',async()=>{
 const {read,save,send}=await fixture()
 const log=(month,usage,tool='Water',cost='')=>save('utility',{month,usage,tool,cost})
 ok(await log('2024-12',10));ok(await log('2025-02',15));ok(await log('2025-01',300,'Electricity'))
 const expr="hgTrend(hgAll(),'Water')"
 assert.equal(ui(await read(),expr).change,null)
 const id=ok(await log('2025-01',12));assert.equal(ui(await read(),expr).change,25)
 assert.equal((await log('2025-01',12)).status,409)
 ok(await send({action:'archive',id}));ok(await log('2025-01',0))
 assert.equal((await send({action:'restore',id})).status,409)
 assert.equal(ui(await read(),expr).change,null);assert.equal(ui(await read(),expr).rate,null)
 assert.equal((await log('2025-13',0)).status,400)
})
test('Cost comparisons use tax-inclusive prices, correct electric share, total interest, annual costs and seat and budget limits',async()=>{
 const {save,read}=await fixture()
 const base={title:'Example',mode:'Plug-in hybrid',seats:7,price:50000,interest:2000,resale:20000,insurance:1800,upkeep:700,share:60,kwh:20,power:.15,litres:6,gas:1.5}
 const id=ok(await save('scenario',base))
 const s=await read(),expr="hgOwnership(hgList('scenario')[0],hgHorizon())",x=ui(s,expr)
 assert.equal(x.electricity,72000);assert.equal(x.fuel,144000);assert.equal(x.total,5530000);assert.equal(x.fits,true)
 assert.equal((await save('scenario',{...base,gas:''})).status,400)
 ok(await save('scenario',{...base,id,mode:'Hybrid',seats:5}))
 const y=ui(await read(),expr);assert.equal(y.electricity,0);assert.equal(y.fuel,360000);assert.equal(y.fits,false)
 ok(await save('scenario',{...base,id,mode:'EV',price:60001}))
 const z=ui(await read(),expr);assert.equal(z.fuel,0);assert.equal(z.electricity,120000);assert.equal(z.fits,false)
 assert.equal((await read()).payments.length,0)
})
test('Attachments use the vault, encrypt files, respect private access and stay out of locked responses',async()=>{
 const {save,read,call,send,objects}=await fixture()
 const id=ok(await save('asset',asset))
 const attach=()=>{const form=new FormData();form.set('id',id);form.set('action','attach');form.set('title','Private receipt');form.set('file',new Blob(['Sample data'],{type:'image/png'}),'receipt.png');return form}
 assert.equal((await send(attach())).status,423)
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 ok(await send(attach(),{token}))
 const s=await read({token}),doc=s.records.find(x=>x.careRef===id)
 assert.equal(doc.access,'admin');assert.equal(doc.title,'Private receipt')
 assert.equal((await call('records/'+doc.id+'/file',undefined,{token})).file,'Sample data')
 assert.doesNotMatch(JSON.stringify(await read()),/Private receipt|receipt\.png/)
 assert.equal((await call('records/'+doc.id+'/file')).status,423)
 for(const bytes of objects.values())assert.doesNotMatch(new TextDecoder().decode(bytes),/Sample data/)
 ok(await call('members',{name:'A',role:'adult',email:'a@example.test'}))
 const other=(await call('vault/unlock',{proof:'a'.repeat(64)},{user:'a'})).session
 assert.ok(other);assert.equal((await call('records/'+doc.id+'/file',undefined,{user:'a',token:other})).status,403)
})
test('All six adult tabs, search, suggestions and empty states render safely',async()=>{
 const {read,save}=await fixture()
 const expr='hgTabs.map(k=>{hgTab=k;return hgPage()})'
 const empty=ui(await read(),expr)
 assert.equal(empty.length,6);assert.match(empty[4],/Set up Equinox EV/);assert.doesNotMatch(empty.join(''),/undefined|NaN|Infinity/)
 ok(await save('vehicle',vehicle));ok(await save('asset',{...asset,title:'Example <img>',serial:'Fixture'}))
 ok(await save('plan',plan));ok(await save('utility',{tool:'Electricity',month:'2025-01',usage:160}))
 const s=await read(),tabs=ui(s,expr)
 assert.doesNotMatch(tabs.join(''),/undefined|NaN|Infinity|Example <img>/)
 assert.match(ui(s,"query='Fixture';hgSearchMatches()"),/Example &lt;img&gt;/)
 assert.equal(calc("hgDueFor(hgTemplates[3],'2026-12-26')"),'2027-01-01')
})
test('Backup recovery restores encrypted home records and rejects tampered revisions',async()=>{
 const {sql,save,call,items}=await fixture()
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 ok(await save('asset',asset));ok(await call('recovery/backup',{}))
 const id=(await call('recovery')).backups.find(x=>x.kind==='manual').id,prefix='recovery/'+id+'/'
 sql.exec('DELETE FROM care_items')
 const {summary}=await call(prefix+'preview',{},{token})
 assert.equal(summary.care_items,1)
 ok(await call(prefix+'restore',{confirm:id,counts:summary},{token}))
 assert.equal((await items())[0].title,asset.title)
 sql.exec('UPDATE care_items SET revision=revision+1')
 assert.equal((await call()).status,422)
})
test('Fractional charging rates round at the cent boundary and manual totals override estimated charges',async()=>{
 const {save,send,items}=await fixture()
 const target=ok(await save('vehicle',{title:'EV',mode:'EV'}))
 const session={target,date:today,place:'Home',energy:1,rate:0.145}
 const id=ok(await save('charge',session))
 const row=async()=>(await items()).find(x=>x.id===id)
 assert.equal((await row()).cost,15)
 ok(await send({action:'archive',id}));ok(await send({action:'restore',id}))
 assert.equal((await row()).calculated,true)
 ok(await save('charge',{...session,id,cost:'0.20'}))
 assert.equal((await row()).cost,20)
 assert.equal((await row()).calculated,false)
})
