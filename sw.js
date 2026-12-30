const root=self.registration.scope;
const prefix='church-connect:'+root+':';
const version=prefix+'4';
const files=['offline.html','church-connect-180.png','church-connect-192.png','church-connect-512.png','manifest.webmanifest','welcome.css','sunrise.svg','pwa.js','content.js','accounts.js','welcome.js','members.js','feed.js','supabase.min.js','supabase-config.js','admin.js','admin.css'];
const url=file=>new URL(file,root).href;
const assets=new Set(files.map(url));
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(version);
 await cache.addAll(files.map(f=>new Request(url(f),{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method!=='GET'||!r.url.startsWith(root))return;
 if(r.mode==='navigate'){
   e.respondWith(fetch(r).catch(()=>caches.match(url('offline.html'),{cacheName:version})));
 }else if(assets.has(r.url)){
   e.respondWith(fetch(r).catch(()=>caches.match(r,{cacheName:version})));
 }
});
self.addEventListener('push',e=>{
 let kind='';
 try{kind=e.data.json().kind}catch{}
 const messages=new Map([['News','A church announcement is available.'],['Devotions','Your daily devotion is ready.'],['Activities','A new event is available.'],['Sermons','A new sermon is available.'],['Reminder','An event is coming up. Open Church Connect for details.'],['Test','Push notifications are working on this device.']]);
 e.waitUntil(self.registration.showNotification('Church Connect',{body:messages.get(kind)||'You have a new church message.',icon:url('church-connect-192.png'),tag:'church-connect-'+kind}));
});
self.addEventListener('notificationclick',e=>{
 e.notification.close();
 const target=url('community.html#Notifications');
 e.waitUntil((async()=>{
   for(const tab of await self.clients.matchAll({type:'window'})){
     if(tab.url===target)return tab.focus();
   }
   return self.clients.openWindow(target);
 })());
});
