import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {instance} from './fixture.mjs'
const f=instance()
const html=await (await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const client=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(state,expr){
 const ctx={document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},data:state};
 return JSON.parse(JSON.stringify(runInNewContext(client+'\nstate=data;\n'+expr,ctx)))
}
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Toronto'})
const work={action:'work',title:'Camera practice',category:'Photography',due:date,minutes:'30'}
const ok=x=>{assert.equal(x.status,200,x.error);return x.id}
async function home(){
 const f=instance(),read=async(user='owner')=>f.call('state',undefined,{user})
 const board=async user=>(await read(user)).board;
 const send=async(b,user='owner',version)=>f.call('board',b,{user,version:version??(await board(user)).version})
 const allow=async(user,role='teen')=>ok(await f.call('members',{email:user+'@example.test',name:user,role}))
 await read();await allow('sam');await allow('kim')
 const sam=(await board('sam')).me,kim=(await board('kim')).me
 return {...f,read,send,board,allow,sam,kim}
}
test('Teen can only access assigned and shared data, even with direct requests',async()=>{
 const {call,read,board,send,kim,sam,allow}=await home()
 ok(await call('settings',{budget:'7000',household:'Home'},{method:'PUT'}))
 ok(await call('records',{title:'Private schedule',module:'schedule',due:date}))
 const id=ok(await send({...work,person:kim}))
 ok(await send({action:'question',title:'Private question',person:kim}))
 ok(await send({action:'post',kind:'Thanks',title:'Sharing',recipient:'Everyone'}))
 const r=await read('sam')
 assert.doesNotMatch(JSON.stringify(r),/kim@example|Private schedule|Private question|Camera practice|7000/)
 assert.deepEqual(r.records,[]);assert.equal(r.finance,undefined);assert.equal(r.board.items.length,1)
 for(const [path,data] of [['records',work],['members',{}],['vault/setup',{}],['finance',{}],['recovery',undefined],['kitchen',{}],['planner/drafts',undefined],['reminders',{}]])assert.equal((await call(path,data,{user:'sam'})).status,403)
 for(const b of [{action:'submit',id},{action:'approve',id},{...work,person:kim},{...work,reward:1},{...work,points:5},{...work,category:'Pickup'},{action:'post',kind:'Goal',title:'A'},{action:'profile',title:'Kid'},{action:'archive',id},{action:'saveGoal',person:kim,saved:10,target:20,title:'Book'}])assert.equal((await send(b,'sam')).status,403)
 assert.equal((await call('board',work,{user:'sam',origin:'https://other.test',version:'3'})).status,403)
 await allow('sam','viewer');assert.equal((await send(work,'sam')).status,403)
 assert.equal((await board('sam')).items.length,1);assert.notEqual(sam,kim)
})
test('Work review, changes, recurrence and a single real ledger entry, including concurrent requests',async()=>{
 const {send,sam,board,read,sql,allow}=await home()
 await allow('adult','adult')
 const id=ok(await send({...work,person:sam,reward:'8.05',points:15,repeat:'Monthly',due:'2028-01-31'}))
 assert.equal((await send({...work,id},'sam')).status,403)
 assert.equal((await send({action:'approve',id})).status,409)
 ok(await send({action:'start',id},'sam'));ok(await send({action:'submit',id},'sam'))
 assert.equal((await send({action:'approve',id},'sam')).status,403)
 assert.equal((await send({action:'return',id,feedback:''})).status,400)
 ok(await send({action:'return',id,feedback:'Check light'}))
 assert.equal((await board('sam')).items[0].feedback,'Check light')
 ok(await send({action:'submit',id},'sam'))
 const v=(await board()).version
 const results=await Promise.all(['owner','adult'].map(u=>send({action:'approve',id},u,v)))
 assert.deepEqual(results.map(x=>x.status).sort(),[200,409])
 const after=await read()
 assert.equal(after.board.items.length,2);assert.equal(after.board.items[0].due,'2028-02-29')
 assert.equal(after.board.items[0].anchor,31);assert.equal(after.board.items[1].status,'Approved')
 assert.equal(after.payments.length,0)
 assert.equal((await send({action:'pay',id,confirm:8})).status,400)
 const pay={action:'pay',id,confirm:805}
 assert.equal((await send(pay,'sam')).status,403)
 const payouts=await Promise.all(['owner','adult'].map(u=>send(pay,u,after.board.version)))
 assert.deepEqual(payouts.map(x=>x.status).sort(),[200,409])
 assert.equal((await send(pay)).status,409)
 const state=await read(),teen=await read('sam')
 assert.equal(state.payments.length,1);assert.equal(state.payments[0].cents,805)
 assert.equal(teen.board.items.find(x=>x.id===id).paid,805)
 assert.equal(teen.board.items.find(x=>x.id===id).payment,undefined)
 assert.equal(teen.payments.length,0)
 assert.equal(ui(state,'fmPaid(finSummary(today().slice(0,7)))[0].amount'),805)
 assert.doesNotMatch(sql.prepare('SELECT body FROM board_items WHERE id=?').get(id).body,/Camera practice/)
})
test('Profile linking is admin-only, revocable and bound to a distinct membership',async()=>{
 const {call,board,send,allow,sam}=await home()
 await allow('adult','adult')
 const profile={action:'profile',title:'Photographer'}
 const id=ok(await send(profile,'adult'))
 ok(await send({...work,person:id}));assert.equal((await board('sam')).items.length,0)
 assert.equal((await send({...profile,id,link:sam},'adult')).status,403)
 ok(await send({...profile,id,link:sam}))
 assert.equal((await board('sam')).items[0].title,work.title)
 assert.equal((await board('kim')).items.length,0)
 ok(await send({...profile,id,link:''}))
 assert.equal((await board('sam')).items.length,0)
 ok(await send({...profile,id,link:sam}))
 ok(await call('members?email=sam@example.test',undefined,{method:'DELETE'}))
 await allow('sam')
 assert.notEqual(sam,(await board('sam')).me);assert.equal((await board('sam')).items.length,0)
})
test('Teen tasks, study questions, logs, weekly check-ins and personal savings stay private',async()=>{
 const {send,board,call}=await home()
 const id=ok(await send({...work,repeat:'Weekdays',due:'2026-12-25'},'sam'))
 ok(await send({action:'submit',id},'sam'))
 assert.equal((await board('sam')).items[0].due,'2026-12-28')
 const q=ok(await send({action:'question',title:'How does this work?'},'sam'))
 assert.equal((await send({action:'reply',id:q,answer:'Answer'},'sam')).status,403)
 ok(await send({action:'reply',id:q,answer:'Practice first.'}))
 assert.equal((await send({action:'focus',title:'Topic',minutes:121},'sam')).status,400)
 ok(await send({action:'focus',title:'Topic',minutes:25},'sam'))
 for(const i of [10,15]){
  ok(await send({action:'saveGoal',saved:i,target:60,title:'Book'},'sam'))
  ok(await send({action:'checkin',title:'Win '+i,mood:'Mixed week'},'sam'))
 }
 assert.equal((await call('settings',{currency:'USD'},{method:'PUT'})).status,409)
 const {items}=await board('sam')
 assert.equal(items.filter(x=>x.kind==='checkin').length,1);assert.equal(items[0].title,'Win 15')
 assert.equal(items.find(x=>x.kind==='savings').saved,1500)
 assert.equal(items.find(x=>x.id===q).answer,'Practice first.')
 assert.equal((await board('kim')).items.length,0)
})
test('Polls allow one current vote per login, contributions replace rather than double count and closure freezes both',async()=>{
 const {send,board}=await home()
 const poll={action:'post',kind:'Poll',title:'Weekend',options:'Park\nMuseum'}
 assert.equal((await send({...poll,options:'Park\npark'})).status,400)
 const id=ok(await send(poll,'sam'))
 const goal=ok(await send({action:'post',kind:'Challenge',title:'Read',target:100,unit:'pages'}))
 for(const [u,choice,total] of [['sam',0,2],['sam',1,3],['kim',1,5]]){
  ok(await send({action:'vote',id,choice},u));ok(await send({action:'progress',id:goal,total},u))
 }
 const {items:[g,p]}=await board('sam')
 assert.equal(g.mine,3);assert.equal(g.total,8);assert.equal(g.parts,undefined)
 assert.deepEqual(p.counts,[0,2]);assert.equal(p.selected,1);assert.equal(p.votes,undefined)
 assert.equal((await send({action:'close',id},'kim')).status,403)
 ok(await send({action:'close',id},'sam'));ok(await send({action:'close',id:goal}))
 assert.equal((await send({action:'vote',id,choice:0},'kim')).status,409)
 assert.equal((await send({action:'progress',id:goal,total:10})).status,409)
})
test('Charts omit rewards and private details, all board tabs render and calendar and reminders include active tasks',async()=>{
 const {send,read,sam}=await home()
 ok(await send({...work,person:sam,title:'Practice <img>',note:'Private note',points:17,reward:'5.23',repeat:'Daily'}))
 ok(await send({action:'post',kind:'Meeting',title:'Family catchup',time:'12:00'}))
 for(const u of ['owner','sam']){
  const state=await read(u)
  const pages=ui(state,"['Overview','Responsibilities','Study','Rewards','Together','Week chart'].map(t=>{bdTab=t;return bdPage()})")
  assert.equal(pages.length,6);assert.match(pages[0],/Practice &lt;img&gt;/);assert.match(pages[4],/Family catchup/)
  assert.match(pages[5],/Practice &lt;img&gt;/);assert.doesNotMatch(pages[5],/Private note|5\.23|17 points/)
  if(u==='sam')assert.doesNotMatch(ui(state,'bdTeenShell()'),/Family finances|Settings &|Add profile/)
  else{assert.match(ui(state,'calendar()'),/Practice &lt;img&gt;/);assert.match(ui(state,"rmRows().filter(x=>x.type==='board').map(rmItem).join('')"),/Practice &lt;img&gt;/)}
 }
})
test('Encrypted board backup restores missing rows and detects altered ciphertext',async()=>{
 const {send,call,sql,board}=await home()
 const token=(await call('vault/setup',{salt:'b'.repeat(32),next:'a'.repeat(64)})).session
 ok(await send(work));ok(await call('recovery/backup',{}))
 const id=(await call('recovery')).backups.find(x=>x.kind==='manual').id,prefix='recovery/'+id+'/'
 sql.exec('DELETE FROM board_items')
 const {summary}=await call(prefix+'preview',{},{token})
 assert.equal(summary.board_items,1)
 ok(await call(prefix+'restore',{confirm:id,counts:summary},{token}))
 assert.equal((await board()).items[0].title,work.title)
 sql.exec('UPDATE board_items SET revision=revision+1')
 assert.equal((await call()).status,422)
})
test('Ledger corrections flow back to the teen without exposing a correction reason or permitting another payout',async()=>{
 const {send,sam,board,read,call}=await home()
 const id=ok(await send({...work,person:sam,reward:'6.00'}))
 for(const action of ['submit','approve','pay'])ok(await send({action,id,confirm:600}))
 const payment=(await board()).items[0].payment
 ok(await call('payments/'+payment+'/correct',{previous:600,amount:'4.75',reason:'Private note about cash'}))
 const teen=await read('sam')
 assert.equal(teen.board.items[0].paid,475);assert.doesNotMatch(JSON.stringify(teen),/Private note about cash/)
 assert.equal(ui(await read(),'fmPaid(finSummary(today().slice(0,7)))[0].amount'),475)
 assert.equal((await send({action:'pay',id,confirm:600})).status,409)
})
test('Archived items stay private, cannot be restored by a teen and do not enter calendar exports',async()=>{
 const {send,read,board}=await home()
 const id=ok(await send(work,'sam'))
 ok(await send({action:'archive',id}));assert.equal((await board('sam')).items.length,0)
 assert.equal((await send({action:'archive',id},'sam')).status,403)
 ok(await send({action:'archive',id}))
 assert.equal((await board('sam')).items.length,1)
 assert.equal(ui(await read(),"calOptions({range:'7 days',start:today()}).length"),0)
})
