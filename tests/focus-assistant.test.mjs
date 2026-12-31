import {instance} from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
const f=instance(),html=await(await f.app.fetch(new Request('https://example.test/'),f.env)).text()
const script=html.split(/<script nonce="[^"]*">/)[1].split('</script>')[0].split('(async()=>{try{await refresh();')[0]
function ui(data,expr){
 return JSON.parse(JSON.stringify(runInNewContext(script+'\nstate=data;localToday=()=>"2026-12-27";fpCurrentMinutes=()=>480;rmMoment=()=>({date:today(),time:"08:00",now:Date.now()});\n'+expr,{data,document:{getElementById(){return {}},addEventListener(){}},window:{},location:{origin:'https://example.test'}})))
}
const r=(title,due,extra={})=>({id:title,title,due,module:'schedule',status:'Open',...extra});
const goal=(id,due,extra={})=>({id,title:id,kind:'Goal',due,target:10,total:1,milestones:[],...extra});
test('Priority assistant is separate from the existing daily brief and routed locally',async()=>{
 const st=await instance().call();
 assert.deepEqual(ui(st,"['Priority assistant','What should I focus on?','Daily briefing'].map(asIntent)"),['focus','focus','brief']);
 assert.match(ui(st,'asPage()'),/Priority assistant/);
 assert.match(ui(st,'asMode="focus";asAnswer()'),/Priority assistant|Review now/);
});
test('Priority time bands include today, overdue and dates across year boundary without inventing data',async()=>{
 const st=await instance().call();
 st.records=[r('Overdue','2026-12-26'),r('Today','2026-12-27'),r('Next seven','2027-01-03'),r('Beyond week','2027-01-04'),r('Day 30','2027-01-26'),r('Day 31','2027-01-27'),r('Completed','2026-12-27',{status:'Done'})];st.board.items=[];
 const list=ui(st,"afRows().filter(x=>x.id==='agenda').map(x=>[x.tier,x.count])");
 assert.deepEqual(list,[[0,2],[1,1],[2,2]]);
 assert.deepEqual(ui(st,"afRows().filter(x=>x.id==='agenda').map(x=>x.action)"),['agenda','agenda-week','agenda-month']);
 assert.equal(ui(st,"afVisible(afRows(),'Today','Shared').find(x=>x.id==='agenda').count"),2);
 assert.equal(ui(st,"afVisible(afRows(),'30 days','Shared').filter(x=>x.id==='agenda').length"),3);
});
test('Shared goals count unfinished targets and milestones independently; closed and achieved targets are excluded',async()=>{
 const st=await instance().call();st.records=[];
 st.board.items=[goal('old','2026-12-25',{milestones:[{due:'2026-12-27',done:false},{due:'2026-12-24',done:true}]}),goal('achieved','2026-12-25',{total:10,milestones:[{due:'2027-01-03',done:false}]}),goal('closed','2026-12-26',{closed:true,milestones:[{due:'2026-12-26'}]}),goal('archived','2026-12-26',{archived:true}),goal('later','2027-01-04')];
 const rows=ui(st,"afRows().filter(x=>['goals','milestones'].includes(x.id)).map(x=>[x.id,x.tier,x.count])");
 assert.deepEqual(rows,[['milestones',0,1],['goals',0,1],['milestones',1,1],['goals',2,1]]);
});
test('ChatGPT prompt contains only generic shared labels and counts, no private labels, values, people or titles',async()=>{
 const st=await instance().call();
 st.records=[r('SECRET SHARED TITLE','2026-12-27',{assignee:'SECRET PERSON'}),r('SECRET DOC','2026-12-27',{module:'documents',reference:'SECRET NUMBER'}),r('SECRET MEDICAL','2026-12-27',{module:'wellness'}),r('SECRET PAYMENT','2026-12-27',{module:'expenses'})];
 st.health={due:['SECRET HEALTH']};st.board.items=[goal('SECRET GOAL','2026-12-27')];
 const [prompt,view,privatePrompt]=ui(st,"vaultTicket='ticket';state.vault={expires:Date.now()+50000};const p=afPrompt(),v=afPanel();afScope='Private';[p,v,afPrompt()]");
 assert.match(prompt,/Dated shared plans|Shared goal targets/);
 assert.doesNotMatch(prompt,/SECRET|Personal reminders|Document renewals|Budget review|Travel checks|Workflows ready/);
 assert.doesNotMatch(view,/SECRET/);
 assert.match(view,/Personal reminders/);assert.match(view,/Document renewals/);
 assert.doesNotMatch(privatePrompt,/Dated shared plans|Shared goal targets/);
});
test('Viewer cannot ask ChatGPT; members cannot see adult-only approval categories or private finance/documents',async()=>{
 const {call}=instance();await call();
 for(const role of ['viewer','member']){
  await call('members',{name:role,email:role+'@example.test',role});
  const st=await call('state',undefined,{user:role});st.board.items=[{id:'mine',title:'My submitted task',kind:'work',status:'In review',due:'2026-12-27'}];
  const view=ui(st,'afPanel()');assert.doesNotMatch(view,/Submissions awaiting approval|Budget review|Document renewals/);
  if(role==='viewer')assert.doesNotMatch(view,/Review a ChatGPT planning request/);else assert.match(view,/Review a ChatGPT planning request/);
 }
});
test('Scope and horizon filters do not change records and precise review controls are gated',async()=>{
 const st=await instance().call();
 st.records=[r('Today','2026-12-27')];st.board.items=[];
 const result=ui(st,"const before=JSON.stringify(state);draw=()=>{};afAction('window:Today');afAction('scope:Private');[afWindow,afScope,afVisible(afRows()).every(x=>x.scope==='Private'&&x.tier===0),JSON.stringify(state)===before,afPanel()]");
 assert.deepEqual(result.slice(0,4),['Today','Private',true,true]);
 assert.doesNotMatch(result[4],/Review a ChatGPT planning request/);
});
