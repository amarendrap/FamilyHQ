const boardKinds=['Chore','Homework','Exam','Habit','Photography','Screen time','Permission slip','Appointment','Pickup','Meeting'];
const boardRepeats=['Once','Daily','Weekdays','Weekly','Monthly'];
const boardPublic=['Thanks','Memory','Goal','Challenge','Poll','Meeting'];
const boardStates=['To do','In progress','In review','Changes requested','Approved'];
const boardMoods=['Going well','Mixed week','Need support'];
function boardMonday(date){
 const d=new Date(date+'T12:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10)
}
