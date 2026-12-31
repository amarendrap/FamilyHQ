import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance()
const html=await (await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(expr,data){
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'}})))
}
test('Home reset templates are distinct, safe, and schedule the next weekly date',async()=>{
 const s=await f.call('state')
 const templates=ui('hrTemplates.map(t=>hrPreset(t,"2026-12-29"))',s)
 assert.equal(templates.length,30)
 assert.equal(new Set(templates.map(t=>t.title)).size,30)
 assert.equal(templates[4].due,'2027-01-04')
 assert.equal(templates[5].due,'2026-12-29')
 assert.ok(templates.every(t=>t.category.startsWith('Home reset: ')&&t.module==='routines'))
 assert.equal(s.records.length,0)
})
test('Home reset tasks persist, recur, rotate, and preserve unrelated records',async()=>{
 const {call}=instance(),s=await call('state')
 const t=ui('hrPreset(hrTemplates[0])',s)
 const a=await call('records',{...t,assignee:'Alex',rotation:'Alex, Sam'})
 const b=await call('records',{module:'routines',title:'Existing routine',status:'Planned'})
 assert.equal(a.status,200);assert.equal(b.status,200)
 let now=await call('state');assert.equal(ui('hrRecords().length',now),1)
 const c=await call('records/'+a.id+'/complete',{},{version:a.updatedAt});assert.equal(c.status,200)
 now=await call('state')
 assert.equal(now.records.find(r=>r.id===a.id).assignee,'Sam')
 assert.equal(now.records.find(r=>r.id===b.id).title,'Existing routine')
 assert.equal(ui('hrMetrics(hrRecords(),state.activity,today()).completed',now),1)
})
test('Room, weekly, donation and task screens render and respect viewer rights',async()=>{
 const {call}=instance(),s=await call('state')
 for(const tab of ['Tasks','Room checklist','Weekly plan','Donation tracker']){
  const view=ui('hrTab='+JSON.stringify(tab)+';hrView()',s)
  assert.match(view,/Home &amp; life reset/)
  assert.match(view,/Due today/)
 }
 assert.match(ui('hrTab="Room checklist";hrView()',s),/Declutter cookware/)
 assert.match(ui('hrTab="Weekly plan";hrView()',s),/Monday/)
 assert.match(ui('hrTab="Donation tracker";hrView()',s),/Donation ideas/)
 const viewer={...s,member:{role:'viewer'}}
 assert.doesNotMatch(ui('hrTab="Room checklist";hrView()',viewer),/data-action="hr-plan"/)
 assert.doesNotMatch(ui('hrTab="Tasks";hrView()',viewer),/data-action="hr-add"/)
})
test('Home reset filters out unrelated items and escapes user-entered notes',async()=>{
 const s=await f.call('state')
 s.records=[{module:'routines',category:'Home reset: Kitchen',title:'<script>bad</script>',description:'<img onerror=bad>',id:'a',status:'Planned',repeat:'None'},{module:'routines',title:'Unrelated',status:'Planned',id:'b'}]
 const markup=ui('hrView()',s)
 assert.match(markup,/&lt;script&gt;bad/)
 assert.match(markup,/&lt;img onerror=bad&gt;/)
 assert.doesNotMatch(markup,/Unrelated|<img onerror/)
})
