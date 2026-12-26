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