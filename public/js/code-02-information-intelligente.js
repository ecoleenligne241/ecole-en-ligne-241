(()=>{
"use strict";
if(window.__ws241Code02Installed)return;window.__ws241Code02Installed=true;
const style=document.createElement("style");style.id="ws-code02-global-readability";style.textContent="\n:root{--ws-readable:#17251f;--ws-muted:#43534b;--ws-line:#d8e2dc}\nbody{color:var(--ws-readable)}\nbody :is(p,li,small,label,dt,dd,.sub,.eyebrow,.memory-description,.memory-capacity,.school-memory-note,.metric span,.metric small,.webmaster-count-label,.webmaster-count-value){color:var(--ws-muted)}\nbody :is(h1,h2,h3,h4,strong,b,.memory-card-head strong,.dashhead h2){color:#17251f}\nbody :is(.memory-card,.metric,.personnel-card,.person-card,.staff-card,.school-person-card){color:#17251f}\nbody :is(.memory-card,.metric,.personnel-card,.person-card,.staff-card,.school-person-card) :is(p,small,span,label){opacity:1}\nbody :is(.memory-card,.metric,.webmaster-count-row){cursor:pointer}\nbody :is(.memory-card,.metric,.webmaster-count-row):focus-visible{outline:3px solid #16834d;outline-offset:3px}\n#wsCode02Dialog{position:fixed;inset:0;z-index:100000;background:rgba(12,25,19,.58);display:none;align-items:center;justify-content:center;padding:16px}\n#wsCode02Dialog[open]{display:flex}\n#wsCode02Dialog .ws-code02-sheet{width:min(680px,100%);max-height:min(82vh,760px);overflow:auto;background:#fff;color:#17251f;border:1px solid #d8e2dc;border-radius:18px;box-shadow:0 18px 60px rgba(0,0,0,.24);padding:18px}\n#wsCode02Dialog h2{margin:0 42px 6px 0;color:#17251f;font-size:1.2rem}\n#wsCode02Dialog p,#wsCode02Dialog li,#wsCode02Dialog small{color:#43534b;line-height:1.55}\n#wsCode02Dialog .ws-code02-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}\n#wsCode02Dialog .ws-code02-close{border:0;border-radius:10px;background:#edf4ef;color:#174b32;padding:9px 12px;font-weight:700}\n#wsCode02Dialog .ws-code02-content{margin-top:14px}\n#wsCode02Dialog .ws-code02-content .memory-track{margin:10px 0}\n#wsCode02Dialog .ws-code02-content .memory-card{cursor:default;box-shadow:none}\n#wsCode02Dialog .ws-code02-note{background:#f2f7f3;border-left:3px solid #16834d;border-radius:8px;padding:10px 12px;margin-top:12px}\n@media(prefers-reduced-motion:no-preference){#wsCode02Dialog .ws-code02-sheet{animation:wsCode02In .16s ease-out}@keyframes wsCode02In{from{transform:translateY(8px);opacity:.7}to{transform:none;opacity:1}}}\n@media(max-width:600px){#wsCode02Dialog{padding:8px}#wsCode02Dialog .ws-code02-sheet{padding:14px;border-radius:14px;max-height:86vh}}\n";document.head.appendChild(style);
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