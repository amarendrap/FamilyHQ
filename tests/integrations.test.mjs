import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance()
const html=await (await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function run(data,expr,args={}){
 const ctx={data,URLSearchParams,document:{getElementById(){return {}},addEventListener(){}},location:{origin:'https://example.test'},window:{},...args}
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;localToday=()=>"2026-12-29";\n'+expr,ctx)))
}
test('Notes import reads checklist lines and skips completed items or headings',async()=>{
 const st=await f.call()
 const rows=run(st,'calNoteLines(source)',{source:'# Family plan\n- [ ] Book meeting on 2027-01-15 at 9 am\n- [x] Finished task\n- [ ] Buy milk\n- [ ] Buy milk'})
 assert.equal(rows.length,2)
 assert.equal(rows[0].due,'2027-01-15')
 assert.equal(rows[0].time,'09:00')
 assert.equal(rows[1].title,'Buy milk')
})
test('Google handoff converts Toronto time and excludes descriptive data',async()=>{
 const st=await f.call()
 const record={title:'Family meeting',description:'SECRET',location:'PRIVATE',module:'schedule',due:'2027-01-15',time:'09:00',duration:60}
 const [a,b]=run(st,'[calSafeGoogle(record),calSafeGoogle(record,true)]',{record})
 const q=new URL(a).searchParams
 assert.equal(q.get('dates'),'20270115T140000Z/20270115T150000Z')
 assert.equal(q.get('text'),'Family HQ reminder')
 assert.equal(new URL(b).searchParams.get('text'),'Family meeting')
 assert.doesNotMatch(a+b,/SECRET|PRIVATE/)
})
test('Notes and Google handoff omit protected modules; export only selected information',async()=>{
 const st=await f.call()
 const rows=['schedule','routines','education','celebrations','wellness','documents','expenses','utilities','finance'].map(module=>({module,title:module,due:'2027-01-15',description:'SECRET'}))
 rows.push({module:'schedule',title:'Private',due:'2027-01-15',privateEvent:true})
 const [eligible,masked,visible]=run(st,'const r=rows.filter(calHandoffAllowed);[r.map(x=>x.module),calNoteMarkdown(r,false),calNoteMarkdown(r,true)]',{rows})
 assert.deepEqual(eligible,['schedule','routines','education','celebrations'])
 assert.doesNotMatch(masked,/schedule|routines|SECRET|Private/)
 assert.match(visible,/schedule/)
 assert.doesNotMatch(visible,/wellness|documents|SECRET|Private/)
 assert.match(run(st,'calPage()'),/Apple Notes &(?:amp;)? Google Calendar/)
 assert.match(run(st,'settingsPage()'),/Apple Notes &(?:amp;)? Google Calendar/)
})
