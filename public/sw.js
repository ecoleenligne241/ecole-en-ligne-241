const CACHE_NAME="web-school-241-shell-v40-messaging-permissions";
const APP_SHELL=["./","./index.html","./manifest.webmanifest","./app-icon.svg","./app-icon-192.svg","./app-icon-512.svg"];
self.addEventListener("message",event=>{if(event.data&&event.data.type==="SKIP_WAITING")self.skipWaiting()});
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("web-school-241-")&&key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==self.location.origin)return;
 if(request.mode==="navigate"){event.respondWith(fetch(request).then(response=>{const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put("./index.html",copy));return response}).catch(()=>caches.match("./index.html")));return}
 if(APP_SHELL.some(path=>new URL(path,self.location.href).pathname===url.pathname)){event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy))}return response})));return}
});
self.addEventListener("push",event=>{let data={};try{data=event.data?event.data.json():{}}catch(_){data={body:event.data?event.data.text():"Nouvelle notification"}};event.waitUntil(self.registration.showNotification(data.title||"Web School 241",{body:data.body||data.message||"Vous avez une nouvelle notification.",icon:"./app-icon.svg",badge:"./app-icon.svg",data:{url:data.url||"./"}}))});
self.addEventListener("notificationclick",event=>{event.notification.close();const target=event.notification.data&&event.notification.data.url||"./";event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{for(const client of list){if("focus" in client)return client.focus().then(()=>client.navigate(target))}return clients.openWindow?clients.openWindow(target):undefined}))});

// Déploiement de rétablissement d'urgence : conserver la version stable précédente.
