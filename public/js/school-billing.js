(()=>{"use strict";
if(window.__ws241SubscriptionBillingInstalled)return;window.__ws241SubscriptionBillingInstalled=true;
const supabaseClient=(typeof client!=="undefined"?client:window.__ws241Client),$=id=>document.getElementById(id);
const getProfile=()=>{try{return typeof currentProfile!=="undefined"?currentProfile:null}catch(_){return null}};
const invoke=async(action,body={})=>{const {data,error}=await supabaseClient.functions.invoke("school-billing",{body:{action,...body}});if(error||data?.error)throw new Error(data?.error||error?.message||"Opération impossible.");return data};
let lastSchoolId=null,alertVibrated=false,refreshRunning=false;
const roleEligible=p=>!!p&&(["school_founder","school_director"].includes(p.role)||(p.role==="school_staff"&&/(trésor|tresor|comptab|secrét|secretar)/i.test(p.position_title||"")));
function showScreenAlert(){document.body.classList.add("ws241-subscription-alert-active");$("welcomeScreen")?.classList.add("ws241-billing-glow");if(!alertVibrated){alertVibrated=true;try{navigator.vibrate?.([180,80,180])}catch(_){}}}
function mountCard(id,html){const p=$("memberView");if(!p)return null;let node=document.getElementById(id);if(!node){node=document.createElement("section");node.id=id;node.className="ws241-billing-card";const head=p.querySelector(".dashhead");if(head)head.insertAdjacentElement("afterend",node);else p.insertBefore(node,p.firstChild)}node.innerHTML=html;return node}
async function refreshMemberBilling(){
 const p=getProfile();if(!p?.school_id||!supabaseClient)return;
 if(lastSchoolId!==p.school_id){lastSchoolId=p.school_id;alertVibrated=false}
 if(refreshRunning)return;refreshRunning=true;
 try{
  const result=await invoke("status"),sub=result.subscription||{},school=result.school||{},declaration=result.declaration||null;
  if(p.role==="school_founder"&&!school.school_login_code){
   mountCard("ws241LocationCard",'<div class="ws241-billing-kicker">IDENTIFICATION GÉOGRAPHIQUE</div><strong>Localisation de votre établissement à valider</strong><p>Le Webmaster a créé votre établissement à distance. Pour obtenir votre matricule provincial, faites valider sa position GPS sur place avec ce compte fondateur.</p><button type="button" class="ws241-billing-location" id="ws241CaptureLocation">⌖ Valider la localisation GPS</button><p class="ws241-billing-status" id="ws241LocationStatus" aria-live="polite"></p>');
   $("ws241CaptureLocation")?.addEventListener("click",captureLocation);
  }else document.getElementById("ws241LocationCard")?.remove();
  const due=sub.status==="unpaid"||sub.status==="restricted";
  if(due&&roleEligible(p)){
   showScreenAlert();
   const pending=declaration?.status==="pending";
   mountCard("ws241SubscriptionCard",'<div class="ws241-billing-kicker">ALERTE ABONNEMENT</div><strong>'+(sub.status==="restricted"?"Votre établissement est temporairement restreint":"Votre abonnement doit être régularisé")+'</strong><p>'+(pending?"Votre déclaration a été transmise au Webmaster. Elle attend la confirmation de la remise des fonds.":"Merci de signaler votre régularisation. Le Webmaster prendra contact avec votre établissement pour vérifier et récupérer les fonds.")+'</p><button type="button" class="ws241-billing-pay" id="ws241DeclarePayment" '+(pending?"disabled":"")+'>'+(pending?"Déclaration envoyée":"Régulariser mon abonnement")+'</button><p class="ws241-billing-status" id="ws241PaymentStatus" aria-live="polite"></p>');
   $("ws241DeclarePayment")?.addEventListener("click",declarePayment);
  }else{
   document.getElementById("ws241SubscriptionCard")?.remove();
   document.body.classList.remove("ws241-subscription-alert-active");
   $("welcomeScreen")?.classList.remove("ws241-billing-glow");
  }
 }catch(error){console.warn("[Web School 241] Abonnement:",error.message)}
 finally{refreshRunning=false}
}
async function captureLocation(){
 const button=$("ws241CaptureLocation"),status=$("ws241LocationStatus");if(!button||!status)return;
 if(!navigator.geolocation){status.textContent="La géolocalisation n’est pas disponible sur cet appareil.";return}
 button.disabled=true;status.textContent="Recherche d’un signal GPS précis…";
 navigator.geolocation.getCurrentPosition(async position=>{
  try{
   status.textContent="Vérification de la province et attribution du matricule…";
   const result=await invoke("localize",{latitude:position.coords.latitude,longitude:position.coords.longitude});
   status.textContent="Localisation validée : "+result.province+". Matricule : "+result.school_code+" · Code de connexion : "+result.school_login_code;
   await refreshMemberBilling();
  }catch(error){status.textContent=error.message;button.disabled=false}
 },error=>{status.textContent=error.code===1?"Autorise la localisation GPS pour valider l’établissement.":"Signal GPS insuffisant. Active la localisation précise et réessaie sur place.";button.disabled=false},{enableHighAccuracy:true,timeout:25000,maximumAge:0});
}
async function declarePayment(){
 const button=$("ws241DeclarePayment"),status=$("ws241PaymentStatus");if(!button||!status)return;
 button.disabled=true;status.textContent="Transmission de votre déclaration…";
 try{const result=await invoke("declare-payment");status.textContent=result.message||"Merci d’avoir signalé votre régularisation. Le Webmaster prendra contact avec votre établissement.";button.textContent="Déclaration envoyée";await refreshMemberBilling()}
 catch(error){status.textContent=error.message;button.disabled=false}
}
async function injectWebmasterBilling(){
 const p=getProfile(),panel=$("schoolProfilePanel");
 if(p?.role!=="webmaster_admin"||!panel||panel.classList.contains("hidden"))return;
 let schoolId=null;try{schoolId=typeof openedSchoolProfileId!=="undefined"?openedSchoolProfileId:null}catch(_){}
 if(!schoolId)return;
 const header=panel.querySelector(".dashhead");if(!header)return;
 let controls=panel.querySelector("#ws241BillingHeaderActions");
 if(!controls){
  controls=document.createElement("div");controls.id="ws241BillingHeaderActions";controls.className="ws241-billing-header-actions";
  const close=panel.querySelector("#closeSchoolProfile");if(close)header.insertBefore(controls,close);else header.append(controls);
 }
 if(controls.dataset.schoolId!==schoolId){controls.dataset.schoolId=schoolId;controls.innerHTML='<button type="button" class="ws241-billing-no" id="ws241PaymentNo">✕ Non</button><button type="button" class="ws241-billing-yes" id="ws241PaymentYes">✓ Valider</button>'}
 let summary=panel.querySelector("#ws241BillingProfileSummary");
 if(!summary){summary=document.createElement("div");summary.id="ws241BillingProfileSummary";summary.className="ws241-billing-profile-summary";const profileHead=panel.querySelector(".profile-head");if(profileHead)profileHead.insertAdjacentElement("afterend",summary);else header.insertAdjacentElement("afterend",summary)}
 if(summary.dataset.loadingFor===schoolId||summary.dataset.loadedFor===schoolId)return;
 summary.dataset.loadingFor=schoolId;
 try{
  const [subResult,schoolResult]=await Promise.all([
   supabaseClient.from("school_subscriptions").select("*").eq("school_id",schoolId).maybeSingle(),
   supabaseClient.from("schools").select("school_code,school_login_code,province_code,location_status").eq("id",schoolId).maybeSingle()
  ]);
  if(subResult.error)throw subResult.error;const sub=subResult.data||{};
  const decl=sub.last_declaration_id?(await supabaseClient.from("school_payment_declarations").select("id,status,declared_at").eq("id",sub.last_declaration_id).maybeSingle()).data:null;
  const school=schoolResult.data||{};
  const statusLabel=({trial:"Période initiale de 100 jours",paid:"Abonnement payé",unpaid:"Paiement en attente",restricted:"Accès temporairement restreint"})[sub.status]||"Abonnement non configuré";
  summary.innerHTML='<strong>'+statusLabel+'</strong><span>Matricule : '+(school.school_code||"En attente de localisation")+'</span><span>Code court : '+(school.school_login_code||"En attente")+'</span><span>Prochaine échéance : '+(sub.next_due_at?new Date(sub.next_due_at).toLocaleDateString("fr-FR"):"Non définie")+'</span><span>Déclaration : '+(decl?.status==="pending"?"En attente de validation":decl?.status==="confirmed"?"Confirmée":decl?.status==="not_received"?"Fonds non reçus":"Aucune")+'</span>';
  summary.dataset.loadedFor=schoolId;summary.dataset.loadingFor="";
  const yes=$("ws241PaymentYes"),no=$("ws241PaymentNo");
  if(yes&&!yes.dataset.bound){yes.dataset.bound="1";yes.addEventListener("click",async()=>{if(!confirm("Confirmer que tu as effectivement reçu les espèces de cet établissement et rétablir tous ses accès ?"))return;yes.disabled=true;try{const result=await invoke("confirm-payment",{school_id:schoolId,declaration_id:decl?.id||null});alert(result.message||"Paiement confirmé.");if(typeof openSchoolProfile==="function")openSchoolProfile(schoolId);if(typeof refreshSchools==="function")refreshSchools()}catch(error){alert(error.message);yes.disabled=false}})}
  if(no&&!no.dataset.bound){no.dataset.bound="1";no.addEventListener("click",async()=>{if(!confirm("Confirmer que les fonds n’ont pas été remis ? Les rappels et restrictions continueront."))return;no.disabled=true;try{const result=await invoke("reject-payment",{school_id:schoolId,declaration_id:decl?.id||null});alert(result.message||"Déclaration marquée comme non reçue.");if(typeof openSchoolProfile==="function")openSchoolProfile(schoolId)}catch(error){alert(error.message);no.disabled=false}})}
  yes.disabled=sub.status==="paid";no.disabled=sub.status==="paid";
 }catch(error){summary.textContent="Suivi de l’abonnement indisponible : "+error.message;summary.dataset.loadedFor=schoolId;summary.dataset.loadingFor=""}
}
function start(){
 const welcome=$("welcomeScreen"),member=$("memberView"),panel=$("schoolProfilePanel");
 const observer=new MutationObserver(()=>{const p=getProfile();if(p?.school_id&&member&&!member.classList.contains("hidden"))refreshMemberBilling();if(welcome&&!welcome.classList.contains("hidden")&&document.body.classList.contains("ws241-subscription-alert-active"))welcome.classList.add("ws241-billing-glow");injectWebmasterBilling()});
 [welcome,member,panel].filter(Boolean).forEach(node=>observer.observe(node,{attributes:true,childList:true,subtree:node===panel,attributeFilter:["class"]}));
 window.addEventListener("focus",()=>{setTimeout(refreshMemberBilling,250);setTimeout(injectWebmasterBilling,250)});
 setTimeout(()=>{refreshMemberBilling();injectWebmasterBilling()},900);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
window.__ws241RefreshSubscriptionBilling=refreshMemberBilling;
})();