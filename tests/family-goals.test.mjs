import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {instance} from './fixture.mjs'
const f=instance(),html=await(await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const client=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(data,expr,extra={}){
 return JSON.parse(JSON.stringify(runInNewContext(client+'\nstate=data;page="board";\n'+expr,{document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'},data,...extra})))
}
async function setup(){
 const z=instance(),get=(user='owner')=>z.call('state',undefined,{user}),board=async user=>(await get(user)).board;
 await get();
 const invite=async(user,role)=>{assert.equal((await z.call('members',{name:user,email:user+'@example.test',role})).status,200);await get(user)};
 const send=async(b,user='owner',version)=>z.call('board',b,{user,version:version??(await board(user)).version});
 const at=ui(await get(),'today()'),due=ui({},'exShift(at,30)',{at});
 const goal={action:'post',kind:'Goal',title:'Shared family outings',area:'Family connection',target:10,unit:'outings',due,note:'Non-sensitive shared plan'};
 return {...z,get,board,send,invite,at,due,goal};
}
test('Shared board goals are enhanced in place, with adult-only planning and private per-member contributions',async()=>{
 const {send,invite,board,sql,goal,at}=await setup();
 for(const [u,r] of [['adult','adult'],['member','member'],['sam','teen'],['viewer','viewer']])await invite(u,r);
 for(const role of ['member','sam','viewer'])assert.equal((await send(goal,role)).status,403);
 assert.equal((await send({...goal,area:'Invalid'})).status,400)
 const r=await send(goal);assert.equal(r.status,200);const id=r.id;
 assert.equal((await send({action:'progress',id,total:3},'sam')).status,200);
 assert.equal((await send({action:'progress',id,total:4},'member')).status,200);
 for(const u of ['owner','adult','viewer','sam','member']){
  const data=await board(u),x=data.items.find(x=>x.id===id);
  assert.equal(x.total,7);assert.equal(x.mine,u==='sam'?3:u==='member'?4:0);
  assert.equal(x.parts,undefined);assert.deepEqual(x.progressHistory,[{date:at,total:7}]);
  assert.equal(x.area,'Family connection');
  assert.doesNotMatch(JSON.stringify(x),/sam@example|member@example/)
 }
 assert.equal((await send({action:'progress',id,total:1},'viewer')).status,403);
 assert.doesNotMatch(sql.prepare('SELECT body FROM board_items WHERE id=?').get(id).body,/Shared family outings|Non-sensitive shared plan/)
})
test('Milestone add/edit/toggle/remove enforce roles, dates, stale revisions and goal independence',async()=>{
 const {send,invite,board,at,due,goal}=await setup();await invite('adult','adult');await invite('sam','teen');
 const id=(await send(goal)).id,b={action:'goal-add-milestone',id,title:'First outing',due};
 assert.equal((await send(b,'sam')).status,403);
 assert.equal((await send({...b,due:'2099-01-01'})).status,400)
 const old=(await board()).version;
 assert.equal((await send(b,'adult',old)).status,200);
 assert.equal((await send(b,'owner',old)).status,409);
 assert.equal((await send(b)).status,409);
 const x=(await board()).items.find(x=>x.id===id),m=x.milestones[0].id;
 assert.equal((await send({action:'goal-toggle-milestone',id,milestoneId:m,done:'true'})).status,400)
 assert.equal((await send({action:'goal-toggle-milestone',id,milestoneId:m,done:true},'adult')).status,200)
 let after=(await board('sam')).items.find(x=>x.id===id);
 assert.equal(after.milestones[0].done,true);assert.equal(after.total,0);
 assert.equal((await send({action:'goal-edit-milestone',id,milestoneId:m,title:'Updated',due})).status,200);
 assert.equal((await send({action:'goal-remove-milestone',id,milestoneId:m})).status,200);
 after=(await board()).items.find(x=>x.id===id);assert.deepEqual(after.milestones,[]);
})
test('Goal target and unit lock after any contribution; date and area edits retain aggregate history and closure',async()=>{
 const {send,board,goal,at}=await setup(),id=(await send(goal)).id
 const edit={...goal,action:'goal-edit',id,title:'Updated family goal',area:'Travel & experiences'}
 assert.equal((await send({...edit,target:12})).status,200)
 assert.equal((await send({action:'progress',id,total:8})).status,200)
 assert.equal((await send({action:'progress',id,total:0})).status,200)
 assert.equal((await send({...edit,target:10})).status,409)
 assert.equal((await send({...edit,target:12,unit:'trips'})).status,409)
 assert.equal((await send({...edit,target:12})).status,200)
 let x=(await board()).items.find(x=>x.id===id)
 assert.equal(x.targetLocked,true);assert.deepEqual(x.progressHistory,[{date:at,total:0}])
 assert.equal((await send({action:'close',id,summary:'Reviewed together'})).status,200)
 x=(await board()).items.find(x=>x.id===id);assert.equal(x.closedDate,at)
 assert.equal((await send({...edit,target:12})).status,404)
 assert.equal((await send({action:'progress',id,total:3})).status,409)
})
test('Legacy goals use current total and no fabricated history; later updates start real snapshots',async()=>{
 const {goal,send,sql,board,at,env,get}=await setup()
 // Recreate the previous payload format directly in this disposable fixture.
 const id=(await send(goal)).id
 assert.equal((await send({action:'progress',id,total:4})).status,200)
 const row=sql.prepare('SELECT * FROM board_items WHERE id=?').get(id)
 const bytes=Uint8Array.from(Buffer.from(row.body,'base64')),enc=new TextEncoder()
 const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode(env.HQ_DATA_KEY)),{name:'AES-GCM'},false,['encrypt','decrypt'])
 const additionalData=enc.encode('board:'+id+':'+row.revision)
 const raw=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData},key,bytes.slice(12))))
 for(const k of ['area','milestones','progressHistory','targetLocked'])delete raw[k]
 const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,enc.encode(JSON.stringify(raw))))
 sql.prepare('UPDATE board_items SET body=? WHERE id=?').run(Buffer.concat([iv,cipher]).toString('base64'),id)
 const legacy=(await board()).items.find(x=>x.id===id)
 assert.equal(legacy.total,4);assert.equal(legacy.progressHistory,undefined)
 const view=ui(await get(),'fgHub()')
 assert.match(view,/Shared family outings/);assert.match(view,/4 \/ 10/);assert.match(view,/Other/);assert.doesNotMatch(view,/NaN|undefined/)
 assert.equal((await send({action:'progress',id,total:6})).status,200)
 const updated=(await board()).items.find(x=>x.id===id)
 assert.deepEqual(updated.progressHistory,[{date:at,total:6}]);assert.equal(updated.total,6)

})
test('Goal analytics exclude archives, cap progress at 100%, handle overdue/reached/closed and do not average missing data',()=>{
 const at='2027-01-15',items=[
 {kind:'Goal',title:'Reached',target:10,total:15,due:'2027-01-10',area:'Family connection',milestones:[{done:true,due:'2027-01-10'}]},
 {kind:'Challenge',title:'Late',target:10,total:2,due:'2027-01-14',area:'Home & organization',milestones:[{done:false,due:'2027-01-12'}]},
 {kind:'Goal',title:'Upcoming',target:4,total:1,due:'2027-02-01'},
 {kind:'Goal',title:'Closed',target:10,total:10,due:'2027-01-10',closed:true},
 {kind:'Goal',title:'Archived',target:20,total:20,due:'2027-01-10',archived:true},
 {kind:'savings',title:'Private savings',target:100,total:100,due:'2027-01-10'}
 ]
 const m=ui({},'fgMetrics(items,at)',{items,at});
 assert.equal(m.count,4);assert.equal(m.open,3);assert.equal(m.reached,2);assert.equal(m.overdue,1);assert.equal(m.due,1);assert.equal(m.average,48);assert.deepEqual(m.milestones,{done:1,total:2,overdue:1})
 assert.equal(ui({},'fgMetrics([],at).average',{at}),null);
 assert.deepEqual(ui({},'fgFilter(items,"Overdue","All",at).map(x=>x.title)',{items,at}),['Late'])
 assert.equal(ui({},'fgFilter(items,"Active","All",at).length',{items,at}),3)
})
test('History stays bounded to latest 60 aggregate snapshots and weekly responsibility analytics use four completed weeks',()=>{
 const h=Array.from({length:65},(_,i)=>({date:ui({},'exShift("2027-01-01",i)',{i}),total:i}));
 const result=ui({},'fgHistory(h,h[64].date,100)',{h})
 assert.equal(result.length,60);assert.equal(result.at(-1).total,100);assert.equal(result[0].date,h[5].date)
 const weeks=ui({},'fgBoardWeeks(items,"2027-01-04")',{items:[{kind:'work',status:'Approved',finished:'2027-01-03'},{kind:'work',status:'Approved',finished:'2027-01-04'},{kind:'work',status:'Approved',finished:'2027-01-02',archived:true},{kind:'focus',status:'Approved',finished:'2027-01-02'}]})
 assert.equal(weeks.length,4);assert.equal(weeks[3].to,'2027-01-03');assert.equal(weeks[3].approved,1)
})
test('All authorized roles see only shared goal data; adult responsibility activity never renders for teens, members or viewers',async()=>{
 const {send,invite,get,board,goal}=await setup();await invite('sam','teen');await invite('member','member');await invite('viewer','viewer')
 const id=(await send({...goal,title:'<img onerror=bad>'})).id
 const sam=(await board('sam')).me
 await send({action:'work',person:sam,category:'Homework',title:'Private homework',due:goal.due,minutes:'10'})
 for(const user of ['owner','sam','member','viewer']){
  const st=await get(user),view=ui(st,'bdTab="Goals & performance";bdPage()')
  assert.match(view,/Family goals & performance/);assert.match(view,/&lt;img onerror=bad&gt;/);assert.doesNotMatch(view,/<img onerror|Private homework|NaN|undefined/)
  if(user==='owner'){assert.match(view,/Household responsibility activity/);assert.match(view,/New shared goal/)}
  else{assert.doesNotMatch(view,/Household responsibility activity|New shared goal/)}
 }
})
