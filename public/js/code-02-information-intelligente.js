(()=>{
"use strict";
if(window.__ws241Code02Installed)return;
window.__ws241Code02Installed=true;
const css=`
:root{--ws-readable:#17251f;--ws-muted:#43534b}
body{color:var(--ws-readable)}
body :is(p,li,small,label,dt,dd,.sub,.eyebrow,.memory-description,.memory-capacity,.school-memory-note){color:var(--ws-muted)}
body :is(h1,h2,h3,h4,strong,b){color:#17251f}
body :is(.memory-card,.metric,.personnel-card,.person-card,.staff-card,.school-person-card) :is(p,small,span,label){opacity:1}
#wsCode02Dialog{position:fixed;inset:0;z-index:100000;background:rgba(12,25,19,.58);align-items:center;justify-content:center;padding:16px}
#wsCode02Dialog[open]{display:flex}
#wsCode02Dialog .ws-code02-sheet{width:min(680px,100%);max-height:min(82vh,760px);overflow:auto;background:#fff;color:#17251f;border:1px solid #d8e2dc;border-radius:18px;box-shadow:0 18px 60px rgba(0,0,0,.24);padding:18px}
#wsCode02Dialog h2{margin:0 42px 6px 0;color:#17251f;font-size:1.2rem}
#wsCode02Dialog p,#wsCode02Dialog li,#wsCode02Dialog small{color:#43534b;line-height:1.55}
#wsCode02Dialog .ws-code02-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
#wsCode02Dialog .ws-code02-close{border:0;border-radius:10px;background:#edf4ef;color:#174b32;padding:9px 12px;font-weight:700}
#wsCode02Dialog .ws-code02-content{margin-top:14px}
#wsCode02Dialog .ws-code02-note{background:#f2f7f3;border-left:3px solid #16834d;border-radius:8px;padding:10px 12px;margin-top:12px}
@media(max-width:600px){#wsCode02Dialog{padding:8px}#wsCode02Dialog .ws-code02-sheet{padding:14px;border-radius:14px;max-height:86vh}}
`;
const style=document.createElement("style");style.id="ws-code02-global-readability";style.textContent=css;document.head.appendChild(style);
function getCard(node){return node&&node.closest?node.closest("#webmasterNewBase .memory-card:not(.memory-explainer),#schoolStorageMetrics .memory-card:not(.memory-explainer)"):null}
function show(card){
 let dlg=document.getElementById("wsCode02Dialog");
 if(!dlg){
  dlg=document.createElement("dialog");dlg.id="wsCode02Dialog";
  dlg.innerHTML='<div class="ws-code02-sheet"><div class="ws-code02-head"><div><h2 id="wsCode02Title"></h2><p>Détail des informations actuellement disponibles.</p></div><button type="button" class="ws-code02-close">Fermer</button></div><div class="ws-code02-content" id="wsCode02Content"></div></div>';
  document.body.appendChild(dlg);
  dlg.querySelector(".ws-code02-close").addEventListener("click",()=>dlg.close());
  dlg.addEventListener("click",e=>{if(e.target===dlg)dlg.close()});
 }
 const title=card.querySelector(".memory-card-head strong,h3")?.textContent?.trim()||"Détail de l’indicateur";
 const clone=card.cloneNode(true);clone.removeAttribute("id");clone.querySelectorAll("[id]").forEach(n=>n.removeAttribute("id"));clone.style.cursor="default";
 const content=dlg.querySelector("#wsCode02Content");content.replaceChildren(clone);
 const note=document.createElement("p");note.className="ws-code02-note";note.textContent="Aperçu des mesures déjà chargées dans cet espace. Les détails supplémentaires doivent respecter les autorisations de votre rôle.";content.appendChild(note);
 dlg.querySelector("#wsCode02Title").textContent=title;
 if(typeof dlg.showModal==="function")dlg.showModal();else dlg.setAttribute("open","");
}
document.addEventListener("click",e=>{
 const card=getCard(e.target);if(!card||e.target.closest("button,a,input,select,textarea"))return;
 show(card);
});
document.addEventListener("keydown",e=>{
 if(e.key!=="Enter"&&e.key!==" ")return;
 const card=getCard(e.target);if(!card||e.target.closest("button,a,input,select,textarea"))return;
 e.preventDefault();show(card);
});
document.addEventListener("DOMContentLoaded",()=>{
 document.querySelectorAll("#webmasterNewBase .memory-card:not(.memory-explainer),#schoolStorageMetrics .memory-card:not(.memory-explainer)").forEach(card=>{
  card.setAttribute("tabindex","0");card.setAttribute("role","button");
 });
},{once:true});
})();

