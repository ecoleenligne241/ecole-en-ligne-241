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
const isSchoolAdmin=()=>!!nav()?.querySelector('[data-page="admin"]')&&!isAgent();
const isDashboard=()=>["webmasterView","memberView"].some(id=>$(id)&&!$(id).classList.contains("hidden"))&&document.body.classList.contains("dashboard-fixed");
const itemsForRole=()=>{
 if(isWebmaster())return [
  ["school","Établissement","＋",()=>{window.__webschoolNavigate?.("schools");setTimeout(()=>$("webmasterDirectoryCreateSchool")?.click(),180)}],
  ["agent","Agent","♙",()=>{window.__webschoolNavigate?.("personnel");setTimeout(()=>$("personnelAddButton")?.click(),180)}],
  ["student","Élève","♧",()=>{window.__webschoolNavigate?.("staff-directory")}]
 ];
 if(isSchoolAdmin())return [
  ["staff","Personnel / enseignant","♙",()=>go("admin","schoolPersonnelAddButton")],
  ["student","Élève","♧",()=>go("students")],
  ["class","Classe","▦",()=>go("classes")],
  ["service","Service","◇",()=>go("services")]
 ];
 return [];
};
function go(page,buttonId){const n=nav();const b=n?.querySelector('[data-page="'+page+'"]');if(b)b.click();else if(page==="students"&&n?.querySelector('[data-page="staff-directory"]'))n.querySelector('[data-page="staff-directory"]').click();setTimeout(()=>{if(buttonId)$(buttonId)?.click()},180)}
function closeMenu(){menu.classList.remove("is-open");plus.setAttribute("aria-expanded","false")}
function renderItems(){
 const host=$("ws241PlusItems");if(!host)return;host.replaceChildren();
 const items=itemsForRole();
 items.forEach(([key,label,icon,action])=>{const b=document.createElement("button");b.type="button";b.innerHTML='<span class="ws241-plus-icon" aria-hidden="true">'+icon+'</span><span>'+label+'</span>';b.addEventListener("click",()=>{closeMenu();action()});host.append(b)});
 if(!items.length){const p=document.createElement("p");p.className="ws241-plus-note";p.textContent=isAgent()?"Les demandes de recrutement d’agents seront activées avec le formulaire sécurisé de vérification du NIP et de la pièce d’identité.":"Aucun raccourci d’ajout n’est disponible pour ce profil.";host.append(p)}
}
let suppressClick=false;plus.addEventListener("click",()=>{if(suppressClick){suppressClick=false;return}renderItems();menu.classList.toggle("is-open");plus.setAttribute("aria-expanded",String(menu.classList.contains("is-open")))});
$("ws241PlusClose").addEventListener("click",closeMenu);
document.addEventListener("click",e=>{if(!menu.contains(e.target)&&e.target!==plus)closeMenu()});
let drag=null,moved=false;
plus.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY,left:plus.getBoundingClientRect().left,top:plus.getBoundingClientRect().top,id:e.pointerId};moved=false;plus.setPointerCapture?.(e.pointerId)});
plus.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>7)moved=true;if(!moved)return;const x=Math.max(6,Math.min(innerWidth-plus.offsetWidth-6,drag.left+dx)),y=Math.max(6,Math.min(innerHeight-plus.offsetHeight-6,drag.top+dy));plus.style.left=x+"px";plus.style.top=y+"px";plus.style.right="auto";plus.style.bottom="auto"});
plus.addEventListener("pointerup",e=>{if(drag&&moved){e.preventDefault();suppressClick=true;setTimeout(()=>{suppressClick=false},250)}drag=null});
let colorStep=0;const colorByPage=new Map();const colors=["green","yellow","blue"];
function paintActive(page){
 const key=page||"home";if(!colorByPage.has(key)){colorByPage.set(key,colors[colorStep%3]);colorStep=(colorStep+1)%3}
 const color=colorByPage.get(key);document.querySelectorAll("#webmasterNav button[data-page],#memberNav button[data-page],#drawerMenu button[data-page]").forEach(b=>{if(b.dataset.page===key)b.dataset.nationalTone=color;else b.removeAttribute("data-national-tone")});
}
document.addEventListener("click",e=>{const b=e.target?.closest?.("#webmasterNav button[data-page],#memberNav button[data-page],#drawerMenu button[data-page]");if(!b)return;const key=b.dataset.page;setTimeout(()=>paintActive(key),0)});
window.addEventListener("popstate",()=>setTimeout(()=>{const b=document.querySelector("#webmasterNav button.active[data-page],#memberNav button.active[data-page],#drawerMenu button.active[data-page]");if(b)paintActive(b.dataset.page)},0));
function update(){
 const login=$("loginView"),visible=isDashboard()&&login?.classList.contains("hidden")&&(isWebmaster()||isSchoolAdmin()||isAgent());
 plus.classList.toggle("is-visible",!!visible);
 if(!visible)closeMenu();
 const top=document.querySelector(".top");if(top){const bottom=Math.max(0,top.getBoundingClientRect().bottom);document.documentElement.style.setProperty("--ws241-navbar-bottom",bottom+"px")}
 const active=document.querySelector("#webmasterNav button.active[data-page],#memberNav button.active[data-page]");if(active&&!colorByPage.has(active.dataset.page))paintActive(active.dataset.page);
}
new MutationObserver(update).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class","aria-hidden"]});
const top=document.querySelector(".top");if(top&&"ResizeObserver"in window)new ResizeObserver(update).observe(top);
window.addEventListener("resize",update);window.addEventListener("pageshow",update);update();
})();