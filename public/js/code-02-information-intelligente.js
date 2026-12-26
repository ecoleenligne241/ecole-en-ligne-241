(()=>{
"use strict";
if(window.__ws241Code02Installed)return;window.__ws241Code02Installed=true;
const style=document.createElement("style");style.id="ws-code02-global-readability";style.textContent="\n:root{--ws-readable:#17251f;--ws-muted:#43534b;--ws-line:#d8e2dc}\nbody{color:var(--ws-readable)}\nbody :is(p,li,small,label,dt,dd,.sub,.eyebrow,.memory-description,.memory-capacity,.school-memory-note,.metric span,.metric small,.webmaster-count-label,.webmaster-count-value){color:var(--ws-muted)}\nbody :is(h1,h2,h3,h4,strong,b,.memory-card-head strong,.dashhead h2){color:#17251f}\nbody :is(.memory-card,.metric,.personnel-card,.person-card,.staff-card,.school-person-card){color:#17251f}\nbody :is(.memory-card,.metric,.personnel-card,.person-card,.staff-card,.school-person-card) :is(p,small,span,label){opacity:1}\nbody .memory-card{cursor:pointer}\nbody .memory-card:focus-visible{outline:3px solid #16834d;outline-offset:3px}\n#wsCode02Dialog{position:fixed;inset:0;z-index:100000;background:rgba(12,25,19,.58);display:none;align-items:center;justify-content:center;padding:16px}\n#wsCode02Dialog[open]{display:flex}\n#wsCode02Dialog .ws-code02-sheet{width:min(680px,100%);max-height:min(82vh,760px);overflow:auto;background:#fff;color:#17251f;border:1px solid #d8e2dc;border-radius:18px;box-shadow:0 18px 60px rgba(0,0,0,.24);padding:18px}\n#wsCode02Dialog h2{margin:0 42px 6px 0;color:#17251f;font-size:1.2rem}\n#wsCode02Dialog p,#wsCode02Dialog li,#wsCode02Dialog small{color:#43534b;line-height:1.55}\n#wsCode02Dialog .ws-code02-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}\n#wsCode02Dialog .ws-code02-close{border:0;border-radius:10px;background:#edf4ef;color:#174b32;padding:9px 12px;font-weight:700}\n#wsCode02Dialog .ws-code02-content{margin-top:14px}\n#wsCode02Dialog .ws-code02-content .memory-track{margin:10px 0}\n#wsCode02Dialog .ws-code02-content .memory-card{cursor:default;box-shadow:none}\n#wsCode02Dialog .ws-code02-note{background:#f2f7f3;border-left:3px solid #16834d;border-radius:8px;padding:10px 12px;margin-top:12px}\n@media(prefers-reduced-motion:no-preference){#wsCode02Dialog .ws-code02-sheet{animation:wsCode02In .16s ease-out}@keyframes wsCode02In{from{transform:translateY(8px);opacity:.7}to{transform:none;opacity:1}}}\n@media(max-width:600px){#wsCode02Dialog{padding:8px}#wsCode02Dialog .ws-code02-sheet{padding:14px;border-radius:14px;max-height:86vh}}\n";document.head.appendChild(style);
function openDetail(card){
 if(!card||card.classList.contains("memory-explainer"))return;
 let dlg=document.getElementById("wsCode02Dialog");
 if(!dlg){dlg=document.createElement("dialog");dlg.id="wsCode02Dialog";dlg.setAttribute("aria-labelledby","wsCode02Title");dlg.innerHTML='<div class="ws-code02-sheet"><div class="ws-code02-head"><div><h2 id="wsCode02Title"></h2><p>Détail des informations actuellement disponibles.</p></div><button type="button" class="ws-code02-close" aria-label="Fermer">Fermer</button></div><div class="ws-code02-content" id="wsCode02Content"></div></div>';document.body.appendChild(dlg);
 dlg.querySelector(".ws-code02-close").addEventListener("click",()=>dlg.close());
 dlg.addEventListener("click",e=>{if(e.target===dlg)dlg.close()});
 }
 const title=card.querySelector(".memory-card-head strong,.metric span,h3")?.textContent?.trim()||"Détail de l’indicateur";
 const clone=card.cloneNode(true);clone.removeAttribute("id");clone.querySelectorAll("[id]").forEach(n=>n.removeAttribute("id"));clone.style.cursor="default";
 const content=dlg.querySelector("#wsCode02Content");content.replaceChildren(clone);
 const note=document.createElement("p");note.className="ws-code02-note";note.textContent="Ces informations reprennent les mesures déjà chargées dans votre espace. Les données détaillées restent limitées aux autorisations de votre rôle.";content.appendChild(note);
 dlg.querySelector("#wsCode02Title").textContent=title;
 if(typeof dlg.showModal==="function")dlg.showModal();else dlg.setAttribute("open","");
}
function activateCards(){
 document.querySelectorAll("#webmasterNewBase .memory-card:not(.memory-explainer),#schoolStorageMetrics .memory-card:not(.memory-explainer)").forEach(card=>{
 if(card.dataset.wsCode02Bound)return;card.dataset.wsCode02Bound="1";card.setAttribute("tabindex","0");card.setAttribute("role","button");card.setAttribute("aria-label","Afficher le détail : "+(card.querySelector(".memory-card-head strong")?.textContent||"indicateur"));
 card.addEventListener("click",e=>{if(e.target.closest("button,a,input,select,textarea"))return;openDetail(card)});
 card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openDetail(card)}});
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",activateCards);else activateCards();
new MutationObserver(activateCards).observe(document.body,{childList:true,subtree:true});
})();
/* CODE 01 — transversale 241 permanente et défilement global */
(()=>{
 "use strict";
 if(window.__ws241Code01Installed)return;
 window.__ws241Code01Installed=true;
 const css=`
 :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard){
   --ws-top-height:50px!important;
   --ws-ribbon-height:27px!important;
   height:auto!important;min-height:100dvh!important;max-height:none!important;
   overflow-x:hidden!important;overflow-y:auto!important;
   overscroll-behavior-y:auto!important;
 }
 :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard) .shell{
   height:auto!important;min-height:100dvh!important;max-height:none!important;
   overflow:visible!important;
 }
 :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard) .top{
   position:fixed!important;top:0!important;left:0!important;right:0!important;
   width:100%!important;z-index:100010!important;
 }
 :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard) .top::after{
   z-index:2!important;
 }
 :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard) #activeSectionRibbon:not(.hidden){
   display:flex!important;position:fixed!important;
   top:calc(var(--ws-top-height,50px) + 2px)!important;
   left:0!important;right:0!important;width:100%!important;
   height:var(--ws-ribbon-height,27px)!important;min-height:var(--ws-ribbon-height,27px)!important;
   flex:0 0 var(--ws-ribbon-height,27px)!important;
   z-index:100009!important;pointer-events:none!important;
   background:linear-gradient(90deg,#fff 0%,#fff 100%)!important;
   box-shadow:0 2px 8px rgba(20,60,40,.10)!important;
 }
 :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard) main{
   height:auto!important;min-height:calc(100dvh - var(--ws-top-height,50px) - var(--ws-ribbon-height,27px))!important;
   max-height:none!important;overflow:visible!important;
   padding-top:calc(var(--ws-top-height,50px) + var(--ws-ribbon-height,27px) + 8px)!important;
   padding-bottom:32px!important;
 }
 :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard) main>section:not(.hidden),
 :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard) main>section>.panel[data-nav-page],
 :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard) main>section>#studentWorkspace{
   height:auto!important;min-height:0!important;max-height:none!important;
   overflow:visible!important;overscroll-behavior:auto!important;
   touch-action:pan-y!important;
 }
 :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard) .active-section-ribbon{
   align-items:center!important;justify-content:center!important;
   white-space:nowrap!important;overflow:hidden!important;
 }
 @media(max-width:600px){
   :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard){--ws-top-height:50px!important;--ws-ribbon-height:25px!important}
   :is(body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard) main{padding-top:calc(var(--ws-top-height,50px) + var(--ws-ribbon-height,25px) + 7px)!important}
 }
 `;
 const style=document.createElement("style");style.id="ws241-code01-fixed-navigation";style.textContent=css;document.head.appendChild(style);
 const ribbon=document.getElementById("activeSectionRibbon");
 const norm=s=>(s||"").toString().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase();
 function roleLabel(){
   const role=document.getElementById("drawerRole")?.textContent?.trim()||"";
   const all=norm(role+" "+(document.getElementById("topAccountLabel")?.textContent||""));
   if(/webmaster|administrateur global/.test(all))return "ESPACE WEBMASTER";
   if(/fondateur|fondatrice/.test(all))return "ESPACE FONDATEUR";
   if(/directeur|directrice/.test(all))return "ESPACE DIRECTEUR";
   if(/secretaire|secrétariat/.test(all))return "ESPACE SECRÉTAIRE";
   if(/enseignant|enseignante|professeur/.test(all))return "ESPACE ENSEIGNANT";
   if(/agent/.test(all))return "ESPACE AGENT";
   if(/parent|maman|papa|famille/.test(all))return "ESPACE PARENT";
   if(/eleve|etudiant/.test(all))return "ESPACE ÉLÈVE";
   if(/comptable|comptabilite/.test(all))return "ESPACE COMPTABILITÉ";
   if(/surveillant|vie scolaire/.test(all))return "ESPACE VIE SCOLAIRE";
   if(role)return ("ESPACE "+role).toLocaleUpperCase("fr-FR");
   return "ESPACE UTILISATEUR";
 }
 function updateRibbon(){
   if(!ribbon)return;
   const body=document.body;
   const authenticated=body.classList.contains("dashboard-fixed")||body.classList.contains("webmaster-dashboard")||body.classList.contains("member-dashboard");
   const login=document.getElementById("loginView");
   const loginVisible=login&&!login.classList.contains("hidden");
   if(!authenticated||loginVisible){ribbon.classList.add("hidden");return}
   ribbon.textContent=roleLabel();
   ribbon.classList.remove("hidden");
   ribbon.setAttribute("aria-label","Vous êtes dans "+ribbon.textContent);
 }
 updateRibbon();
 const observer=new MutationObserver(updateRibbon);
 observer.observe(document.body,{attributes:true,attributeFilter:["class"],childList:true,subtree:true,characterData:true});
 window.addEventListener("pageshow",updateRibbon);
 window.addEventListener("resize",updateRibbon,{passive:true});
})();
