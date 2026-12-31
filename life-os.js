// Shared role-safe catalog. Store only stable tool IDs, never records or labels.
const loModes=['Today','This week','Long term'];
const loGroups=['Plan & focus','Family & home','Goals & review','Money & wellbeing','Assistant & settings'];
const loDefaultPins=['myday','action-planner','week','weekly-review','assistant','automations'];
const loTools=[
 ['myday','My day',0,'Daily personal tasks, habits and priorities','dashboard'],
 ['today','Today’s agenda',0,'Shared appointments and open plans','calendar'],
 ['task-center','Task center',0,'Organize personal work and status','routines'],
 ['action-planner','Action planner',0,'Create a reviewed focus plan','assistant'],
 ['coach','Personal coach',0,'Focus actions and accountability','assistant'],
 ['habits','Habits & routines',0,'Personal check-ins and consistency','routines'],
 ['week','Family week',0,'Shared weekly schedule','week'],
 ['calendar','Calendar',0,'Monthly view and event tools','calendar'],
 ['board','Family board',1,'Shared responsibilities and approval','board'],
 ['family','Family plans',1,'School, occasions and group plans','family'],
 ['kitchen','Kitchen',1,'Meals, recipes and pantry','meals'],
 ['groceries','Groceries',1,'Shared shopping list','groceries'],
 ['education','Education',1,'School activities and assignments','education'],
 ['celebrations','Celebrations',1,'Birthdays and events','celebrations'],
 ['chores','Chore chart',1,'Repeating chores and rotation','chores'],
 ['home-reset','Home & life reset',1,'Household reset checklists','home'],
 ['journey','Travel planner',1,'Trips, packing and fare checks','trips'],
 ['care','Home & garage',1,'Maintenance, inventory and vehicles','home','adult'],
 ['india','India fare alerts',1,'Review the existing India fare watch','trips','admin'],
 ['executive','Executive dashboard',2,'Personal performance and household indicators','reports'],
 ['life-review','Weekly life review',2,'Private reflections, four-week trends and next steps','reports'],
 ['weekly-review','Weekly review & alerts',2,'Last completed week and upcoming obligations','calendar'],
 ['career','Career & learning',2,'Professional goals and study time','education'],
 ['family-goals','Family goals & performance',2,'Shared targets, milestones and aggregate progress','family'],
 ['life-goals','Life goals',2,'Annual plans and quarterly milestones','routines'],
 ['reports','Reports',2,'Review recorded family progress','reports'],
 ['finance','Family finances',3,'Recorded spending, budgets and payments','finance','adult'],
 ['health','My health',3,'Private health journal and reminders','health','adult'],
 ['documents','Family documents',3,'Vault and renewals','documents','adult'],
 ['assistant','Family assistant',4,'Planning guidance and private drafts','assistant'],
 ['workflows','Family workflows',4,'Recurring workflow templates and private draft approvals','routines'],
 ['automations','Reminders & integrations',4,'Alerts, calendar imports and device settings','bell'],
 ['drafts','My drafts',4,'Review proposed assistant plans','drafts'],
 ['security','Security Centre',4,'Privacy and access controls','shield','adult'],
 ['recovery','Backup & recovery',4,'Backup and restore review','recovery','admin'],
 ['settings','Settings & members',4,'Preferences and household roles','settings']
];
function loRole(role){return ['admin','adult','member'].includes(role)}
function loToolRole(t,role){return loRole(role)&&(!t[5]||t[5]==='adult'&&['adult','admin'].includes(role)||t[5]==='admin'&&role==='admin')}
function loFilterTools(list,group,query){
 const q=String(query||'').trim().toLowerCase();
 return list.filter(t=>(q||group==='All'||loGroups[t[2]]===group)&&(!q||(t[1]+' '+t[3]+' '+loGroups[t[2]]).toLowerCase().includes(q)));
}
function loUniquePriorities(rows,mode){
 const order=['Overdue','Today','Review now','Next 7 days','Days 8–30'],limit=mode==='Today'?3:mode==='This week'?4:5;
 const seen=new Set();
 return rows.filter(r=>order.indexOf(r.label)>=0&&order.indexOf(r.label)<limit).sort((a,b)=>order.indexOf(a.label)-order.indexOf(b.label)||b.count-a.count||a.title.localeCompare(b.title)).filter(r=>{if(seen.has(r.route))return false;seen.add(r.route);return true}).slice(0,5)
}
