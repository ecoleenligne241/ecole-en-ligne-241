(()=>{"use strict";
if(window.__ws241UniversalPlusInstalled)return;
window.__ws241UniversalPlusInstalled=true;
const $=id=>document.getElementById(id);
const plus=document.createElement("button");
plus.id="ws241UniversalPlus";plus.type="button";plus.setAttribute("aria-label","Ouvrir les raccourcis d’ajout");plus.setAttribute("aria-expanded","false");plus.title="Ajouter";plus.textContent="+";
const menu=document.createElement("section");menu.id="ws241PlusMenu";menu.setAttribute("aria-label","Raccourcis d’ajout");menu.innerHTML='<h3>Ajouter rapidement</h3><div id="ws241PlusItems"></div><button type="button" class="ws241-plus-close" id="ws241PlusClose">Fermer</button>';
document.body.append(plus,menu);
const nav=()=> $("webmasterNav")&&!$("webmasterView")?.classList.contains("hidden")?$("webmasterNav"):$("memberNav");
const isWebmaster=()=>{try{return window.__ws241IsWebmaster?.()===true}catch(_){return false}};
const roleText=()=>($("drawerRole")?.textContent||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const isAgent=()=>/agent/.test(roleText())||!!nav()?.querySelector('[data-page="almada"]');
const isSchoolAdmin=()=>!isAgent()&&(!!nav()?.querySelector('[data-page="admin"]')||/(fondateur|fondatrice|directeur|directrice|secretaire|administrateur|administratrice)/.test(roleText()));
const isDashboard=()=>["webmasterView","memberView"].some(id=>$(id)&&!$(id).classList.contains("hidden"))&&document.body.classList.contains("dashboard-fixed");
const itemsForRole=()=>{
 if(isWebmaster())return [
  ["school","Établissement","＋",()=>{window.__webschoolNavigate?.("create");setTimeout(()=>{$("schoolForm")?.scrollIntoView({behavior:"smooth",block:"start"});$("schoolName")?.focus({preventScroll:true})},120)}],
  ["agent","Agent","♙",()=>{window.__webschoolNavigate?.("personnel");setTimeout(()=>$("personnelAddButton")?.click(),180)}],
  ["student","Élève","♧",()=>openSchoolAdminAction("student")],
  ["staff","Personnel / enseignant","♙",()=>openSchoolAdminAction("staff")],
  ["class","Salle de classe","▦",()=>openSchoolAdminAction("class")],
  ["ai","Assistant IA","✦",()=>{if(typeof window.__ws241OpenAssistant==="function"){window.__ws241OpenAssistant();return}const panel=$("wsAssistantPanel");if(!panel)return;panel.hidden=false;panel.classList.add("ws-ai-open");$("wsAssistantInput")?.focus({preventScroll:true})}]
 ];
 if(isSchoolAdmin())return [
  ["student","Élève","♧",()=>go("students")],
  ["class","Classe","▦",()=>go("classes")],
  ["service","Service","◇",()=>go("services")],
  ["ai","Assistant IA","✦",()=>{if(typeof window.__ws241OpenAssistant==="function"){window.__ws241OpenAssistant();return}const panel=$("wsAssistantPanel");if(!panel)return;panel.hidden=false;panel.classList.add("ws-ai-open");$("wsAssistantInput")?.focus({preventScroll:true})}]
 ];
 return [
  ["ai","Assistant IA","✦",()=>{if(typeof window.__ws241OpenAssistant==="function"){window.__ws241OpenAssistant();return}const panel=$("wsAssistantPanel");if(!panel)return;panel.hidden=false;panel.classList.add("ws-ai-open");$("wsAssistantInput")?.focus({preventScroll:true})}]
 ];
};

function openSchoolAdminAction(kind){
 if(isWebmaster()&&!$("adminSchoolSelect")?.value){
  window.__webschoolNavigate?.("admin");
  setTimeout(()=>{$("adminSchoolSelect")?.focus();$("adminSchoolSelect")?.scrollIntoView({behavior:"smooth",block:"center"});},320);
  return;
 }
 window.__webschoolNavigate?.(kind==="class"?"classes":"admin");
 setTimeout(()=>{
  const target=kind==="student"?$("adminAddStudentBox"):kind==="staff"?$("adminCreateStaffBox"):$("classroomCreateBox");
  if(!target||target.classList.contains("hidden")){alert("Cette opération n’est pas disponible pour ce profil. Vérifiez l’établissement sélectionné et vos autorisations.");return}
  target.scrollIntoView({behavior:"smooth",block:"start"});
  const field=kind==="student"?$("adminStudentFirst"):kind==="staff"?$("adminStaffFirst"):$("placeClassName");
  field?.focus({preventScroll:true});
 },320);
}

function openAssistantWithPrompt(prompt){
 if(typeof window.__ws241OpenAssistant==="function")window.__ws241OpenAssistant();
 else {const panel=$("wsAssistantPanel");if(!panel)return;panel.hidden=false;panel.classList.add("ws-ai-open")}
 setTimeout(()=>{const input=$("wsAssistantInput");if(!input)return;input.value=prompt;input.dispatchEvent(new Event("input",{bubbles:true}));input.focus({preventScroll:true})},120);
}
function go(page,buttonId){const n=nav();const b=n?.querySelector('[data-page="'+page+'"]');if(b)b.click();else if(page==="students"&&n?.querySelector('[data-page="staff-directory"]'))n.querySelector('[data-page="staff-directory"]').click();setTimeout(()=>{if(buttonId)$(buttonId)?.click()},180)}

function openAgentRequest(){
 const modal=document.createElement("div");modal.className="personnel-agent-modal";
 modal.innerHTML='<section class="personnel-agent-dialog" role="dialog" aria-modal="true" aria-labelledby="ws241AgentRequestTitle"><button type="button" class="personnel-agent-close" aria-label="Fermer">×</button><div class="eyebrow">RECRUTEMENT — VALIDATION WEBMASTER</div><h3 id="ws241AgentRequestTitle">Proposer un nouvel agent</h3><form id="ws241AgentRequestForm"><div class="field"><label for="ws241CandidateFirst">Prénom(s) *</label><input id="ws241CandidateFirst" required maxlength="80"></div><div class="field"><label for="ws241CandidateLast">Nom *</label><input id="ws241CandidateLast" required maxlength="80"></div><div class="field"><label for="ws241CandidatePhone">Téléphone *</label><input id="ws241CandidatePhone" type="tel" required maxlength="40"></div><div class="field"><label for="ws241IdentityType">Justificatif d’identité *</label><select id="ws241IdentityType"><option value="nip">Numéro NIP</option><option value="national_id">Pièce d’identité (si absence de NIP)</option></select></div><div class="field"><label for="ws241IdentityNumber">Numéro NIP ou référence de pièce *</label><input id="ws241IdentityNumber" required maxlength="80" autocomplete="off"></div><p class="sub">Le numéro d’identité est transmis de façon sécurisée et n’est pas affiché dans la notification. Le compte ne sera créé qu’après validation du Webmaster.</p><p id="ws241AgentRequestMessage" class="personnel-agent-message" role="status" aria-live="polite"></p><div class="personnel-agent-buttons"><button type="button" class="btn secondary" id="ws241AgentRequestCancel">Annuler</button><button type="submit" class="btn primary" id="ws241AgentRequestSubmit">Envoyer la demande</button></div></form></section>';
 document.body.append(modal);const close=()=>modal.remove();modal.querySelector(".personnel-agent-close").onclick=close;modal.querySelector("#ws241AgentRequestCancel").onclick=close;
 modal.querySelector("form").onsubmit=async e=>{e.preventDefault();const submit=modal.querySelector("#ws241AgentRequestSubmit"),message=modal.querySelector("#ws241AgentRequestMessage");submit.disabled=true;message.textContent="Transmission sécurisée…";
 try{const {data,error}=await window.__ws241Client.functions.invoke("manage-commercial-agent",{body:{action:"request-agent",first_name:modal.querySelector("#ws241CandidateFirst").value,last_name:modal.querySelector("#ws241CandidateLast").value,phone:modal.querySelector("#ws241CandidatePhone").value,identity_type:modal.querySelector("#ws241IdentityType").value,identity_number:modal.querySelector("#ws241IdentityNumber").value}});
 if(error||data?.error)throw new Error(data?.error||error.message);message.textContent=data.message||"Demande transmise au Webmaster.";submit.textContent="Demande envoyée";submit.disabled=true;
 }catch(err){message.textContent=err.message||"Transmission impossible.";submit.disabled=false}
 };
}

function closeMenu(){menu.classList.remove("is-open");plus.setAttribute("aria-expanded","false")}
function renderItems(){
 const host=$("ws241PlusItems");if(!host)return;host.replaceChildren();
 const items=itemsForRole();
 items.forEach(([key,label,icon,action])=>{const b=document.createElement("button");b.type="button";b.innerHTML='<span class="ws241-plus-icon" aria-hidden="true">'+icon+'</span><span>'+label+'</span>';b.addEventListener("click",()=>{closeMenu();action()});host.append(b)});
 if(isAgent()){const b=document.createElement("button");b.type="button";b.innerHTML='<span class="ws241-plus-icon" aria-hidden="true">♙</span><span>Proposer un nouvel agent</span>';b.addEventListener("click",()=>{closeMenu();openAgentRequest()});host.append(b)}
 if(!items.length){const p=document.createElement("p");p.className="ws241-plus-note";p.textContent="Aucun raccourci d’ajout n’est disponible pour ce profil.";host.append(p)}
}
let suppressClick=false;plus.addEventListener("click",()=>{if(suppressClick){suppressClick=false;return}renderItems();menu.classList.toggle("is-open");plus.setAttribute("aria-expanded",String(menu.classList.contains("is-open")))});
$("ws241PlusClose").addEventListener("click",closeMenu);
document.addEventListener("click",e=>{if(!menu.contains(e.target)&&e.target!==plus)closeMenu()});
let drag=null,moved=false;
plus.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY,left:plus.getBoundingClientRect().left,top:plus.getBoundingClientRect().top,id:e.pointerId};moved=false;plus.setPointerCapture?.(e.pointerId)});
plus.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>7)moved=true;if(!moved)return;const x=Math.max(6,Math.min(innerWidth-plus.offsetWidth-6,drag.left+dx)),y=Math.max(6,Math.min(innerHeight-plus.offsetHeight-6,drag.top+dy));plus.style.left=x+"px";plus.style.top=y+"px";plus.style.right="auto";plus.style.bottom="auto"});
plus.addEventListener("pointerup",e=>{if(drag&&moved){e.preventDefault();suppressClick=true;setTimeout(()=>{suppressClick=false},250)}drag=null});
let previousTone=null;
const colors=["green","yellow","blue"];
function paintActive(page){
 const key=page||"home";
 const choices=colors.filter(color=>color!==previousTone);
 const color=choices[Math.floor(Math.random()*choices.length)];
 previousTone=color;
 document.querySelectorAll("#webmasterNav button[data-page],#memberNav button[data-page],#drawerMenu button[data-page]").forEach(b=>{
  if(b.dataset.page===key)b.dataset.nationalTone=color;
  else b.removeAttribute("data-national-tone");
 });
}
document.addEventListener("click",e=>{
 const b=e.target?.closest?.("#webmasterNav button[data-page],#memberNav button[data-page],#drawerMenu button[data-page]");
 if(!b)return;
 const key=b.dataset.page;
 setTimeout(()=>paintActive(key),0);
});
window.addEventListener("popstate",()=>setTimeout(()=>{
 const b=document.querySelector("#webmasterNav button.active[data-page],#memberNav button.active[data-page],#drawerMenu button.active[data-page]");
 if(b)paintActive(b.dataset.page);
},0));
function update(){
 const login=$("loginView"),visible=isDashboard()&&login?.classList.contains("hidden")&&(isWebmaster()||!!nav());
 plus.classList.toggle("is-visible",!!visible);
 if(!visible)closeMenu();
 const top=document.querySelector(".top");if(top){const bottom=Math.max(0,top.getBoundingClientRect().bottom);document.documentElement.style.setProperty("--ws241-navbar-bottom",bottom+"px")}
 const active=document.querySelector("#webmasterNav button.active[data-page],#memberNav button.active[data-page]");if(active&&!active.dataset.nationalTone)paintActive(active.dataset.page);
}
new MutationObserver(update).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class","aria-hidden"]});
const top=document.querySelector(".top");if(top&&"ResizeObserver"in window)new ResizeObserver(update).observe(top);
window.addEventListener("resize",update);window.addEventListener("pageshow",update);update();
})();