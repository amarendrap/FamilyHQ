// Never intercept requests or cache private records. This worker displays foreground notices.
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const home=list.find(w=>new URL(w.url).pathname==='/');
  if(home){await home.focus();home.postMessage('open-reminders')}
  else await self.clients.openWindow('/#reminders')
 })())
})