// CODE 01 — barre B241 fixe et défilement de page sans boucle d'observation.
(()=>{
"use strict";
if(window.__ws241Code01Installed)return;
window.__ws241Code01Installed=true;
const css=`
body.dashboard-fixed,body.webmaster-dashboard,body.member-dashboard{height:auto!important;min-height:100dvh!important;max-height:none!important;overflow-x:hidden!important;overflow-y:auto!important;overscroll-behavior-y:auto!important}
body.dashboard-fixed .shell,body.webmaster-dashboard .shell,body.member-dashboard .shell{height:auto!important;min-height:100dvh!important;max-height:none!important;overflow:visible!important}
body.dashboard-fixed .top,body.webmaster-dashboard .top,body.member-dashboard .top{position:fixed!important;top:0!important;left:0!important;right:0!important;width:100%!important;z-index:100010!important}
body.dashboard-fixed main,body.webmaster-dashboard main,body.member-dashboard main{height:auto!important;min-height:calc(100dvh - 77px)!important;max-height:none!important;overflow:visible!important;padding-top:85px!important;padding-bottom:32px!important}
body.dashboard-fixed main>section:not(.hidden),body.webmaster-dashboard main>section:not(.hidden),body.member-dashboard main>section:not(.hidden){height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important;touch-action:pan-y!important}
#activeSectionRibbon:not(.hidden){display:flex!important;position:fixed!important;top:52px!important;left:0!important;right:0!important;width:100%!important;height:25px!important;min-height:25px!important;z-index:100009!important;pointer-events:none!important;align-items:center!important;justify-content:center!important;white-space:nowrap!important;overflow:hidden!important;background:#fff!important;box-shadow:0 2px 8px rgba(20,60,40,.10)!important}
@media(max-width:600px){body.dashboard-fixed main,body.webmaster-dashboard main,body.member-dashboard main{padding-top:84px!important}}
`;
const style=document.createElement("style");style.id="ws241-code01-fixed-navigation";style.textContent=css;document.head.appendChild(style);
const ribbon=document.getElementById("activeSectionRibbon");
const norm=s=>(s||"").toString().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function update(){
 if(!ribbon)return;
 const b=document.body,login=document.getElementById("loginView");
 const active=b.classList.contains("dashboard-fixed")||b.classList.contains("webmaster-dashboard")||b.classList.contains("member-dashboard");
 const visible=active&&!(login&&!login.classList.contains("hidden"));
 const desiredHidden=!visible;
 if(ribbon.classList.contains("hidden")!==desiredHidden)ribbon.classList.toggle("hidden",desiredHidden);
 if(!visible)return;
 const role=document.getElementById("drawerRole")?.textContent?.trim()||"";
 const account=document.getElementById("topAccountLabel")?.textContent||"";
 const all=norm(role+" "+account);
 let label="ESPACE UTILISATEUR";
 if(/webmaster|administrateur global/.test(all))label="ESPACE WEBMASTER";
 else if(/fondateur|fondatrice/.test(all))label="ESPACE FONDATEUR";
 else if(/directeur|directrice/.test(all))label="ESPACE DIRECTEUR";
 else if(/secretaire|secretariat/.test(all))label="ESPACE SECRÉTAIRE";
 else if(/enseignant|enseignante|professeur/.test(all))label="ESPACE ENSEIGNANT";
 else if(/agent/.test(all))label="ESPACE AGENT";
 else if(/parent|maman|papa|famille/.test(all))label="ESPACE PARENT";
 else if(/eleve|etudiant/.test(all))label="ESPACE ÉLÈVE";
 else if(/comptable|comptabilite/.test(all))label="ESPACE COMPTABILITÉ";
 else if(/surveillant|vie scolaire/.test(all))label="ESPACE VIE SCOLAIRE";
 else if(role)label=("ESPACE "+role).toLocaleUpperCase("fr-FR");
 const activePage=document.querySelector("#webmasterNav [data-page].active, #drawerMenu [data-page].active, #memberNav [data-page].active");
 const pageKey=activePage?.dataset?.page||"";
 const pageLabels={"post":"POSTES","staff-directory":"ÉLÈVES","personnel":"AGENTS","messaging-hub":"MESSAGERIE","map":"CARTE","schools":"ÉTABLISSEMENTS","settings":"PARAMÈTRES","friends-global":"AMIS","blogs-global":"BLOGS","jsp":"JSP"};
 if(pageLabels[pageKey])label=pageLabels[pageKey];
 if(ribbon.textContent!==label)ribbon.textContent=label;
 ribbon.setAttribute("aria-label","Vous êtes dans "+label);
}
update();
new MutationObserver(update).observe(document.body,{attributes:true,attributeFilter:["class"]});
const login=document.getElementById("loginView");
if(login)new MutationObserver(update).observe(login,{attributes:true,attributeFilter:["class"]});
for(const id of ["drawerRole","topAccountLabel"]){const el=document.getElementById(id);if(el)new MutationObserver(update).observe(el,{childList:true,characterData:true,subtree:true})}
window.addEventListener("pageshow",update);
})();
