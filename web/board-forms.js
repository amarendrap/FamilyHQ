function bdPerson(id){
 return '<label class="labelled span2"><span>For</span><select id="bd-person" required name="person">'+bdOptions(bdChoices(),id)+'</select></label>'
}
const bdRequired=(k,label,s='',n=120)=>pfield(k,label,s,'text','required maxlength="'+n+'"',true);
const bdMoney=(k,label,cents,req=true)=>pfield(k,label+' ('+finCur()+')',finDec(cents),'number','min="0" step=".01" max="1000000" '+(req?'required':''));
const bdNumber=(k,label,val,min=1,max=100000)=>pfield(k,label,val,'number','required step="1" min="'+min+'" max="'+max+'"');
const bdDate=(d,label='Due date')=>pfield('due',label,d||today(),'date','required min="1900-01-01" max="2099-12-31"');
function bdForm(op,item,key='',who=''){
 const subject=who||item?.person||bdWho||bd().me;
 if(!item&&['checkin','saveGoal'].includes(op))item=bdActive().find(x=>x.person===subject&&(op==='saveGoal'?x.kind==='savings':x.kind==='checkin'&&x.week===boardMonday(today())));
 const x=item||{},people=bdPerson(subject),specific='<div class="span2"><b>'+esc(x.title)+'</b>'+bdHint(x.person?bdName(x):x.kind)+'</div>';
 let title,fields,save='Save';
 switch(op){
  case 'profile':{
   title=x.id?'Manage profile':'Add a profile';
   const teens=bdPeople().filter(p=>p.role==='teen');
   fields=bdRequired('title','Nickname',x.title,60)+'<div class="span2">'+bdHint('A profile lets adults plan together on one device. It has no password or separate sign-in. Use a Teen account for independent access. No invitation is sent.')+'</div>';
   if(isAdmin()&&(teens.length||x.link))fields+='<label class="labelled span2">Link a Teen login<select name="link">'+bdOptions([['','No login'],...teens.map(p=>[p.id,p.name+' · '+(p.email||p.id.slice(-6))])],x.link||'')+'</select></label><div class="span2">'+bdHint('The linked teen will see this profile’s full history, questions, goals and future assignments. Unlink here to stop access.')+'</div>';
   if(x.id)fields+='<div class="span2">'+bdButton('Archive profile','archive',x.id,'subtle')+'</div>';
   break
  }
  case 'work':{
   title=x.id?'Edit responsibility':bdParent()?'Assign work':'Add a task';
   const kinds=bdParent()?boardKinds:boardKinds.slice(0,5),kind=x.category||key||'Chore';
   fields=people+bdRequired('title',kind==='Photography'?'Milestone or task':'Task',x.title)+pselect('category','Category',kinds,kind)+pselect('repeat','Repeat',boardRepeats,x.repeat||'Once')+bdDate(x.due)+pfield('time','Time',x.time,'time')+bdNumber('minutes','Estimated minutes',x.minutes??15,0,1440);
   if(bdParent())fields+=bdNumber('points','Points per completion',x.points||0,0,1000)+bdMoney('reward','Allowance',x.reward,false);
   fields+=parea('note',kind==='Screen time'?'Agreed limits and exceptions':'Instructions or notes',x.note||'',3,'maxlength="800"')+'<div class="span2">'+bdHint(bdParent()?'Assigned work needs adult approval. Repeating work advances after approval.':'Only you and adults can see your work. You can complete a task you create yourself.')+'</div>';
   save=x.id?'Save changes':bdParent()?'Assign':'Add task';break
  }
  case 'return':title='Request changes';fields=specific+parea('feedback','What needs another look?','',3,'required maxlength="500"');save='Send back';break;
  case 'pay':title='Record a completed payout';fields=specific+'<div class="span2">'+bdHint('Confirm you already paid '+bdName(x)+' '+finAmt(x.reward)+'. This adds one paid allowance expense today. No funds are transferred. Correct mistakes in the payment ledger.')+'</div>';save='Record '+finAmt(x.reward)+' paid';break;
  case 'saveGoal':title='Personal savings goal';fields=people+bdRequired('title','Saving for',x.title)+bdMoney('target','Target',x.target)+bdMoney('saved','Saved so far',x.saved||0)+'<div class="span2">'+bdHint('This replaces the current goal for the selected person. Use the actual amount already saved.')+'</div>';break;
  case 'question':title='Ask an adult';fields=people+pfield('subject','Subject','','text','maxlength="80"',true)+parea('title','What do you need help with?','',4,'required maxlength="500"');save='Ask for help';break;
  case 'reply':title='Reply to a question';fields=specific+parea('answer','Answer',x.answer||'',5,'required maxlength="1200"');break;
  case 'focus':title='Log study time';fields=people+bdRequired('title','What did you study?','',100)+bdNumber('minutes','Minutes',bdTimer.length,1,120);break;
  case 'checkin':title='Weekly check-in';fields=people+pselect('mood','This week',boardMoods,x.mood,true)+parea('title','One win',x.title||'',2,'required maxlength="400"')+parea('note','Where would help be useful?',x.note||'',3,'maxlength="500"');break;
  case 'post':{
   title='New shared post';
   const goal=['Goal','Challenge'].includes(key);
   fields='<div class="span2">'+bdPill(key)+bdHint('Visible to the whole household, including viewers.')+'</div><input type="hidden" name="kind" value="'+esc(key)+'">'+(key==='Thanks'?bdRequired('recipient','Who is it for?','',80):'')+bdRequired('title',key==='Poll'?'Question':'Title','',160);
   if(goal)fields+=bdNumber('target','Group target',10)+bdRequired('unit','Unit (walks, pages, meals…)','',30);
   if(key==='Poll')fields+=parea('options','2–6 choices, one per line','',4,'required maxlength="800"');
   fields+=bdDate(goal?dateOffset(30):key==='Poll'?dateOffset(7):today(),goal||key==='Poll'?'Closing date':'Date')+(key==='Meeting'?pfield('time','Time','','time'):'')+parea('note',key==='Meeting'?'Agenda':'Details','',3,'maxlength="900"');save='Share with family';break
  }
  case 'progress':title='Update my contribution';fields=specific+bdNumber('total','My total in '+x.unit,x.mine,0);break;
  case 'close':title='Close activity';fields=specific+parea('summary','Decision or highlights','',3,'maxlength="600"');save='Close activity';break;
  case 'archive':title=x.archived?'Restore item':'Archive item';fields=specific+'<div class="span2">'+bdHint(x.archived?'Return this item to the board.':'Hide this item from active plans. Adults can restore it from Overview.')+'</div>';save=x.archived?'Restore':'Archive';break;
  default:throw Error('Choose a board action.')
 }
 modalOpen(title,'<form id="bd-form" class="form-grid" data-op="'+op+'" data-version="'+bd().version+'" data-id="'+esc(x.id)+'" data-key="'+esc(key)+'">'+fields+'<div class="span2 bd-actions">'+submitBtn(save)+button('Cancel','close')+'</div></form>')
}
function bdView(x){
 if(x.kind!=='work')return modalOpen('Family board',bdPost(x));
 const editable=!['In review','Approved'].includes(x.status),canManage=bdParent()||!x.review;
 let actions='';
 if(editable){
  if(x.status!=='In progress')actions+=bdButton('Start','start',x.id);
  actions+=bdButton(x.review?'Submit for review':'Complete','submit',x.id,'primary');
  if(canManage)actions+=bdButton('Edit','work',x.id)+bdButton('Archive','archive',x.id,'subtle')
 }
 if(x.status==='In review'&&bdParent())actions+=bdButton('Approve','approve',x.id,'primary')+bdButton('Request changes','return',x.id);
 if(x.status==='Approved'&&x.reward&&!x.paidOn&&bdParent())actions+=bdButton('Record payout','pay',x.id,'primary');
 modalOpen('Responsibility','<div class="bd-detail">'+bdPill(x.status)+'<h2>'+esc(x.title)+'</h2>'+bdText(bdName(x)+' · '+x.category+' · '+bdWhen(x))+bdHint(x.repeat+' · '+x.minutes+' min'+(x.points?' · '+x.points+' points':'')+(x.reward?' · '+finAmt(x.reward)+(x.paidOn?' recorded':' reward'):'')+(x.review?' · Adult review':''))+bdText(x.note)+(x.feedback?'<div class="notice">'+esc(x.feedback)+'</div>':'')+(x.finished?bdHint('Completed '+formatDate(x.finished)+' · '+x.reviewedBy):'')+'<div class="bd-actions">'+actions+'</div></div>')
}
async function bdSend(payload,version){
 try{await api('board','POST',payload,version)}
 catch(e){if(/changed on another device/i.test(e.message)){modal.innerHTML='';await refresh()}throw e}
 modal.innerHTML='';await refresh();toast(payload.action==='pay'?'Payment recorded in Expenses.':payload.action==='vote'?'Vote saved.':'Board updated.')
}
async function bdSubmit(form,fd,v){
 const {op,id,key,version}=form.dataset;
 if(id)v.id=id;
 if(op==='pay')v.confirm=bdItem(id).reward;
 await bdSend({...v,action:op},version);
 if(op==='focus'&&key==='timer'){bdReset();draw()}
}
async function bdAction(a,el){
 const {id,key,version}=el.dataset,x=id&&bdItem(id);
 if(a==='tab'){bdTab=id;draw();return}
 if(a==='clear'){bdWho=bdFilter=bdType=bdSearch='';bdFilter='Open';draw();return}
 if(a==='week'){bdWeek=id==='0'?0:bdWeek+Number(id);draw();return}
 if(a==='print')return window.print();
 if(a==='length'||a==='reset'){bdReset(a==='length'?Number(id):undefined);draw();return}
 if(a==='timer')return bdToggle();
 if(a==='view'){if(!x)throw Error('Refresh the board to view this item.');return bdView(x)}
 if(['vote','submit','start','approve'].includes(a)){
  if(saving)return;
  saving=true;try{await bdSend({action:a,id,choice:key},version)}finally{saving=false}return
 }
 bdForm(a,x,key)
}
