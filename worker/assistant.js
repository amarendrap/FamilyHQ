// Only an explicitly reviewed text request is available to the plugin.
// No lookup tool accepts a record ID, an account, a section or a free-form query.
const requestTTL=15*60*1000;
const validRequest=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const requestError='Request unavailable. Check the code or create a new request in Family HQ.';
const requestRoleGuard="EXISTS (SELECT 1 FROM members WHERE uid=? AND role=? AND role IN ('admin','adult','member'))";
function requestBinding(c,id){return 'assistant:'+c.uid+':'+id}
async function requestInfo(c){
 return await stmt(c.db,'SELECT id,created,expires FROM assistant_requests WHERE owner_id=? AND role=? AND expires>?',c.uid,c.role,Date.now()).first()||null
}
async function assistantApi(c,path){
 const {db,req,uid,role}=c;
 ensure(['admin','adult','member'].includes(role),'Editor access required.');
 if(path==='request'&&req.method==='POST'){
  const v=await req.json(),text=v?.text;
  ensure(v?.approved===true&&typeof text==='string'&&text.trim()&&text.length<=5000,'Review and approve 1–5000 characters.',400);
  ensure(['message','plan'].includes(v.kind),'Choose a message or plan.',400);
  const id=uuid().replaceAll('-',''),created=Date.now(),expires=created+requestTTL;
  const body=pack64(await crypt(c,requestBinding(c,id),enc.encode(JSON.stringify({text:text.trim(),kind:v.kind}))));
  await guarded(c,requestRoleGuard+' AND NOT EXISTS (SELECT 1 FROM assistant_requests WHERE owner_id=? AND role=? AND expires>?)',[uid,role,uid,role,created],[
   stmt(db,'DELETE FROM assistant_requests WHERE expires<=? OR owner_id=?',created,uid),
   scApproval(c,v.kind==='message'?'Message approved':'Plan approved'),
   stmt(db,'INSERT INTO assistant_requests VALUES (?,?,?,?,?,?)',id,uid,role,body,created,expires)
  ]);
  return json({id,created,expires})
 }
 const key=path.split('/')[1];
 if(path==='request/'+key&&validRequest(key)&&req.method==='DELETE'){
  await db.batch([
   stmt(db,"INSERT INTO approval_history SELECT ?,owner_id,'Approval cancelled',? FROM assistant_requests WHERE id=? AND owner_id=? AND expires>?",uuid(),Date.now(),key,uid,Date.now()),
   stmt(db,'DELETE FROM assistant_requests WHERE id=? AND owner_id=?',key,uid)
  ]);
  return json({ok:true})
 }
 return fail(404,'Request unavailable.')
}
async function assistantText(c,id){
 ensure(validRequest(id),requestError,404);
 const r=await stmt(c.db,'SELECT body FROM assistant_requests WHERE id=? AND owner_id=? AND role=? AND expires>? AND '+requestRoleGuard,id,c.uid,c.role,Date.now(),c.uid,c.role).first();
 ensure(r,requestError,404);
 const payload=await crypt(c,requestBinding(c,id),Uint8Array.from(atob(r.body),ch=>ch.charCodeAt(0)),true);
 return JSON.parse(dec.decode(payload))
}
async function answerRequest(c,id,data){
 const brief=await assistantText(c,id);
 ensure(brief.kind!=='message'||(typeof data.text==='string'&&data.text.trim()&&!data.items?.length),'This request accepts only a message draft.',400);
 await putDraft(c,data,'ChatGPT',id)
}
async function editMessageDraft(c,id){
 const {title,text,created}=await c.req.json();
 ensure(typeof title==='string'&&title.trim()&&title.length<=150&&typeof text==='string'&&text.trim()&&text.length<=6000,'Check the subject and message.',400);
 const old=await stmt(c.db,'SELECT * FROM planner_drafts WHERE id=? AND owner_id=? AND expires>?',id,c.uid,Date.now()).first();
 ensure(old&&old.created===created,'Draft changed or expired. Reopen it to continue.',409);
 const draft=JSON.parse(dec.decode(await crypt(c,'draft:'+c.uid+':'+id,Uint8Array.from(atob(old.body),ch=>ch.charCodeAt(0)),true)));
 ensure(!draft.items.length,'Save the text from a plan as a separate draft first.',400);
 const body=pack64(await crypt(c,'draft:'+c.uid+':'+id,enc.encode(JSON.stringify({...draft,title:title.trim(),text:text.trim()}))));
 await guarded(c,requestRoleGuard+' AND EXISTS(SELECT 1 FROM planner_drafts WHERE id=? AND owner_id=? AND created=? AND expires>?)',[c.uid,c.role,id,c.uid,old.created,Date.now()],[
  stmt(c.db,'UPDATE planner_drafts SET body=?,created=? WHERE owner_id=? AND id=?',body,Math.max(Date.now(),old.created+1),c.uid,id)
 ]);
 return json({ok:true})
}
