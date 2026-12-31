// A week uses the household's calendar dates, including at DST and year boundaries.
function pdMonday(s){
 const t=new Date(s+'T12:00Z');
 t.setUTCDate(t.getUTCDate()-(t.getUTCDay()+6)%7);
 return t.toISOString().slice(0,10)
}
const pdDefaults=()=>({cups:8,habits:['Move 30 min','Read 20 min','No phone after 10','Skincare','Sleep by 11'],care:['Take a real break','Eat something green','Do something for me']});
const pdSuggestions=[['Morning routine',30],['Plan the day',10],['Focus time',60],['Lunch & a walk',45],['Quick tidy-up',15],['Read a book',20],['Plan tomorrow',5]];
