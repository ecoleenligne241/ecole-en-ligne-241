
(function(){
 if(window.__ws241BackInstalled)return;window.__ws241BackInstalled=true;
 window.addEventListener("popstate",event=>{
  const state=event.state;
  if(!state?.ws241)return; // Laisser Chrome / Android gérer le retour hors de l’application.
  if(state.profileView&&state.profileUserId){
   openSchoolPersonProfile(state.profileUserId,{fromPop:true});
   return;
  }
  if(window.__wsCurrentPage&&document.querySelector("#schoolPersonProfile:not(.hidden)")){
   $("schoolPersonProfile")?.classList.add("hidden");
   $("schoolPeopleList")?.classList.remove("hidden");
  }
  const navigate=window.__webschoolNavigate;
  if(typeof navigate==="function"){
   window.__wsCurrentPage=state.page||null;
   navigate(state.page||"home",{fromPop:true});
  }
 });
 document.addEventListener("keydown",event=>{
  if(event.key!=="Escape"||event.defaultPrevented)return;
  const target=event.target;
  if(target&&(/INPUT|TEXTAREA|SELECT/.test(target.tagName)||target.isContentEditable))return;
  if(document.querySelector("#appDrawer.open"))return;
  if(history.state?.ws241&&!history.state.root){event.preventDefault();history.back();}
 });
})();
