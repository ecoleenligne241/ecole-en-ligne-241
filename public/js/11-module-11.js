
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
   if(typeof window.__webschoolNavigate==="function"){window.__webschoolNavigate("messaging-hub");return;}
   const view=dashboardView();show(view);setupQuickNav(view);
   if(typeof window.__webschoolNavigate==="function")window.__webschoolNavigate("messaging-hub");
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
