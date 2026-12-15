(function(){
 "use strict";
 let logoutRunning=false;
 const $=id=>document.getElementById(id);
 function isWebmaster(){try{return typeof window.__ws241IsWebmaster==="function"&&window.__ws241IsWebmaster()}catch(_){return false}}
 function fallbackLogout(){
  if(logoutRunning)return;logoutRunning=true;
  const button=$("drawerLogout");if(button){button.disabled=true;button.textContent="Déconnexion…"}
  ["webmasterView","memberView","notificationPage","parentPublicView","schoolChoiceView","activationView"].forEach(id=>$(id)?.classList.add("hidden"));
  $("loginView")?.classList.remove("hidden");
  const client=window.__ws241Client;
  let signOut=Promise.resolve();
  try{if(client?.auth?.signOut)signOut=client.auth.signOut({scope:"local"})}catch(error){console.warn("Déconnexion Supabase :",error)}
  const clear=storage=>{try{const keys=[];for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key&&/^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i.test(key))keys.push(key)}keys.forEach(key=>storage.removeItem(key))}catch(error){console.warn("Nettoyage session :",error)}};
  Promise.race([Promise.resolve(signOut),new Promise(resolve=>setTimeout(resolve,1200))]).catch(error=>console.warn(error)).finally(()=>{
   clear(localStorage);clear(sessionStorage);
   try{document.cookie.split(";").map(v=>v.trim().split("=")[0]).filter(name=>/^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i.test(name)).forEach(name=>document.cookie=name+"=; Max-Age=0; path=/; SameSite=Lax")}catch(_){}
   window.location.replace(window.location.origin+"/?signedout="+Date.now());
  });
 }
 document.addEventListener("click",function(event){
  const shortcut=event.target?.closest?.("#webmasterCountsChart [data-webmaster-directory]");
  if(shortcut){
   if(!isWebmaster())return;
   event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
   const type=shortcut.dataset.webmasterDirectory;
   const open=window.__ws241OpenDirectory;
   if(typeof open==="function")Promise.resolve(open(type)).catch(error=>{console.error("Ouverture rubrique Webmaster :",error);const host=$("webmasterDirectoryList");if(host)host.textContent="Impossible d’ouvrir cette rubrique. Réessaie après actualisation."});
   else console.error("Le module des répertoires Webmaster n’est pas chargé.");
   return;
  }
  const logoutButton=event.target?.closest?.("#drawerLogout");
  if(!logoutButton)return;
  event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
  const action=window.__ws241Logout;
  if(typeof action==="function"){Promise.resolve(action()).catch(error=>{console.error("Déconnexion :",error);fallbackLogout()})}
  else fallbackLogout();
 },true);
 window.__ws241FallbackLogout=fallbackLogout;
})();