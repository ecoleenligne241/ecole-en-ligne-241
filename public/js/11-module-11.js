
(function(){
 let activeShortcut=null;
 const dashboardView=()=>currentProfile?.role==="webmaster_admin"?"webmasterView":"memberView";
 function closeShortcut(name){
  if(name==="search")closeGlobalSearch();
  if(name==="notifications"){show(dashboardView());setupQuickNav(dashboardView());}
  if(name==="messaging"){show(dashboardView());setupQuickNav(dashboardView());}
  activeShortcut=null;
 }
 function openShortcut(name){
  if(activeShortcut && activeShortcut!==name) closeShortcut(activeShortcut);
  if(activeShortcut===name){closeShortcut(name);return;}
  activeShortcut=name;
  if(name==="search"){openGlobalSearch();$("globalSearchToggle")?.classList.remove("ws-search-toggle-hidden");}
  if(name==="notifications")openNotifications();
  if(name==="messaging"){
   // Ouvrir directement le moteur de messagerie : la navigation historique
   // pouvait ne pas être définie et laisser l'écran dans un état intermédiaire.
   if(typeof window.__ws241OpenMessaging==="function"){window.__ws241OpenMessaging();return;}
   const view=dashboardView();
   if(typeof show==="function")show(view);
   if(typeof setupQuickNav==="function")setupQuickNav(view);
   window.setTimeout(()=>{
    if(typeof window.__ws241OpenMessaging==="function")window.__ws241OpenMessaging();
    else console.error("[WS241] Moteur de messagerie indisponible.");
   },0);
  }
 }
 document.addEventListener("click",function(e){
  const t=e.target?.closest?.("#globalSearchToggle,#globalMessagingShortcut,#notificationBell");
  if(!t)return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  const name=t.id==="globalSearchToggle"?"search":t.id==="notificationBell"?"notifications":"messaging";
  openShortcut(name);
 },true);
 document.addEventListener("keydown",function(e){
  if(e.key==="Escape"&&activeShortcut){e.preventDefault();closeShortcut(activeShortcut);}
 });
 const originalShow=window.show;
 if(typeof originalShow==="function"){
  window.show=function(view){if(activeShortcut && view!=="notificationPage")activeShortcut=null;return originalShow.apply(this,arguments);}
 }
})();
