let calCandidates=[],calIncoming=[],calSkipped=0;
const calDate=d=>d.replaceAll('-','');
const calStamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z/,'Z');
const calZoned=(millis,zone)=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone}).format(new Date(millis)).replace(' ','T');
function calInstant(d,t,zone){
 const wall=d+'T'+t,expected=Date.parse(wall+'Z');
 let ts=expected;
 for(let i=0;i<4;i++){
  const shown=calZoned(ts,zone);if(shown===wall)return ts;
  ts+=expected-Date.parse(shown+'Z')
 }
 throw Error('This local time does not exist. Review daylight saving time.')
}
function calFold(s){
 let n=0,out='';
 for(const c of s){
  const bytes=c.codePointAt(0),add=bytes<128?1:bytes<2048?2:bytes<65536?3:4;
  if(n+add>75){out+='\r\n ';n=1}
  out+=c;n+=add
 }
 return out
}
const calSafe=s=>icsEsc(String(s).replace(/[\u0000-\u001f\u007f]+/g,' ').trim());
function calFile(rows,lead,showTitles=false,brief=false){
 const ls=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Family HQ//Calendar 5.0//EN','CALSCALE:GREGORIAN','X-WR-CALNAME:Family HQ'];
 const toronto=brief&&rmZone()==='America/Toronto';
 if(toronto)ls.push('BEGIN:VTIMEZONE','TZID:America/Toronto','BEGIN:DAYLIGHT','DTSTART:20070311T020000','TZOFFSETFROM:-0500','TZOFFSETTO:-0400','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU','END:DAYLIGHT','BEGIN:STANDARD','DTSTART:20071104T020000','TZOFFSETFROM:-0400','TZOFFSETTO:-0500','RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU','END:STANDARD','END:VTIMEZONE');
 for(const r of rows){
  if(!r.due||done(r)||noShare(r.module)||isBill(r.module)||r.module==='finance'||r.privateEvent)continue;
  const timed=!!r.time||brief;
  const uid=String(r.id).replace(/[^A-Za-z0-9-]/g,'-');
  const duration=Math.min(1440,Math.max(1,Number(r.duration)||30));
  ls.push('BEGIN:VEVENT','UID:'+uid+(brief?'':'-'+calDate(r.due))+'@familyhq','DTSTAMP:'+calStamp(Date.now()),'CLASS:PRIVATE','SUMMARY:'+calSafe(showTitles?r.title:'Family HQ reminder'));
  if(brief){
   ls.push((toronto?'DTSTART;TZID=America/Toronto:':'DTSTART:')+calDate(r.due)+'T'+(r.time||'09:00').replace(':','')+'00','DURATION:PT10M','RRULE:FREQ=WEEKLY;BYDAY='+r.days.join(','),'URL:'+location.origin+'/#briefings')
  }else if(timed){
   ls.push('DTSTART:'+calStamp(calInstant(r.due,r.time,rmZone())),'DURATION:PT'+duration+'M')
  }else ls.push('DTSTART;VALUE=DATE:'+calDate(r.due),'DTEND;VALUE=DATE:'+calDate(dayPlus(r.due,1)));
  if(lead!=='off'){
   const trigger=timed?(Number(lead)?'-PT'+Number(lead)+'M':'PT0M'):'PT9H';
   ls.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:'+trigger,'DESCRIPTION:Family HQ reminder','END:VALARM')
  }
  ls.push('END:VEVENT')
 }
 return ls.concat('END:VCALENDAR','').map(calFold).join('\r\n')
}
const calDays=['MO','TU','WE','TH','FR','SA','SU'];
function calBriefItems(p=rmPrefs(),start=today()){
 const out=[];
 function include(id,title,time,days){
  let due=start;
  for(let i=0;i<7&&!days.includes(calDays[asDow(due)]);i++)due=dayPlus(due,1);
  out.push({id,title,time,due,days})
 }
 if(p.daily)include('hq-morning','Family HQ · Morning briefing',p.morning,calDays);
 if(p.nightly)include('hq-evening','Family HQ · Evening briefing',p.evening,p.sunday?calDays.slice(0,6):calDays);
 if(p.sunday)include('hq-sunday','Family HQ · Sunday review',p.evening,['SU']);
 return out
}
function calBriefOptions(){
 const rows=calBriefItems();
 if(!rows.length)return toast('Turn on at least one briefing in Preferences.');
 modalOpen('Add briefing alarms',rmTip('Choose one method. Your real plans stay in Family HQ. Only the briefing label, schedule and private app link appear in the calendar.')+
 '<h3>Apple or Google Calendar</h3>'+rmTip('Download all enabled briefings and import once. '+(rmZone()==='America/Toronto'?'Alarms follow Toronto time.':'Alarms follow the local time on your calendar.'))+
 rmControls(rmBtn('Download briefing .ics','cal-brief','','primary'))+'<div class="divider"></div><h3>Open in Google Calendar</h3>'+
 rmTip('Or open one event at a time. Confirm the repeat pattern and notification in Google Calendar before saving.')+
 rows.map(r=>asLine(r.title,twelve(r.time)+' · '+r.days.join(', '),rmBtn('Open in Google','cal-google',r.id))).join(''))
}
function calGoogle(r){
 const start=calInstant(r.due,r.time,rmZone());
 const p=new URLSearchParams({action:'TEMPLATE',text:r.title,dates:calStamp(start)+'/'+calStamp(start+600000),ctz:rmZone(),recur:'RRULE:FREQ=WEEKLY;BYDAY='+r.days.join(','),details:location.origin+'/#briefings'});
 return 'https://calendar.google.com/calendar/render?'+p.toString()
}
function calBriefDownload(){
 const rows=calBriefItems();
 if(!rows.length)return toast('Turn on at least one briefing in Preferences.');
 downloadFile('Family-HQ-briefings.ics',calFile(rows,0,true,true),'text/calendar;charset=utf-8');toast('Import the calendar file and confirm its alerts.')
}
// Provider handoffs are local and explicit; no credentials or background sync.
const calHandoffAllowed=r=>!!r.due&&!done(r)&&!r.privateEvent&&['schedule','routines','education','celebrations'].includes(r.module);
function calSafeGoogle(r,showTitle=false){
 if(!calHandoffAllowed(r))throw Error('This event is not eligible for external sharing.');
 const start=r.time?calInstant(r.due,r.time,rmZone()):null;
 const dates=r.time?calStamp(start)+'/'+calStamp(start+Math.min(1440,Math.max(1,Number(r.duration)||30))*60000):calDate(r.due)+'/'+calDate(dayPlus(r.due,1));
 return 'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:showTitle?r.title:'Family HQ reminder',dates,ctz:rmZone()}).toString()
}
function calNoteLines(source){
 const rows=[],seen=new Set();
 for(let line of source.split(/\r?\n/)){
  line=line.trim();
  if(!line||/^#{1,6}\s|^\s*[-*_]{3,}\s*$|^[-*+]\s+\[[xX]\]|^☑|^✅/.test(line))continue;
  line=line.replace(/^[-*+]\s+\[ \]\s*|^☐\s*|^[-*+•]\s+|^\d+\.\s+/,'').replace(/\*\*|__/g,'').trim();
  if(!line)continue;
  const parsed=paParse(line)[0];
  if(!parsed)continue;
  const r={...parsed};
  if(!r.due&&!r.time&&r.title==='Review notice')r.title=paClean(line)||'Review note';
  if(!r.due&&!r.time&&r.note==='No clear event found. Edit this to-do.')r.title=paClean(line)||'Review note';
  r.note=[r.note,!r.due?'Choose a date before saving':''].filter(Boolean).join(' · ');
  const key=[r.module,fpPerson(r.title),r.due,r.time].join('|');
  if(seen.has(key))continue;
  seen.add(key);rows.push(r)
 }
 return rows
}
function calNoteImport(){
 if(!asEdit())return;
 modalOpen('Import from Apple Notes',rmForm('note-import',`<div class="span2">${rmTip('In Apple Notes, copy a note or export it as Markdown from Share. Paste the text or choose a .md or .txt file (up to 12 KB). Completed checkboxes and headings are skipped. Review inferred dates and titles before saving.')}</div>
 <label class="labelled span2">Choose a note file (optional)<input type="file" name="noteFile" accept=".md,.markdown,.txt,text/plain,text/markdown"></label>
 ${parea('noteText','Or paste note text','',8,'maxlength="12000" placeholder=" - Book car service on 2027-01-15 at 9 am"')}
 <div class="span2">${rmTip('Only selected planning fields are saved. The original note stays on this device. Do not include passwords, confidential documents or health information.')}</div>`,'Review note items'))
}
function calHandoff(kind){
 modalOpen(kind==='notes'?'Export to Apple Notes':'Add to Google Calendar',rmForm('handoff',pfield('start','Starting on',today(),'date','required')+pselect('range','Range',['7 days','14 days','30 days','90 days'],'7 days')+
 `<input type="hidden" name="kind" value="${kind}"><div class="span2">${rmCheck('titles','Include titles in the external app (otherwise use generic labels)')}${rmTip('Only eligible schedules, routines, education and celebrations are included. No descriptions, amounts, guests or locations. Review each occurrence before sharing.')}</div>`,'Preview plans'))
}
function calHandoffReview(v){
 if(!['notes','google'].includes(v.kind))throw Error('Choose an integration.');
 calCandidates=calOptions({start:v.start,range:v.range,personal:false}).filter(calHandoffAllowed);
 const show=v.titles?'yes':'no';
 const rows=calCandidates.map((r,i)=>asLine(r.title,dateLabel(r.due)+(r.time?' · '+twelve(r.time):''),v.kind==='google'?rmBtn('Open in Google','cal-handoff-google',i+'|'+show):rmCheck('pick','Include',false,`value="${i}"`))).join('');
 modalOpen(v.kind==='notes'?'Review Apple Notes export':'Review Google Calendar events',
 rmTip(show==='yes'?'Event titles will be included.':'External entries will be named “Family HQ reminder”.')+
 (v.kind==='google'?rmTip('Each button opens a prefilled event in Google Calendar. Check the account, event visibility and notification before pressing Save. Repeated occurrences are separate events.')+(rows||rmTip('No eligible plans.')):
 rmForm('notes-export',`<input type="hidden" name="titles" value="${show}"><div class="span2">${rmControls(rmBtn('All','cal-all'),rmBtn('None','cal-none'))}<div class="rm-scroll">${rows||rmTip('No eligible plans.')}</div></div>`,'Prepare note')))
}
function calNoteMarkdown(rows,showTitle){
 const safe=x=>String(x).replace(/[\r\n\u0000-\u001f\u007f]/g,' ').trim();
 return '# Family HQ plans\n\n'+rows.map(r=>'- [ ] '+(showTitle?safe(r.title):'Family HQ reminder')+' — '+r.due+(r.time?' at '+r.time:'')).join('\n')+'\n'
}
function calNotePreview(body){
 modalOpen('Save in Apple Notes',rmTip('Copy the checklist into a new note, download the Markdown file, or use the device share sheet if available. Choose Notes in the share sheet. Nothing is saved to Apple Notes automatically.')+
 `<label class="labelled">Note preview<textarea id="cal-note-output" rows="9" readonly>${esc(body)}</textarea></label>`+
 rmControls(rmBtn('Copy note','cal-note-copy'),rmBtn('Download Markdown','cal-note-download'),typeof navigator.share==='function'?rmBtn('Share to Notes','cal-note-share','','primary'):'')+
 '<p class="small"><a href="https://www.icloud.com/notes/" target="_blank" rel="noopener noreferrer">Open iCloud Notes</a></p>')
}
function calPage(){
 const workflowCount=wfList().filter(w=>w.enabled&&w.frequency!=='Manual').length;
 return `<div class="rm-grid"><div class="rm-stack"><section class="card">${rmTitle('Apple Notes & Google Calendar',lineIcon('calendar',24))}
 <h3>Apple Notes</h3>${rmTip('Bring checklists and Markdown notes into Family HQ as reviewable draft plans. Send selected Family HQ dates back as a checklist.')}${rmControls(asEdit()?rmBtn('Import from Apple Notes','cal-note-import','','primary'):'',rmBtn('Export to Apple Notes','cal-note-export'))}
 <div class="divider"></div><h3>Google Calendar</h3>${rmTip('Open prefilled events in Google Calendar or transfer a calendar file. Your Google account stays separate; no background sync is active.')}${rmControls(rmBtn('Add to Google Calendar','cal-google-export','','primary'),writable('schedule')?rmBtn('Import calendar','cal-import'):'')}<p class="small"><a href="https://calendar.google.com/" target="_blank" rel="noopener noreferrer">Open Google Calendar</a></p>
 </section><section class="card">${rmTitle('Workflow calendar alarms',lineIcon('calendar',24))}
 ${rmTip(workflowCount?workflowCount+' enabled scheduled workflow'+(workflowCount===1?'':'s')+' available for calendar reminders.':'Create a scheduled workflow to prepare calendar reminders.')}
 ${rmControls(workflowCount?wfBtn('Preview workflow alarms','calendar','','primary'):'',wfAllowed()?rmNav('Manage workflows','Workflows'):'')}
 ${rmTip('Apple Calendar and Google Calendar: reviewed file export only. Alarms use the household timezone and do not run workflows while Family HQ is closed.')}
 </section><section class="card">${rmTitle('Add calendar alarms',lineIcon('calendar',24))}
 ${rmTip('Choose which dates to take to Apple Calendar or Google Calendar. Repeating activities become individual dates within your range.')}
 <div class="rm-pair">${rmBtn('Choose events','cal-choose','','primary')}${rmBtn('Briefing alarms','digest')}</div>
 ${rmTip('No account connection required. Calendar apps schedule the alarms after import. Confirm their alert settings.')}
 </section><section class="card">${rmTitle('Bring events into Family HQ')}
 ${writable('schedule')?`${rmTip('Export an .ics file from your calendar. Review new or changed events before sharing them with your household.')}
 ${rmBtn('Import calendar','cal-import','','subtle')}${rmTip('Files are read on this device. Only approved titles, dates, times, durations, supported repeats and a hashed event identifier are saved.')}`:rmTip('An editor can import events into the family calendar.')}
 </section><section class="card">${rmTitle('Keep calendars up to date')}
 ${rmTip('File transfers are manual. Import a fresh file to review changed events. Removed events stay in Family HQ until you remove them. For exports, use a separate calendar and replace old copies to avoid duplicate alerts.')}
 ${rmControls(pnav('Family calendar','calendar'),pnav('Family week','week'))}</section></div>
 <aside class="rm-stack"><section class="card">${rmTitle('Set up your calendar')}
 <h3>Apple Calendar</h3>${rmTip('On Mac, choose File › Import and select the .ics file. Choose a dedicated calendar in iCloud to see events on your other Apple devices.')}
 <h3>Google Calendar</h3>${rmTip('On a computer, open Settings › Import & export. Select your .ics file, choose a calendar and import. Check event notifications after import.')}
 <h3>Alexa</h3>${rmTip('Link your calendar in the Alexa app. Review which calendars can be announced on shared speakers.')}
 ${rmNav('Alexa setup','Alexa')}</section>
 <section class="as-private"><h3>Keep details private</h3>${rmTip('Alarm exports omit bills, finances, health, vault records, locations, notes and guest details. Event names are hidden unless you include them.')}</section></aside></div>`
}
function calChoose(){
 modalOpen('Choose calendar events',rmForm('calendar',pfield('start','Starting on',today(),'date','required')+
 pselect('range','Range',['7 days','14 days','30 days','90 days'],'7 days')+
 pselect('lead','Alert for timed events',['At the start','10 minutes before','30 minutes before','60 minutes before','No alarms'],'10 minutes before',true)+
 `<div class="span2">${rmCheck('titles','Include event titles in the file')}${rmCheck('personal','Only me and unassigned events',rmPrefs().personal)}
 ${rmTip('All-day alarms request 9 am on the event day. Your calendar decides whether imported alarms are enabled.')}</div>`,'Preview events'))
}
function calOptions(v){
 const set=[],name=fpPerson(memberName()),source=state.records.concat(fpEvents()).filter(x=>x.due&&!noShare(x.module)&&!isBill(x.module)&&!x.privateEvent&&!done(x));
 for(let i=0;i<parseInt(v.range);i++){
  const d=dayPlus(v.start,i);
  for(const x of source){
   const r=projection(x,d);
   if(!r||v.personal&&r.assignee&&fpPerson(r.assignee)!==name)continue;
   set.push(r);
   if(set.length>600)throw Error('More than 600 events. Choose a shorter range.')
  }
 }
 return sorted(set)
}
function calChooseRows(v){
 calCandidates=calOptions(v);
 const lead=v.lead==='No alarms'?'off':String(parseInt(v.lead)||0);
 modalOpen('Review calendar export',rmForm('download',`<div class="span2">${rmTip(v.titles?'Selected titles will appear in your calendar.':'Titles will appear as “Family HQ reminder”. Dates and times will be visible.')}
 <input type="hidden" name="lead" value="${lead}"><input type="hidden" name="titles" value="${v.titles?'yes':'no'}">
 ${rmControls(rmBtn('All','cal-all'),rmBtn('None','cal-none'))}<div class="rm-scroll">${calCandidates.map((r,i)=>rmCheck('pick',`${r.title} · ${dateLabel(r.due)} ${twelve(r.time)}`,true,`value="${i}"`)).join('')||rmTip('No eligible plans in that period.')}</div></div>`,'Download .ics','',rmBtn('Change options','cal-choose')))
}
function calImport(){
 modalOpen('Import calendar',rmForm('file',`<label class="labelled span2">Apple or Google calendar file<input type="file" name="calendar" required accept=".ics,text/calendar"></label>
 <div class="span2">${rmTip('Use an .ics file up to 2 MB with up to 500 events. Unzip Google downloads first. Private, cancelled, multi-day all-day events and complex recurrence rules are skipped.')}
 ${rmTip('Timed events convert to '+rmZone()+'. Times with no time zone are treated as household time.')}</div>`,'Read file'))
}
function calParseDate(p){
 const m=p?.value.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(?:\d\d)?(Z)?)?$/);
 if(!m)throw Error('Bad date');
 const due=m[1]+'-'+m[2]+'-'+m[3],time=m[4]?m[4]+':'+m[5]:'';
 if(due<'1900-01-01'||due>'2200-12-31'||!Number.isFinite(Date.parse(due))||new Date(due).toISOString().slice(0,10)!==due)throw Error('Bad date');
 if(!time)return {due,time,ts:Date.parse(due)};
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Bad time');
 const zone=m[6]?'UTC':p.zone||rmZone(),ts=calInstant(due,time,zone);
 const stamp=calZoned(ts,rmZone());
 return {due:stamp.slice(0,10),time:stamp.slice(11,16),ts,zone}
}
function calEvent(block){
 const fields=Object.create(null);let alarm=false;
 for(const s of block){
  if(s==='BEGIN:VALARM'){alarm=true;continue}
  if(s==='END:VALARM'){alarm=false;continue}
  if(alarm)continue;
  const at=s.indexOf(':');if(at<1)continue;
  const label=s.slice(0,at),key=label.split(';')[0].toUpperCase();
  fields[key]={value:s.slice(at+1),zone:label.match(/;TZID="?([^";]+)"?/i)?.[1]}
 }
 const val=k=>fields[k]?.value||'';
 if(!val('UID')||/@familyhq$/i.test(val('UID'))||/^(?:PRIVATE|CONFIDENTIAL)$/i.test(val('CLASS'))||/^CANCELLED$/i.test(val('STATUS'))||fields.EXDATE||fields.RDATE||fields['RECURRENCE-ID'])return;
 const title=val('SUMMARY').replace(/\\([Nn,;\\])/g,(_,ch)=>/[nN]/.test(ch)?' ':ch).trim();
 if(!title||title.length>160)return;
 const a=calParseDate(fields.DTSTART);
 let duration='',repeat='None';
 if(fields.DTEND){
  const b=calParseDate(fields.DTEND);
  const length=(b.ts-a.ts)/60000;
  if(!!a.time!==!!b.time||length<=0||length>1440||!a.time&&length!==1440)return;
  if(a.time)duration=String(length)
 }else if(fields.DURATION){
  const m=val('DURATION').match(/^PT(?:(\d+)H)?(?:(\d+)M)?$/);
  if(!m||!a.time)return;
  const n=Number(m[1]||0)*60+Number(m[2]||0);if(!n||n>1440)return;duration=String(n)
 }
 if(fields.RRULE){
  const rule=val('RRULE').toUpperCase().replace(/;INTERVAL=1(?=;|$)/,'');
  if(!/^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)$/.test(rule)||a.time&&a.zone!==rmZone())return;
  repeat=rule[5]+rule.slice(6).toLowerCase();
  if(repeat==='Monthly'&&+a.due.slice(8)>28||repeat==='Yearly'&&a.due.endsWith('-02-29'))return
 }
 return {title,due:a.due,time:a.time,repeat,duration,uid:val('UID')}
}
async function calRead(text){
 const lines=text.replace(/\r\n?/g,'\n').replace(/\n[ \t]/g,'').split('\n');
 if(!lines.some(x=>x.trim()==='BEGIN:VCALENDAR'))throw Error('Choose an iCalendar (.ics) file.');
 let group=null,skipped=0,total=0;
 const events=[],seen=new Set(),ids=new Map(),repeated=new Set();
 for(const line of lines){
  if(line==='BEGIN:VEVENT'){group=[];if(++total>500)throw Error('Choose a file with up to 500 events.');continue}
  if(!group)continue;
  if(line!=='END:VEVENT'){group.push(line);continue}
  const raw=group.find(s=>/^UID[;:]/i.test(s))?.split(':').slice(1).join(':');
  if(ids.has(raw))repeated.add(raw);
  ids.set(raw,true);
  try{const item=calEvent(group);if(item)events.push(item);else skipped++}catch{skipped++}
  group=null
 }
 if(group||!lines.some(x=>x.trim()==='END:VCALENDAR'))throw Error('The file looks incomplete.');
 const results=[];
 for(const item of events){
  const {uid,...r}=item;
  if(repeated.has(uid)){skipped++;continue}
  const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid))),b=>b.toString(16).padStart(2,'0')).join('');
  const before=state.records.find(x=>x.module==='schedule'&&x.calendarKey===key);
  const match=x=>x.module==='schedule'&&x.due===r.due&&(x.time||'')===r.time&&fpPerson(x.title)===fpPerson(r.title);
  if(before&&(done(before)||Object.keys(r).every(k=>(before[k]||'')===r[k]))||state.records.some(x=>x!==before&&match(x))||seen.has(key)){skipped++;continue}
  seen.add(key);
  results.push({...r,key,version:before?.updatedAt||'',before})
 }
 return {results,skipped}
}
function calReview(){
 const line=r=>[r.title,dateLabel(r.due),r.time&&twelve(r.time),r.duration&&r.duration+' min',r.repeat!=='None'&&r.repeat].filter(Boolean).join(' · ');
 const body=calIncoming.map((r,i)=>`<div class="rm-change">${rmCheck('pick',(r.before?'Update · ':'Add · ')+line(r),false,`value="${i}"`)}${r.before?rmTip('Currently '+line(r.before)):''}</div>`).join('');
 modalOpen('Review calendar import',rmForm('accept',`<div class="span2">${rmTip(calIncoming.length+' available · '+calSkipped+' skipped or already included. Choose up to 35 at a time. Selected events are visible to your household. Nothing is removed.')}
 ${rmTip('A changed event can replace the local title and timing. Review the current details before selecting it.')}<div class="rm-scroll">${body||rmTip('No changes to import.')}</div></div>`,'Save selected events','',rmBtn('Choose another file','cal-import')))
}
function calAction(a,el){
 switch(a){
 case 'choose':return calChoose();
 case 'note-import':return calNoteImport();
 case 'note-export':return calHandoff('notes');
 case 'google-export':return calHandoff('google');
 case 'handoff-google':{
  const [i,show]=el.dataset.key.split('|'),r=calCandidates[Number(i)];
  if(!r)throw Error('Review events first.');
  window.open(calSafeGoogle(r,show==='yes'),'_blank','noopener,noreferrer');return
 }
 case 'note-copy':case 'note-download':case 'note-share':{
  const field=document.getElementById('cal-note-output');if(!field)throw Error('Prepare a note first.');
  if(a==='note-copy'){if(!navigator.clipboard?.writeText){field.select();return toast('Select and copy the note manually.')}return navigator.clipboard.writeText(field.value).then(()=>toast('Copied. Paste in Apple Notes.')).catch(()=>{field.select();toast('Select and copy the note manually.')})}
  if(a==='note-download')return downloadFile('Family-HQ-plans-'+today()+'.md',field.value,'text/markdown;charset=utf-8');
  if(a==='note-share'&&navigator.share)return navigator.share({title:'Family HQ plans',text:field.value}).catch(e=>{if(e.name!=='AbortError')toast('Sharing failed. Copy or download instead.')});
  return
 }
 case 'brief':return calBriefDownload();
 case 'google':{
  const r=calBriefItems().find(x=>x.id===el.dataset.key);if(!r)throw Error('Choose a briefing first.');
  window.open(calGoogle(r),'_blank','noopener,noreferrer');return
 }
 case 'import':return calImport();
 case 'all':case 'none':for(const x of el.closest('form').querySelectorAll('[name="pick"]'))x.checked=a==='all';return
 }
}
async function calSubmit(form,fd,v){
 const picks=fd.getAll('pick').map(Number);
 switch(form.id){
 case 'rm-calendar':return calChooseRows(v);
 case 'rm-handoff':return calHandoffReview(v);
 case 'rm-notes-export':{
  if(!picks.length)throw Error('Select at least one plan.');
  const rows=picks.map(i=>calCandidates[i]).filter(r=>r&&calHandoffAllowed(r));
  if(!rows.length)throw Error('Review plans first.');
  return calNotePreview(calNoteMarkdown(rows,v.titles==='yes'))
 }
 case 'rm-note-import':{
  if(!asEdit())throw Error('An editor can import notes.');
  const file=fd.get('noteFile');if(file?.size>12000)throw Error('Choose a note file up to 12 KB.');
  const source=String(v.noteText||'').trim()||(file?.size?await file.text():'');
  if(!form.isConnected)return;
  if(!source.trim()||source.length>12000)throw Error('Paste or choose a note up to 12,000 characters.');
  const items=calNoteLines(source);
  if(!items.length)throw Error('No incomplete items found. Choose another note.');
  return paReview(items,'Review Apple Notes items')
 }
 case 'rm-download':{
  if(!picks.length)throw Error('Select a calendar event.');
  const output=calFile(picks.map(i=>calCandidates[i]),v.lead,v.titles==='yes');
  downloadFile('Family-HQ-'+today()+'.ics',output,'text/calendar;charset=utf-8');
  modal.innerHTML='';calCandidates=[];toast('Import your file and check the calendar alerts.');return
 }
 case 'rm-file':{
  const file=fd.get('calendar');if(!file?.size||file.size>2*1024*1024)throw Error('Select an .ics file up to 2 MB.');
  const res=await calRead(await file.text());
  if(!form.isConnected)return;
  calIncoming=res.results;calSkipped=res.skipped;calReview();return
 }
 case 'rm-accept':{
  if(!picks.length||picks.length>35)throw Error('Select 1–35 updates to share.');
  const events=picks.map(i=>{const {before,...event}=calIncoming[i];return event});
  const s=await api('reminders','POST',{action:'calendar',events});
  calIncoming=[];modal.innerHTML='';await refresh();
  toast(s.added+' added · '+s.updated+' updated · '+s.skipped+' skipped');return
 }
 }
}
