
const SUPABASE_URL="https://moqqalncnmgjowwgiabb.supabase.co";
const SUPABASE_KEY="sb_publishable_keblVehP0UnPu0vaASWmaA_dtGs6qIw";
const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});window.__ws241Client=client;
if("serviceWorker" in navigator&&location.protocol==="https:"){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js?v=20261223-performance-recovery-1",{updateViaCache:"none"}).catch(err=>console.warn("Service worker non enregistré",err)));}
const nativeRefreshButton=document.getElementById("nativeAppRefresh");
const isInstalledApp=()=>window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
if(nativeRefreshButton)nativeRefreshButton.classList.remove("hidden");
nativeRefreshButton?.addEventListener("click",async()=>{
 nativeRefreshButton.disabled=true;nativeRefreshButton.textContent="…";
 try{
  if("serviceWorker" in navigator){
   const registration=await navigator.serviceWorker.getRegistration();
   if(registration){
    await registration.update();
    if(registration.waiting){registration.waiting.postMessage({type:"SKIP_WAITING"});await new Promise(resolve=>{const done=()=>{navigator.serviceWorker.removeEventListener("controllerchange",done);resolve()};navigator.serviceWorker.addEventListener("controllerchange",done);setTimeout(done,1800)})}
   }
  }
 }catch(err){console.warn("Actualisation de l’application :",err)}
 window.location.reload();
});
let deferredInstallPrompt=null;
const installButton=document.getElementById("installAppBtn"),installHelp=document.getElementById("installHelp");
function showInstallHelp(){installHelp?.classList.remove("hidden")}
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();deferredInstallPrompt=event;if(installButton){installButton.classList.add("install-ready");installButton.textContent="⬇ Installer l’application";installButton.classList.remove("hidden")}});
window.addEventListener("appinstalled",()=>{deferredInstallPrompt=null;if(installButton){installButton.textContent="Application installée";installButton.disabled=true;installButton.classList.remove("install-ready")}installHelp?.classList.add("hidden")});
if(installButton)installButton.addEventListener("click",async()=>{
 if(deferredInstallPrompt){deferredInstallPrompt.prompt();const choice=await deferredInstallPrompt.userChoice;if(choice?.outcome==="accepted"){installButton.textContent="Installation en cours…"}deferredInstallPrompt=null}
 else showInstallHelp();
});
document.getElementById("closeInstallHelp")?.addEventListener("click",()=>installHelp?.classList.add("hidden"));
installHelp?.addEventListener("click",e=>{if(e.target===installHelp)installHelp.classList.add("hidden")});
if(window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone){if(installButton){installButton.textContent="Application installée";installButton.disabled=true}}

const $=id=>document.getElementById(id);

// Le formulaire de connexion est branché immédiatement, avant les autres modules de l’interface.
$("loginForm").addEventListener("submit",async e=>{
 e.preventDefault();clearError("loginError");
 const identifier=$("identifier").value.trim(),password=$("password").value,temporaryMode=!!$("useTemporaryCode")?.checked,button=$("loginButton");
 if(!identifier||!password){error("loginError","Renseigne ton identifiant et ton mot de passe ou ton code temporaire.");return}
 if(temporaryMode&&identifier.includes("@")){error("loginError","Le code temporaire s'utilise avec ton numéro de téléphone au format +241.");return}
 const isEmailLogin=identifier.includes("@");
 const normalizePhoneInput=value=>{
  let digits=String(value||"").replace(/\D/g,"");
  if(digits.startsWith("00241"))digits=digits.slice(2);
  if(digits.length===8)digits="241"+digits;
  return /^241[0-9]{8}$/.test(digits)?"+"+digits:"";
 };
 const normalizedPhoneLogin=isEmailLogin?"":normalizePhoneInput(identifier);
 if(isEmailLogin&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)){error("loginError","Identifiant incorrect.");return}
 if(!isEmailLogin&&!normalizedPhoneLogin){error("loginError","Saisis un numéro gabonais valide : +241 66 23 36 80 (avec ou sans espaces).");return}
 button.disabled=true;button.textContent="Connexion…";
 let authenticated=false;
 try{
  let authData;
  if(isEmailLogin){
   const result=await client.auth.signInWithPassword({email:identifier.toLowerCase(),password});
   if(result.error)throw result.error;
   authData=result.data;
   const {data:loginProfile,error:loginProfileError}=await client.from("profiles").select("role").eq("user_id",authData?.user?.id||"").maybeSingle();
   if(loginProfileError||loginProfile?.role!=="webmaster_admin"){
    await client.auth.signOut();
    authData=null;
    throw new Error("La connexion par adresse e-mail est réservée au Webmaster. Utilise ton numéro +241.");
   }
  }else{
   const loginIdentifier=normalizedPhoneLogin;
   const {data:phoneData,error:phoneError}=await client.functions.invoke("login-with-phone",{body:{phone:loginIdentifier,password:temporaryMode?"":password,temporary_code:temporaryMode?password:""}});
   if(phoneError){
    let detail="";
    try{const payload=await phoneError.context?.clone?.().json();detail=String(payload?.error||"")}catch{}
    throw new Error(detail||"Téléphone ou mot de passe incorrect. Vérifie le format +241 et le mot de passe attribué.");
   }
   if(phoneData?.error)throw new Error(phoneData.error);
   if(!phoneData?.access_token||!phoneData?.refresh_token)throw new Error("Identifiants incorrects.");
   const {data:sessionData,error:sessionError}=await client.auth.setSession({access_token:phoneData.access_token,refresh_token:phoneData.refresh_token});
   if(sessionError)throw sessionError;
   authData=sessionData;
  }
  if(!authData?.user?.id)throw new Error("Supabase n’a pas retourné de compte utilisateur.");
  authenticated=true;
  await renderSession(authData.user);
 }catch(err){
  console.error("[Web School 241] Connexion :",err);
  const msg=String(err?.message||"");
  if(authenticated){
   error("loginError","Identifiants validés. La session est conservée, mais l’ouverture de l’espace a rencontré un problème : "+(msg||"actualise la page pour reprendre."));
  }else if(isEmailLogin){
   error("loginError","La connexion par e-mail est réservée au Webmaster. Tous les autres comptes doivent utiliser leur numéro de téléphone au format +241 et leur mot de passe initial ou personnel.");
  }else{
   error("loginError",msg.includes("Identifiants")||msg.includes("Invalid login credentials")?"Téléphone ou mot de passe incorrect.":"Connexion impossible : "+(msg||"réessaie dans quelques instants."));
  }
 }finally{button.disabled=false;button.textContent="Se connecter"}
});
let agentPlatformCoverUrl=null,agentBrandingLoadPromise=null;
let currentUser=null,currentProfile=null,currentSchoolData=null,openedSchoolProfileId=null,capturedSchoolGps=null,webmasterSupportChannel=null,memberNotificationChannel=null,schoolBrandingChannel=null,platformOpeningImageUrl=null,platformLogoUrl=null;window.__ws241IsWebmaster=()=>currentProfile?.role==="webmaster_admin";
let parentViewMode=false;let blogPeopleCache=[];let activeBlogPhoto=null;let pendingSharedPostId=null;let activeSchoolConversationId=null;let messagingLiveChannel=null;
function show(view){if(nativeRefreshButton)nativeRefreshButton.classList.toggle("hidden",view!=="loginView"&&!isInstalledApp());if(view==="loginView"){const baby=$("loginBabyImage"),openingBaby=$("platformOpeningSplashImage");if(baby){const logoForLogin=platformLogoUrl||"./app-icon.svg";baby.src=logoForLogin;baby.classList.remove("hidden")}const logo=$("brandLogo"),fallback=$("brandLogoFallback"),platformLogo=platformLogoUrl||"./app-icon.svg";if(logo&&platformLogo){logo.onerror=()=>{logo.onerror=null;logo.classList.add("hidden");fallback?.classList.remove("hidden")};logo.src=platformLogo;logo.classList.remove("hidden");fallback?.classList.add("hidden");$("brandName").textContent="WEB SCHOOL 241";$("topAccountLabel").textContent="WEB SCHOOL 241"}}["loginView","schoolChoiceView","activationView","webmasterView","memberView","notificationPage","parentPublicView"].forEach(id=>$(id)?.classList.toggle("hidden",id!==view));if(currentProfile&&["webmasterView","memberView","notificationPage","parentPublicView"].includes(view))applyNavbarIdentity();$("canteenWorkspace")?.classList.add("hidden");$("studentWorkspace").classList.toggle("hidden",view!=="memberView"||(currentProfile&&currentProfile.role==="parent"));$("parentJspPanel")?.classList.add("hidden");$("notificationPanel")?.classList.add("hidden");document.body.classList.toggle("webmaster-dashboard",!!(currentProfile&&currentProfile.role==="webmaster_admin"&&["webmasterView","notificationPage","parentPublicView"].includes(view)));document.body.classList.toggle("member-dashboard",!!(currentProfile&&currentProfile.role!=="webmaster_admin"&&["memberView","notificationPage","parentPublicView"].includes(view)));document.body.classList.toggle("parent-scroll-mode",!!(currentProfile&&currentProfile.role==="parent"&&["memberView","notificationPage","parentPublicView"].includes(view)));if(["webmasterView","memberView","notificationPage","parentPublicView"].includes(view)){document.body.classList.add("dashboard-fixed");$("menuToggle")?.classList.toggle("hidden",view==="parentPublicView")}else{document.body.classList.remove("dashboard-fixed","webmaster-dashboard","member-dashboard");$("menuToggle")?.classList.add("hidden")} $("globalSearchToggle")?.classList.toggle("hidden",!["webmasterView","memberView"].includes(view)||!adminSearchEnabled());$("globalMessagingShortcut")?.classList.toggle("hidden",!["webmasterView","memberView"].includes(view));if(currentUser){wsFriendHeartbeat();if(!wsFriendHeartbeatTimer)wsFriendHeartbeatTimer=setInterval(wsFriendHeartbeat,45000)}}
let dashboardReturnView="memberView";

async function loadSchoolPersonnelPanel(){
 const host=$("schoolPersonnelRows"),status=$("schoolPersonnelStatus");
 if(!host||!currentProfile?.school_id)return;
 const role=currentProfile.role,isSecretary=role==="school_staff"&&typeof adminIsSecretary==="function"&&adminIsSecretary();
 $("schoolPersonnelSubtitle").textContent=isSecretary?"Inscription des élèves et gestion de leur statut.":"Gestion du personnel, des élèves et des classes de votre établissement.";
 host.innerHTML='<div class="empty">Chargement des personnes de votre établissement…</div>';
 status.textContent="Chargement en cours…";
 const safeInvoke=async(action)=>{
  const {data,error}=await client.functions.invoke("create-school-member",{body:{action}});
  if(error){
   let detail="";
   try{const ctx=error.context;if(ctx?.clone){const body=await ctx.clone().json();detail=body?.error||body?.message||""}else if(ctx?.json){const body=await ctx.json();detail=body?.error||body?.message||""}}catch(_){}
   throw new Error(detail||(error.name==="FunctionsHttpError"?"Le serveur n’a pas pu charger ces informations. Réessayez dans un instant.":"Chargement impossible. Vérifiez votre connexion puis réessayez."));
  }
  if(data?.error)throw new Error(data.error);
  if(!data?.success)throw new Error(data?.message||"Le serveur n’a pas confirmé le chargement.");
  return data;
 };
 // Le personnel et les élèves sont chargés indépendamment : une erreur sur l’un
 // ne doit jamais empêcher l’affichage des données disponibles de l’autre.
 const [staffResult,studentResult]=await Promise.allSettled([
  safeInvoke("list-staff"),
  safeInvoke("list-students")
 ]);
 const staff=staffResult.status==="fulfilled"?(staffResult.value.staff||[]):[];
 const students=studentResult.status==="fulfilled"?(studentResult.value.students||[]):[];
 const staffError=staffResult.status==="rejected"?staffResult.reason?.message:"";
 const studentError=studentResult.status==="rejected"?studentResult.reason?.message:"";
 const entries=[
  ...staff.map(p=>({kind:"staff",id:p.user_id,role:p.role,name:[p.first_name,p.last_name].filter(Boolean).join(" "),detail:p.position_title||({teacher:"Enseignant",school_director:"Directeur d’établissement",school_staff:"Personnel administratif"}[p.role]||p.role),search:[p.first_name,p.last_name,p.display_name,p.position_title,p.role,p.email,p.employee_number,p.matricule].filter(Boolean).join(" ")})),
  ...students.map(e=>({kind:"student",id:e.id,name:[e.students?.first_name,e.students?.last_name].filter(Boolean).join(" "),detail:(e.students?.student_number||"")+(e.classrooms?.name?" · "+e.classrooms.name:""),status:e.status,search:[e.students?.first_name,e.students?.last_name,e.students?.display_name,e.students?.student_number,e.classrooms?.name].filter(Boolean).join(" ")}))
 ];
 host.innerHTML=entries.map(x=>'<article class="personnel-agent-row" data-personnel-search="'+escapeHtml(x.search||x.name||"")+'"><div class="personnel-agent-main"><strong>'+escapeHtml(x.name||"Sans nom")+'</strong><small>'+escapeHtml(x.detail||"")+'</small></div><span class="personnel-agent-status">'+(x.kind==="student"?(x.status==="suspended"?"Suspendu":"Élève"):escapeHtml(x.detail||"Personnel"))+'</span>'+(x.kind==="student"?'<button type="button" class="btn secondary" data-enrollment-status="'+escapeHtml(x.id)+'" data-next-status="'+(x.status==="suspended"?"active":"suspended")+'" '+(x.status==="suspended"&&isSecretary?"disabled":"")+'>'+(x.status==="suspended"?(isSecretary?"Réactivation direction":"Réactiver"):"Suspendre")+'</button>':((leadership()||secretary())&&x.role!=="school_founder"?'<button type="button" class="btn secondary" data-reset-password="'+escapeHtml(x.id)+'">Réinitialiser le mot de passe</button><small data-reset-status role="status"></small>':""))+'</article>').join("")||'<div class="empty">Aucun membre ni élève enregistré dans cet établissement.</div>';
 const searchInput=$("schoolPersonnelSearchInput");
 const applyFilter=()=>{
  const term=(searchInput?.value||"").trim().toLocaleLowerCase("fr");
  host.querySelectorAll(".personnel-agent-row").forEach(row=>{
   const haystack=(row.dataset.personnelSearch||row.textContent||"").toLocaleLowerCase("fr");
   row.hidden=!!term&&!haystack.includes(term);
  });
 };
 applyFilter();
 if(staffError||studentError){
  const parts=[];if(staffError)parts.push("Personnel : "+staffError);if(studentError)parts.push("Élèves : "+studentError);
  status.textContent=parts.join(" · ")+(entries.length?" Les autres données chargées restent affichées.":"");
 }else status.textContent=entries.length?staff.length+" membre(s) du personnel · "+students.length+" élève(s) chargé(s).":"Aucune personne enregistrée pour le moment.";
 host.querySelectorAll("[data-reset-password]").forEach(button=>button.addEventListener("click",async()=>{
  const row=button.closest(".personnel-agent-row"),statusNode=row?.querySelector("[data-reset-status]");
  if(!confirm("Réinitialiser le mot de passe de ce collaborateur ? Son ancien mot de passe cessera de fonctionner."))return;
  button.disabled=true;button.textContent="Réinitialisation…";
  try{const {data,error}=await client.functions.invoke("password-reset-requests",{body:{action:"generate-staff-temporary-code",target_user_id:button.dataset.resetPassword}});if(error||data?.error)throw new Error(data?.error||error.message);if(statusNode)statusNode.textContent="Mot de passe initial rétabli. Le titulaire devra le personnaliser à sa prochaine connexion.";button.textContent="Réinitialisé";}
  catch(e){if(statusNode)statusNode.textContent="Échec : "+e.message;button.disabled=false;button.textContent="Réessayer";}
 }));
 host.querySelectorAll("[data-enrollment-status]").forEach(button=>button.addEventListener("click",async()=>{
  const next=button.dataset.nextStatus;if(!confirm(next==="suspended"?"Suspendre cet élève ?":"Réactiver cet élève ?"))return;
  button.disabled=true;
  try{const r=await safeInvoke("set-student-status",{enrollment_id:button.dataset.enrollmentStatus,status:next});status.textContent=r.message||"Statut mis à jour.";await loadSchoolPersonnelPanel()}
  catch(e){status.textContent=e.message;button.disabled=false}
  // Le statut est envoyé par la fonction dédiée, avec l'identifiant et la valeur demandés.
 }));
}
function setupSchoolPersonnelControls(){
 const panel=$("schoolPersonnelPanel");if(!panel||panel.dataset.bound==="true")return;panel.dataset.bound="true";
 const status=$("schoolPersonnelStatus"),rows=$("schoolPersonnelRows");
 const role=()=>currentProfile?.role;
 const secretary=()=>role()==="school_staff"&&typeof adminIsSecretary==="function"&&adminIsSecretary();
 const leadership=()=>["school_founder","school_director"].includes(role());
 const buttons=[["schoolPersonnelAddButton","add"],["schoolPersonnelRemoveButton","remove"],["schoolPersonnelAssignButton","assign"]];
 const setMode=mode=>buttons.forEach(([id,key])=>$(id).setAttribute("aria-pressed",String(mode===key)));
 const invoke=async body=>{const {data,error}=await client.functions.invoke("create-school-member",{body});if(error){let serverMessage="";try{const context=error.context;if(context?.clone){const payload=await context.clone().json();serverMessage=payload?.error||payload?.message||""}else if(context?.json){const payload=await context.json();serverMessage=payload?.error||payload?.message||""}}catch(_){}const fallback=error.name==="FunctionsHttpError"?"L’enregistrement n’a pas abouti. Le serveur a rencontré un problème ; aucune confirmation de création ne peut être donnée.":(error.message||"Opération impossible.");throw new Error(serverMessage||fallback)}if(data?.error)throw new Error(data.error);if(!data?.success)throw new Error(data?.message||"Le serveur n’a pas confirmé l’enregistrement.");return data};
 const loadClasses=async()=>{const classes=await wsFetchAllRows((from,to)=>client.from("classrooms").select("id,name,grade_level,capacity,individual_seat_count,bench_table_count,seats_per_bench,seating_configured").eq("school_id",currentProfile.school_id).order("name").range(from,to));if(!classes.length)return classes;const enrollments=await wsFetchAllRows((from,to)=>client.from("student_enrollments").select("classroom_id").eq("school_id",currentProfile.school_id).eq("academic_year",currentAcademicYear()).eq("status","active").in("classroom_id",classes.map(c=>c.id)).range(from,to));const counts=new Map();enrollments.forEach(row=>counts.set(row.classroom_id,(counts.get(row.classroom_id)||0)+1));return classes.map(c=>{const configured=!!c.seating_configured||Number(c.capacity||0)>0;const capacity=configured?(c.seating_configured?Number(c.individual_seat_count||0)+Number(c.bench_table_count||0)*Number(c.seats_per_bench||0):Number(c.capacity||0)):0;return {...c,capacity_configured:capacity>0,capacity,enrolled_count:counts.get(c.id)||0,available_places:capacity>0?Math.max(0,capacity-(counts.get(c.id)||0)):null}})};
 const openModal=(title,content,onReady)=>{const modal=document.createElement("div");modal.className="personnel-agent-modal";modal.innerHTML='<section class="personnel-agent-dialog" role="dialog" aria-modal="true"><button type="button" class="personnel-agent-close" aria-label="Fermer">×</button><div class="eyebrow">PERSONNEL DE L’ÉTABLISSEMENT</div><h3>'+title+'</h3><form id="schoolPersonnelModalForm">'+content+'<p class="personnel-agent-message" id="schoolPersonnelModalMessage" role="status"></p><div class="personnel-agent-buttons"><button type="button" class="btn secondary" id="schoolPersonnelCancel">Annuler</button><button type="submit" class="btn primary" id="schoolPersonnelSubmit">Enregistrer</button></div></form></section>';document.body.append(modal);const close=()=>modal.remove();modal.querySelector(".personnel-agent-close").onclick=close;$("schoolPersonnelCancel").onclick=close;modal.addEventListener("click",e=>{if(e.target===modal)close()});onReady?.(modal,close);return modal};
 const field=(label,id,type="text",required=true,placeholder="")=>'<div class="field"><label for="'+id+'">'+label+'</label><input id="'+id+'" type="'+type+'" '+(required?"required":"")+' placeholder="'+placeholder+'"></div>';
 const classOptions=(classes,forEnrollment=false)=>'<option value="">Choisir une classe…</option>'+classes.map(c=>{const label=forEnrollment?(c.capacity_configured?c.name+" · "+c.enrolled_count+"/"+c.capacity+" · "+c.available_places+" place(s) libre(s)":c.name+" · capacité non configurée"):c.name;const disabled=forEnrollment&&(!c.capacity_configured||c.available_places<=0);return '<option value="'+escapeHtml(c.id)+'" '+(disabled?"disabled":"")+'>'+escapeHtml(label)+(disabled&&c.capacity_configured?" · complète":"")+'</option>'}).join("");
 const add=async()=>{
  const modal=openModal("Ajouter",'<div class="field"><label for="spKind">Que souhaites-tu ajouter ?</label><select id="spKind">'+(secretary()?'<option value="student">Élève</option>':'<option value="member">Membre du personnel</option><option value="student">Élève</option><option value="class">Salle de classe</option>')+'</select></div><div id="spFields"></div>');
  const kind=$("spKind"),fields=$("spFields"),form=$("schoolPersonnelModalForm"),message=$("schoolPersonnelModalMessage"),submit=$("schoolPersonnelSubmit");
  let classes=[];try{classes=await loadClasses()}catch(e){message.textContent="Classes indisponibles : "+e.message}
  const render=()=>{
   if(kind.value==="class"){fields.innerHTML=field("Nom de la classe *","spClassName")+field("Niveau scolaire","spGrade", "text",false)+field("Capacité *","spCapacity","number",true,"30");}
   else if(kind.value==="student"){fields.innerHTML=field("Prénom de l’élève *","spFirst")+field("Nom de l’élève *","spLast")+field("Date de naissance","spBirth","date",false)+'<div class="field"><label for="spGender">Sexe</label><select id="spGender"><option value="">Non précisé</option><option value="male">Masculin</option><option value="female">Féminin</option></select></div><div class="field"><label for="spClass">Classe *</label><select id="spClass" required>'+classOptions(classes,true)+'</select></div><p class="sub">Les classes complètes ou dont la capacité n’est pas configurée ne peuvent pas recevoir de nouvel élève.</p><h4>Compte du parent</h4><div class="field"><label for="spParentMode">Le parent possède-t-il déjà un compte ?</label><select id="spParentMode"><option value="new">Nouveau parent — créer son compte</option><option value="existing">Ancien parent — retrouver son compte</option></select></div><div id="spParentExistingFields" class="hidden"><div class="field"><label for="spParentSearch">Nom du parent déjà inscrit *</label><input id="spParentSearch" autocomplete="off" placeholder="Saisir le nom du parent"></div><div id="spParentSearchResults" class="personnel-agent-list" aria-live="polite"></div><p id="spParentSelected" class="sub" role="status">Aucun parent sélectionné.</p></div><div id="spParentNewFields">'+field("Prénom du parent *","spParentFirst")+field("Nom du parent *","spParentLast")+field("Téléphone du parent *","spParentPhone","tel",true,"+241…")+field("E-mail du parent (facultatif)","spParentEmail","email",false)+'</div><div class="field"><label for="spRelationship">Lien avec l’enfant</label><select id="spRelationship"><option value="parent">Parent</option><option value="mother">Mère</option><option value="father">Père</option><option value="guardian">Tuteur / Tutrice</option></select></div>';}
   else{fields.innerHTML='<div class="field"><label for="spRole">Fonction *</label><select id="spRole"><option value="school_staff" data-title="Secrétaire">Secrétaire</option><option value="school_staff" data-title="Coordination pédagogique">Coordinateur / Coordinatrice</option><option value="school_staff" data-title="Personnel administratif">Personnel administratif</option><option value="school_staff" data-title="Adjoint">Adjoint</option><option value="school_staff" data-title="Autre">Autre</option><option value="teacher" data-title="Enseignant">Enseignant</option>'+(role()==="school_founder"?'<option value="school_director" data-title="Directeur d’établissement">Directeur</option>':"")+'</select></div><div id="spCustomTitleWrap" class="field hidden"><label for="spTitle">Préciser le poste *</label><input id="spTitle" maxlength="80" placeholder="Nom du poste personnalisé"></div>'+field("Prénom *","spFirst")+field("Nom *","spLast")+field("Téléphone avec indicatif (+241) *","spPhone","tel",true)+field("Adresse e-mail de contact (facultative)","spEmail","email",false)+'<p class="sub wide">Mot de passe initial attribué automatiquement ; changement obligatoire à la première connexion.</p>'+field("Date de prise de poste *","spDate","date",true,new Date().toISOString().slice(0,10))+'<div class="field"><label for="spClass">Classe (obligatoire pour un enseignant)</label><select id="spClass">'+classOptions(classes)+'</select></div>';const updateTitle=()=>{const opt=$("spRole").selectedOptions[0],wrap=$("spCustomTitleWrap");wrap.classList.toggle("hidden",opt?.dataset.title!=="Autre")};$("spRole").onchange=updateTitle;updateTitle();}
  };
  let selectedParentUserId=null,parentSearchTimer=null;
  let parentMode=null,parentExistingFields=null,parentNewFields=null,parentSearch=null,parentSearchResults=null,parentSelected=null;
  const bindParentFields=()=>{
   clearTimeout(parentSearchTimer);selectedParentUserId=null;
   parentMode=$("spParentMode");parentExistingFields=$("spParentExistingFields");parentNewFields=$("spParentNewFields");parentSearch=$("spParentSearch");parentSearchResults=$("spParentSearchResults");parentSelected=$("spParentSelected");
   if(!parentMode)return;
   const setParentMode=()=>{
    const existing=parentMode.value==="existing";
    parentExistingFields.classList.toggle("hidden",!existing);parentNewFields.classList.toggle("hidden",existing);
    parentNewFields.querySelectorAll("input").forEach(input=>input.required=!existing&&input.id!=="spParentEmail");
    parentSearch.required=existing;selectedParentUserId=null;parentSelected.textContent="Aucun parent sélectionné.";parentSearchResults.innerHTML="";
   };
   parentMode.addEventListener("change",setParentMode);setParentMode();
   parentSearch.addEventListener("input",()=>{
    clearTimeout(parentSearchTimer);selectedParentUserId=null;parentSelected.textContent="Aucun parent sélectionné.";
    const query=parentSearch.value.trim();if(query.length<2){parentSearchResults.innerHTML="";return}
    parentSearchResults.innerHTML='<div class="empty">Recherche des comptes parents…</div>';
    parentSearchTimer=setTimeout(async()=>{
     try{
      const found=await invoke({action:"search-parents",query}),parents=found.parents||[];
      parentSearchResults.innerHTML=parents.map(p=>'<button type="button" class="personnel-agent-row parent-result" data-parent-id="'+escapeHtml(p.user_id)+'"><span><strong>'+escapeHtml(p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" "))+'</strong><small>Téléphone : '+escapeHtml(p.phone_masked||"non renseigné")+'</small></span><span>Choisir</span></button>').join("")||'<div class="empty">Aucun compte parent trouvé pour ce nom.</div>';
      parentSearchResults.querySelectorAll("[data-parent-id]").forEach(button=>button.addEventListener("click",()=>{
       selectedParentUserId=button.dataset.parentId;parentSelected.textContent="Parent sélectionné : "+button.querySelector("strong").textContent;
       parentSearchResults.querySelectorAll("[data-parent-id]").forEach(other=>other.classList.toggle("active",other===button));
      }));
     }catch(err){parentSearchResults.innerHTML='<div class="empty">'+escapeHtml(err.message)+'</div>'}
    },250);
   });
  };
  kind.onchange=()=>{render();bindParentFields()};render();bindParentFields();
  form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;message.textContent="Enregistrement sécurisé…";try{
   let result;
   if(kind.value==="class")result=await invoke({action:"create-classroom",name:$("spClassName").value.trim(),grade_level:$("spGrade").value.trim(),capacity:Number($("spCapacity").value||30)});
   else if(kind.value==="student"){
    const parentModeValue=$("spParentMode").value;
    if(parentModeValue==="existing"&&!selectedParentUserId)throw new Error("Retrouvez et sélectionnez le compte du parent avant de continuer.");
    result=await invoke({action:"create-student",first_name:$("spFirst").value.trim(),last_name:$("spLast").value.trim(),birth_date:$("spBirth").value||null,gender:$("spGender").value||null,classroom_id:$("spClass").value,parent_mode:parentModeValue,parent_user_id:selectedParentUserId,parent_first_name:$("spParentFirst").value.trim(),parent_last_name:$("spParentLast").value.trim(),parent_phone:$("spParentPhone").value.trim(),parent_email:$("spParentEmail").value.trim(),parent_relationship:$("spRelationship").value});
   }
   else result=await invoke({action:"create-staff",role:$("spRole").value,position_title:$("spRole").selectedOptions[0]?.dataset.title==="Autre"?$("spTitle").value.trim():$("spRole").selectedOptions[0]?.dataset.title,first_name:$("spFirst").value.trim(),last_name:$("spLast").value.trim(),phone:$("spPhone").value.trim(),email:$("spEmail").value.trim(),effective_date:$("spDate").value,classroom_id:$("spClass").value});
   message.textContent=result.message||"Enregistrement terminé.";
   if(result.parent_account_created)message.textContent+=" Identifiant Parent.E : "+result.parent_login_identifier+" · Mot de passe provisoire : "+result.parent_temporary_password+" (à remettre confidentiellement).";
   await loadSchoolPersonnelPanel();submit.disabled=false;submit.textContent="Terminer";form.onsubmit=ev=>{ev.preventDefault();modal.remove()};
  }catch(err){message.textContent="Échec : "+err.message;submit.disabled=false}
  };
 };
 const remove=async()=>{
  if(!leadership()&&!secretary())return;
  const modal=openModal("Retirer",'<p class="sub">Choisis une personne ou un élève. La secrétaire ne peut retirer personne.</p><div id="spRemoveRows" class="personnel-agent-list"></div>');
  const box=$("spRemoveRows");box.innerHTML='<div class="empty">Chargement…</div>';
  try{const data=await invoke({action:"list-students"});let staff=[];if(leadership()){const r=await invoke({action:"list-staff"});staff=r.staff||[]}
   const students=data.students||[];
   box.innerHTML=[...staff.map(x=>({kind:"staff",id:x.user_id,name:[x.first_name,x.last_name].filter(Boolean).join(" "),label:x.position_title||x.role})),...students.map(x=>({kind:"student",id:x.id,name:[x.students?.first_name,x.students?.last_name].filter(Boolean).join(" "),label:x.classrooms?.name||"Élève"}))].map(x=>'<div class="personnel-agent-row"><div class="personnel-agent-main"><strong>'+escapeHtml(x.name)+'</strong><small>'+escapeHtml(x.label)+'</small></div><button class="btn secondary" type="button" data-kind="'+x.kind+'" data-id="'+escapeHtml(x.id)+'">Retirer</button></div>').join("")||'<div class="empty">Aucun élément à retirer.</div>';
   box.querySelectorAll("button[data-id]").forEach(b=>b.onclick=async()=>{if(!confirm("Confirmer le retrait ? Les dossiers et historiques seront conservés."))return;b.disabled=true;try{const r=await invoke(b.dataset.kind==="staff"?{action:"remove-staff",user_id:b.dataset.id}:{action:"remove-student",enrollment_id:b.dataset.id});status.textContent=r.message;await loadSchoolPersonnelPanel();b.closest(".personnel-agent-row")?.remove()}catch(e){status.textContent=e.message;b.disabled=false}});
  }catch(e){box.innerHTML='<div class="empty">'+escapeHtml(e.message)+'</div>'}
 };
 const assign=async()=>{
  if(!leadership())return;
  const modal=openModal("Affecter à une classe",'<div class="field"><label for="spAssignMember">Enseignant / membre *</label><select id="spAssignMember" required></select></div><div class="field"><label for="spAssignClass">Classe *</label><select id="spAssignClass" required></select></div>');
  const member=$("spAssignMember"),room=$("spAssignClass"),form=$("schoolPersonnelModalForm"),message=$("schoolPersonnelModalMessage"),submit=$("schoolPersonnelSubmit");
  try{const [staffData,classes]=await Promise.all([invoke({action:"list-staff"}),loadClasses()]);member.innerHTML='<option value="">Choisir…</option>'+(staffData.staff||[]).filter(x=>["teacher","school_staff"].includes(x.role)).map(x=>'<option value="'+escapeHtml(x.user_id)+'">'+escapeHtml([x.first_name,x.last_name].filter(Boolean).join(" "))+' · '+escapeHtml(x.position_title||x.role)+'</option>').join("");room.innerHTML=classOptions(classes)}catch(e){message.textContent=e.message;submit.disabled=true;return}
  form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{const r=await invoke({action:"assign-staff",user_id:member.value,classroom_id:room.value});message.textContent=r.message;submit.textContent="Terminer";submit.disabled=false;form.onsubmit=ev=>{ev.preventDefault();modal.remove()}}catch(err){message.textContent=err.message;submit.disabled=false}};
 };
 $("schoolPersonnelAddButton").onclick=()=>{setMode("add");add()};
 $("schoolPersonnelRemoveButton").onclick=()=>{setMode("remove");remove()};
 $("schoolPersonnelAssignButton").onclick=()=>{setMode("assign");assign()};
 $("schoolPersonnelRemoveButton").disabled=secretary();
 $("schoolPersonnelAssignButton").disabled=secretary();
 const searchInput=$("schoolPersonnelSearchInput");
 if(searchInput&&searchInput.dataset.bound!=="true"){
  searchInput.dataset.bound="true";
  searchInput.addEventListener("input",()=>{
   const term=searchInput.value.trim().toLocaleLowerCase("fr");
   rows.querySelectorAll(".personnel-agent-row").forEach(row=>{
    row.hidden=!!term&&!row.textContent.toLocaleLowerCase("fr").includes(term);
   });
  });
 }
}


async function loadWebmasterPosts(){
 const host=$("webmasterPostFeed"),status=$("webmasterPostStatus");
 if(!host||!status)return;
 host.innerHTML='<div class="empty">Chargement des postes…</div>';
 status.textContent="Récupération des fonctions et des personnes affectées dans tous les établissements…";
 try{
  const {data:assignments,error}=await client.from("staff_assignments")
   .select("id,user_id,school_id,position_title,is_active,ended_at")
   .eq("is_active",true).is("ended_at",null)
   .not("position_title","is",null).order("position_title",{ascending:true}).limit(5000);
  if(error)throw error;
  const valid=(assignments||[]).filter(a=>String(a.position_title||"").trim());
  if(!valid.length){
   host.innerHTML='<div class="empty">Aucun poste actif n’est encore enregistré dans les établissements.</div>';
   status.textContent="0 poste actif · Les fonctions apparaîtront ici dès qu’une affectation sera enregistrée.";
   return;
  }
  const schoolIds=[...new Set(valid.map(a=>a.school_id).filter(Boolean))];
  const userIds=[...new Set(valid.map(a=>a.user_id).filter(Boolean))];
  const [schoolsRes,profilesRes]=await Promise.all([
   client.from("schools").select("id,name").in("id",schoolIds),
   client.from("profiles").select("user_id,display_name,first_name,last_name,role,gender,civility,avatar_url,phone,school_id").in("user_id",userIds)
  ]);
  if(schoolsRes.error)throw schoolsRes.error;
  if(profilesRes.error)throw profilesRes.error;
  const schools=new Map((schoolsRes.data||[]).map(s=>[s.id,s.name]));
  const people=new Map((profilesRes.data||[]).map(p=>[p.user_id,p]));
  const grouped=new Map();
  valid.forEach(a=>{
   const title=String(a.position_title).trim(),key=title.toLocaleLowerCase("fr-FR");
   if(!grouped.has(key))grouped.set(key,{title,people:[]});
   const p=people.get(a.user_id);
   const name=p?.display_name||[p?.first_name,p?.last_name].filter(Boolean).join(" ")||"Compte utilisateur";
   grouped.get(key).people.push({user_id:a.user_id,name,school:schools.get(a.school_id)||"Établissement non identifié",role:p?.role||"",avatar_url:p?.avatar_url||""});
  });
  host.innerHTML=[...grouped.values()].sort((a,b)=>a.title.localeCompare(b.title,"fr")).map(item=>{
   const rows=item.people.sort((a,b)=>a.school.localeCompare(b.school,"fr")||a.name.localeCompare(b.name,"fr")).map(person=>
    '<li><span><button type="button" class="webmaster-profile-link" data-webmaster-profile="'+escapeHtml(person.user_id||"")+'">'+escapeHtml(person.name)+'</button><small>'+escapeHtml(person.school)+'</small></span><small>'+escapeHtml(roleName(person.role)||"Personnel")+'</small></li>'
   ).join("");
   return '<article class="webmaster-post-card webmaster-position-card"><details class="webmaster-position-details"><summary><strong>'+escapeHtml(item.title)+'</strong><span class="webmaster-position-count" aria-label="'+item.people.length+'">'+item.people.length+'</span></summary><ul class="webmaster-position-schools">'+rows+'</ul></details></article>';
  }).join("");
  host.querySelectorAll(".webmaster-position-details").forEach(details=>{
   details.addEventListener("toggle",()=>{
    if(!details.open)return;
    host.querySelectorAll(".webmaster-position-details[open]").forEach(other=>{if(other!==details)other.open=false});
   });
  });
  status.textContent=grouped.size+" fonction(s) distincte(s) · "+valid.length+" affectation(s) active(s), avec les noms des personnes et leurs établissements.";
 }catch(error){
  host.innerHTML='<div class="empty">Impossible de charger les postes de la plateforme.</div>';
  status.textContent="Erreur : "+(error?.message||"chargement indisponible");
 }
}
function wsSchoolMapIcon(){
 return window.L.divIcon({
  className:"ws-school-marker-icon",
  html:'<span role="img" aria-label="Établissement scolaire">🏫</span>',
  iconSize:[40,44],
  iconAnchor:[20,42],
  popupAnchor:[0,-38]
 });
}
async function loadWebmasterSchoolsMap(){
 const host=$("webmasterMapList"),status=$("webmasterMapStatus"),mapHost=$("webmasterSchoolsMapCanvas");
 if(!host||!status||!mapHost)return;
 status.textContent="Chargement des établissements et de leurs coordonnées GPS…";
 host.innerHTML='<div class="empty">Chargement des établissements…</div>';
 try{
  const {data:schools,error}=await client.from("schools").select("id,name,school_code,city,country,latitude,longitude,status").is("deleted_at",null).order("name",{ascending:true}).limit(1000);
  if(error)throw error;
  const located=(schools||[]).filter(s=>Number.isFinite(Number(s.latitude))&&Number.isFinite(Number(s.longitude))&&s.latitude!==null&&s.longitude!==null);
  const missing=(schools||[]).length-located.length;
  await wsLoadMapLibrary();
  if(!window.__ws241SchoolsMap){
   window.__ws241SchoolsMap=window.L.map(mapHost,{zoomControl:true}).setView([0.42,9.45],6);
   window.__ws241SchoolsMapLayers={
    plan:window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors"}),
    satellite:window.L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Tiles © Esri"}),
    relief:window.L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",{maxZoom:17,attribution:"© OpenTopoMap · © OpenStreetMap"})
   };
   window.__ws241SchoolsMapLayers.plan.addTo(window.__ws241SchoolsMap);
   window.__ws241SchoolsMarkers=window.L.layerGroup().addTo(window.__ws241SchoolsMap);
   mapHost.addEventListener("click",event=>{
    const button=event.target.closest("[data-school-route]");
    if(button){const school=window.__ws241LocatedSchools?.find(s=>s.id===button.dataset.schoolRoute);if(school)openSchoolRoute(school.latitude,school.longitude)}
   });
   $("webmasterMapLayerControls")?.querySelectorAll("[data-school-map-layer]").forEach(button=>button.addEventListener("click",()=>{
    const layer=window.__ws241SchoolsMapLayers?.[button.dataset.schoolMapLayer];if(!layer)return;
    Object.values(window.__ws241SchoolsMapLayers).forEach(item=>{if(window.__ws241SchoolsMap.hasLayer(item))window.__ws241SchoolsMap.removeLayer(item)});
    layer.addTo(window.__ws241SchoolsMap);
    $("webmasterMapLayerControls").querySelectorAll("[data-school-map-layer]").forEach(b=>b.classList.toggle("active",b===button));
   }));
  }
  window.__ws241LocatedSchools=located;
  const markers=window.__ws241SchoolsMarkers;markers.clearLayers();
  located.forEach(s=>{
   const label=[s.name,s.school_code,s.city].filter(Boolean).join(" · ");
   window.L.marker([Number(s.latitude),Number(s.longitude)],{icon:wsSchoolMapIcon()}).addTo(markers).bindPopup('<strong>'+escapeHtml(s.name)+'</strong><br>'+escapeHtml([s.city,s.country].filter(Boolean).join(", "))+'<br><button type="button" class="btn primary" data-school-route="'+escapeHtml(s.id)+'">Itinéraire</button>');
  });
  const search=$("webmasterMapSearch");if(search&&!search.dataset.bound){search.dataset.bound="1";search.addEventListener("input",renderWebmasterMapList)}
  renderWebmasterMapList();
  status.textContent=located.length+" établissement(s) géolocalisé(s) · "+missing+" sans coordonnées GPS.";
  if(located.length){const bounds=window.L.latLngBounds(located.map(s=>[Number(s.latitude),Number(s.longitude)]));window.__ws241SchoolsMap.fitBounds(bounds,{padding:[25,25],maxZoom:13})}
  else window.__ws241SchoolsMap.setView([0.42,9.45],6);
  setTimeout(()=>window.__ws241SchoolsMap.invalidateSize(),120);
 }catch(error){host.innerHTML='<div class="empty">La carte des établissements est indisponible.</div>';status.textContent="Erreur : "+(error?.message||"chargement impossible");}
}
function renderWebmasterMapList(){
 const host=$("webmasterMapList"),search=$("webmasterMapSearch"),markers=window.__ws241SchoolsMarkers;
 if(!host)return;
 const term=(search?.value||"").trim().toLocaleLowerCase("fr");
 const schools=window.__ws241LocatedSchools||[];
 const visible=schools.filter(s=>[s.name,s.school_code,s.city,s.country].filter(Boolean).join(" ").toLocaleLowerCase("fr").includes(term));
 host.innerHTML=visible.map(s=>'<article class="webmaster-map-school"><div><strong>'+escapeHtml(s.name)+'</strong><small>'+escapeHtml([s.school_code,s.city,s.country].filter(Boolean).join(" · "))+'</small></div><button type="button" class="btn secondary" data-school-route="'+escapeHtml(s.id)+'">Itinéraire</button></article>').join("")||'<div class="empty">Aucun établissement géolocalisé correspondant à cette recherche.</div>';
 if(markers&&window.__ws241SchoolsMap){
  markers.clearLayers();
  visible.forEach(s=>window.L.marker([Number(s.latitude),Number(s.longitude)],{icon:wsSchoolMapIcon()}).addTo(markers).bindPopup('<strong>'+escapeHtml(s.name)+'</strong><br>'+escapeHtml([s.city,s.country].filter(Boolean).join(", "))+'<br><button type="button" class="btn primary" data-school-route="'+escapeHtml(s.id)+'">Itinéraire</button>'));
  if(visible.length===1)window.__ws241SchoolsMap.setView([Number(visible[0].latitude),Number(visible[0].longitude)],14);
 }
}

function adminIsSecretary(){return currentProfile?.role==="school_staff"&&/secr[ée]taire|secr[ée]tariat/i.test(currentProfile?.position_title||"")}
function isServicePromoAdmin(){return ["school_founder","school_director"].includes(currentProfile?.role)||adminIsSecretary()}
function setupQuickNav(view){
 const nav=$(view==="webmasterView"?"webmasterNav":"memberNav");if(!nav)return;
 // Menu Webmaster : Accueil puis Personnel. Les paramètres du compte et la déconnexion
 // restent accessibles depuis les commandes déjà présentes dans le tiroir.
 if(view==="webmasterView"){
  nav.replaceChildren();
  const homeButton=document.createElement("button");
  homeButton.type="button";
  homeButton.dataset.page="home";
  homeButton.textContent="Accueil";
  homeButton.className="active";
  const liveButton=document.createElement("button");
  liveButton.type="button";
  liveButton.dataset.page="live";
  liveButton.textContent="Live";
  const mapButton=document.createElement("button");
  mapButton.type="button";
  mapButton.dataset.page="map";
  mapButton.textContent="Carte";
  const messagingButton=document.createElement("button");
  messagingButton.type="button";
  messagingButton.dataset.page="messaging-hub";
  messagingButton.textContent="Messagerie";
  const personnelButton=document.createElement("button");
  personnelButton.type="button";
  personnelButton.dataset.page="personnel";
  personnelButton.textContent="Agents";
  const adminButton=document.createElement("button");adminButton.type="button";adminButton.dataset.page="admin";adminButton.textContent="Administration";
  const classroomButton=document.createElement("button");classroomButton.type="button";classroomButton.dataset.page="classes";classroomButton.textContent="Classes";
  const staffDirectoryButton=document.createElement("button");staffDirectoryButton.type="button";staffDirectoryButton.dataset.page="staff-directory";staffDirectoryButton.textContent="Élèves";
  const postButton=document.createElement("button");
  postButton.type="button";
  postButton.dataset.page="post";
  postButton.textContent="Postes";
  const jspButton=document.createElement("button");jspButton.type="button";jspButton.dataset.page="jsp";jspButton.textContent="JSP";
  const supabaseButton=document.createElement("button");supabaseButton.type="button";supabaseButton.dataset.page="supabase";supabaseButton.textContent="Supabase";
  const settingsButton=document.createElement("button");
  settingsButton.type="button";
  settingsButton.dataset.page="settings";
  settingsButton.textContent="⚙ Paramètres";
  const schoolsButton=document.createElement("button");schoolsButton.type="button";schoolsButton.dataset.page="schools";schoolsButton.textContent="Établissements";const friendsButton=document.createElement("button");friendsButton.type="button";friendsButton.dataset.page="friends-global";friendsButton.textContent="Amis";const blogsButton=document.createElement("button");blogsButton.type="button";blogsButton.dataset.page="blogs-global";blogsButton.textContent="Blogs";nav.append(homeButton,liveButton,mapButton,messagingButton,personnelButton,adminButton,classroomButton,staffDirectoryButton,postButton,schoolsButton,friendsButton,blogsButton,jspButton,supabaseButton,settingsButton);
  // Ordre alphabétique commun, avec Paramètres toujours en dernier.
  [...nav.querySelectorAll("button[data-page]")].sort((a,b)=>{
   const aSettings=a.dataset.page==="settings",bSettings=b.dataset.page==="settings";
   if(aSettings!==bSettings)return aSettings?1:-1;
   return a.textContent.trim().localeCompare(b.textContent.trim(),"fr",{sensitivity:"base",ignorePunctuation:true});
  }).forEach(button=>nav.appendChild(button));
  const drawer=$("drawerMenu"),installButton=$("installAppBtn");
  if(drawer){drawer.replaceChildren();if(installButton)drawer.appendChild(installButton);drawer.appendChild(nav);}
  const webmasterAdminHub=document.createElement("section");webmasterAdminHub.id="webmasterAdministrationHub";webmasterAdminHub.className="panel hidden";webmasterAdminHub.innerHTML='<div class="dashhead"><div><div class="eyebrow">Gestion de la plateforme</div><h2>Administration</h2><p class="sub">Choisissez l’espace de gestion à ouvrir.</p></div></div><div class="ws-admin-hub-grid"></div>';
  [personnelButton,classroomButton,staffDirectoryButton,postButton,schoolsButton].forEach(button=>button.classList.add("ws-admin-subnav-hidden"));
  const webmasterHubGrid=webmasterAdminHub.querySelector(".ws-admin-hub-grid");
  const webmasterAdminTargets=[["Établissements","schools","🏫"],["Élèves","staff-directory","🎓"],["Classes","classes","▦"],["Agents","personnel","👥"],["Postes","post","🧩"],["Créer un établissement","create","＋"]];
  webmasterAdminTargets.forEach(([label,page,icon])=>{const b=document.createElement("button");b.type="button";b.className="ws-admin-hub-item";b.innerHTML='<span aria-hidden="true">'+icon+'</span><strong>'+label+'</strong><span aria-hidden="true">›</span>';b.addEventListener("click",()=>showWebmasterPage(page));webmasterHubGrid.appendChild(b)});
  $("webmasterView").appendChild(webmasterAdminHub);
  const hideWebmasterSections=()=>{
   $("webmasterView").querySelectorAll("[data-nav-page]").forEach(node=>{
    node.classList.add("hidden");node.style.setProperty("display","none","important");
   });
   const home=$("webmasterNewBase");
   if(home){home.classList.add("hidden");home.style.setProperty("display","none","important");}
   const personnel=$("webmasterPersonnelPanel");
   if(personnel){personnel.classList.add("hidden");personnel.style.setProperty("display","none","important");}
   ["messagingHubPanel","platformMessagingPanel","schoolMessagingPanel","accountSettingsPanel","webmasterMapPanel","webmasterPostPanel","webmasterFriendsPanel","webmasterGlobalBlogPanel","parentJspPanel","webmasterAdministrationHub"].forEach(id=>{
    const panel=$(id);if(panel){panel.classList.add("hidden");panel.style.setProperty("display","none","important");}
   });
  };
  const showWebmasterPage=page=>{
   closeWebmasterDirectory();
   hideWebmasterSections();
   webmasterAdminHub.classList.toggle("hidden",page!=="administration");
   if(page==="administration"){webmasterAdminHub.style.setProperty("display","block","important");}else webmasterAdminHub.style.setProperty("display","none","important");
   homeButton.classList.toggle("active",page==="home");
   liveButton.classList.toggle("active",page==="live");
   mapButton.classList.toggle("active",page==="map");
   messagingButton.classList.toggle("active",page==="messaging-hub");
   adminButton.classList.toggle("active",page==="administration");
   personnelButton.classList.toggle("active",page==="personnel");staffDirectoryButton.classList.toggle("active",page==="staff-directory");
   postButton.classList.toggle("active",page==="post");
   settingsButton.classList.toggle("active",page==="settings");schoolsButton.classList.toggle("active",page==="schools");friendsButton.classList.toggle("active",page==="friends-global");blogsButton.classList.toggle("active",page==="blogs-global");jspButton.classList.toggle("active",page==="jsp");supabaseButton.classList.toggle("active",page==="supabase");
   const ribbon=$("activeSectionRibbon");
   const titles={home:"ACCUEIL",administration:"ADMINISTRATION",live:"LIVE",map:"CARTE","messaging-hub":"MESSAGERIE",personnel:"AGENTS","staff-directory":"ÉLÈVES",post:"POSTES",schools:"ÉTABLISSEMENTS",create:"CRÉER UN ÉTABLISSEMENT","friends-global":"AMIS","blogs-global":"BLOGS",jsp:"JSP",supabase:"SUPABASE",settings:"PARAMÈTRES"};
   if(ribbon){ribbon.textContent=titles[page]||"";ribbon.classList.toggle("hidden",!titles[page]);}
   if(page==="administration"){
    // La page hub reste seule visible ; les rubriques s’ouvrent depuis ses raccourcis.
   }else if(page==="personnel"){
    const personnel=$("webmasterPersonnelPanel");
    if(personnel){personnel.classList.remove("hidden");personnel.style.setProperty("display","block","important");}
    loadPersonnelAgents();
   }else if(page==="messaging-hub"){
    const inbox=$("messagingHubPanel");
    if(inbox){inbox.classList.remove("hidden");inbox.style.removeProperty("display");inbox.style.setProperty("display","flex","important");}
    if(typeof window.__ws241OpenMessaging==="function")window.__ws241OpenMessaging();else loadMessagingInbox();
   }else if(page==="messaging-legacy"){
    const official=$("platformMessagingPanel");
    if(official){official.classList.remove("hidden");official.style.removeProperty("display");official.style.setProperty("display","block","important");}
    loadPlatformMessaging();
   }else if(page==="live"){
    if(typeof window.__ws241OpenLives==="function")window.__ws241OpenLives();
   }else if(page==="map"){
    const mapPanel=$("webmasterMapPanel");
    if(mapPanel){mapPanel.classList.remove("hidden");mapPanel.style.removeProperty("display");mapPanel.style.setProperty("display","flex","important");}
    loadWebmasterSchoolsMap();
   }else if(page==="staff-directory"){
    openWebmasterDirectory("students");
   }else if(page==="post"){
    const postPanel=$("webmasterPostPanel");
    if(postPanel){postPanel.classList.remove("hidden");postPanel.style.removeProperty("display");postPanel.style.setProperty("display","block","important");}
    loadWebmasterPosts();
   }else if(page==="friends-global"){
    const panel=$("webmasterFriendsPanel");if(panel){panel.classList.remove("hidden");panel.style.removeProperty("display");panel.style.setProperty("display","block","important");}loadFriendsWorkspace("webmasterFriends");
   }else if(page==="blogs-global"){
    const panel=$("webmasterGlobalBlogPanel");if(panel){panel.classList.remove("hidden");panel.style.removeProperty("display");panel.style.setProperty("display","block","important");}loadWebmasterGlobalBlog();
   }else if(page==="classes"){
    const panel=$("classroomPlacesPanel");
    if(panel){panel.classList.remove("hidden");panel.style.removeProperty("display");panel.style.setProperty("display","block","important");}
    if(typeof loadClassroomPlaces==="function")loadClassroomPlaces();
   }else if(page==="admin"){
    const panel=$("adminManagementPanel");
    if(panel){panel.classList.remove("hidden");panel.style.removeProperty("display");panel.style.setProperty("display","block","important");}
    if(typeof loadAdminSchoolOptions==="function")loadAdminSchoolOptions();
   }else if(page==="create"){
    const createPanel=$("webmasterCreateSchoolPanel");
    if(createPanel){createPanel.classList.remove("hidden");createPanel.style.removeProperty("display");createPanel.style.setProperty("display","block","important");}
   }else if(page==="schools"){
    openWebmasterDirectory("schools");
   }else if(page==="jsp"){
    const panel=$("parentJspPanel");if(panel){panel.classList.remove("hidden");panel.style.removeProperty("display");panel.style.setProperty("display","block","important");}loadParentJSP();parentViewMode=true;
   }else if(page==="supabase"){
    const panel=$("webmasterSupabasePanel");
    if(panel){panel.classList.remove("hidden");panel.style.removeProperty("display");panel.style.setProperty("display","block","important");}
    if(typeof window.__ws241OpenSupabaseConsole==="function")window.__ws241OpenSupabaseConsole();
   }else if(page==="settings"){
    const settings=$("accountSettingsPanel");
    if(settings){settings.classList.remove("hidden");settings.style.removeProperty("display");settings.style.setProperty("display","block","important");}
    loadAccountSettings();
   }else{
    const home=$("webmasterNewBase");
    if(home){home.classList.remove("hidden");home.style.setProperty("display","flex","important");}
   }
   window.__wsCurrentPage=page;
   closeDrawer();
  };
  // Un seul routeur pour le menu latéral, le raccourci de la navbar et le bouton +.
  window.__webschoolNavigate=page=>showWebmasterPage(page);
  homeButton.onclick=()=>{showWebmasterPage("home");renderWebmasterMemory();refreshWebmasterGlobalStats();};
  liveButton.onclick=()=>showWebmasterPage("live");
  mapButton.onclick=()=>showWebmasterPage("map");
  messagingButton.onclick=()=>showWebmasterPage("messaging-hub");
  personnelButton.onclick=()=>showWebmasterPage("personnel");
  adminButton.onclick=()=>showWebmasterPage("administration");
  classroomButton.onclick=()=>showWebmasterPage("classes");
  staffDirectoryButton.onclick=()=>showWebmasterPage("staff-directory");
  postButton.onclick=()=>showWebmasterPage("post");
  settingsButton.onclick=()=>showWebmasterPage("settings");schoolsButton.onclick=()=>showWebmasterPage("schools");friendsButton.onclick=()=>showWebmasterPage("friends-global");blogsButton.onclick=()=>showWebmasterPage("blogs-global");jspButton.onclick=()=>showWebmasterPage("jsp");supabaseButton.onclick=()=>showWebmasterPage("supabase");
  $("refreshWebmasterSchoolStaff")?.addEventListener("click",loadWebmasterSchoolStaffDirectory);
  $("refreshWebmasterPosts")?.addEventListener("click",loadWebmasterPosts);
  $("refreshWebmasterMap")?.addEventListener("click",loadWebmasterSchoolsMap);
  $("globalMessagingShortcut")?.classList.remove("hidden");
  if($("globalMessagingShortcut"))$("globalMessagingShortcut").onclick=()=>showWebmasterPage("messaging-hub");
  const personnelActions=[
   ["personnelAddButton","Ajouter"],
   ["personnelRemoveButton","Retirer"],
   ["personnelAssignButton","Affecter"]
  ];
  const setPersonnelAction=id=>personnelActions.forEach(([otherId])=>$(otherId)?.setAttribute("aria-pressed",String(otherId===id)));
  const personnelStatus=$("personnelActionStatus");
  let agentWizardModal=null;
  let personnelRemoveMode=false;
  let personnelAssignMode=false;
  let removeAgentModal=null;
  let assignAgentModal=null;
  const ensureAgentList=()=>{
   let list=$("personnelAgentList");
   if(!list){list=document.createElement("div");list.id="personnelAgentList";list.className="personnel-agent-list";personnelStatus?.after(list);}
   return list;
  };
  const closeRemoveAgentModal=()=>{removeAgentModal?.remove();removeAgentModal=null;};
  const loadPersonnelAgents=async()=>{
   const host=ensureAgentList();if(!host)return;
   host.innerHTML='<div class="empty">Chargement des agents…</div>';
   const [{data,error:loadError},{data:agentProfiles,error:profileLoadError}]=await Promise.all([
    client.from("commercial_agents").select("id,first_name,last_name,phone,agent_code,matricule,zone,account_status,contract_status,created_at").order("created_at",{ascending:false}).limit(500),
    client.from("profiles").select("user_id,first_name,last_name,display_name,phone,role").eq("role","commercial_agent").limit(500)
   ]);
   if(loadError){host.innerHTML='<div class="empty">Liste indisponible : '+escapeHtml(loadError.message)+'</div>';return}
   if(profileLoadError){host.innerHTML='<div class="empty">Vérification des comptes agents impossible : '+escapeHtml(profileLoadError.message)+'</div>';return}
   const agentRows=[...(data||[])];
   const linkedPhones=new Set(agentRows.map(a=>String(a.phone||"").replace(/\\D/g,"")).filter(Boolean));
   (agentProfiles||[]).forEach(profile=>{
    const phone=String(profile.phone||"").replace(/\\D/g,"");
    if(phone&&!linkedPhones.has(phone)){
     agentRows.push({id:"profile-"+profile.user_id,first_name:profile.first_name||profile.display_name||"Agent",last_name:profile.last_name||"",phone:profile.phone,agent_code:"",matricule:"",zone:"",account_status:"profile_only",contract_status:"unknown",created_at:null,profile_only:true});
     linkedPhones.add(phone);
    }
   });
   if(!agentRows.length){host.innerHTML='<div class="empty">Aucun agent enregistré pour le moment.</div>';return}
   host.innerHTML=agentRows.map(agent=>{
    const terminated=agent.account_status==="terminated";
    const status=agent.profile_only?"Compte créé · dossier à régulariser":agent.account_status==="pending_contract"?"En attente du contrat":agent.account_status==="active"?"Actif":agent.account_status==="paused"?"En pause":"Retiré";
    const removeAction=!agent.profile_only&&personnelRemoveMode&&!terminated?'<button type="button" class="personnel-agent-remove" data-remove-agent="'+escapeHtml(agent.id)+'">Retirer</button>':"";
    const canAssign=!agent.profile_only&&agent.account_status==="active"&&agent.contract_status==="accepted";
    const assignAction=personnelAssignMode&&canAssign?'<button type="button" class="personnel-agent-assign" data-assign-agent="'+escapeHtml(agent.id)+'">Affecter</button>':"";
    const contractNote=agent.profile_only?'<small class="personnel-agent-lock">Compte repéré dans les profils, fiche agent manquante : vérification Webmaster nécessaire.</small>':personnelAssignMode&&!terminated&&!canAssign?'<small class="personnel-agent-lock">Contrat à valider avant affectation</small>':"";
    return '<article class="personnel-agent-row"><div class="personnel-agent-main"><strong>'+escapeHtml([agent.first_name,agent.last_name].filter(Boolean).join(" "))+'</strong><small>'+escapeHtml([agent.matricule||agent.agent_code||(agent.profile_only?"Compte sans fiche":"Référence temporaire"),agent.phone,agent.zone].filter(Boolean).join(" · "))+'</small>'+contractNote+'</div><span class="personnel-agent-status '+(terminated?"is-terminated":"")+'">'+escapeHtml(status)+'</span>'+removeAction+assignAction+'</article>';
   }).join("");
   host.onclick=event=>{
    const assignButton=event.target.closest("[data-assign-agent]");
    if(assignButton){const selected=data.find(item=>item.id===assignButton.dataset.assignAgent);if(selected)openAssignAgentDialog(selected);return;}
    const button=event.target.closest("[data-remove-agent]");
    if(!button)return;
    const agent=data.find(item=>item.id===button.dataset.removeAgent);
    if(agent)openRemoveAgentConfirm(agent);
   };
  };
  const openRemoveAgentConfirm=agent=>{
   if(removeAgentModal)return;
   removeAgentModal=document.createElement("div");removeAgentModal.className="personnel-agent-modal";
   removeAgentModal.innerHTML='<section class="personnel-agent-dialog" role="dialog" aria-modal="true" aria-labelledby="personnelRemoveTitle"><button type="button" class="personnel-agent-close" aria-label="Fermer">×</button><div class="eyebrow">RETRAIT DU PERSONNEL</div><h3 id="personnelRemoveTitle">Retirer cet agent ?</h3><p class="personnel-remove-summary"></p><div class="personnel-remove-notice">Son accès à Web School 241 sera désactivé et ses affectations en cours seront clôturées. Son dossier, son historique et son matricule resteront conservés et ne seront pas réattribués.</div><p class="personnel-agent-message" id="personnelRemoveMessage" role="status" aria-live="polite"></p><div class="personnel-agent-buttons"><button type="button" class="btn secondary" id="personnelRemoveCancel">Annuler</button><button type="button" class="btn primary personnel-remove-confirm" id="personnelRemoveConfirm">Confirmer le retrait</button></div></section>';
   document.body.append(removeAgentModal);
   const summary=removeAgentModal.querySelector(".personnel-remove-summary");
   summary.textContent=[agent.first_name,agent.last_name].filter(Boolean).join(" ")+" · "+(agent.matricule||agent.agent_code||"Référence temporaire")+" · "+(agent.phone||"Téléphone non renseigné");
   const message=$("personnelRemoveMessage"),confirm=$("personnelRemoveConfirm"),cancel=$("personnelRemoveCancel");
   const close=()=>closeRemoveAgentModal();
   removeAgentModal.querySelector(".personnel-agent-close").addEventListener("click",close);
   cancel.addEventListener("click",close);
   removeAgentModal.addEventListener("click",event=>{if(event.target===removeAgentModal)close()});
   confirm.addEventListener("click",async()=>{
    confirm.disabled=true;cancel.disabled=true;message.textContent="Retrait sécurisé en cours…";
    try{
     const {data,error:fnError}=await client.functions.invoke("manage-commercial-agent",{body:{action:"delete-account",agent_id:agent.id}});
     if(fnError||data?.error)throw new Error(data?.error||fnError.message);
     message.textContent=data.message||"Agent retiré.";
     if(personnelStatus)personnelStatus.textContent="Agent retiré. Son dossier administratif est conservé.";
     personnelRemoveMode=false;setPersonnelAction("personnelRemoveButton");
     await loadPersonnelAgents();
     setTimeout(()=>close(),1100);
    }catch(error){message.textContent="Retrait impossible : "+(error?.message||"erreur inconnue");confirm.disabled=false;cancel.disabled=false;}
   });
  };
  const closeAssignAgentModal=()=>{assignAgentModal?.remove();assignAgentModal=null;};
  const openAssignAgentDialog=async agent=>{
   if(assignAgentModal)return;
   assignAgentModal=document.createElement("div");assignAgentModal.className="personnel-agent-modal";
   assignAgentModal.innerHTML='<section class="personnel-agent-dialog" role="dialog" aria-modal="true" aria-labelledby="personnelAssignTitle"><button type="button" class="personnel-agent-close" aria-label="Fermer">×</button><div class="eyebrow">AFFECTATION DU PERSONNEL</div><h3 id="personnelAssignTitle">Affecter cet agent</h3><p class="personnel-assign-agent"></p><div class="field"><label for="personnelAssignSchool">Établissement *</label><select id="personnelAssignSchool"><option value="">Chargement des établissements…</option></select></div><div class="field"><label for="personnelAssignReason">Mission / motif de l’affectation *</label><textarea id="personnelAssignReason" rows="3" maxlength="500" placeholder="Ex. Prospection, suivi des inscriptions, accompagnement administratif…"></textarea></div><p class="personnel-agent-message" id="personnelAssignMessage" role="status" aria-live="polite"></p><div class="personnel-agent-buttons"><button type="button" class="btn secondary" id="personnelAssignCancel">Annuler</button><button type="button" class="btn primary" id="personnelAssignConfirm">Confirmer l’affectation</button></div></section>';
   document.body.append(assignAgentModal);
   assignAgentModal.querySelector(".personnel-assign-agent").textContent=[agent.first_name,agent.last_name].filter(Boolean).join(" ")+" · "+(agent.matricule||agent.agent_code||"Référence temporaire");
   const select=$("personnelAssignSchool"),reason=$("personnelAssignReason"),message=$("personnelAssignMessage"),confirm=$("personnelAssignConfirm"),cancel=$("personnelAssignCancel");
   const close=()=>closeAssignAgentModal();
   assignAgentModal.querySelector(".personnel-agent-close").addEventListener("click",close);
   cancel.addEventListener("click",close);
   assignAgentModal.addEventListener("click",event=>{if(event.target===assignAgentModal)close()});
   try{
    const {data:schools,error:schoolError}=await client.from("schools").select("id,name,school_code,city,country").eq("status","active").is("deleted_at",null).order("name",{ascending:true}).limit(500);
    if(schoolError)throw schoolError;
    if(!schools?.length){select.innerHTML='<option value="">Aucun établissement disponible</option>';confirm.disabled=true;message.textContent="Créez d’abord un établissement actif.";return;}
    select.innerHTML='<option value="">Choisir un établissement…</option>'+schools.map(school=>'<option value="'+escapeHtml(school.id)+'">'+escapeHtml(school.name)+(school.school_code?" · "+escapeHtml(school.school_code):"")+(school.city?" · "+escapeHtml(school.city):"")+'</option>').join("");
   }catch(error){select.innerHTML='<option value="">Chargement impossible</option>';confirm.disabled=true;message.textContent="Impossible de charger les établissements : "+(error?.message||"erreur inconnue");return;}
   confirm.addEventListener("click",async()=>{
    const schoolId=select.value,assignmentReason=reason.value.trim();
    if(!schoolId){message.textContent="Choisissez un établissement.";return;}
    if(assignmentReason.length<4){message.textContent="Précisez la mission ou le motif de l’affectation.";return;}
    confirm.disabled=true;cancel.disabled=true;message.textContent="Enregistrement sécurisé de l’affectation…";
    try{
     const {data,error:fnError}=await client.functions.invoke("manage-commercial-agent",{body:{action:"assign-agent",agent_id:agent.id,school_id:schoolId,assignment_reason:assignmentReason}});
     if(fnError||data?.error)throw new Error(data?.error||fnError.message);
     message.textContent=data.message||"Affectation enregistrée.";
     if(personnelStatus)personnelStatus.textContent="Affectation enregistrée. L’historique de l’agent est conservé.";
     personnelAssignMode=false;setPersonnelAction("personnelAssignButton");
     await loadPersonnelAgents();
     setTimeout(()=>close(),1100);
    }catch(error){message.textContent="Affectation impossible : "+(error?.message||"erreur inconnue");confirm.disabled=false;cancel.disabled=false;}
   });
  };
  const closeAgentWizard=()=>{agentWizardModal?.remove();agentWizardModal=null;};
  const openAgentWizard=()=>{
   if(agentWizardModal)return;
   agentWizardModal=document.createElement("div");agentWizardModal.className="personnel-agent-modal";
   agentWizardModal.innerHTML='<section class="personnel-agent-dialog" role="dialog" aria-modal="true" aria-labelledby="personnelAgentWizardTitle"><button type="button" class="personnel-agent-close" aria-label="Fermer">×</button><div class="eyebrow">NOUVEL AGENT COMMERCIAL</div><h3 id="personnelAgentWizardTitle">Ajouter un agent</h3><div class="personnel-agent-progress" id="personnelAgentProgress">Étape 1 sur 3</div><form id="personnelAgentWizardForm" novalidate><div id="personnelAgentWizardFields"></div><p class="personnel-agent-message" id="personnelAgentWizardMessage" role="status" aria-live="polite"></p><div class="personnel-agent-buttons"><button type="button" class="btn secondary" id="personnelAgentBack">Retour</button><button type="submit" class="btn primary" id="personnelAgentNext">Suivant</button></div></form></section>';
   document.body.append(agentWizardModal);
   const form=$("personnelAgentWizardForm"),fields=$("personnelAgentWizardFields"),progress=$("personnelAgentProgress"),message=$("personnelAgentWizardMessage"),back=$("personnelAgentBack"),next=$("personnelAgentNext");
   const draft={fullName:"",phone:"",firstName:"",lastName:"",email:"",zone:"",notes:""};
   let step=1;
   const field=(label,id,type="text",value="",placeholder="")=>'<div class="field"><label for="'+id+'">'+label+'</label><input id="'+id+'" name="'+id+'" type="'+type+'" value="'+escapeHtml(value)+'" placeholder="'+placeholder+'" autocomplete="'+(type==="password"?"new-password":"off")+'" '+(id==="personnelAgentFullName"||id==="personnelAgentPhone"||id==="personnelAgentFirstName"||id==="personnelAgentLastName"?"required":"")+'></div>';
   const remember=()=>{
    const read=(id,key)=>{const el=$(id);if(el)draft[key]=el.value.trim()};
    if(step===1)read("personnelAgentFullName","fullName");
    if(step===2)read("personnelAgentPhone","phone");
    if(step===3){read("personnelAgentFirstName","firstName");read("personnelAgentLastName","lastName");read("personnelAgentEmail","email");read("personnelAgentZone","zone");read("personnelAgentNotes","notes");}
   };
   const render=()=>{
    progress.textContent="Étape "+step+" sur 3";back.style.visibility=step===1?"hidden":"visible";message.textContent="";
    if(step===1){
     fields.innerHTML=field("Nom et prénom(s) de l’agent *","personnelAgentFullName","text",draft.fullName,"Ex. Jean-Pierre Mba");
     next.textContent="Suivant";
    }else if(step===2){
     fields.innerHTML=field("Numéro de téléphone *","personnelAgentPhone","tel",draft.phone,"Ex. +241 07 00 00 00");
     next.textContent="Suivant";
    }else{
     const parts=draft.fullName.split(/\s+/).filter(Boolean);
     const first=draft.firstName||parts.shift()||"",last=draft.lastName||parts.join(" ");
     fields.innerHTML=field("Prénom(s) *","personnelAgentFirstName","text",first,"Prénom(s)")+field("Nom *","personnelAgentLastName","text",last,"Nom")+field("Adresse e-mail (facultative)","personnelAgentEmail","email",draft.email,"agent@exemple.com")+field("Zone géographique","personnelAgentZone","text",draft.zone,"Ex. Libreville")+ '<div class="field"><label for="personnelAgentNotes">Informations complémentaires</label><textarea id="personnelAgentNotes" rows="2">'+escapeHtml(draft.notes)+'</textarea></div>'+'<p class="sub">Le mot de passe initial Web School 241 est attribué automatiquement. L’agent devra le remplacer à sa première connexion après activation de son compte.</p>';
     next.textContent="Enregistrer l’agent";
    }
   };
   const closeButton=agentWizardModal.querySelector(".personnel-agent-close");closeButton.addEventListener("click",closeAgentWizard);
   agentWizardModal.addEventListener("click",ev=>{if(ev.target===agentWizardModal)closeAgentWizard()});
   back.addEventListener("click",()=>{remember();if(step>1){step--;render()}});
   form.addEventListener("submit",async ev=>{
    ev.preventDefault();remember();message.textContent="";
    if(step===1){if(draft.fullName.trim().length<3){message.textContent="Saisis le nom et le prénom de l’agent.";return}step=2;render();$("personnelAgentPhone")?.focus();return}
    if(step===2){const digits=draft.phone.replace(/\D/g,"");if(digits.length<8||digits.length>15){message.textContent="Saisis un numéro de téléphone valide.";return}step=3;render();$("personnelAgentFirstName")?.focus();return}
    if(!draft.firstName||!draft.lastName){message.textContent="Le prénom et le nom sont obligatoires.";return}
    next.disabled=true;back.disabled=true;message.textContent="Création sécurisée du compte agent…";
    try{
     const {data,error:fnError}=await client.functions.invoke("manage-commercial-agent",{body:{action:"create-agent",first_name:draft.firstName,last_name:draft.lastName,phone:draft.phone,email:draft.email,zone:draft.zone,notes:draft.notes}});
     if(fnError||data?.error)throw new Error(data?.error||fnError.message);
     fields.innerHTML='<div class="personnel-agent-success"><strong>Agent enregistré.</strong><p>Référence temporaire : <b>'+escapeHtml(data.agent_code||"Enregistrée")+'</b></p><p>Identifiant provisoire : <b>'+escapeHtml(draft.phone)+'</b></p><p>Mot de passe initial : <b>attribué automatiquement par Web School 241</b></p><small>Communique ces identifiants confidentiellement. L’agent devra accepter le contrat avant l’activation de son espace définitif, puis changer ce mot de passe à sa première connexion.</small></div>';
     progress.textContent="Fiche temporaire créée";message.textContent=data.message||"La fiche et le compte provisoire ont été créés.";
     back.style.display="none";next.type="button";next.textContent="Terminer";next.disabled=false;next.onclick=()=>closeAgentWizard();form.dataset.completed="true";
     await loadPersonnelAgents();
     if(personnelStatus)personnelStatus.textContent="Agent ajouté. Son dossier est en attente de signature du contrat.";
    }catch(err){message.textContent="Échec de la création : "+(err?.message||"erreur inconnue");next.disabled=false;back.disabled=false;}
   });
   render();$("personnelAgentFullName")?.focus();
  };
  personnelActions.forEach(([id])=>{
   $(id)?.addEventListener("click",()=>{
    setPersonnelAction(id);
    if(id==="personnelAddButton"){personnelRemoveMode=false;personnelAssignMode=false;openAgentWizard();loadPersonnelAgents();return}
    if(id==="personnelRemoveButton"){
     personnelRemoveMode=true;personnelAssignMode=false;
     if(personnelStatus)personnelStatus.textContent="Sélectionnez l’agent à retirer. Les dossiers déjà retirés restent visibles dans l’historique.";
     loadPersonnelAgents();return;
    }
    personnelRemoveMode=false;
    personnelAssignMode=true;
    if(personnelStatus)personnelStatus.textContent="Sélectionnez un agent ayant accepté son contrat pour lui attribuer un établissement et une mission.";
    loadPersonnelAgents();
   });
  });
  loadPersonnelAgents();
  const personnelSearch=$("personnelSearchInput");
  if(personnelSearch&&!personnelSearch.dataset.bound){
   personnelSearch.dataset.bound="true";
   let personnelSearchTimer=null,personnelSearchSequence=0;
   const renderPersonnelResults=rows=>{
    const target=$("personnelSearchResults");if(!target)return;
    target.innerHTML=rows.length?rows.map(person=>'<div class="personnel-result"><div class="personnel-result-main"><strong>'+escapeHtml(person.name||"Nom non renseigné")+'</strong><small>'+escapeHtml([person.role,person.school,person.identifier,person.phone].filter(Boolean).join(" · "))+'</small></div></div>').join(""):'<div class="empty">Aucun agent trouvé.</div>';
   };
   const searchPersonnel=async raw=>{
    const term=String(raw||"").trim().replace(/[%,()]/g," ").replace(/\s+/g," ");
    const status=$("personnelSearchStatus"),results=$("personnelSearchResults");
    const sequence=++personnelSearchSequence;
    if(term.length<2){if(status)status.textContent="Saisis au moins 2 caractères pour rechercher parmi tes agents.";if(results)results.replaceChildren();return}
    if(status)status.textContent="Recherche en cours…";
    try{
     const pattern="%"+term+"%";
     const agentsRes=await client.from("commercial_agents").select("id,first_name,last_name,phone,agent_code,matricule,login_identifier,zone,status,account_status,contract_status").or("first_name.ilike."+pattern+",last_name.ilike."+pattern+",phone.ilike."+pattern+",agent_code.ilike."+pattern+",matricule.ilike."+pattern+",login_identifier.ilike."+pattern).limit(50);
     if(sequence!==personnelSearchSequence)return;
     if(agentsRes.error)throw agentsRes.error;
     const rows=[];
     (agentsRes.data||[]).forEach(a=>rows.push({name:[a.first_name,a.last_name].filter(Boolean).join(" "),role:"Agent commercial"+(a.status?" · "+a.status:""),school:a.zone,identifier:a.matricule||a.agent_code||a.login_identifier,phone:a.phone}));
     if(sequence!==personnelSearchSequence)return;
     renderPersonnelResults(rows);
     if(status)status.textContent=rows.length+" agent(s) trouvé(s).";
    }catch(err){if(sequence!==personnelSearchSequence)return;if(status)status.textContent="Recherche impossible : "+(err?.message||"erreur de chargement.");if(results)results.replaceChildren()}
   };
   personnelSearch.addEventListener("input",()=>{
    clearTimeout(personnelSearchTimer);
    personnelSearchTimer=setTimeout(()=>searchPersonnel(personnelSearch.value),280);
   });
  }
  $("refreshMemoryStats")?.addEventListener("click",renderWebmasterMemory);
  showWebmasterPage("home");
  renderWebmasterMemory();
  refreshWebmasterGlobalStats();
  return;
 }
 if(window.__WS241_NEW_BASE){
  nav.replaceChildren();
  const drawer=$("drawerMenu"),installButton=$("installAppBtn");
  if(drawer){drawer.replaceChildren();if(installButton)drawer.appendChild(installButton);drawer.appendChild(nav);}
  $("globalSearchToggle")?.classList.add("hidden");$("globalMessagingShortcut")?.classList.add("hidden");
  return;
 }const wm=view==="webmasterView",role=currentProfile?.role;$("globalSearchToggle")?.classList.toggle("hidden",!adminSearchEnabled());
 if(!nav.querySelector('[data-page="jsp"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="jsp">JSP — Je suis parent</button>');
 if(role==="commercial_agent"&&!nav.querySelector('[data-page="almada"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="almada">Almada</button>');
 if(role==="commercial_agent"&&!nav.querySelector('[data-page="home"]'))nav.insertAdjacentHTML("afterbegin",'<button type="button" data-page="home">Accueil</button>');
 if(role==="commercial_agent"&&!nav.querySelector('[data-page="agent-contract"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="agent-contract">Mon contrat</button>');
  if(!wm&&["school_founder","school_director","school_staff"].includes(role)){nav.querySelectorAll('[data-page="canteen"]').forEach(b=>b.remove());}
 if(!wm&&role==="parent"){
  if(!nav.querySelector('[data-page="jsp"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="jsp">JSP — Je suis parent</button>');
  if(!nav.querySelector('[data-page="canteen"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="canteen">Cantine</button>');
  if(!nav.querySelector('[data-page="establishments"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="establishments">Établissements</button>');
  if(!nav.querySelector('[data-page="parent-school"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="parent-school" style="display:none">Établissement ouvert</button>');
 }
 if(!wm&&["parent","school_founder","school_director","school_staff","teacher"].includes(role)&&!nav.querySelector('[data-page="students"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="students">Élèves</button>');
 if(!wm&&(["school_founder","school_director","teacher"].includes(role)||(role==="school_staff"&&typeof adminIsSecretary==="function"&&adminIsSecretary()))&&!nav.querySelector('[data-page="classes"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="classes">Classes</button>');
 if(!wm&&["school_founder","school_director","school_staff"].includes(role)){let b=nav.querySelector('[data-page="services"]');if(!b){nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="services">Mes services</button>');b=nav.querySelector('[data-page="services"]')}if(b)b.textContent="Mes services";}
 if(!wm&&["school_founder","school_director"].includes(role)&&!nav.querySelector('[data-page="contract"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="contract">Contrat</button>');
 if((wm||["school_founder","school_director"].includes(role)||(role==="school_staff"&&typeof adminIsSecretary==="function"&&adminIsSecretary()))&&!nav.querySelector('[data-page="admin"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="admin">Personnel</button>');
 if(!wm&&["teacher","parent","school_founder","school_director","school_staff"].includes(role)&&!nav.querySelector('button[data-page="live"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="live">Live</button>');
 const financeAccess=!wm&&(role==="school_founder"||(role==="school_staff"&&/(comptab|tr[eé]sor)/i.test(currentProfile?.position_title||"")));
 if(financeAccess&&!nav.querySelector('[data-page="accounting-school"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="accounting-school">Comptabilité & trésorerie</button>');
 if(!wm&&role==="teacher")nav.querySelectorAll('[data-page="parent-password"]').forEach(b=>b.remove());
 if(!wm)nav.querySelectorAll('[data-page="my-services"]').forEach(b=>b.remove());
 // Paramètres obligatoires et visibles dans tous les menus de profils.
 let universalSettingsButton=nav.querySelector('button[data-page="settings"]');
 if(!universalSettingsButton){universalSettingsButton=document.createElement("button");universalSettingsButton.type="button";universalSettingsButton.dataset.page="settings";nav.appendChild(universalSettingsButton);}
 universalSettingsButton.textContent="⚙ Paramètres";
 universalSettingsButton.hidden=false;universalSettingsButton.disabled=false;
 universalSettingsButton.classList.remove("hidden");
 universalSettingsButton.style.setProperty("display","flex","important");
 universalSettingsButton.style.setProperty("visibility","visible","important");
 universalSettingsButton.style.setProperty("opacity","1","important");
 universalSettingsButton.style.setProperty("white-space","nowrap","important");
 universalSettingsButton.onclick=()=>set("settings");

 
 if(!nav.querySelector('[data-page="settings"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="settings">⚙ Paramètres</button>');

 // Pour les fondateurs/fondatrices, conserver uniquement Accueil, Personnel et Paramètres.
 if(role==="commercial_agent"){
  const allowedAgentPages=new Set(["home","agent-contract","friends","messaging-hub","jsp","almada","settings","blog-general"]);
  nav.querySelectorAll("button[data-page]").forEach(button=>{if(!allowedAgentPages.has(button.dataset.page))button.remove()});
 }
 if(!wm&&role==="school_founder"){
  const allowed=new Set(["home","admin","students","classes","places","settings","service-promo","blog-general"]);
  nav.querySelectorAll("button[data-page]").forEach(button=>{if(!allowed.has(button.dataset.page))button.remove()});
  if(!nav.querySelector('button[data-page="home"]')){
   const homeButton=document.createElement("button");homeButton.type="button";homeButton.dataset.page="home";homeButton.textContent="Accueil";nav.appendChild(homeButton);
  }
  let personnelButton=nav.querySelector('button[data-page="admin"]');
  if(!personnelButton){personnelButton=document.createElement("button");personnelButton.type="button";personnelButton.dataset.page="admin";nav.appendChild(personnelButton)}
  personnelButton.textContent="Personnel";
 }
 // Le Blog général est consultable par tous les comptes authentifiés.
 if(!wm&&!nav.querySelector('button[data-page="blog-general"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="blog-general">Blog général</button>');
 // Les offres ne peuvent être créées et administrées que par la direction, la fondatrice ou le secrétariat.
 if(!wm&&isServicePromoAdmin()&&!nav.querySelector('button[data-page="service-promo"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="service-promo">Service et promo</button>');
 // Le répertoire Amis est accessible à tous les comptes authentifiés.
 if(!wm&&!nav.querySelector('button[data-page="friends"]')){const b=document.createElement("button");b.type="button";b.dataset.page="friends";b.textContent="Amis";nav.appendChild(b);}
 // Le Webmaster dispose également d’une entrée Messagerie dans son menu latéral.
 if(wm&&!nav.querySelector('button[data-page="messaging-hub"]')){const messageButton=document.createElement("button");messageButton.type="button";messageButton.dataset.page="messaging-hub";messageButton.textContent="Messagerie";nav.appendChild(messageButton);}
 // Une seule entrée Administration regroupe les rubriques de gestion de l’établissement.
 const adminHubEligible=!wm&&(["school_founder","school_director"].includes(role)||(role==="school_staff"&&typeof adminIsSecretary==="function"&&adminIsSecretary()));
 if(adminHubEligible&&!nav.querySelector('button[data-page="administration"]'))nav.insertAdjacentHTML("beforeend",'<button type="button" data-page="administration">Administration</button>');
 // Nettoyage des doublons et ordre stable du menu latéral.
 const seenPages=new Set();
 [...nav.querySelectorAll("button[data-page]")].forEach(button=>{
  const key=(button.dataset.page||"").trim();
  if(!key)return;
  if(seenPages.has(key)){button.remove();return;}
  seenPages.add(key);
 });
 // Classement alphabétique français; Paramètres reste toujours en dernière position.
 [...nav.querySelectorAll("button[data-page]")].sort((a,b)=>{
  const aSettings=a.dataset.page==="settings",bSettings=b.dataset.page==="settings";
  if(aSettings!==bSettings)return aSettings?1:-1;
  const labelA=a.textContent.replace(/^\\s*[⚙️🔧🛠️📚🏫👥📨📊🧾]+\\s*/u,"").trim();
  const labelB=b.textContent.replace(/^\\s*[⚙️🔧🛠️📚🏫👥📨📊🧾]+\\s*/u,"").trim();
  return labelA.localeCompare(labelB,"fr",{sensitivity:"base",ignorePunctuation:true});
 }).forEach(button=>nav.appendChild(button));
 // Menu plat : chaque rubrique est un bouton unique, sans accordéon ni sous-menu.
 const pageButtons=[...nav.querySelectorAll("button[data-page]")];
 const shortLabels={administration:"Administration",live:"Live",classes:"Classes",schools:"Écoles",create:"Créer école",students:"Élèves",accounting:"Comptabilité",support:"Dépannage","platform-opening":"Écran d’ouverture",jsp:"Je suis parent",almada:"Almada",settings:"Paramètres",home:"Accueil",friends:"Amis",admin:"Personnel",establishments:"Établissements","parent-school":"Mon école",contract:"Contrat","agent-contract":"Mon contrat",services:"Services",lessons:"Cours",homework:"Devoirs",grades:"Notes",evaluations:"Évaluations",games:"Jeux",timetable:"Emploi du temps",bulletins:"Bulletins","student-grades":"Résultats",attendance:"Présences",canteen:"Cantine",places:"Locaux","accounting-school":"Comptabilité & trésorerie",blog:"Blog","blog-general":"Blog général","service-promo":"Service et promo","parent-password":"Accès parent"};
 pageButtons.forEach(button=>{const key=button.dataset.page;if(shortLabels[key])button.textContent=shortLabels[key]});
 nav.replaceChildren();
 pageButtons.forEach(button=>nav.appendChild(button));
 let messagingNavButton=nav.querySelector('button[data-page="messaging-hub"]');
 if(!messagingNavButton){messagingNavButton=document.createElement("button");messagingNavButton.type="button";messagingNavButton.dataset.page="messaging-hub";messagingNavButton.textContent="Messagerie";nav.appendChild(messagingNavButton);};
 let settingsNavButton=nav.querySelector('button[data-page="settings"]');
 if(!settingsNavButton){settingsNavButton=document.createElement("button");settingsNavButton.type="button";settingsNavButton.dataset.page="settings";nav.appendChild(settingsNavButton);}
 settingsNavButton.textContent="⚙ Paramètres";
 settingsNavButton.hidden=false;
 settingsNavButton.classList.remove("hidden");
 settingsNavButton.style.removeProperty("display");
 settingsNavButton.style.whiteSpace="nowrap";
 nav.appendChild(settingsNavButton);
 // Tri final après normalisation des libellés et ajout des raccourcis communs.
 [...nav.querySelectorAll("button[data-page]")].sort((a,b)=>{
  const aSettings=a.dataset.page==="settings",bSettings=b.dataset.page==="settings";
  if(aSettings!==bSettings)return aSettings?1:-1;
  return a.textContent.replace(/^\\s*[⚙️🔧🛠️📚🏫👥📨📊🧾]+\\s*/u,"").trim().localeCompare(b.textContent.replace(/^\\s*[⚙️🔧🛠️📚🏫👥📨📊🧾]+\\s*/u,"").trim(),"fr",{sensitivity:"base",ignorePunctuation:true});
 }).forEach(button=>nav.appendChild(button));
 if(adminHubEligible){
  const targets=[["Établissement","home","🏫"],["Élèves","students","🎓"],["Classes","classes","▦"],["Personnel","admin","👥"],["Services","services","◇"],["Locaux","places","⌂"],["Postes","post","🧩"]];
  const available=targets.filter(([,page])=>!!nav.querySelector('button[data-page="'+page+'"]'));
  const hub=document.createElement("section");hub.id="memberAdministrationHub";hub.className="panel hidden";hub.dataset.navPage="administration";
  hub.innerHTML='<div class="dashhead"><div><div class="eyebrow">Gestion de l’établissement</div><h2>Administration</h2><p class="sub">Choisissez une rubrique pour gérer votre établissement.</p></div></div><div class="ws-admin-hub-grid"></div>';
  const grid=hub.querySelector(".ws-admin-hub-grid");
  available.forEach(([label,page,icon])=>{const b=document.createElement("button");b.type="button";b.className="ws-admin-hub-item";b.innerHTML='<span aria-hidden="true">'+icon+'</span><strong>'+label+'</strong><span aria-hidden="true">›</span>';b.addEventListener("click",()=>nav.querySelector('button[data-page="'+page+'"]')?.click());grid.appendChild(b)});
  $("memberView").appendChild(hub);
  ["students","classes","admin","services","places","post","school-profile"].forEach(page=>nav.querySelector('button[data-page="'+page+'"]')?.classList.add("ws-admin-subnav-hidden"));
 }
 /* Les anciens panneaux de conversation restent conservés hors de la nouvelle page vide pendant la refonte. */
 const mainRoot=document.querySelector("main");
 const peoplePanel=$("schoolPeoplePanel");if(peoplePanel&&mainRoot&&peoplePanel.parentElement!==mainRoot)mainRoot.insertBefore(peoplePanel,$("studentWorkspace")||null);
 const jspPanel=$("parentJspPanel");
 /* Sécuriser la position du panneau : il doit être enfant direct de main, jamais enfermé dans une vue masquée. */
 if(jspPanel&&mainRoot&&jspPanel.parentElement!==mainRoot)mainRoot.insertBefore(jspPanel,$("studentWorkspace")||null);
 /* Les panneaux administratifs doivent être des enfants directs de main : certaines anciennes sections les enfermaient dans studentWorkspace/webmasterGlobalStats, ce qui les rendait invisibles malgré le clic du menu. */
 ["canteenWorkspace","schoolContractPanel","accountSettingsPanel","schoolBrandingPanel","adminManagementPanel","classroomPlacesPanel","platformMessagingPanel","schoolMessagingPanel","messagingHubPanel"].forEach(id=>{const node=$(id);if(node&&mainRoot&&node.parentElement!==mainRoot)mainRoot.appendChild(node)});
 if(role==="commercial_agent"){const schoolStorageHome=$("memberNewBase");schoolStorageHome?.classList.add("hidden");if(schoolStorageHome)schoolStorageHome.style.setProperty("display","none","important");}
 const items=role==="commercial_agent"?[...$("memberView").querySelectorAll("[data-nav-page]")].filter(node=>node.id!=="memberNewBase").concat([$("commercialAgentPortal"),$("studentWorkspace"),jspPanel,$("canteenWorkspace"),$("schoolContractPanel"),$("accountSettingsPanel"),$("schoolBrandingPanel"),$("adminManagementPanel"),$("schoolPeoplePanel"),$("platformMessagingPanel"),$("schoolMessagingPanel"),$("messagingHubPanel")].filter(Boolean)):
 wm?[...$("webmasterView").querySelectorAll("[data-nav-page]"),$("studentWorkspace"),jspPanel,$("canteenWorkspace"),$("schoolContractPanel"),$("accountSettingsPanel"),$("schoolBrandingPanel"),$("adminManagementPanel"),$("schoolPeoplePanel"),$("platformMessagingPanel"),$("schoolMessagingPanel"),$("messagingHubPanel")]:[...$("memberView").querySelectorAll("[data-nav-page]"),$("studentWorkspace"),jspPanel,$("canteenWorkspace"),$("schoolContractPanel"),$("accountSettingsPanel"),$("schoolBrandingPanel"),$("adminManagementPanel"),$("schoolPeoplePanel"),$("platformMessagingPanel"),$("messagingHubPanel")];
 const set=(page,navOptions={})=>{
  const previousPage=window.__wsCurrentPage||null;
  const route={ws241:true,view:wm?"webmasterView":"memberView",page};
  if(navOptions.root){
   history.replaceState({ws241:true,root:true,view:route.view,page},document.title,location.href);
  }else if(!navOptions.fromPop&&previousPage!==page){
   if(!history.state?.ws241)history.replaceState({ws241:true,root:true,view:route.view,page:previousPage|| (wm?"schools":"home")},document.title,location.href);
   history.pushState(route,document.title,location.href);
  }
  window.__wsCurrentPage=page;
  const sectionRibbon=$("activeSectionRibbon");
  if(sectionRibbon){
   const sectionButton=nav.querySelector('button[data-page="'+String(page).replace(/["\\]/g,"")+'"]');
   const sectionTitle=sectionButton?.textContent?.trim()||({administration:"Administration",live:"Live",friends:"Amis",schools:"Écoles",create:"Créer école",students:"Élèves",accounting:"Comptabilité",support:"Dépannage","platform-opening":"Écran d’ouverture",jsp:"Je suis parent",settings:"Paramètres",home:"Accueil",admin:"Personnel",establishments:"Établissements","parent-school":"Mon école",contract:"Contrat",services:"Services",lessons:"Cours",homework:"Devoirs",grades:"Notes",evaluations:"Évaluations",games:"Jeux",timetable:"Emploi du temps",bulletins:"Bulletins","student-grades":"Résultats",attendance:"Présences",canteen:"Cantine",places:"Locaux","accounting-school":"Comptabilité & trésorerie",blog:"Blog","parent-password":"Accès parent","messaging-hub":"Messagerie","messaging-platform-thread":"Messagerie","messaging-school-thread":"Messagerie","blog-general":"Blog général","service-promo":"Service et promo"})[page]||"";
   sectionRibbon.textContent=sectionTitle.toLocaleUpperCase("fr");
   const ribbonEnabled=!!currentProfile; // Gabarit B 241 commun à tous les rôles authentifiés.
   sectionRibbon.classList.toggle("hidden",!ribbonEnabled||!sectionTitle);
  }

  if(role==="parent"&&!currentProfile?.school_id&&!currentSchoolData?.id&&(page==="home"||page==="blog"))page="establishments";
  nav.querySelectorAll("button[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===page||(b.dataset.page==="messaging-hub"&&["messaging-platform-thread","messaging-school-thread"].includes(page))));
  items.forEach(n=>{if(!n)return;const sharedPageById={commercialAgentPortal:"home",friendsPanel:"friends",parentJspPanel:"jsp",agentAlmadaPanel:"almada",commercialAgentContractPanel:"agent-contract",accountSettingsPanel:"settings",messagingHubPanel:"messaging-hub",platformMessagingPanel:"messaging-platform-thread",schoolMessagingPanel:"messaging-school-thread"};let p=sharedPageById[n.id]||n.dataset.navPage||(n.id==="studentWorkspace"?(role==="teacher"&&page==="classes"?"classes":"students"):"");const active=(p===page||(n.id==="classroomPlacesPanel"&&page==="classes")||(n.id==="canteenWorkspace"&&page==="canteen"&&role==="parent"))&&!(n.id==="classroomPlacesPanel"&&!["school_founder","school_director"].includes(role)&&!(role==="school_staff"&&typeof adminIsSecretary==="function"&&adminIsSecretary()))&&!(n.id==="schoolPeoplePanel"&&!["school_founder","school_director"].includes(role))&&!(n.id==="adminManagementPanel"&&role==="school_staff"&&!(typeof adminIsSecretary==="function"&&adminIsSecretary()));n.classList.toggle("hidden",!active);n.classList.toggle("ws-page-hidden",!active);if(!active){n.style.setProperty("display","none","important");n.style.removeProperty("visibility");n.style.removeProperty("opacity");}else{n.style.removeProperty("display");n.style.setProperty("display",n.id==="messagingHubPanel"?"flex":"block","important");n.style.setProperty("visibility","visible","important");n.style.setProperty("opacity","1","important");n.style.setProperty("position","relative","important");n.style.setProperty("z-index","1","important");}});/* Séparation stricte des espaces Élèves et Classes :
   le panneau de création/configuration des salles ne doit jamais rester visible
   lorsque la route Élèves est sélectionnée. */
  if(page==="students"){
   const classPanel=$("classroomPlacesPanel");
   if(classPanel){classPanel.classList.add("hidden");classPanel.classList.add("ws-page-hidden");classPanel.style.setProperty("display","none","important");}
   const studentPanel=$("studentWorkspace");
   if(studentPanel){studentPanel.classList.remove("hidden");studentPanel.classList.remove("ws-page-hidden");studentPanel.style.setProperty("display","block","important");studentPanel.style.setProperty("visibility","visible","important");}
  }else if(page==="classes"&&role==="teacher"){
   const classPanel=$("classroomPlacesPanel");
   if(classPanel){classPanel.classList.add("hidden");classPanel.classList.add("ws-page-hidden");classPanel.style.setProperty("display","none","important");}
   const studentPanel=$("studentWorkspace");
   if(studentPanel){studentPanel.classList.remove("hidden");studentPanel.classList.remove("ws-page-hidden");studentPanel.style.setProperty("display","block","important");studentPanel.style.setProperty("visibility","visible","important");}
   $("studentListPanel")?.classList.add("hidden");$("studentDetailPanel")?.classList.add("hidden");
  }else if(page==="classes"){
   const studentPanel=$("studentWorkspace");
   if(studentPanel){studentPanel.classList.add("hidden");studentPanel.classList.add("ws-page-hidden");studentPanel.style.setProperty("display","none","important");}
   const classPanel=$("classroomPlacesPanel");
   if(classPanel){classPanel.classList.remove("hidden");classPanel.classList.remove("ws-page-hidden");classPanel.style.setProperty("display","block","important");classPanel.style.setProperty("visibility","visible","important");}
  }
  const selectedItems=items.filter(n=>n&&!n.classList.contains("hidden"));selectedItems.forEach(n=>{let parent=n.parentElement;while(parent&&parent!==mainRoot&&parent!==document.body){if(parent.id==="studentWorkspace"){parent.classList.remove("hidden");parent.style.removeProperty("display");parent.style.setProperty("display","block","important");parent.style.setProperty("visibility","visible","important");}parent=parent.parentElement;}});
  document.body.classList.toggle("account-settings-open",page==="settings");
  /* Les pages partagées sont rendues directement dans <main>. Masquer la vue membre fixe pendant leur affichage évite qu’elle reste au-dessus et crée un écran blanc, notamment pour les agents. */
  const standaloneMemberPage=["settings","messaging-hub","messaging-platform-thread","messaging-school-thread","jsp"].includes(page);
  const memberRoot=$("memberView");
  if(memberRoot&&!wm){memberRoot.classList.toggle("hidden",standaloneMemberPage);if(standaloneMemberPage)memberRoot.style.setProperty("display","none","important");else memberRoot.style.removeProperty("display");}
  /* Le panneau JSP est un panneau partagé placé directement dans main : le gérer explicitement évite qu'un parent de navigation le laisse masqué. */
  if(jspPanel){if(page==="jsp"){jspPanel.classList.remove("hidden");jspPanel.style.setProperty("display","block","important");jspPanel.style.setProperty("visibility","visible","important");jspPanel.style.setProperty("opacity","1","important");}else{jspPanel.classList.add("hidden");jspPanel.style.removeProperty("display");jspPanel.style.removeProperty("visibility");jspPanel.style.removeProperty("opacity");}}
  closeDrawer();
  if(page==="live"&&typeof window.__ws241OpenLives==="function")window.__ws241OpenLives();
  if(page==="almada")loadAgentAlmada();if(page==="home"&&role==="commercial_agent")loadAgentDashboard();if(page==="settings")loadAccountSettings();if(page==="services")loadManagedServices();if(page==="admin"){if(wm)loadAdminSchoolOptions();else{setupSchoolPersonnelControls();loadSchoolPersonnelPanel();if(["school_founder","school_director"].includes(role))loadAdminClassOptions();}}
  if(page==="blog")loadSchoolBlog();if(page==="service-promo")loadSchoolServicePromos();if(page==="blog-general")loadPlatformServicePromoBlog();if(page==="friends")loadFriendsWorkspace("friends");
   if(page==="accounting-school")loadSchoolCashbook();
  if(page==="messaging-hub"&&pendingSharedPostId){setTimeout(()=>{const status=$("messageStartStatus");if(status)status.textContent="La photo est prête à être partagée. Choisissez un destinataire, puis envoyez-la dans la conversation."},0)}
  if(role==="parent"&&page!=="parent-school"){document.documentElement.style.setProperty("--g","#14764b");document.documentElement.style.setProperty("--gd","#0d5637");document.documentElement.style.setProperty("--y","#f3c623")}
  if(page==="messaging-hub"){activeSchoolConversationId=null;activePlatformConversationId=null;loadMessagingInbox();}
  if(page==="messaging-platform-thread")loadPlatformMessaging();
  if(page==="messaging-school-thread")loadSchoolMessaging();
  if(wm&&page==="accounting")refreshAccounting();
   if(wm&&page==="students")refreshWebmasterGlobalStats();
   if(page==="canteen")loadCanteenOperations();if(page==="students"){loadAttendanceWorkspace();}
  if(page==="classes"){if(role==="teacher")loadClasses();else if(["school_founder","school_director"].includes(role)||(role==="school_staff"&&typeof adminIsSecretary==="function"&&adminIsSecretary()))loadClassroomPlaces();}if(page==="settings")loadAccountSettings();if(page==="home"&&role!=="commercial_agent"){loadSchoolHome();renderSchoolAllocatedMemory();}if(page==="services"){loadSchoolServiceSchedules();loadSchoolAnnouncementsAdmin();}
  if(wm)parentViewMode=(page==="jsp");
  setupDrawerProfile();
  if(page==="jsp"){loadParentJSP();requestAnimationFrame(()=>{jspPanel?.scrollIntoView({block:"start",behavior:"smooth"});$("parentChildSearch")?.focus({preventScroll:true})});}
  if(role==="parent"&&page==="establishments")loadParentEstablishments();
 };
 window.__webschoolNavigate=set;
 nav.querySelectorAll("button[data-page]").forEach(b=>b.onclick=()=>set(b.dataset.page));
 $("globalMessagingShortcut").onclick=()=>nav.querySelector('button[data-page="messaging-hub"]')?.click();
$("newMessageFab")?.addEventListener("click",async()=>{
 const wm=currentProfile?.role==="webmaster_admin";
 // Le bouton + ouvre la nouvelle page unifiée, jamais l'ancienne route legacy.
 window.__webschoolNavigate?.("messaging-hub");
 const panel=wm?$("platformMessagingPanel"):$("schoolMessagingPanel");
 const form=$(wm?"platformMessageNewForm":"messageNewForm");
 panel?.classList.remove("hidden");
 panel?.style.setProperty("display","block","important");
 const schoolPanel=$("schoolMessagingPanel"),officialPanel=$("platformMessagingPanel");
 schoolPanel?.classList.toggle("hidden",wm);officialPanel?.classList.toggle("hidden",!wm);
 const schoolTab=$("openSchoolMessaging"),officialTab=$("openPlatformMessaging");
 schoolTab?.classList.toggle("primary",!wm);schoolTab?.classList.toggle("secondary",wm);
 officialTab?.classList.toggle("primary",wm);officialTab?.classList.toggle("secondary",!wm);
 // Le formulaire est volontairement replié par défaut : le + doit explicitement le déplier.
 form?.classList.add("message-form-open");
 const toggle=panel?.querySelector("[data-message-new-toggle]");
 if(toggle)toggle.textContent="Fermer le nouveau message";
 const details=$(wm?"platformMessageDetails":"schoolMessageDetails");
 const confirmButton=$(wm?"platformRecipientConfirm":"schoolRecipientConfirm");
 details?.classList.add("hidden");
 confirmButton?.classList.remove("hidden");
 if(wm){
  platformSelectedRecipientIds.clear();platformRecipientSelectionMode=false;
  await loadPlatformMessaging();
 }else{
  await loadSchoolMessaging();
 }
 $(wm?"platformSchoolFilter":"messageTargetType")?.focus({preventScroll:true});
 form?.scrollIntoView({block:"nearest",behavior:"smooth"});
});
 if(installButton&&installButton.parentElement!==$("drawerMenu"))$("drawerMenu").appendChild(installButton);
 $("drawerMenu").appendChild(nav);
 // Réinstaller explicitement l’entrée Paramètres après toute reconstruction du menu.
 let restoredSettingsButton=nav.querySelector('button[data-page="settings"]');
 if(!restoredSettingsButton){restoredSettingsButton=document.createElement("button");restoredSettingsButton.type="button";restoredSettingsButton.dataset.page="settings";nav.appendChild(restoredSettingsButton);}
 restoredSettingsButton.textContent="⚙ Paramètres";
 restoredSettingsButton.hidden=false;restoredSettingsButton.disabled=false;
 restoredSettingsButton.classList.remove("hidden");
 restoredSettingsButton.style.setProperty("display","flex","important");
 restoredSettingsButton.style.setProperty("visibility","visible","important");
 restoredSettingsButton.style.setProperty("opacity","1","important");
 restoredSettingsButton.style.setProperty("white-space","nowrap","important");
 restoredSettingsButton.onclick=()=>set("settings");
 set(wm?"schools":"home",{root:true});if(!wm)loadManagedServices();setupDrawerProfile();restoredSettingsButton=nav.querySelector("[data-page=settings]");if(restoredSettingsButton){restoredSettingsButton.classList.remove("hidden");restoredSettingsButton.hidden=false;restoredSettingsButton.style.setProperty("display","flex","important");restoredSettingsButton.style.setProperty("visibility","visible","important");restoredSettingsButton.onclick=()=>set("settings")}
}
$("openSchoolMessaging")?.addEventListener("click",()=>showMessagingChannel("school"));
$("openPlatformMessaging")?.addEventListener("click",()=>showMessagingChannel("official"));

 let messagingInboxRows=[],messagingInboxFilter="all";
 function renderMessagingInbox(){
  const host=$("messagingInboxList"),query=($("messagingHistorySearch")?.value||"").trim().toLocaleLowerCase("fr");
  if(!host)return;
  const rows=messagingInboxRows.filter(row=>{
   const match=!query||[row.peer,row.subject,row.preview].join(" ").toLocaleLowerCase("fr").includes(query);
   const state=messagingInboxFilter==="all"||(messagingInboxFilter==="unread"&&row.unread)||(messagingInboxFilter==="read"&&!row.unread)||(messagingInboxFilter==="received"&&row.received);
   return match&&state;
  });
  host.innerHTML=rows.length?rows.map(row=>'<button type="button" class="messaging-inbox-row '+(row.unread?'is-unread':'')+'" data-inbox-id="'+escapeHtml(row.id)+'" data-inbox-kind="'+row.kind+'"><span class="messaging-inbox-avatar">'+escapeHtml((row.peer||"M").trim().slice(0,1).toUpperCase())+'</span><span class="messaging-inbox-copy"><strong>'+escapeHtml(row.peer||"Correspondant")+(row.subject?' <span class="messaging-inbox-subject">· '+escapeHtml(row.subject)+'</span>':'')+'</strong><small>'+escapeHtml(row.preview||"Ouvrir la conversation")+(row.received?'':' · Vous')+'</small></span><span class="messaging-inbox-meta"><time>'+escapeHtml(row.dateLabel)+'</time>'+(row.unreadCount?'<b class="messaging-unread-count" aria-label="'+row.unreadCount+' messages non lus">'+(row.unreadCount>99?'99+':row.unreadCount)+'</b>':'')+'</span></button>').join(""):'<div class="empty messaging-inbox-empty">'+(query?"Aucun message ne correspond à cette recherche.":"Aucun message dans cette boîte pour le moment.")+'</div>';
  host.querySelectorAll("[data-inbox-id]").forEach(button=>button.addEventListener("click",async()=>{
   const row=messagingInboxRows.find(x=>x.id===button.dataset.inboxId);if(!row)return;
   if(row.kind==="official"){setMessagingLegacyPage("platform");await openPlatformConversation(row.id,row.subject);await loadMessagingInbox();}
   else{setMessagingLegacyPage("school");await openSchoolConversation(row.id,row.subject);await loadMessagingInbox();}
  }));
 }
 function setMessagingLegacyPage(kind){
  const isWebmaster=currentProfile?.role==="webmaster_admin";
  const page=isWebmaster?"messaging-legacy":(kind==="platform"?"messaging-platform-thread":"messaging-school-thread");
  window.__webschoolNavigate?.(page);
  const panel=kind==="platform"?$("platformMessagingPanel"):$("schoolMessagingPanel");
  panel?.classList.remove("hidden");panel?.style.setProperty("display","block","important");
 }
 async function loadMessagingInbox(){
  const host=$("messagingInboxList");if(!host||!currentUser?.id)return;
  host.innerHTML='<div class="empty">Chargement des messages…</div>';
  const wm=currentProfile?.role==="webmaster_admin",schoolId=messagingSchoolId();
  const channels=[{kind:"official",memberTable:"platform_conversation_members",conversationTable:"platform_conversations",messageTable:"platform_messages",directoryRpc:"platform_message_identity_directory"}];
  if(!wm&&schoolId)channels.push({kind:"school",memberTable:"school_conversation_members",conversationTable:"school_conversations",messageTable:"school_messages",directoryRpc:"school_message_identity_directory",schoolId:schoolId});
  const rows=[],failures=[];
  for(const channel of channels){
   try{
    let membershipQuery=client.from(channel.memberTable).select("conversation_id,last_read_at").eq("user_id",currentUser.id);
    if(channel.schoolId)membershipQuery=membershipQuery.eq("school_id",channel.schoolId);
    const {data:members,error:memberError}=await membershipQuery;
    if(memberError)throw memberError;
    const ids=(members||[]).map(x=>x.conversation_id);
    if(!ids.length)continue;
    const fields=channel.schoolId?"id,subject,last_message_at,created_by,school_id":"id,subject,last_message_at,created_by";
    const {data:conversations,error:conversationError}=await client.from(channel.conversationTable).select(fields).in("id",ids).order("last_message_at",{ascending:false});
    if(conversationError)throw conversationError;
    const {data:allMembers,error:allMembersError}=await client.from(channel.memberTable).select("conversation_id,user_id").in("conversation_id",ids);
    if(allMembersError)throw allMembersError;
    const {data:messages,error:messagesError}=await client.from(channel.messageTable).select("conversation_id,sender_id,body,created_at").in("conversation_id",ids).order("created_at",{ascending:false});
    if(messagesError)throw messagesError;
    let contacts=[];
    const rpcArgs=channel.schoolId?{p_school_id:channel.schoolId}:undefined;
    const directory=rpcArgs?await client.rpc(channel.directoryRpc,rpcArgs):await client.rpc(channel.directoryRpc);
    if(!directory.error)contacts=directory.data||[];
    if(channel.kind==="official")platformMessageContacts=contacts;else schoolMessageContacts=contacts;
    (conversations||[]).forEach(conversation=>{
     const membership=(members||[]).find(m=>m.conversation_id===conversation.id);
     const latest=(messages||[]).find(m=>m.conversation_id===conversation.id);
     const unreadMessages=(messages||[]).filter(m=>m.conversation_id===conversation.id&&m.sender_id!==currentUser.id&&(!membership?.last_read_at||new Date(m.created_at)>new Date(membership.last_read_at)));
     const unreadCount=unreadMessages.length,unread=unreadCount>0;
     const peers=(allMembers||[]).filter(m=>m.conversation_id===conversation.id&&m.user_id!==currentUser.id).map(m=>contacts.find(p=>p.user_id===m.user_id)?.display_name||contacts.find(p=>p.user_id===m.user_id)?.school_name||"Correspondant");
     const peer=peers.join(", ")||(channel.kind==="official"?"Webmaster / Administration":"Conversation");
     const date=conversation.last_message_at||latest?.created_at||"";
     rows.push({id:conversation.id,kind:channel.kind,peer,subject:conversation.subject,preview:latest?.body||"",dateLabel:date?new Date(date).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"",unread,unreadCount,received:!!latest&&latest.sender_id!==currentUser.id,sortDate:date});
    });
   }catch(error){failures.push((channel.kind==="official"?"Messagerie officielle":"Messagerie de l’établissement")+": "+(error?.message||String(error)));}
  }
  messagingInboxRows=rows.sort((a,b)=>(Number(b.unreadCount>0)-Number(a.unreadCount>0))||(new Date(b.sortDate)-new Date(a.sortDate)));
  renderMessagingInbox();
  if(!rows.length&&failures.length)host.innerHTML='<div class="empty">Boîte de réception indisponible : '+escapeHtml(failures.join(" · "))+'</div>';
 }
 $("newMessageFab")?.addEventListener("click",()=>{const isWebmaster=currentProfile?.role==="webmaster_admin";const kind=isWebmaster?"platform":"school";setMessagingLegacyPage(kind);const panel=$(isWebmaster?"platformMessagingPanel":"schoolMessagingPanel");const form=$(isWebmaster?"platformMessageNewForm":"messageNewForm");if(panel&&form){setTimeout(()=>{form.classList.add("message-form-open");const toggle=panel.querySelector("[data-message-new-toggle]");if(toggle)toggle.textContent="Fermer le nouveau message";form.scrollIntoView({block:"nearest",behavior:"smooth"});},0);}});
 $("messagingHistorySearch")?.addEventListener("input",renderMessagingInbox);
 $("messagingRefresh")?.addEventListener("click",loadMessagingInbox);
 $("messagingHubPanel")?.querySelectorAll("[data-message-filter]").forEach(button=>button.addEventListener("click",()=>{messagingInboxFilter=button.dataset.messageFilter;$("messagingHubPanel").querySelectorAll("[data-message-filter]").forEach(b=>b.classList.toggle("active",b===button));renderMessagingInbox()}));
 
let messagingOnlineFriends=[];
async function loadMessagingOnlineFriends(){
 const count=$("messagingOnlineCount"),list=$("messagingOnlineList");if(!count||!list||!currentUser?.id)return;
 list.innerHTML='<div class="empty">Chargement…</div>';
 try{
  await wsFriendHeartbeat();
  const {data,error}=await client.rpc("ws241_online_contacts");if(error)throw error;
  messagingOnlineFriends=(data||[]).filter(p=>(p.user_id||p.id)!==currentUser.id);
  count.textContent=String(messagingOnlineFriends.length);
  list.innerHTML=messagingOnlineFriends.length?messagingOnlineFriends.map(p=>{const id=p.user_id||p.id,name=p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Membre";return '<button type="button" class="messaging-online-person" data-online-user="'+escapeHtml(id)+'"><i></i><span>'+escapeHtml(name)+'</span></button>'}).join(""):'<div class="empty">Aucun ami connecté pour le moment.</div>';
  list.querySelectorAll("[data-online-user]").forEach(b=>b.addEventListener("click",()=>{const p=messagingOnlineFriends.find(x=>(x.user_id||x.id)===b.dataset.onlineUser);if(p)openFriendMessageComposer(p)}));
 }catch(err){count.textContent="0";list.innerHTML='<div class="empty">Liste des amis connectés indisponible.</div>';console.warn("Présence messagerie :",err)}
}
function openFriendMessageComposer(person){
 const id=person.user_id||person.id,name=person.display_name||[person.first_name,person.last_name].filter(Boolean).join(" ")||"Membre";
 $("messagingOnlinePopover")?.classList.add("hidden");$("messagingOnlineFriends")?.setAttribute("aria-expanded","false");
 if(currentProfile?.role==="webmaster_admin"){
  setMessagingLegacyPage("platform");loadPlatformMessaging().then(()=>{
   const eligible=platformMessageContacts.some(p=>p.user_id===id);if(!eligible){alert("Cette personne est connectée, mais les règles actuelles de messagerie ne permettent pas encore de lui écrire depuis le compte Webmaster.");return}
   platformSelectedRecipientIds.clear();platformSelectedRecipientIds.add(id);platformRecipientSelectionMode=true;updatePlatformRecipientSelectionUI();
   $("platformMessageDetails")?.classList.remove("hidden");$("platformRecipientConfirm")?.classList.add("hidden");
   $("platformMessageSubject").value="";$("platformMessageFirstBody").value="";$("platformMessageFirstBody").focus();$("platformMessageNewForm")?.scrollIntoView({behavior:"smooth",block:"center"});
  });return;
 }
 setMessagingLegacyPage("school");loadSchoolMessaging().then(()=>{
  const eligible=schoolMessageContacts.some(p=>p.user_id===id);if(!eligible){alert("Cette personne est connectée, mais elle ne figure pas parmi les correspondants autorisés par les règles de ton établissement.");return}
  $("messageTargetType").value="direct";populateMessageRecipients("direct");const select=$("messagePerson");
  if(select&&[...select.options].some(o=>o.value===id)){[...select.options].forEach(o=>o.selected=o.value===id);$("schoolMessageDetails")?.classList.remove("hidden");$("schoolRecipientConfirm")?.classList.add("hidden");$("messageSubject").value="";$("messageFirstBody").value="";$("messageFirstBody").focus();$("messageNewForm")?.scrollIntoView({behavior:"smooth",block:"center"});}
 });
}
$("messagingOnlineFriends")?.addEventListener("click",async()=>{const pop=$("messagingOnlinePopover"),open=pop?.classList.contains("hidden");pop?.classList.toggle("hidden",!open);$("messagingOnlineFriends")?.setAttribute("aria-expanded",String(!!open));if(open)await loadMessagingOnlineFriends()});
$("messagingOnlineClose")?.addEventListener("click",()=>{$("messagingOnlinePopover")?.classList.add("hidden");$("messagingOnlineFriends")?.setAttribute("aria-expanded","false")});
function showMessagingChannel(type){const school=$("schoolMessagingPanel"),official=$("platformMessagingPanel"),schoolBtn=$("openSchoolMessaging"),officialBtn=$("openPlatformMessaging");const isOfficial=type==="official";school?.classList.toggle("hidden",isOfficial);official?.classList.toggle("hidden",!isOfficial);schoolBtn?.classList.toggle("primary",!isOfficial);schoolBtn?.classList.toggle("secondary",isOfficial);officialBtn?.classList.toggle("primary",isOfficial);officialBtn?.classList.toggle("secondary",!isOfficial);if(isOfficial)loadPlatformMessaging();else loadSchoolMessaging();}
function openNotifications(){dashboardReturnView=currentProfile?.role==="webmaster_admin"?"webmasterView":"memberView";const ribbon=$("activeSectionRibbon");window.__wsNotificationRibbon={text:ribbon?.textContent||"",hidden:!!ribbon?.classList.contains("hidden"),page:window.__wsCurrentPage||null};if(ribbon){ribbon.textContent="NOTIFICATIONS";ribbon.classList.remove("hidden")}show("notificationPage");refreshNotificationBell()}
function closeDrawer(){$("appDrawer").classList.remove("open");$("drawerBackdrop").classList.add("hidden");window.wsFx?.drawerClose?.()}
$("drawerAvatarEdit")?.addEventListener("click",()=>{$("profileAvatarInput")?.click();});
$("drawerCoverEdit")?.addEventListener("click",()=>{
 const settingsButton=document.querySelector('#drawerMenu [data-page="settings"]');
 if(settingsButton){settingsButton.click();setTimeout(()=>$("settingsPersonalCoverFile")?.click(),220);}
 else $("settingsPersonalCoverFile")?.click();
});
const drawerNameColors=["#17324d","#3b245c","#263238","#4a2525","#164b3b","#f2c94c","#21a366","#2787d8","#e76f51","#9b59b6"];
function applyDrawerNameColor(){const el=$("drawerName");if(!el||!currentUser?.id)return;let index=Number(localStorage.getItem("ws-drawer-name-color-"+currentUser.id)||0);if(!Number.isInteger(index)||index<0||index>=drawerNameColors.length)index=0;el.style.color=drawerNameColors[index];el.dataset.colorIndex=String(index)}
function cycleDrawerNameColor(){const el=$("drawerName");if(!el||!currentUser?.id)return;const next=(Number(el.dataset.colorIndex||0)+1)%drawerNameColors.length;localStorage.setItem("ws-drawer-name-color-"+currentUser.id,String(next));applyDrawerNameColor()}
$("drawerName")?.addEventListener("click",cycleDrawerNameColor);$("drawerName")?.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();cycleDrawerNameColor()}});
function applyNavbarIdentity(){
 if(!currentProfile)return;
 const isWebmaster=currentProfile.role==="webmaster_admin"&&!currentProfile.school_id;
 const brandName=$("brandName"),topLabel=$("topAccountLabel");
 if(brandName)brandName.textContent=isWebmaster?"WEBMASTER":(currentProfile.role==="commercial_agent"?"WEB SCHOOL 241":(currentSchoolData?.name||"ÉTABLISSEMENT"));
 if(topLabel){topLabel.textContent="WEB SCHOOL 241";topLabel.style.opacity=".4";}
 const isCommercialAgent=currentProfile.role==="commercial_agent";
 const logoUrl=(isWebmaster||isCommercialAgent)?(platformLogoUrl||platformOpeningImageUrl):(currentSchoolData?.logo_url||"");
 if(typeof applyBrandLogo==="function")applyBrandLogo(logoUrl);
 const avatarUrl=currentProfile.avatar_url;
 if(avatarUrl){$("drawerAvatar").src=avatarUrl;$("drawerAvatar").classList.remove("hidden");$("drawerAvatarFallback").classList.add("hidden")}
 else{$("drawerAvatar").removeAttribute("src");$("drawerAvatar").classList.add("hidden");$("drawerAvatarFallback").classList.remove("hidden")}
 const cover=$("drawerCover");
 if(cover){
  const image=currentProfile.role==="commercial_agent"?(agentPlatformCoverUrl||""):(currentProfile.cover_url||currentSchoolData?.cover_url||"");
  cover.style.backgroundImage=image?"linear-gradient(115deg,rgba(12,32,48,.38),rgba(12,32,48,.12)),url('"+image.replace(/['\\()]/g,"")+"')":(isWebmaster?"none":"linear-gradient(115deg,#14764b,#1769a6)");
  cover.style.backgroundSize="cover";cover.style.backgroundPosition="center";
  const coverEdit=$("drawerCoverEdit");if(coverEdit){const isAgent=currentProfile.role==="commercial_agent";coverEdit.hidden=isAgent;coverEdit.style.display=isAgent?"none":"";coverEdit.setAttribute("aria-label",isAgent?"Couverture officielle Web School 241":"Modifier ma photo de couverture personnelle");coverEdit.title=isAgent?"Couverture officielle Web School 241":"Modifier ma couverture personnelle";}
 }
}
function setupDrawerProfile(){
 if(!currentProfile)return;
 const accountName=parentViewMode?(currentProfile.display_name||"Espace parent"):(currentProfile.display_name||currentUser?.email||"Mon espace");
 const isWebmaster=currentProfile.role==="webmaster_admin"&&!currentProfile.school_id;
 const schoolName=currentProfile.role==="commercial_agent"?"Équipe de la plateforme":(currentSchoolData?.name||"");
 const drawerName=$("drawerName"),lastName=String(currentProfile.last_name||"").trim(),firstName=String(currentProfile.first_name||"").trim();
 drawerName.innerHTML=lastName&&firstName?'<span>'+escapeHtml(lastName)+'</span><span>'+escapeHtml(firstName)+'</span>':escapeHtml(accountName);
 drawerName.setAttribute("role","button");drawerName.setAttribute("tabindex","0");drawerName.setAttribute("aria-label","Changer la couleur du nom");applyDrawerNameColor();
 $("drawerRole").textContent=currentProfile.role==="school_staff"&&currentProfile.position_title?currentProfile.position_title:roleName(currentProfile.role,currentProfile.gender||currentProfile.civility);
 $("drawerSchool").textContent=isWebmaster?"Administration de la plateforme":schoolName;
 $("drawerSchool").style.color="var(--ws-accent,var(--g))";
 applyNavbarIdentity();
 if(currentProfile.role==="commercial_agent"&&!agentPlatformCoverUrl&&!agentBrandingLoadPromise){
  agentBrandingLoadPromise=client.functions.invoke("manage-commercial-agent",{body:{action:"agent-session"}}).then(({data,error})=>{
   if(!error&&data?.success){agentPlatformCoverUrl=data.platform_cover_url||"";const cover=$("drawerCover");if(cover){cover.style.backgroundImage=agentPlatformCoverUrl?"linear-gradient(115deg,rgba(12,32,48,.38),rgba(12,32,48,.12)),url('"+agentPlatformCoverUrl.replace(/['\\()]/g,"")+"')":"linear-gradient(115deg,#14764b,#1769a6)";cover.style.backgroundSize="cover";cover.style.backgroundPosition="center";}}
  }).catch(err=>console.warn("Couverture Webmaster indisponible",err?.message||err)).finally(()=>{agentBrandingLoadPromise=null});
 }
}
$("menuToggle").addEventListener("click",()=>{$("appDrawer").classList.add("open");$("drawerBackdrop").classList.remove("hidden");const r=$("appDrawer").getBoundingClientRect();if(window.wsFx?.drawerOpen)window.wsFx.drawerOpen({left:r.left,right:r.right,top:r.top,bottom:r.bottom});});
$("drawerBackdrop").addEventListener("click",closeDrawer);

async function decodeImageForCompression(file){
let source=file,bitmap=null,objectUrl=null;
const name=(file.name||"").toLowerCase(),isHeic=/\.(heic|heif)$/.test(name)||/image\/(heic|heif)/i.test(file.type||"");
if(isHeic&&typeof window.heic2any==="function"){try{const converted=await window.heic2any({blob:file,toType:"image/png",quality:.92});source=Array.isArray(converted)?converted[0]:converted}catch(err){console.warn("Conversion HEIC impossible :",err)}}
try{if(typeof createImageBitmap==="function"){bitmap=await createImageBitmap(source);return {image:bitmap,width:bitmap.width,height:bitmap.height,close:()=>bitmap.close?.()}}}catch(err){console.warn("Décodage rapide indisponible, essai du lecteur d’image :",err)}
try{objectUrl=URL.createObjectURL(source);const image=new Image();image.decoding="async";image.src=objectUrl;if(typeof image.decode==="function")await image.decode();else await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error("Le navigateur ne reconnaît pas le format de cette image."))});if(!image.naturalWidth||!image.naturalHeight)throw new Error("L’image ne contient pas de dimensions lisibles.");return {image,width:image.naturalWidth,height:image.naturalHeight,close:()=>URL.revokeObjectURL(objectUrl)}}catch(err){if(objectUrl)URL.revokeObjectURL(objectUrl);throw new Error("Impossible de décoder cette image. Essaie de l’enregistrer en JPG, PNG ou WebP puis réessaie.")}}
async function canvasToWebP(canvas,quality=.82){
const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",quality));
if(!blob||blob.type!=="image/webp")throw new Error("Ce navigateur ne permet pas la conversion WebP. Mets ton navigateur à jour puis réessaie.");
return blob;
}
async function compressPhoto(file,maxDimension=1000,maxBytes=850000,onProgress=null){
if(!file)throw new Error("Choisis un fichier image.");
if(!file.type.startsWith("image/")&&!/\\.(heic|heif)$/i.test(file.name||""))throw new Error("Le fichier choisi n’est pas une image reconnue.");
if(file.size>15*1024*1024)throw new Error("L’image dépasse 15 Mo. Choisis un fichier plus léger.");
const report=v=>{const pct=Math.max(0,Math.min(100,Math.round(v)));if(typeof onProgress==="function")onProgress(pct);let ui=document.getElementById("wsPhotoConversionStatus");if(!ui){ui=document.createElement("div");ui.id="wsPhotoConversionStatus";ui.style.cssText="position:fixed;z-index:200000;left:50%;bottom:18px;transform:translateX(-50%);width:min(360px,calc(100vw - 28px));padding:12px 14px;background:#fff;border:1px solid #dce8df;border-radius:14px;box-shadow:0 8px 30px #173d2826;color:#18332a;font:700 12px system-ui";const label=document.createElement("div");label.id="wsPhotoConversionLabel";const track=document.createElement("div");track.style.cssText="height:7px;background:#e8eee9;border-radius:20px;overflow:hidden;margin-top:8px";const bar=document.createElement("div");bar.id="wsPhotoConversionBar";bar.style.cssText="height:100%;width:0;background:#14764b;transition:width .15s";track.appendChild(bar);ui.append(label,track);document.body.appendChild(ui)}ui.classList.remove("hidden");const label=document.getElementById("wsPhotoConversionLabel"),bar=document.getElementById("wsPhotoConversionBar");if(label)label.textContent=pct===100?"Conversion WebP terminée : 100 %":"Conversion WebP : "+pct+" %";if(bar)bar.style.width=pct+"%";if(pct===100){clearTimeout(ui._hideTimer);ui._hideTimer=setTimeout(()=>ui.classList.add("hidden"),1600)}};
report(2);const decoded=await decodeImageForCompression(file);report(12);
try{let scale=Math.min(1,maxDimension/Math.max(decoded.width,decoded.height));for(let attempt=0;attempt<7;attempt++){const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(decoded.width*scale));canvas.height=Math.max(1,Math.round(decoded.height*scale));const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Le navigateur ne peut pas préparer cette image.");ctx.drawImage(decoded.image,0,0,canvas.width,canvas.height);report(20+attempt*2);let tick=0;const timer=onProgress?setInterval(()=>{tick++;report(Math.min(92,22+attempt*2+tick*3))},120):null;let blob;try{blob=await canvasToWebP(canvas,Math.max(.42,.86-attempt*.07))}finally{if(timer)clearInterval(timer)}report(Math.min(98,94-attempt));if(blob.size<=maxBytes){report(100);return blob}scale*=.78}throw new Error("L’image est trop volumineuse même après compression. Essaie une image plus petite.")}finally{decoded.close()}}
function applyBrandLogo(url){const img=$("brandLogo"),fallback=$("brandLogoFallback");if(url){img.onerror=()=>{img.onerror=null;img.classList.add("hidden");fallback?.classList.remove("hidden")};img.src=url;img.classList.remove("hidden");fallback?.classList.add("hidden")}else{img?.removeAttribute("src");img?.classList.add("hidden");fallback?.classList.remove("hidden")}}
function applyWebmasterAppIdentity(avatarUrl){const v=Date.now(),base=SUPABASE_URL+"/storage/v1/object/public/platform-assets/webmaster-app-icon-";$("webSchoolFavicon")?.setAttribute("href",base+"192.webp?v="+v);$("webSchoolAppleIcon")?.setAttribute("href",base+"192.webp?v="+v);applyBrandLogo(avatarUrl)}
async function loadPlatformOpeningImage(){
 const sp=$("platformOpeningSplash"),splashLogo=$("platformOpeningSplashImage"),t0=window.__wsOpenT0||Date.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms)),reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 const fallbackLogo="./app-icon.svg";
 // Charger le véritable logo officiel immédiatement, sans attendre la lecture des paramètres ni la connexion.
 const identity=SUPABASE_URL+"/storage/v1/object/public/platform-assets/webmaster-logo.webp?v="+Date.now();
 platformLogoUrl=identity;
 const keepFallback=img=>{if(!img)return;img.onerror=()=>{img.onerror=null;img.src=fallbackLogo}};
 keepFallback(splashLogo);keepFallback($("brandLogo"));
 if(splashLogo){splashLogo.src=identity;splashLogo.alt="Logo officiel de Web School 241";splashLogo.classList.remove("hidden")}
 applyWebmasterAppIdentity(identity);
 // Les paramètres d'ouverture sont chargés en parallèle; leur indisponibilité ne masque jamais le logo.
 try{
  const {data,error:err}=await client.from("platform_settings").select("opening_image_url").eq("id",true).maybeSingle();
  if(err)throw err;
  platformOpeningImageUrl=data?.opening_image_url||null;
 }catch(err){console.warn("Paramètres de l'image d'ouverture indisponibles; le logo officiel reste affiché :",err.message)}
 await sleep(Math.max(0,(reduced?1200:3600)-(Date.now()-t0)));
 sp.classList.add("leaving");await sleep(650);sp.classList.add("hidden");document.body.classList.remove("ws241-opening-active")
}
function setPlatformOpeningPreview(url){const img=$("platformOpeningPreview"),fallback=$("platformOpeningFallback");if(url){img.src=url;img.classList.remove("hidden");fallback.classList.add("hidden")}else{img.removeAttribute("src");img.classList.add("hidden");fallback.classList.remove("hidden")}}
$("savePlatformOpening").classList.add("hidden");$("platformOpeningFile").addEventListener("change",async()=>{const file=$("platformOpeningFile").files[0],save=$("savePlatformOpening");save.classList.add("hidden");if(!file){setPlatformOpeningPreview(platformOpeningImageUrl);return}try{const blob=await compressPhoto(file,1100,900000),url=URL.createObjectURL(blob);setPlatformOpeningPreview(url);$("platformOpeningMessage").textContent="Conversion terminée à 100 %. Aperçu prêt : tu peux maintenant enregistrer." ;save.classList.remove("hidden")}catch(err){$("platformOpeningMessage").textContent="Impossible de préparer cette image : "+err.message}});
$("platformOpeningForm").addEventListener("submit",async e=>{e.preventDefault();if(currentProfile?.role!=="webmaster_admin"||currentProfile?.school_id)return;const file=$("platformOpeningFile").files[0],msg=$("platformOpeningMessage"),btn=$("savePlatformOpening");if(!file){msg.textContent="Choisis une image d’ouverture.";return}btn.disabled=true;msg.textContent="Enregistrement de l’image d’ouverture…";let path=null;try{const stamp=Date.now(),blob=await compressPhoto(file,1100,900000);path="platform-opening-"+stamp+".webp";const bucket=client.storage.from("platform-assets"),{error:upError}=await bucket.upload(path,blob,{contentType:"image/webp",upsert:false});if(upError)throw upError;const url=bucket.getPublicUrl(path).data.publicUrl+"?v="+stamp;const {error}=await client.from("platform_settings").update({opening_image_url:url,updated_by:currentUser.id,updated_at:new Date().toISOString()}).eq("id",true);if(error)throw error;platformOpeningImageUrl=url;setPlatformOpeningPreview(url);const splash=$("platformOpeningSplashImage");if(splash)splash.src=url;msg.textContent="Image d’ouverture enregistrée indépendamment de la photo de profil et du logo."; $("platformOpeningFile").value=""}catch(err){if(path)await client.storage.from("platform-assets").remove([path]);msg.textContent="Échec de l’enregistrement : "+err.message}finally{btn.disabled=false}});
async function uploadAvatar(file,preparedBlob=null){
 if(!file||!currentUser?.id||!currentProfile)throw new Error("Session utilisateur indisponible. Reconnecte-toi puis réessaie.");
 const bucket=client.storage.from("profile-avatars"),stamp=Date.now(),path=currentUser.id+"/avatar-"+stamp+".webp",blob=preparedBlob||await compressPhoto(file,640,350000);
 const {error:upError}=await bucket.upload(path,blob,{contentType:"image/webp",upsert:false});
 if(upError)throw upError;
 const url=bucket.getPublicUrl(path).data.publicUrl+"?v="+stamp;
 const {error:dbError}=await client.from("profiles").update({avatar_url:url}).eq("user_id",currentUser.id);
 if(dbError){await bucket.remove([path]);throw dbError}
 currentProfile.avatar_url=url;
 if(currentProfile.role==="commercial_agent"){const {data,error}=await client.functions.invoke("manage-commercial-agent",{body:{action:"update-agent-profile",avatar_url:url}});if(error||data?.error)throw new Error(data?.error||error.message||"Synchronisation photo agent impossible.");}
 setupDrawerProfile();return url;
}
async function uploadPersonalCover(file,preparedBlob=null){
 if(!file||!currentUser?.id||!currentProfile)throw new Error("Session utilisateur indisponible. Reconnecte-toi puis réessaie.");
 const bucket=client.storage.from("profile-avatars"),stamp=Date.now(),path=currentUser.id+"/cover-"+stamp+".webp",blob=preparedBlob||await compressPhoto(file,1500,1000000);
 const {error:upError}=await bucket.upload(path,blob,{contentType:"image/webp",upsert:false});
 if(upError)throw upError;
 const url=bucket.getPublicUrl(path).data.publicUrl+"?v="+stamp;
 const {error:dbError}=await client.from("profiles").update({cover_url:url}).eq("user_id",currentUser.id);
 if(dbError){await bucket.remove([path]);throw dbError}
 currentProfile.cover_url=url;setupDrawerProfile();
 return url;
}

function loadAccountSettings(){
 if(!currentProfile||!currentUser)return;
 $("settingsBirthDate").max=new Date().toISOString().slice(0,10);
 $("settings-platform-logo").style.display=currentProfile.role==="webmaster_admin"&&!currentProfile.school_id?"block":"none";
 const isAgentAccount=currentProfile.role==="commercial_agent";
 const isWebmasterAccount=currentProfile.role==="webmaster_admin"&&!currentProfile.school_id;
 $("webmasterPreferences").style.display=isAgentAccount?"none":"block";
 loadWebmasterPreferences();$("settingsPlatformLogoPreview").src=platformLogoUrl||platformOpeningImageUrl||"";$("settingsPlatformLogoMessage").textContent="";$("saveSettingsPlatformLogo").disabled=true;
 const canManageSchoolBranding=!!currentProfile.school_id&&currentProfile.role!=="parent"&&!isAgentAccount;$("settings-school-logo").style.display=canManageSchoolBranding?"block":"none";$("settingsSchoolLogoPreview").src=currentSchoolData?.logo_url||"";$("settingsSchoolLogoMessage").textContent="";$("saveSettingsSchoolLogo").disabled=true;
 const isWebmaster=currentProfile.role==="webmaster_admin"&&!currentProfile.school_id;
 $("settingsAvatarPreview").src=currentProfile.avatar_url||"";
 if(isAgentAccount){$("settings-profile").querySelector("h3").textContent="Ma photo de profil";$("settings-profile").querySelector("p.sub").textContent="Seule ta photo de profil personnelle est modifiable. La couverture est celle du Webmaster.";}
 $("settingsPersonalCoverOption").style.display=isAgentAccount?"none":"block"; $("settingsPersonalCoverOption").querySelectorAll("input,button").forEach(el=>el.disabled=isAgentAccount);
 $("settingsCoverPreview").src=currentProfile.cover_url||"";
 $("settingsCoverPreview").hidden=false;
 $("settingsPersonalCoverMessage").textContent="";
 $("saveSettingsCover").disabled=true;
 $("settingsInheritedSchoolCover").style.display=!isAgentAccount&&currentSchoolData?.id?"block":"none";
 $("settingsInheritedSchoolCoverPreview").src=currentSchoolData?.cover_url||"";
 $("settingsInheritedSchoolCoverMessage").textContent=currentSchoolData?.cover_url?"Cette couverture est celle de ton établissement. Elle s’affiche automatiquement sur ton profil.":"Ton établissement n’a pas encore défini de photo de couverture.";
 $("settingsLastName").readOnly=!isAgentAccount;
 $("settingsLastName").previousElementSibling.textContent=isAgentAccount?"Nom":"Nom (non modifiable)";
 ["settingsGender","settingsCivility","settingsBirthDate"].forEach(id=>{const field=$(id)?.closest(".field");if(field)field.style.display=isAgentAccount?"none":"";});
 $("settingsFirstName").closest(".field").querySelector("label").textContent=isAgentAccount?"Prénom":"Prénom(s)";
 if(isAgentAccount)$("settingsLastName").removeAttribute("aria-readonly");else $("settingsLastName").setAttribute("aria-readonly","true");
 const canEditSchoolCover=!!currentProfile.school_id&&currentProfile.role!=="parent"&&!isAgentAccount;$("settings-school-cover").style.display=canEditSchoolCover?"block":"none";$("settingsSchoolCoverPreview").src=currentSchoolData?.cover_url||"";$("settingsSchoolCoverMessage").textContent="";$("saveSchoolCover").disabled=true;
 $("settingsAvatarMessage").textContent="";$("settingsPersonalCoverMessage").textContent="";
 $("saveSettingsAvatar").disabled=true;$("saveSettingsCover").disabled=true;
 $("settingsFirstName").value=currentProfile.first_name||"";
 $("settingsLastName").value=currentProfile.last_name||"";
 $("settingsGender").value=currentProfile.gender||"";
 $("settingsCivility").value=currentProfile.civility||"";
 $("settingsBirthDate").value=currentProfile.birth_date||"";
 $("settingsPhone").value=currentProfile.phone||"";
 $("settingsPhoneOtpWrap").classList.add("hidden");
 $("settingsPhoneOtp").value="";
 $("settingsPersonalConfirm").checked=false;
 $("settingsPhoneConfirm").checked=false;
 $("settingsPasswordConfirm").checked=false;
}
let preparedPersonalCover=null;
$("settingsPersonalCoverFile")?.addEventListener("change",async()=>{
 const file=$("settingsPersonalCoverFile").files[0],msg=$("settingsPersonalCoverMessage"),btn=$("saveSettingsCover");
 preparedPersonalCover=null;btn.disabled=true;
 if(!file){$("settingsCoverPreview").src=currentProfile?.cover_url||"";return}
 try{preparedPersonalCover=await compressPhoto(file,1500,1000000);$("settingsCoverPreview").src=URL.createObjectURL(preparedPersonalCover);msg.textContent="Aperçu prêt. Enregistre pour appliquer ta couverture personnelle.";btn.disabled=false}
 catch(err){msg.textContent="Préparation impossible : "+err.message}
});
$("saveSettingsCover")?.addEventListener("click",async()=>{
 const btn=$("saveSettingsCover"),msg=$("settingsPersonalCoverMessage"),file=$("settingsPersonalCoverFile").files[0];
 if(!file||!preparedPersonalCover)return;
 btn.disabled=true;msg.textContent="Enregistrement de la couverture personnelle…";
 try{await uploadPersonalCover(file,preparedPersonalCover);$("settingsCoverPreview").src=currentProfile.cover_url;msg.textContent="Couverture personnelle enregistrée. Elle est indépendante de ta photo de profil et de la couverture de l’établissement.";preparedPersonalCover=null;$("settingsPersonalCoverFile").value=""}
 catch(err){msg.textContent="Enregistrement impossible : "+err.message}
 finally{btn.disabled=false}
});
let preparedSchoolCover=null;
$("settingsSchoolCoverFile")?.addEventListener("change",async()=>{const file=$("settingsSchoolCoverFile").files[0],msg=$("settingsSchoolCoverMessage"),btn=$("saveSchoolCover");preparedSchoolCover=null;btn.disabled=true;if(!file){$("settingsSchoolCoverPreview").src=currentSchoolData?.cover_url||"";return}try{const bar=$("schoolCoverProgressBar"),progress=$("schoolCoverProgressText");bar.style.width="0%";progress.textContent="Conversion WebP : 0 %";preparedSchoolCover=await compressPhoto(file,1500,1000000,p=>{bar.style.width=p+"%";progress.textContent="Conversion WebP : "+p+" %"});bar.style.width="100%";progress.textContent="Conversion terminée à 100 %."; $("settingsSchoolCoverPreview").src=URL.createObjectURL(preparedSchoolCover);msg.textContent="Tu peux maintenant enregistrer la couverture.";btn.disabled=false}catch(err){msg.textContent="Préparation impossible : "+err.message}});
$("saveSchoolCover")?.addEventListener("click",async()=>{const btn=$("saveSchoolCover"),msg=$("settingsSchoolCoverMessage");if(!preparedSchoolCover||!currentProfile?.school_id||currentProfile.role==="parent")return;btn.disabled=true;msg.textContent="Enregistrement et synchronisation…";let path=null;try{const stamp=Date.now();path=currentProfile.school_id+"/cover-"+stamp+".webp";const bucket=client.storage.from("school-logos");const {error:upError}=await bucket.upload(path,preparedSchoolCover,{contentType:"image/webp",upsert:false});if(upError)throw upError;const url=bucket.getPublicUrl(path).data.publicUrl+"?v="+stamp;const {data,error}=await client.from("schools").update({cover_url:url,updated_at:new Date().toISOString()}).eq("id",currentProfile.school_id).select("id,cover_url").single();if(error)throw error;currentSchoolData={...currentSchoolData,...data};setupDrawerProfile();$("settingsSchoolCoverPreview").src=url;msg.textContent="Couverture de l’établissement mise à jour pour tous les membres.";preparedSchoolCover=null;$("settingsSchoolCoverFile").value=""}catch(err){if(path)await client.storage.from("school-logos").remove([path]);msg.textContent="Mise à jour impossible : "+err.message}finally{btn.disabled=false}});
let preparedSettingsAvatar=null,preparedPlatformLogo=null,preparedSchoolLogo=null;
$("settingsPlatformLogoFile")?.addEventListener("change",async()=>{const file=$("settingsPlatformLogoFile").files[0],btn=$("saveSettingsPlatformLogo"),msg=$("settingsPlatformLogoMessage");preparedPlatformLogo=null;btn.disabled=true;if(!file){$("settingsPlatformLogoPreview").src=platformLogoUrl||platformOpeningImageUrl||"";return}try{preparedPlatformLogo=await compressPhoto(file,900,900000);$("settingsPlatformLogoPreview").src=URL.createObjectURL(preparedPlatformLogo);msg.textContent="Aperçu prêt. Enregistre pour appliquer le logo.";btn.disabled=false}catch(err){msg.textContent="Préparation impossible : "+err.message}});
$("saveSettingsPlatformLogo")?.addEventListener("click",async()=>{const btn=$("saveSettingsPlatformLogo"),msg=$("settingsPlatformLogoMessage");if(!preparedPlatformLogo||currentProfile?.role!=="webmaster_admin"||currentProfile?.school_id)return;btn.disabled=true;msg.textContent="Enregistrement du logo de la plateforme…";try{const bucket=client.storage.from("platform-assets"),{error}=await bucket.upload("webmaster-logo.webp",preparedPlatformLogo,{contentType:"image/webp",upsert:true});if(error)throw error;for(const size of [192,512]){const iconBlob=await compressPhoto(preparedPlatformLogo,size,Math.min(450000,size*size)),iconPath="webmaster-app-icon-"+size+".webp";const {error:iconError}=await bucket.upload(iconPath,iconBlob,{contentType:"image/webp",upsert:true});if(iconError)throw iconError}platformLogoUrl=bucket.getPublicUrl("webmaster-logo.webp").data.publicUrl+"?v="+Date.now();applyWebmasterAppIdentity(platformLogoUrl);const startupLogo=$("platformOpeningSplashImage");if(startupLogo)startupLogo.src=platformLogoUrl;const loginVisual=$("loginBabyImage");if(loginVisual)loginVisual.src=platformLogoUrl;setupDrawerProfile();$("settingsPlatformLogoPreview").src=platformLogoUrl;msg.textContent="Logo de Web School 241 enregistré. Il est synchronisé avec l’animation de démarrage et la navbar Webmaster. La photo de profil reste indépendante.";preparedPlatformLogo=null;$("settingsPlatformLogoFile").value=""}catch(err){msg.textContent="Enregistrement impossible : "+err.message}finally{btn.disabled=false}});
$("settingsSchoolLogoFile")?.addEventListener("change",async()=>{const file=$("settingsSchoolLogoFile").files[0],btn=$("saveSettingsSchoolLogo"),msg=$("settingsSchoolLogoMessage");preparedSchoolLogo=null;btn.disabled=true;if(!file){$("settingsSchoolLogoPreview").src=currentSchoolData?.logo_url||"";return}try{preparedSchoolLogo=await compressPhoto(file,900,900000);$("settingsSchoolLogoPreview").src=URL.createObjectURL(preparedSchoolLogo);msg.textContent="Aperçu prêt. Enregistre pour appliquer le logo de l’établissement.";btn.disabled=false}catch(err){msg.textContent="Préparation impossible : "+err.message}});
$("saveSettingsSchoolLogo")?.addEventListener("click",async()=>{const btn=$("saveSettingsSchoolLogo"),msg=$("settingsSchoolLogoMessage");if(!preparedSchoolLogo||!currentProfile?.school_id||currentProfile.role==="parent")return;btn.disabled=true;msg.textContent="Enregistrement du logo de l’établissement…";let path=null;try{const stamp=Date.now(),bucket=client.storage.from("school-logos");path=currentProfile.school_id+"/logo-"+stamp+".webp";const {error:upError}=await bucket.upload(path,preparedSchoolLogo,{contentType:"image/webp",upsert:false});if(upError)throw upError;const url=bucket.getPublicUrl(path).data.publicUrl+"?v="+stamp;const {data,error}=await client.from("schools").update({logo_url:url,updated_at:new Date().toISOString()}).eq("id",currentProfile.school_id).select("id,logo_url").single();if(error)throw error;currentSchoolData={...currentSchoolData,...data};setupDrawerProfile();$("settingsSchoolLogoPreview").src=url;msg.textContent="Logo de l’établissement enregistré pour la structure. La photo de profil et la couverture restent inchangées.";preparedSchoolLogo=null;$("settingsSchoolLogoFile").value=""}catch(err){if(path)await client.storage.from("school-logos").remove([path]);msg.textContent="Enregistrement impossible : "+err.message}finally{btn.disabled=false}});

$("settingsAvatarFile").addEventListener("change",async()=>{
 const file=$("settingsAvatarFile").files[0],msg=$("settingsAvatarMessage"),btn=$("saveSettingsAvatar");preparedSettingsAvatar=null;btn.disabled=true;
 if(!file){$("settingsAvatarPreview").src=currentProfile?.avatar_url||"";return}
 try{preparedSettingsAvatar=await compressPhoto(file,640,350000);$("settingsAvatarPreview").src=URL.createObjectURL(preparedSettingsAvatar);msg.textContent="Aperçu prêt. Enregistre pour appliquer la nouvelle photo.";btn.disabled=false}catch(err){msg.textContent="Impossible de préparer la photo : "+err.message}
});
$("saveSettingsAvatar").addEventListener("click",async()=>{
 const btn=$("saveSettingsAvatar"),msg=$("settingsAvatarMessage"),file=$("settingsAvatarFile").files[0];if(!file||!preparedSettingsAvatar)return;
 btn.disabled=true;msg.textContent="Enregistrement de la photo de profil…";
 try{await uploadAvatar(file,preparedSettingsAvatar);$("settingsAvatarPreview").src=currentProfile.avatar_url;msg.textContent="Photo de profil enregistrée.";preparedSettingsAvatar=null;$("settingsAvatarFile").value=""}
 catch(err){msg.textContent="Enregistrement impossible : "+err.message}finally{btn.disabled=false}
});
$("accountPersonalForm").addEventListener("submit",async e=>{
 e.preventDefault();const msg=$("settingsPersonalMessage"),btn=e.submitter||e.currentTarget.querySelector('button[type="submit"]');
 if(!$("settingsPersonalConfirm").checked)return;
 if(!confirm("Confirmer l’enregistrement ? Les nouvelles informations remplaceront les anciennes et ne pourront pas être restaurées automatiquement."))return;
 const first=$("settingsFirstName").value.trim(),last=isAgentAccount?$("settingsLastName").value.trim():String(currentProfile?.last_name||"").trim();
 if(!first||!last){msg.textContent="Le prénom est obligatoire et le nom est conservé.";return}
 btn.disabled=true;msg.textContent="Enregistrement…";
 try{
  if(isAgentAccount){
   const {data,error}=await client.functions.invoke("manage-commercial-agent",{body:{action:"update-agent-profile",first_name:first,last_name:last}});
   if(error||data?.error)throw new Error(data?.error||error.message||"Mise à jour du compte agent impossible.");
   Object.assign(currentProfile,{first_name:first,last_name:last,display_name:(first+" "+last).trim()});
  }else{
   const updates={first_name:first,display_name:(first+" "+last).trim(),gender:$("settingsGender").value||null,civility:$("settingsCivility").value||null,birth_date:$("settingsBirthDate").value||null,updated_at:new Date().toISOString()};
   const {error}=await client.from("profiles").update(updates).eq("user_id",currentUser.id);
   if(error)throw error;Object.assign(currentProfile,updates);
  }
  setupDrawerProfile();msg.textContent="Informations personnelles mises à jour.";
  $("settingsPersonalConfirm").checked=false;
 }catch(err){msg.textContent="Enregistrement impossible : "+err.message}finally{btn.disabled=false}
});
const webmasterPreferenceDefaults={theme:"system",density:"comfortable",textScale:"100",accent:"#14764b",reduceMotion:false};
function webmasterPreferenceKey(){return "ws-user-preferences-"+String(currentUser?.id||"anonymous")}
function readWebmasterPreferences(){try{const saved=localStorage.getItem(webmasterPreferenceKey());const legacy=currentProfile?.role==="webmaster_admin"?localStorage.getItem("ws-webmaster-preferences-"+String(currentUser?.id||"anonymous")):null;return {...webmasterPreferenceDefaults,...JSON.parse(saved||legacy||"{}")}}catch(_){return {...webmasterPreferenceDefaults}}}
function applyWebmasterPreferences(prefs){
 const root=document.documentElement,body=document.body;
 const theme=prefs.theme==="system"?(window.matchMedia?.("(prefers-color-scheme: dark)").matches?"dark":"light"):prefs.theme;
 root.dataset.wsTheme=theme==="dark"?"dark":"light";
 root.style.setProperty("--ws-admin-accent",/^#[0-9a-f]{6}$/i.test(prefs.accent||"")?prefs.accent:"#14764b");
 root.style.setProperty("--ws-admin-text-scale",["90","100","110","120"].includes(String(prefs.textScale))?String(prefs.textScale)+"%":"100%");
 body.classList.toggle("ws-admin-compact",prefs.density==="compact");
 body.classList.toggle("ws-admin-reduce-motion",!!prefs.reduceMotion);
}
function loadWebmasterPreferences(){
 const p=readWebmasterPreferences();
 $("wsAdminTheme").value=p.theme;$("wsAdminDensity").value=p.density;$("wsAdminTextScale").value=String(p.textScale);$("wsAdminAccent").value=p.accent;$("wsAdminReduceMotion").checked=!!p.reduceMotion;
 applyWebmasterPreferences(p);$("webmasterPreferencesMessage").textContent="";
}
function collectWebmasterPreferences(){return {theme:$("wsAdminTheme").value,density:$("wsAdminDensity").value,textScale:$("wsAdminTextScale").value,accent:$("wsAdminAccent").value,reduceMotion:$("wsAdminReduceMotion").checked}}
["wsAdminTheme","wsAdminDensity","wsAdminTextScale","wsAdminAccent","wsAdminReduceMotion"].forEach(id=>$(id)?.addEventListener("change",()=>applyWebmasterPreferences(collectWebmasterPreferences())));
$("saveWebmasterPreferences")?.addEventListener("click",()=>{
 if(!currentUser?.id||!currentProfile)return;
 const prefs=collectWebmasterPreferences();localStorage.setItem(webmasterPreferenceKey(),JSON.stringify(prefs));applyWebmasterPreferences(prefs);$("webmasterPreferencesMessage").textContent="Préférences enregistrées sur cet appareil.";
});
$("resetWebmasterPreferences")?.addEventListener("click",()=>{
 if(!currentUser?.id||!currentProfile)return;
 localStorage.removeItem(webmasterPreferenceKey());loadWebmasterPreferences();$("webmasterPreferencesMessage").textContent="Préférences réinitialisées.";
});
$("accountPasswordForm").addEventListener("submit",async e=>{
 e.preventDefault();const msg=$("settingsPasswordMessage"),btn=e.submitter||e.currentTarget.querySelector('button[type="submit"]');
 const current=$("settingsCurrentPassword").value,next=$("settingsNewPassword").value,again=$("settingsNewPasswordConfirm").value;
 if(!$("settingsPasswordConfirm").checked)return;
 if(next.length<12||next!==again){msg.textContent="Le nouveau mot de passe doit contenir au moins 12 caractères et les deux saisies doivent correspondre.";return}
 if(!currentUser?.email){msg.textContent="Adresse technique du compte introuvable. Contactez le Webmaster.";return}
 if(!confirm("Confirmer le changement ? L’ancien mot de passe cessera de fonctionner immédiatement."))return;
 btn.disabled=true;msg.textContent="Vérification de votre identité…";
 try{
  const reauth=await client.auth.signInWithPassword({email:currentUser.email,password:current});
  if(reauth.error)throw new Error("Le mot de passe actuel est incorrect.");
  const changed=await client.auth.updateUser({password:next});if(changed.error)throw changed.error;
  $("settingsCurrentPassword").value="";$("settingsNewPassword").value="";$("settingsNewPasswordConfirm").value="";$("settingsPasswordConfirm").checked=false;
  msg.textContent="Mot de passe modifié avec succès.";
 }catch(err){msg.textContent="Changement impossible : "+err.message}finally{btn.disabled=false}
});
let pendingAccountPhone=null;
$("accountPhoneForm").addEventListener("submit",async e=>{
 e.preventDefault();const msg=$("settingsPhoneMessage"),btn=$("requestSettingsPhoneOtp");
 const phone=$("settingsPhone").value.trim(),normalized=phone.replace(/\D/g,"");
 if(!$("settingsPhoneConfirm").checked)return;
 if(!/^\+[1-9][0-9]{7,14}$/.test(phone)){msg.textContent="Saisis le numéro au format international, par exemple +241…";return}
 if(normalized===String(currentProfile?.phone_normalized||"").replace(/\D/g,"")){msg.textContent="Ce numéro est déjà associé à ton compte.";return}
 if(currentProfile?.role==="commercial_agent"){
  if(!confirm("Confirmer le remplacement de ton numéro de téléphone de contact ?"))return;
  btn.disabled=true;msg.textContent="Mise à jour sécurisée du numéro…";
  try{const {data,error}=await client.functions.invoke("manage-commercial-agent",{body:{action:"update-agent-profile",phone}});if(error||data?.error)throw new Error(data?.error||error.message||"Mise à jour impossible.");currentProfile.phone=phone;currentProfile.phone_normalized=normalized;$("settingsPhoneConfirm").checked=false;msg.textContent="Numéro de téléphone mis à jour."}
  catch(err){msg.textContent="Mise à jour impossible : "+err.message}finally{btn.disabled=false}
  return;
 }
 if(!confirm("Un code sera envoyé au nouveau numéro. Après vérification, il remplacera ton identifiant de connexion. Continuer ?"))return;
 btn.disabled=true;msg.textContent="Demande de vérification SMS…";
 try{
  const {data,error}=await client.auth.updateUser({phone});
  if(error)throw error;pendingAccountPhone=phone;$("settingsPhoneOtpWrap").classList.remove("hidden");msg.textContent="Code envoyé si le service SMS est activé. Saisis le code reçu dans les 60 secondes.";
 }catch(err){msg.textContent="Envoi impossible : "+err.message}finally{btn.disabled=false}
});
$("verifySettingsPhoneOtp").addEventListener("click",async()=>{
 const msg=$("settingsPhoneMessage"),token=$("settingsPhoneOtp").value.trim(),btn=$("verifySettingsPhoneOtp");
 if(!pendingAccountPhone||!/^[0-9]{6}$/.test(token)){msg.textContent="Saisis le code à 6 chiffres reçu.";return}
 btn.disabled=true;msg.textContent="Vérification du numéro…";
 try{
  const verified=await client.auth.verifyOtp({phone:pendingAccountPhone,token,type:"phone_change"});
  if(verified.error)throw verified.error;
  const normalized=pendingAccountPhone.replace(/\D/g,"");
  const {error}=await client.from("profiles").update({phone:pendingAccountPhone,phone_normalized:normalized,updated_at:new Date().toISOString()}).eq("user_id",currentUser.id);
  if(error)throw error;
  currentProfile.phone=pendingAccountPhone;currentProfile.phone_normalized=normalized;pendingAccountPhone=null;
  $("settingsPhoneConfirm").checked=false;$("settingsPhoneOtpWrap").classList.add("hidden");msg.textContent="Numéro de connexion vérifié et mis à jour. Utilise désormais ce numéro pour te connecter.";
 }catch(err){msg.textContent="Vérification impossible : "+err.message}finally{btn.disabled=false}
});

let preparedProfilePhoto=null;
$("profileAvatarInput").addEventListener("change",async()=>{const file=$("profileAvatarInput").files[0],wrap=$("profilePhotoProgress"),bar=$("profilePhotoProgressBar"),msg=$("profilePhotoProgressText"),save=$("saveProfilePhoto");preparedProfilePhoto=null;save.classList.add("hidden");if(!file){wrap.classList.add("hidden");return}if(document.body.classList.contains("account-settings-open"))$("menuToggle")?.click();wrap.classList.remove("hidden");msg.textContent="Conversion WebP : 0 %";bar.style.width="0%";try{preparedProfilePhoto=await compressPhoto(file,640,350000,p=>{bar.style.width=p+"%";msg.textContent="Conversion WebP : "+p+" %"});msg.textContent="Conversion terminée à 100 %. Appuie sur Enregistrer.";save.classList.remove("hidden")}catch(e){msg.textContent="Conversion impossible : "+e.message;bar.style.width="0%"}});
$("saveProfilePhoto").addEventListener("click",async()=>{const save=$("saveProfilePhoto"),msg=$("profilePhotoProgressText");if(!preparedProfilePhoto)return;save.disabled=true;msg.textContent="Enregistrement et synchronisation…";try{await uploadAvatar($("profileAvatarInput").files[0],preparedProfilePhoto);msg.textContent="Photo enregistrée et synchronisée.";preparedProfilePhoto=null;save.classList.add("hidden");$("profileAvatarInput").value=""}catch(e){msg.textContent="Photo non enregistrée : "+e.message}finally{save.disabled=false}});
function subscribeSchoolBranding(schoolId){if(schoolBrandingChannel)client.removeChannel(schoolBrandingChannel);let q=client.channel("school-branding-"+(schoolId||"all"));q=q.on("postgres_changes",{event:"UPDATE",schema:"public",table:"schools",...(schoolId?{filter:"id=eq."+schoolId}:{})},payload=>{if(schoolId){currentSchoolData=payload.new;applySchoolTheme(payload.new);if(currentProfile?.role==="school_founder")loadSchoolThemeSettings(payload.new);$("drawerSchool").textContent=payload.new.name||"";updateSchoolLogoViews(payload.new.logo_url);setupDrawerProfile();syncAssistantAvailability()}else{refreshSchools();if(openedSchoolProfileId&&!$("schoolProfilePanel").classList.contains("hidden"))openSchoolProfile(openedSchoolProfileId)}});schoolBrandingChannel=q.subscribe()}
function updateSchoolLogoViews(url){const preview=$("schoolBrandingPreview");if(preview){if(url){preview.src=url;preview.classList.remove("hidden")}else{preview.removeAttribute("src");preview.classList.add("hidden")}}}
async function loadTeacherParents(){const select=$("teacherParentSelect");if(!select||!currentProfile?.school_id)return;select.innerHTML='<option value="">Chargement…</option>';const {data,error:err}=await client.from("profiles").select("user_id,display_name,first_name,last_name").eq("school_id",currentProfile.school_id).eq("role","parent").order("display_name");select.innerHTML='<option value="">Choisir le parent</option>'+(data||[]).map(p=>'<option value="'+p.user_id+'">'+escapeHtml(p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Parent")+'</option>').join("");if(err)select.innerHTML='<option value="">Impossible de charger les parents</option>'}

let editingSchoolServiceScheduleId=null;
const serviceDayNames={0:"Dimanche",1:"Lundi",2:"Mardi",3:"Mercredi",4:"Jeudi",5:"Vendredi",6:"Samedi"};
async function loadManagedServices(){
 const host=$("managedServicesContent"),nav=$("memberNav"),menu=nav?.querySelector('[data-page="my-services"]');if(!host||!currentUser?.id||!currentProfile?.school_id)return;
 const {data:services,error}=await client.from("school_service_schedules").select("id,service_name,description").eq("school_id",currentProfile.school_id).eq("manager_user_id",currentUser.id).eq("is_active",true).order("service_name");
 if(error){host.textContent="Impossible de charger vos services : "+error.message;menu?.classList.add("hidden");return}if(menu)menu.classList.toggle("hidden",!services?.length);if(!services?.length){host.innerHTML='<div class="empty">Aucun service ne vous a encore été confié.</div>';return}
 const [{data:people},{data:assignments,error:assignmentError}]=await Promise.all([client.from("profiles").select("user_id,display_name,first_name,last_name,role").eq("school_id",currentProfile.school_id).order("display_name"),client.from("staff_assignments").select("id,user_id,position_title,is_active,service_schedule_id").eq("school_id",currentProfile.school_id).in("service_schedule_id",services.map(x=>x.id)).eq("is_active",true)]);
 if(assignmentError){host.textContent="Impossible de charger les équipes : "+assignmentError.message;return}
 host.innerHTML=services.map(service=>{const members=(assignments||[]).filter(a=>a.service_schedule_id===service.id);const options=(people||[]).filter(p=>p.user_id!==currentUser.id&&!members.some(m=>m.user_id===p.user_id)).map(p=>'<option value="'+p.user_id+'">'+escapeHtml(p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Membre")+' · '+escapeHtml(roleName(p.role,p.gender||p.civility)||p.role)+'</option>').join("");const roster=members.map(m=>{const p=(people||[]).find(x=>x.user_id===m.user_id);return '<div class="accounting-school-row"><span><b>'+escapeHtml(p?.display_name||"Membre")+'</b><small>'+escapeHtml(m.position_title||"Membre du service")+'</small></span><button type="button" class="btn secondary" data-service-remove="'+m.id+'">Retirer</button></div>'}).join("");return '<article class="rolebox" style="margin:10px 0"><h3>'+escapeHtml(service.service_name)+'</h3><p class="sub">'+escapeHtml(service.description||"Espace de gestion de votre équipe.")+'</p><h4>Membres de l’équipe ('+members.length+')</h4>'+(roster||'<p class="empty">Aucun membre ajouté.</p>')+'<form data-service-add="'+service.id+'" class="message-new-form" style="margin-top:10px"><div class="field"><label>Ajouter un membre déjà enregistré dans l’établissement</label><select name="member" required><option value="">Choisir une personne</option>'+options+'</select></div><button class="btn primary" type="submit" '+(!options?'disabled':'')+'>Ajouter à mon équipe</button><p class="sub" role="status"></p></form></article>'}).join("");
 host.querySelectorAll("form[data-service-add]").forEach(form=>form.addEventListener("submit",async e=>{e.preventDefault();const service=services.find(x=>x.id===form.dataset.serviceAdd),userId=form.elements.member.value,btn=form.querySelector("button"),status=form.querySelector("[role=status]");if(!service||!userId)return;btn.disabled=true;status.textContent="Ajout en cours…";const {error}=await client.from("staff_assignments").insert({school_id:currentProfile.school_id,user_id:userId,service_schedule_id:service.id,position_code:"SVC",position_title:"Membre — "+service.service_name,assigned_at:new Date().toISOString(),is_active:true,created_by:currentUser.id});if(error){status.textContent="Ajout impossible : "+error.message;btn.disabled=false;return}await loadManagedServices()}));
 host.querySelectorAll("[data-service-remove]").forEach(btn=>btn.addEventListener("click",async()=>{if(!confirm("Retirer cette personne du service ? Son compte et ses autres fonctions seront conservés."))return;const {error}=await client.from("staff_assignments").update({is_active:false,ended_at:new Date().toISOString()}).eq("id",btn.dataset.serviceRemove);if(error){alert("Retrait impossible : "+error.message);return}await loadManagedServices()}));
}
$("addSchoolServiceButton")?.addEventListener("click",()=>{$("schoolServiceName")?.focus();$("schoolServiceScheduleForm")?.scrollIntoView({behavior:"smooth",block:"center"});});
async function loadSchoolServiceSchedules(){
 const list=$("schoolServiceScheduleList");if(!list||!currentProfile?.school_id)return;
 list.innerHTML='<div class="empty">Chargement des services…</div>';
 const [{data,error},{data:people}]=await Promise.all([client.from("school_service_schedules").select("*").eq("school_id",currentProfile.school_id).order("service_name"),client.from("profiles").select("user_id,display_name,first_name,last_name,role").eq("school_id",currentProfile.school_id).order("display_name")]);
 const managerSelect=$("schoolServiceManager");if(managerSelect)managerSelect.innerHTML='<option value="">Choisir le responsable</option>'+(people||[]).map(p=>'<option value="'+p.user_id+'">'+escapeHtml(p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Membre")+' · '+escapeHtml(roleName(p.role,p.gender||p.civility)||p.role)+'</option>').join("");
 if(error){list.textContent="Impossible de charger les horaires : "+error.message;return}
 if(!data?.length){list.innerHTML='<div class="empty">Aucun horaire défini. Ajoute les services de cet établissement ci-dessus.</div>';return}
 list.innerHTML=data.map(x=>{const manager=(people||[]).find(p=>p.user_id===x.manager_user_id);const managerName=manager?.display_name||[manager?.first_name,manager?.last_name].filter(Boolean).join(" ")||"Responsable non désigné";return '<div class="rolebox" style="margin:8px 0"><b>'+escapeHtml(x.service_name)+'</b><p class="sub">'+escapeHtml(({classes:"Cours",daycare:"Garderie",canteen:"Cantine",transport:"Transport scolaire",reception:"Accueil",study:"Étude / soutien",other:"Autre"})[x.service_type]||"Service")+' · '+(x.days_of_week||[]).slice().sort((a,b)=>a-b).map(d=>serviceDayNames[d]).join(", ")+' · '+String(x.opens_at).slice(0,5)+'–'+String(x.closes_at).slice(0,5)+' · '+(x.is_active?"Actif":"Inactif")+'</p><p class="sub"><strong>Chef de service :</strong> '+escapeHtml(managerName)+'</p>'+(x.notes?'<p class="sub">'+escapeHtml(x.notes)+'</p>':'')+'<div class="profile-actions"><button class="btn secondary" type="button" data-service-edit="'+x.id+'">Modifier</button><button class="btn secondary" type="button" data-service-delete="'+x.id+'">Supprimer</button></div></div>'}).join("");
 list.querySelectorAll("[data-service-edit]").forEach(b=>b.onclick=()=>{const x=data.find(y=>y.id===b.dataset.serviceEdit);if(!x)return;editingSchoolServiceScheduleId=x.id;$("schoolServiceType").value=x.service_type;$("schoolServiceName").value=x.service_name;if($("schoolServiceManager"))$("schoolServiceManager").value=x.manager_user_id||"";$("schoolServiceOpen").value=String(x.opens_at).slice(0,5);$("schoolServiceClose").value=String(x.closes_at).slice(0,5);$("schoolServiceNotes").value=x.notes||"";document.querySelectorAll('input[name="serviceDay"]').forEach(c=>c.checked=(x.days_of_week||[]).includes(Number(c.value)));$("saveSchoolServiceSchedule").textContent="Enregistrer les modifications";$("schoolServiceScheduleMessage").textContent="Modification de : "+x.service_name;});
 list.querySelectorAll("[data-service-delete]").forEach(b=>b.onclick=async()=>{const x=data.find(y=>y.id===b.dataset.serviceDelete);if(!x||!confirm("Supprimer l’horaire « "+x.service_name+" » ?"))return;const {error}=await client.from("school_service_schedules").delete().eq("id",x.id).eq("school_id",currentProfile.school_id);if(error){$("schoolServiceScheduleMessage").textContent="Suppression impossible : "+error.message;return}if(editingSchoolServiceScheduleId===x.id)resetSchoolServiceForm();loadSchoolServiceSchedules();});
}

async function loadSchoolHome(schoolId=currentProfile?.school_id,hostId="schoolHomeContent"){
const host=$(hostId);if(!host)return;if(!schoolId){host.innerHTML='<div class="empty">Aucun établissement associé.</div>';return}
let school=currentSchoolData;if(!school||school.id!==schoolId){const r=await client.from("schools").select("id,name,motto,address,phone,email,logo_url,primary_color").eq("id",schoolId).maybeSingle();school=r.data||null}
const [{data:services,error:se},{data:announcements,error:ae}]=await Promise.all([client.from("school_service_schedules").select("id,service_name,service_type,days_of_week,opens_at,closes_at,is_active,notes").eq("school_id",schoolId).eq("is_active",true).order("service_name"),client.from("school_public_announcements").select("id,title,body,category,starts_at,ends_at,created_at").eq("school_id",schoolId).eq("is_active",true).order("created_at",{ascending:false}).limit(30)]);
const now=Date.now(),visible=(announcements||[]).filter(x=>(!x.starts_at||new Date(x.starts_at).getTime()<=now)&&(!x.ends_at||new Date(x.ends_at).getTime()>=now)),days={0:"Dimanche",1:"Lundi",2:"Mardi",3:"Mercredi",4:"Jeudi",5:"Vendredi",6:"Samedi"},types={classes:"Cours",daycare:"Garderie",canteen:"Cantine",transport:"Transport scolaire",reception:"Accueil",study:"Étude / soutien",other:"Autre"};
const servicesHtml=se?'<p class="sub">Services indisponibles : '+escapeHtml(se.message)+'</p>':services?.length?'<div class="ws-home-carousel-wrap"><button class="ws-carousel-arrow" data-scroll="wsServicesCarousel" data-dir="-1">‹</button><div class="ws-home-carousel" id="wsServicesCarousel">'+services.map(x=>'<article class="ws-home-slide"><small>Service</small><b>'+escapeHtml(x.service_name)+'</b><p>'+escapeHtml(types[x.service_type]||"Service")+' · '+(x.days_of_week||[]).slice().sort((a,b)=>a-b).map(d=>days[d]).join(", ")+'</p><strong>'+String(x.opens_at).slice(0,5)+' – '+String(x.closes_at).slice(0,5)+'</strong>'+(x.notes?'<p>'+escapeHtml(x.notes)+'</p>':'')+'</article>').join("")+'</div><button class="ws-carousel-arrow" data-scroll="wsServicesCarousel" data-dir="1">›</button></div>':'<p class="empty">Les services seront affichés dès qu’ils auront été renseignés.</p>';
const newsHtml=ae?'<p class="sub">Actualités indisponibles : '+escapeHtml(ae.message)+'</p>':visible.length?'<div class="ws-home-carousel-wrap"><button class="ws-carousel-arrow" data-scroll="wsNewsCarousel" data-dir="-1">‹</button><div class="ws-home-carousel ws-news-carousel" id="wsNewsCarousel">'+visible.map(x=>'<button class="ws-home-slide ws-news-slide" type="button" data-announcement="'+escapeHtml(x.id)+'"><small>'+({promotion:"Promotion",event:"Événement",information:"Actualité"}[x.category]||"Actualité")+'</small><b>'+escapeHtml(x.title)+'</b><p>'+escapeHtml(x.body).replace(/\n/g,"<br>")+'</p><span>Appuyer pour lire</span></button>').join("")+'</div><button class="ws-carousel-arrow" data-scroll="wsNewsCarousel" data-dir="1">›</button></div>':'<p class="empty">Aucune actualité ou promotion publiée.</p>';
let teacherOverviewHtml="";
if(currentProfile?.role==="teacher"){
 const [teacherClassesRes,teacherEnrollmentsRes,teacherGuardiansRes]=await Promise.all([
  client.from("classrooms").select("id,name,grade_level").order("name"),
  client.from("student_enrollments").select("student_id,classroom_id").in("status",["active","suspended"]).eq("academic_year",currentAcademicYear()),
  client.from("student_guardians").select("student_id,parent_user_id").eq("is_active",true)
 ]);
 const teacherClasses=teacherClassesRes.data||[];
 const teacherStudentIds=[...new Set((teacherEnrollmentsRes.data||[]).map(x=>x.student_id))];
 const teacherParentIds=[...new Set((teacherGuardiansRes.data||[]).map(x=>x.parent_user_id))];
 teacherOverviewHtml='<section class="ws-home-section rolebox"><div class="eyebrow">Espace enseignant</div><h3>Mon activité pédagogique</h3><p class="sub">Ces indicateurs concernent uniquement vos classes attribuées, leurs élèves et leurs parents liés.</p><div class="metrics"><div class="metric"><span>Mes classes</span><strong>'+teacherClasses.length+'</strong></div><div class="metric"><span>Mes élèves</span><strong>'+teacherStudentIds.length+'</strong></div><div class="metric"><span>Parents liés</span><strong>'+teacherParentIds.length+'</strong></div></div><p class="sub">'+(teacherClasses.length?teacherClasses.map(c=>escapeHtml(c.name)+(c.grade_level?" · "+escapeHtml(c.grade_level):"")).join(" · "):"Aucune classe ne vous est actuellement attribuée.")+'</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn secondary" data-teacher-home-route="classes">Mes classes</button><button type="button" class="btn secondary" data-teacher-home-route="students">Mes élèves</button></div></section>';
}
host.innerHTML=teacherOverviewHtml+'<div class="parent-theme-banner" style="background:'+escapeHtml(school?.primary_color||"#14764b")+'">'+(school?.logo_url?'<img src="'+escapeHtml(school.logo_url)+'" alt="Logo de l’établissement">':'')+'<h2>'+escapeHtml(school?.name||"Mon établissement")+'</h2><div>'+escapeHtml(school?.motto||"Bienvenue dans notre établissement")+'</div></div><section class="ws-home-section"><h3>Informations pratiques de l’établissement</h3><div class="ws-home-info">'+[['Adresse',school?.address],['Téléphone',school?.phone],['E-mail',school?.email]].map(([k,v])=>'<p><b>'+k+'</b><span>'+escapeHtml(v||"Non renseigné")+'</span></p>').join("")+'</div></section><section class="ws-home-section"><h3>Nos services</h3>'+servicesHtml+'</section><section class="ws-home-section"><h3>Actualités et promotions</h3>'+newsHtml+'</section><div class="ws-announcement-modal hidden" id="wsAnnouncementModal" role="dialog" aria-modal="true"><div class="ws-announcement-dialog"><button class="ws-announcement-close" id="wsAnnouncementClose" type="button">×</button><div id="wsAnnouncementModalBody"></div></div></div>';
host.querySelectorAll("[data-teacher-home-route]").forEach(btn=>btn.addEventListener("click",()=>window.__webschoolNavigate?.(btn.dataset.teacherHomeRoute)));
const modal=$("wsAnnouncementModal");host.querySelectorAll("[data-announcement]").forEach(btn=>btn.onclick=()=>{const x=visible.find(y=>String(y.id)===btn.dataset.announcement);if(!x)return;$("wsAnnouncementModalBody").innerHTML='<small class="eyebrow">'+({promotion:"Promotion",event:"Événement",information:"Actualité"}[x.category]||"Actualité")+'</small><h2>'+escapeHtml(x.title)+'</h2><p>'+escapeHtml(x.body).replace(/\n/g,"<br>")+'</p>';modal.classList.remove("hidden")});
$("wsAnnouncementClose")?.addEventListener("click",()=>modal.classList.add("hidden"));modal?.addEventListener("click",e=>{if(e.target===modal)modal.classList.add("hidden")});
host.querySelectorAll("[data-scroll]").forEach(btn=>btn.onclick=()=>$(btn.dataset.scroll)?.scrollBy({left:Number(btn.dataset.dir)*240,behavior:"smooth"}));
(host._wsCarouselTimers||[]).forEach(clearInterval);host._wsCarouselTimers=[];[["wsServicesCarousel",1],["wsNewsCarousel",-1]].forEach(([id,initial])=>{const el=$(id);if(!el||el.scrollWidth<=el.clientWidth)return;let dir=initial;host._wsCarouselTimers.push(setInterval(()=>{if(!el.isConnected)return;const max=el.scrollWidth-el.clientWidth;if(el.scrollLeft>=max-2)dir=-1;if(el.scrollLeft<=2)dir=1;el.scrollLeft+=dir},35))});
}
async function loadSchoolAnnouncementsAdmin(){
 const host=$("schoolAnnouncementAdminList");if(!host||!currentProfile?.school_id)return;
 const {data,error}=await client.from("school_public_announcements").select("id,title,category,is_active,created_at").eq("school_id",currentProfile.school_id).order("created_at",{ascending:false}).limit(30);
 if(error){host.textContent="Impossible de charger les publications : "+error.message;return}
 host.innerHTML=(data||[]).map(a=>'<div class="blog-card"><b>'+escapeHtml(a.title)+'</b><p class="sub">'+({promotion:"Promotion",event:"Événement",information:"Information"}[a.category]||"Information")+' · '+(a.is_active?"Visible":"Masquée")+'</p><button type="button" class="btn secondary" data-announcement-delete="'+a.id+'">Supprimer</button></div>').join("")||'<p class="empty">Aucune information publiée.</p>';
 host.querySelectorAll("[data-announcement-delete]").forEach(btn=>btn.addEventListener("click",async()=>{if(!confirm("Supprimer cette information de l’accueil ?"))return;const {error}=await client.from("school_public_announcements").delete().eq("id",btn.dataset.announcementDelete).eq("school_id",currentProfile.school_id);if(error){alert("Suppression impossible : "+error.message);return}await loadSchoolAnnouncementsAdmin();await loadSchoolHome()}));
}
$("schoolAnnouncementForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const btn=$("publishSchoolAnnouncement"),msg=$("schoolAnnouncementMessage");if(!currentProfile?.school_id){msg.textContent="Aucun établissement associé.";return}
 btn.disabled=true;msg.textContent="Publication en cours…";
 const end=$("schoolAnnouncementEnd").value;
 const payload={school_id:currentProfile.school_id,category:$("schoolAnnouncementCategory").value,title:$("schoolAnnouncementTitle").value.trim(),body:$("schoolAnnouncementBody").value.trim(),starts_at:new Date().toISOString(),ends_at:end?new Date(end+"T23:59:59").toISOString():null,created_by:currentUser.id};
 const {error}=await client.from("school_public_announcements").insert(payload);
 if(error)msg.textContent="Publication impossible : "+error.message;
 else{$("schoolAnnouncementForm").reset();msg.textContent="Information publiée sur l’accueil de l’établissement.";await loadSchoolAnnouncementsAdmin();await loadSchoolHome()}
 btn.disabled=false;
});
function resetSchoolServiceForm(){editingSchoolServiceScheduleId=null;$("schoolServiceScheduleForm").reset();$("schoolServiceScheduleId").value="";$("schoolServiceType").value="classes";$("schoolServiceOpen").value="07:30";$("schoolServiceClose").value="17:00";document.querySelectorAll('input[name="serviceDay"]').forEach(c=>c.checked=Number(c.value)>=1&&Number(c.value)<=5);$("saveSchoolServiceSchedule").textContent="Enregistrer le service";$("schoolServiceScheduleMessage").textContent="";}
$("schoolServiceScheduleForm")?.addEventListener("submit",async e=>{e.preventDefault();const days=[...document.querySelectorAll('input[name="serviceDay"]:checked')].map(c=>Number(c.value));if(!days.length){$("schoolServiceScheduleMessage").textContent="Choisis au moins un jour.";return}const payload={school_id:currentProfile.school_id,service_type:$("schoolServiceType").value,service_name:$("schoolServiceName").value.trim(),manager_user_id:$("schoolServiceManager")?.value||null,days_of_week:days,opens_at:$("schoolServiceOpen").value,closes_at:$("schoolServiceClose").value,notes:$("schoolServiceNotes").value.trim()||null,created_by:currentUser.id,updated_at:new Date().toISOString()};if(payload.closes_at<=payload.opens_at){$("schoolServiceScheduleMessage").textContent="L’heure de fermeture doit être après l’heure d’ouverture.";return}const btn=$("saveSchoolServiceSchedule");btn.disabled=true;$("schoolServiceScheduleMessage").textContent="Enregistrement…";const result=editingSchoolServiceScheduleId?await client.from("school_service_schedules").update(payload).eq("id",editingSchoolServiceScheduleId).eq("school_id",currentProfile.school_id):await client.from("school_service_schedules").insert(payload);btn.disabled=false;if(result.error){$("schoolServiceScheduleMessage").textContent="Erreur : "+result.error.message;return}resetSchoolServiceForm();$("schoolServiceScheduleMessage").textContent="Horaires enregistrés.";loadSchoolServiceSchedules();});
$("cancelSchoolServiceEdit")?.addEventListener("click",resetSchoolServiceForm);
$("saveSchoolLevel")?.addEventListener("click",async()=>{const value=$("schoolLevelSetting").value,msg=$("schoolLevelMessage"),btn=$("saveSchoolLevel");if(!value){msg.textContent="Choisis le type d’établissement.";return}btn.disabled=true;msg.textContent="Enregistrement…";const {error}=await client.from("schools").update({school_level:value}).eq("id",currentProfile.school_id);if(error){msg.textContent="Échec : "+error.message}else{currentSchoolData.school_level=value;msg.textContent="Type d’établissement enregistré. Les règles du calendrier sont actualisées."}btn.disabled=false});
$("saveSchoolTheme")?.addEventListener("click",async()=>{if(!["school_founder","school_director"].includes(currentProfile?.role)||!currentProfile?.school_id)return;const msg=$("schoolThemeMessage"),btn=$("saveSchoolTheme"),payload={primary_color:$("schoolPrimaryColor").value,secondary_color:$("schoolSecondaryColor").value,tertiary_color:$("schoolTertiaryColor").value,accent_color:$("schoolAccentColor").value,title_color:$("schoolTitleColor").value,subtitle_color:$("schoolSubtitleColor").value,background_color:$("schoolBackgroundColor").value,surface_color:$("schoolSurfaceColor").value,text_color:$("schoolTextColor").value};if(Object.values(payload).some(v=>!/^#[0-9a-f]{6}$/i.test(v))){msg.textContent="Choisissez neuf couleurs valides.";return}btn.disabled=true;msg.textContent="Enregistrement du thème…";const {data,error}=await client.from("schools").update(payload).eq("id",currentProfile.school_id).select("id,name,primary_color,secondary_color,tertiary_color,accent_color,title_color,subtitle_color,background_color,surface_color,text_color").maybeSingle();btn.disabled=false;if(error||!data){msg.textContent="Impossible d’enregistrer le thème : "+(error?.message||"aucune modification autorisée.");return}currentSchoolData={...currentSchoolData,...data};applySchoolTheme(currentSchoolData);msg.textContent="Thème enregistré et synchronisé pour les membres de cet établissement."});
$("resetSchoolTheme")?.addEventListener("click",async()=>{if(!["school_founder","school_director"].includes(currentProfile?.role)||!currentProfile?.school_id)return;const defaults={primary_color:"#14764b",secondary_color:"#f3c623",tertiary_color:"#1769a6",accent_color:"#f3c623",title_color:"#18332a",subtitle_color:"#66786e",background_color:"#f3f7f4",surface_color:"#ffffff",text_color:"#18332a"};const fields={schoolPrimaryColor:"primary_color",schoolSecondaryColor:"secondary_color",schoolTertiaryColor:"tertiary_color",schoolAccentColor:"accent_color",schoolTitleColor:"title_color",schoolSubtitleColor:"subtitle_color",schoolBackgroundColor:"background_color",schoolSurfaceColor:"surface_color",schoolTextColor:"text_color"};const btn=$("resetSchoolTheme"),save=$("saveSchoolTheme"),msg=$("schoolThemeMessage");btn.disabled=true;save.disabled=true;msg.textContent="Restauration du thème initial…";const {data,error}=await client.from("schools").update(defaults).eq("id",currentProfile.school_id).select("id,name,primary_color,secondary_color,tertiary_color,accent_color,title_color,subtitle_color,background_color,surface_color,text_color").maybeSingle();btn.disabled=false;save.disabled=false;if(error||!data){msg.textContent="Impossible de réinitialiser le thème : "+(error?.message||"aucune modification autorisée.");return}Object.entries(fields).forEach(([id,key])=>{if($(id))$(id).value=defaults[key]});currentSchoolData={...currentSchoolData,...data};applySchoolTheme(currentSchoolData);msg.textContent="Thème réinitialisé aux couleurs initiales de la plateforme et synchronisé pour les membres de l’établissement."});
$("schoolBrandingForm").addEventListener("submit",async e=>{e.preventDefault();const file=$("schoolBrandingFile").files[0],msg=$("schoolBrandingMessage"),btn=$("saveSchoolBranding");if(!file)return;btn.disabled=true;msg.textContent="Compression et envoi…";let path=null;try{const blob=await compressPhoto(file,1000,850000);path=currentProfile.school_id+"/"+Date.now()+".webp";const {error:upError}=await client.storage.from("school-logos").upload(path,blob,{contentType:"image/webp",upsert:false});if(upError)throw upError;const url=client.storage.from("school-logos").getPublicUrl(path).data.publicUrl;const {data:logoResult,error:rpcError}=await client.functions.invoke("update-school-logo",{body:{school_id:currentProfile.school_id,logo_url:url}});if(rpcError||logoResult?.error)throw new Error(logoResult?.error||rpcError.message);let themeMessage="";if(pendingSchoolLogoPalette){const {error:themeError}=await client.from("schools").update(pendingSchoolLogoPalette).eq("id",currentProfile.school_id);if(themeError){themeMessage=" Le logo est enregistré, mais les couleurs n’ont pas pu être synchronisées : "+themeError.message}else{currentSchoolData={...currentSchoolData,...pendingSchoolLogoPalette};applySchoolTheme(currentSchoolData)}}currentSchoolData.logo_url=url;updateSchoolLogoViews(url);msg.textContent="Logo mis à jour. Le thème suit maintenant les couleurs extraites."+themeMessage;pendingSchoolLogoPalette=null;}catch(err){if(path)await client.storage.from("school-logos").remove([path]);msg.textContent="Échec : "+err.message}finally{btn.disabled=false}});
$("saveSchoolBranding").classList.add("hidden");$("schoolBrandingFile").addEventListener("change",async()=>{const f=$("schoolBrandingFile").files[0],save=$("saveSchoolBranding");save.classList.add("hidden");pendingSchoolLogoPalette=null;if(!f)return;try{$("schoolBrandingPreview").src=URL.createObjectURL(await compressPhoto(f,1000,850000));pendingSchoolLogoPalette=await extractSchoolLogoPalette(f);$("schoolBrandingPreview").classList.remove("hidden");$("schoolBrandingMessage").textContent="Couleurs extraites : "+pendingSchoolLogoPalette.primary_color+" · "+pendingSchoolLogoPalette.secondary_color+" · "+pendingSchoolLogoPalette.tertiary_color+".";save.classList.remove("hidden")}catch(e){$("schoolBrandingMessage").textContent=e.message}});
$("toggleTeacherParentPassword").addEventListener("click",()=>{const p=$("teacherParentNewPassword"),visible=p.type==="password";p.type=visible?"text":"password";$("toggleTeacherParentPassword").textContent=visible?"Masquer":"Afficher"});
$("teacherParentPasswordForm").addEventListener("submit",async e=>{e.preventDefault();const msg=$("teacherParentPasswordMessage"),btn=$("teacherParentSave");if(!$("teacherParentPresent").checked){msg.textContent="Le parent doit être présent.";return}if(!confirm("Confirmer que le parent est présent et qu’il a lui-même saisi ce nouveau mot de passe ?"))return;btn.disabled=true;msg.textContent="Enregistrement sécurisé…";try{const {data,error:fnError}=await client.functions.invoke("teacher-reset-parent-password",{body:{parent_user_id:$("teacherParentSelect").value,new_password:$("teacherParentNewPassword").value,in_person_confirmed:true}});if(fnError||data?.error)throw new Error(data?.error||fnError.message);msg.textContent=data.message||"Mot de passe remplacé.";e.target.reset();$("teacherParentNewPassword").type="password";$("toggleTeacherParentPassword").textContent="Afficher"}catch(err){msg.textContent="Échec : "+err.message}finally{btn.disabled=false}});
function error(id,message){$(id).textContent=message;$(id).classList.add("show")}
function clearError(id){$(id).textContent="";$(id).classList.remove("show")}
function roleName(role,gender){const female=/female|femme|madame|mme|^f$/i.test(String(gender||""));const labels={webmaster_admin:"Webmaster administrateur",school_founder:female?"Fondatrice":"Fondateur",school_director:female?"Directrice d’établissement":"Directeur d’établissement",teacher:female?"Enseignante":"Enseignant",parent:"Parent",school_staff:"Personnel administratif"};return labels[role]||"Utilisateur"}
let dashboardSchoolId=null,studentOffset=0,studentSearchTerm="";
const PAGE_SIZE=50;
function currentAcademicYear(){const d=new Date(),y=d.getFullYear(),start=d.getMonth()>=9?y:y-1;return start+"-"+(start+1)}
function showStudentList(title){$("studentListTitle").textContent=title;$("studentListPanel").classList.remove("hidden");$("classesListPanel").classList.add("hidden");$("studentDetailPanel").classList.add("hidden")}
async function loadStudentDashboard(schoolId){dashboardSchoolId=schoolId;$("studentsTotal").textContent="…";$("classesTotal").textContent="…";
let a=client.from("students").select("id,student_enrollments!inner(school_id,academic_year,status)",{count:"exact",head:true}).in("student_enrollments.status",["active","suspended"]).eq("student_enrollments.academic_year",currentAcademicYear());
let b=client.from("classrooms").select("id",{count:"exact",head:true});if(schoolId){a=a.eq("student_enrollments.school_id",schoolId);b=b.eq("school_id",schoolId)}
const r=await Promise.all([a,b]);$("studentsTotal").textContent=r[0].error?"—":String(r[0].count||0);$("classesTotal").textContent=r[1].error?"—":String(r[1].count||0);
if(r[0].error)console.warn("Comptage élèves:",r[0].error.message);if(r[1].error)console.warn("Comptage classes:",r[1].error.message);
$("studentSearch").value="";studentSearchTerm="";studentOffset=0;$("studentListPanel").classList.add("hidden");$("classesListPanel").classList.add("hidden");$("studentDetailPanel").classList.add("hidden")}
let webmasterGlobalStatsCache=null;
async function refreshWebmasterGlobalStats(){
 const box=$("globalSchoolStatsRows");
 if(!box||currentProfile?.role!=="webmaster_admin")return;
 $("webmasterGlobalStats").classList.remove("hidden");
 box.innerHTML='<div class="empty">Calcul des totaux de la plateforme…</div>';
 const year=currentAcademicYear();
 const [totalsRes,peopleRes,storage,profileCountRes]=await Promise.all([
  client.rpc("webmaster_platform_totals",{p_academic_year:year}),
  client.rpc("webmaster_school_people_totals",{p_academic_year:year}),
  loadStorageUsage(),
  client.from("profiles").select("user_id",{count:"exact",head:true})
 ]);
 if(totalsRes.error){
  box.innerHTML='<div class="empty">Totaux indisponibles : '+escapeHtml(totalsRes.error.message)+'</div>';
  return;
 }
 const totals=totalsRes.data?.[0]||{};
 const schools=Number(totals.establishment_count||0);
 const totalClasses=Number(totals.classroom_count||0);
 const totalStudents=Number(totals.student_count||0);
 webmasterPresenceTotalProfiles=profileCountRes.error?null:Number(profileCountRes.count||0);
 updateWebmasterPresenceCounts();
 if(profileCountRes.error)console.warn("Comptage des comptes de la plateforme:",profileCountRes.error.message);
 $("globalSchoolCount").textContent=String(schools);
 $("globalClassCount").textContent=String(totalClasses);
 $("globalStudentCount").textContent=String(totalStudents);
 $("studentsTotal").textContent=String(totalStudents);
 $("classesTotal").textContent=String(totalClasses);

 const people=peopleRes.data||[];
 if(peopleRes.error){
  $("webmasterRoleTotals").innerHTML='<div class="empty">Comptage des administrateurs et parents indisponible : '+escapeHtml(peopleRes.error.message)+'</div>';
  $("webmasterRoleBySchool").innerHTML="";
 }else{
  const adminTotal=people.reduce((n,r)=>n+Number(r.administrator_count||0),0);
  const parentTotal=people.reduce((n,r)=>n+Number(r.parent_count||0),0);
  $("webmasterRoleTotals").innerHTML=
   '<div class="metric"><span>Total des administrateurs scolaires</span><strong>'+adminTotal.toLocaleString("fr-FR")+'</strong><small>Fondateurs, directeurs et personnel administratif</small></div>'+
   '<div class="metric"><span>Total des parents</span><strong>'+parentTotal.toLocaleString("fr-FR")+'</strong><small>Comptes parents rattachés à une école</small></div>';
  $("webmasterRoleBySchool").innerHTML=people.length?
   '<h4 style="margin:14px 0 8px">Détail par établissement</h4>'+
   people.map(r=>'<div class="detailitem" style="margin:7px 0"><strong>'+escapeHtml(r.school_name||"Établissement")+'</strong><div class="sub">'+Number(r.classroom_count||0).toLocaleString("fr-FR")+' classe(s) · '+Number(r.student_count||0).toLocaleString("fr-FR")+' élève(s) actif(s) · '+Number(r.administrator_count||0).toLocaleString("fr-FR")+' administrateur(s) · '+Number(r.parent_count||0).toLocaleString("fr-FR")+' parent(s).</div></div>').join(""):
   '<div class="empty">Aucun établissement actif à compter.</div>';
 }

 const usage=storage?.usage||{};
 const storageMeasured=!!storage?.usage;
 const totalBytes=Object.values(usage).reduce((n,x)=>n+(Number(x?.bytes)||0),0);
 const bytesPerStudent=totalStudents&&storageMeasured?totalBytes/totalStudents:0;
 const mb=n=>n>=1073741824?(n/1073741824).toFixed(2)+" Go":(n/1048576).toFixed(1)+" Mo";
 const target=()=>Math.max(0,Number($("globalStudentTarget")?.value)||0);
 const project=()=>{
  const count=target(),needed=bytesPerStudent*count;
  $("globalStorageProjection").textContent=(storageMeasured?"Stockage observé global : "+mb(totalBytes)+". Moyenne indicative : "+mb(bytesPerStudent)+" par élève. Pour ":"Mesure du stockage indisponible actuellement. Pour ")+count.toLocaleString("fr-FR")+" élèves, prévoir environ "+(storageMeasured?mb(needed):"une mesure de stockage avant projection")+" (projection indicative).";
 };
 project();
 webmasterGlobalStatsCache={totalBytes,bytesPerStudent,storage};
 box.innerHTML='<div class="detailitem" style="margin:8px 0"><strong>Totaux de tous les établissements</strong><div class="sub">'+schools+' établissement(s) · '+totalClasses+' salle(s) de classe · '+totalStudents+' élève(s) actif(s) en '+escapeHtml(year)+'.</div><div class="sub">Les effectifs administratifs et les parents sont détaillés par établissement dans la section ci-dessus.</div></div>';
 const searchBar=$("studentSearch")?.closest(".searchbar");
 if(searchBar)searchBar.classList.add("hidden");
 const searchHeading=searchBar?.previousElementSibling;
 if(searchHeading)searchHeading.classList.add("hidden");
 $("studentSearch")?.setAttribute("disabled","disabled");
 $("searchStudentButton")?.setAttribute("disabled","disabled");
 $("studentsMetric")?.setAttribute("disabled","disabled");
 $("classesMetric")?.setAttribute("disabled","disabled");
 $("studentListPanel")?.classList.add("hidden");
 $("classesListPanel")?.classList.add("hidden");
 $("studentDetailPanel")?.classList.add("hidden");
}
$("refreshGlobalStats")?.addEventListener("click",refreshWebmasterGlobalStats);
$("globalStudentTarget")?.addEventListener("input",()=>{if(webmasterGlobalStatsCache){const c=webmasterGlobalStatsCache,target=Math.max(0,Number($("globalStudentTarget").value)||0),mb=n=>n>=1073741824?(n/1073741824).toFixed(2)+" Go":(n/1048576).toFixed(1)+" Mo";$("globalStorageProjection").textContent="Stockage observé : "+mb(c.totalBytes)+". Moyenne : "+mb(c.bytesPerStudent)+" par élève. Pour "+target.toLocaleString("fr-FR")+" élèves, prévoir environ "+mb(c.bytesPerStudent*target)+" de stockage (projection indicative)."}});
function localDateISO(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
let canteenSchoolCache=[];
function canteenSchoolId(){return currentProfile?.role==="webmaster_admin"?$("canteenSchoolSelect")?.value:currentProfile?.school_id}
async function loadCanteenOperations(){
 const box=$("canteenOperationsList");if(!box||!currentProfile)return;
 const role=currentProfile.role,canManage=["school_founder","school_director","school_staff"].includes(role),canParentOrder=role==="parent";
 $("canteenSchoolPicker").classList.toggle("hidden",role!=="webmaster_admin");
 $("canteenMenuAdmin").classList.toggle("hidden",!canManage);
 $("canteenParentBooking")?.classList.toggle("hidden",!canParentOrder);
 if(!$("canteenServiceDate").value)$("canteenServiceDate").value=localDateISO();
 if(role==="webmaster_admin"){
  const sel=$("canteenSchoolSelect");if(sel&&!canteenSchoolCache.length){const {data}=await client.from("schools").select("id,name").is("deleted_at",null).order("name");canteenSchoolCache=data||[];sel.innerHTML='<option value="">Choisir un établissement</option>'+canteenSchoolCache.map(x=>'<option value="'+x.id+'">'+escapeHtml(x.name)+'</option>').join("")}
 }
 const schoolId=canteenSchoolId(),date=$("canteenServiceDate").value||localDateISO();if(!schoolId){box.innerHTML='<div class="empty">Choisis un établissement pour consulter les menus.</div>';return}
 box.innerHTML='<div class="empty">Chargement des menus et réservations…</div>';
 const [menusRes,ordersRes,childrenRes]=await Promise.all([
  client.from("canteen_menus").select("id,title,description,price_cfa,is_available,service_date").eq("school_id",schoolId).eq("service_date",date).order("created_at"),
  client.from("canteen_orders").select("id,status,student_id,menu_id,students(first_name,last_name,student_number),canteen_menus(title,price_cfa)").eq("school_id",schoolId).eq("service_date",date).order("created_at"),
  canParentOrder?client.from("student_guardians").select("student_id,students(id,first_name,last_name,student_number)").eq("school_id",schoolId).eq("parent_user_id",currentUser.id).eq("is_active",true):Promise.resolve({data:[],error:null})
 ]);
 if(menusRes.error||ordersRes.error||childrenRes.error){box.innerHTML='<div class="empty">Chargement impossible : '+escapeHtml(menusRes.error?.message||ordersRes.error?.message||childrenRes.error?.message)+'</div>';return}
 const orders=ordersRes.data||[],menus=menusRes.data||[],parentChildren=childrenRes.data||[];
 if(canParentOrder){
  const select=$("canteenParentStudent");
  if(select){const previous=select.value;select.innerHTML='<option value="">Choisir un enfant</option>'+parentChildren.map(x=>{const st=x.students||{};return '<option value="'+escapeHtml(x.student_id)+'">'+escapeHtml([st.last_name,st.first_name].filter(Boolean).join(" ")||"Élève")+' · '+escapeHtml(st.student_number||"")+'</option>'}).join("");if(parentChildren.some(x=>x.student_id===previous))select.value=previous}
 }
 box.innerHTML=menus.length?menus.map(m=>'<div class="rolebox"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><strong>'+escapeHtml(m.title)+'</strong><b>'+Number(m.price_cfa||0).toLocaleString("fr-FR")+' FCFA</b></div><p class="sub">'+escapeHtml(m.description||"")+'</p><div class="sub">'+orders.filter(o=>o.menu_id===m.id&&o.status!=="cancelled").length+' réservation(s) · '+(m.is_available?"Disponible":"Indisponible")+'</div>'+(canParentOrder&&m.is_available?'<button type="button" class="btn primary" data-order-menu="'+m.id+'">Réserver ce menu</button>':"")+'</div>').join(""):'<div class="empty">Aucun menu publié pour cette date.</div>';
 const activeOrders=orders.filter(o=>o.status!=="cancelled");
 const list=document.createElement("div");list.className="rolebox";list.innerHTML='<h3>Liste nominative pour la restauration · '+activeOrders.length+' repas</h3>';
 if(!activeOrders.length){list.insertAdjacentHTML("beforeend",'<p class="sub">Aucune réservation enregistrée pour cette date.</p>')}
 activeOrders.forEach(o=>{const row=document.createElement("div");row.className="detailitem";const student=o.students||{};const menu=o.canteen_menus||{};row.innerHTML='<strong>'+escapeHtml([student.last_name,student.first_name].filter(Boolean).join(" ")||"Élève")+'</strong><div class="sub">'+escapeHtml(student.student_number||"")+' · '+escapeHtml(menu.title||"Menu supprimé")+' · '+Number(menu.price_cfa||0).toLocaleString("fr-FR")+' FCFA</div><div class="sub">État : '+escapeHtml(({reserved:"Réservé",prepared:"Préparé",served:"Servi"})[o.status]||o.status)+'</div>';
 if(canManage){const actions=document.createElement("div");actions.style.cssText="display:flex;gap:7px;flex-wrap:wrap;margin-top:8px";[["Marquer préparé","prepared"],["Marquer servi","served"]].forEach(([label,status])=>{const btn=document.createElement("button");btn.type="button";btn.className="btn secondary";btn.textContent=label;btn.addEventListener("click",async()=>{btn.disabled=true;const {error}=await client.from("canteen_orders").update({status,updated_at:new Date().toISOString()}).eq("id",o.id);if(error)alert("Mise à jour impossible : "+error.message);await loadCanteenOperations()});actions.append(btn)});row.append(actions)}
 list.append(row)});
 box.append(list);
 if(canParentOrder){
  box.querySelectorAll("[data-order-menu]").forEach(btn=>btn.addEventListener("click",async()=>{
   const studentId=$("canteenParentStudent")?.value,msg=$("canteenParentMessage");
   if(!studentId){msg.textContent="Choisis d’abord l’enfant concerné.";return}
   btn.disabled=true;msg.textContent="Enregistrement de la réservation…";
   const {error}=await client.from("canteen_orders").insert({school_id:schoolId,student_id:studentId,menu_id:btn.dataset.orderMenu,parent_user_id:currentUser.id,service_date:date,status:"reserved"});
   if(error){msg.textContent=error.code==="23505"?"Une réservation existe déjà pour cet enfant à cette date.":error.message;btn.disabled=false;return}
   msg.textContent="Réservation enregistrée. La cantine pourra la préparer.";
   await loadCanteenOperations();
  }));
 }
}
$("canteenServiceDate")?.addEventListener("change",loadCanteenOperations);
$("canteenSchoolSelect")?.addEventListener("change",loadCanteenOperations);
$("refreshCanteen")?.addEventListener("click",loadCanteenOperations);
$("canteenMenuForm")?.addEventListener("submit",async e=>{e.preventDefault();const schoolId=canteenSchoolId(),msg=$("canteenMenuMessage"),btn=$("saveCanteenMenu");if(!schoolId){msg.textContent="Choisis un établissement.";return}btn.disabled=true;try{const {error}=await client.from("canteen_menus").insert({school_id:schoolId,service_date:$("canteenServiceDate").value||localDateISO(),title:$("canteenMenuTitle").value.trim(),description:$("canteenMenuDescription").value.trim()||null,price_cfa:Number($("canteenMenuPrice").value)||0,created_by:currentUser.id});if(error)throw error;msg.textContent="Menu publié pour les familles.";e.target.reset();$("canteenMenuPrice").value="0";await loadCanteenOperations()}catch(err){msg.textContent="Publication impossible : "+err.message}finally{btn.disabled=false}});
let schoolPeopleCache=[];
async function loadSchoolPeoplePanel(){
 const panel=$("schoolPeoplePanel"),role=currentProfile?.role,schoolId=currentProfile?.school_id;
 if(!panel||!schoolId||!["school_founder","school_director"].includes(role))return;
 // Le panneau reste masqué hors de la rubrique Personnel.
 $("schoolPeopleRows").innerHTML='<div class="empty">Actualisation des comptes…</div>';
 // Les affectations constituent la source fiable du personnel : le profil seul
 // ne suffit pas lorsque le compte a été créé par le module de gestion du personnel.
 const [profilesResult,assignmentsResult,guardiansResult]=await Promise.all([
  client.from("profiles").select("user_id,display_name,first_name,last_name,role,gender,civility,phone,avatar_url").eq("school_id",schoolId),
  client.from("staff_assignments").select("user_id,position_title,position_code,position_identifier,is_active,assigned_at").eq("school_id",schoolId).eq("is_active",true),
  client.from("student_guardians").select("parent_user_id").eq("school_id",schoolId).eq("is_active",true)
 ]);
 if(profilesResult.error&&assignmentsResult.error){$("schoolPeopleRows").innerHTML='<div class="empty">Impossible de charger les comptes. '+escapeHtml(profilesResult.error.message||assignmentsResult.error.message)+'</div>';return}
 const profileMap=new Map((profilesResult.data||[]).map(p=>[p.user_id,p]));
 const assignmentMap=new Map();
 (assignmentsResult.data||[]).forEach(a=>{const prior=assignmentMap.get(a.user_id)||[];prior.push(a);assignmentMap.set(a.user_id,prior)});
 const parentIds=[...new Set((guardiansResult.data||[]).map(g=>g.parent_user_id).filter(Boolean))];
 let parentProfiles=[];
 if(parentIds.length){const pr=await client.from("profiles").select("user_id,display_name,first_name,last_name,role,gender,civility,phone,avatar_url").in("user_id",parentIds);if(!pr.error)parentProfiles=pr.data||[]}
 const parentMap=new Map(parentProfiles.map(p=>[p.user_id,p]));
 // Personnel = profils scolaires non parents + comptes réellement affectés actifs,
 // y compris le directeur lorsqu’il possède une affectation administrative.
 const staffIds=new Set([...profileMap.values()].filter(p=>p.role!=="parent").map(p=>p.user_id));
 assignmentMap.forEach((v,id)=>staffIds.add(id));
 const staff=[...staffIds].map(id=>({...(profileMap.get(id)||{}),user_id:id,assignments:assignmentMap.get(id)||[]})).filter(p=>p.user_id);
 const parents=[...new Set(parentIds)].map(id=>parentMap.get(id)||{user_id:id,role:"parent"}).filter(Boolean);
 schoolPeopleCache=[...staff,...parents].map(p=>({...p,person_kind:p.role==="parent"?"parent":"staff"}));
 $("schoolStaffTotal").textContent=String(staff.length);
 $("schoolParentsTotal").textContent=String(parents.length);
 const render=(items,title)=>{
  $("schoolPeopleListTitle").textContent=title;$("schoolPeopleList").classList.remove("hidden");$("schoolPersonProfile").classList.add("hidden");
  $("schoolPeopleRows").innerHTML=items.length?items.map(p=>'<div class="ws-person-row"><div class="ws-person-entry" role="link" tabindex="0" data-school-person="'+escapeHtml(p.user_id)+'"><strong>'+escapeHtml(p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Compte en attente de profil")+'</strong><div class="ws-person-meta">'+escapeHtml(roleName(p.role,p.gender||p.civility)||p.assignments?.map(a=>a.position_title).filter(Boolean).join(", ")||"Personnel de l’établissement")+'</div></div></div>').join(""):'<div class="empty">Aucun compte dans cette catégorie.</div>';
  $("schoolPeopleRows").querySelectorAll("[data-school-person]").forEach(entry=>{
   const open=()=>openSchoolPersonProfile(entry.dataset.schoolPerson);
   entry.addEventListener("click",open);
   entry.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();open()}});
  });
 };
 $("schoolStaffMetric").onclick=()=>render(staff,"Personnel et administration");
 $("schoolParentsMetric").onclick=()=>render(parents,"Parent.E");
 $("closeSchoolPeopleList").onclick=()=>{$("schoolPeopleList").classList.add("hidden");$("schoolPersonProfile").classList.add("hidden")};
 $("backSchoolPeopleList").onclick=()=>{$("schoolPersonProfile").classList.add("hidden");$("schoolPeopleList").classList.remove("hidden")};
}
async function openSchoolPersonProfile(userId,navOptions={}){
 const p=schoolPeopleCache.find(x=>x.user_id===userId);if(!p)return;
 if(!navOptions.fromPop)history.pushState({...history.state,ws241:true,profileUserId:userId,profileView:true},document.title,location.href);
 $("schoolPeopleList").classList.add("hidden");$("schoolPersonProfile").classList.remove("hidden");
 const host=$("schoolPersonProfileContent");host.innerHTML='<div class="empty">Chargement du profil…</div>';
 const name=p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Compte en attente de profil";
 let html='<div class="rolebox"><strong>'+escapeHtml(name)+'</strong><p class="sub">'+escapeHtml(roleName(p.role,p.gender||p.civility)||"Membre de l’établissement")+'</p>'+(p.phone?'<p class="sub">Téléphone : '+escapeHtml(p.phone)+'</p>':'')+(p.avatar_url?'<img src="'+escapeHtml(p.avatar_url)+'" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:50%">':'')+'</div>';
 if(p.person_kind==="parent"){
  const {data,error}=await client.from("student_guardians").select("id,student_id,relationship,students(id,student_number,first_name,last_name,birth_date,gender)").eq("school_id",currentProfile.school_id).eq("parent_user_id",p.user_id).eq("is_active",true);
  if(error)html+='<p class="sub">Enfants associés indisponibles : '+escapeHtml(error.message)+'</p>';
  else if(data?.length)html+='<h3>Enfants associés à cet établissement</h3>'+data.map(x=>'<div class="detailitem"><strong>'+escapeHtml([x.students?.last_name,x.students?.first_name].filter(Boolean).join(" ")||"Élève")+'</strong><div class="sub">'+escapeHtml(x.students?.student_number||"")+' · '+escapeHtml(x.relationship||"Lien familial")+'</div></div>').join("");
  else html+='<p class="sub">Aucun enfant actif associé à ce compte dans cet établissement.</p>';
 }else if(p.assignments?.length)html+='<h3>Fonctions et affectations</h3>'+p.assignments.map(a=>'<div class="detailitem">'+escapeHtml(a.position_title||a.position_code||"Personnel")+' · '+(a.is_active?"Active":"Inactive")+(a.position_identifier?' · '+escapeHtml(a.position_identifier):"")+'</div>').join("");
 host.innerHTML=html;
 if(p.person_kind!=="parent"){
  const openFull=document.createElement("button");openFull.type="button";openFull.className="btn primary";openFull.style.marginTop="14px";openFull.textContent="Ouvrir le profil complet";
  openFull.addEventListener("click",async()=>{openFull.disabled=true;openFull.textContent="Ouverture du profil…";await loadAdminStaff();const staff=adminStaffCache.find(x=>x.user_id===p.user_id);if(!staff){openFull.disabled=false;openFull.textContent="Profil complet indisponible";return}$("schoolPeoplePanel")?.classList.add("hidden");$("adminManagementPanel")?.classList.remove("hidden");adminStaffOpen(staff)});
  host.appendChild(openFull);
 }
}
async function loadStudents(reset){if(reset){studentOffset=0;$("studentList").innerHTML='<div class="empty">Recherche en cours…</div>';showStudentList(studentSearchTerm?"Résultats de recherche":"Liste des élèves")}
const term=studentSearchTerm.trim();let q=client.from("students").select("id,student_number,first_name,last_name,birth_date,gender,student_enrollments!inner(school_id,academic_year,status,classrooms(name),schools(name))").in("student_enrollments.status",["active","suspended"]).eq("student_enrollments.academic_year",currentAcademicYear()).order("last_name",{ascending:true}).order("first_name",{ascending:true}).range(studentOffset,studentOffset+PAGE_SIZE-1);
if(dashboardSchoolId)q=q.eq("student_enrollments.school_id",dashboardSchoolId);if(term)q=q.or("student_number.ilike.%"+term+"%,first_name.ilike.%"+term+"%,last_name.ilike.%"+term+"%");
const {data,error:err}=await q;if(err){$("studentList").innerHTML='<div class="empty">Recherche impossible : '+escapeHtml(err.message)+'</div>';$("loadMoreStudents").classList.add("hidden");return}
const rows=data||[],seen=new Set(),unique=rows.filter(s=>{if(seen.has(s.id))return false;seen.add(s.id);return true});if(reset)$("studentList").innerHTML="";
if(!unique.length&&reset)$("studentList").innerHTML='<div class="empty">Aucun élève trouvé avec les accès de votre compte.</div>';
unique.forEach(s=>{const b=document.createElement("button");b.type="button";b.className="studentrow";const ico=document.createElement("span");ico.className="check";ico.textContent="É";const wrap=document.createElement("span");wrap.style.flex="1";const strong=document.createElement("strong");strong.textContent=s.last_name+" "+s.first_name;const small=document.createElement("small");const enrollment=(s.student_enrollments||[])[0];small.textContent=s.student_number+" · "+(enrollment?.classrooms?.name||"Classe non renseignée")+(enrollment?.status==="suspended"?" · Suspendu":"");wrap.append(strong,small);const arrow=document.createElement("span");arrow.textContent="›";arrow.style.fontSize="24px";arrow.style.color="var(--muted)";b.append(ico,wrap,arrow);b.addEventListener("click",()=>openStudentDetail(s.id));$("studentList").append(b)});
studentOffset+=rows.length;$("loadMoreStudents").classList.toggle("hidden",rows.length<PAGE_SIZE)}
async function openStudentDetail(studentId){$("studentDetail").innerHTML='<div class="empty">Ouverture du dossier…</div>';$("studentDetailPanel").classList.remove("hidden");$("studentListPanel").classList.add("hidden");$("classesListPanel").classList.add("hidden");
const {data:s,error:err}=await client.from("students").select("id,student_number,first_name,last_name,birth_date,gender,photo_url,created_at,student_enrollments(id,school_id,academic_year,status,classrooms(name),schools(name))").eq("id",studentId).maybeSingle();
if(err||!s){$("studentDetail").innerHTML='<div class="empty">Dossier inaccessible ou introuvable.</div>';return}
const es=(s.student_enrollments||[]).filter(e=>!dashboardSchoolId||e.school_id===dashboardSchoolId);const schoolText=es.map(e=>(e.schools?.name||"Établissement")+" — "+(e.classrooms?.name||"Classe non renseignée")+" ("+e.academic_year+")").join("<br>")||"Aucune inscription visible";const age=s.birth_date?(()=>{const b=new Date(s.birth_date+"T00:00:00"),t=new Date();let n=t.getFullYear()-b.getFullYear();if(t.getMonth()<b.getMonth()||(t.getMonth()===b.getMonth()&&t.getDate()<b.getDate()))n--;return n>=0?n+" ans":"Non renseigné"})():"Non renseigné";const attendanceSchoolId=currentProfile?.role==="webmaster_admin"?(es[0]?.school_id||dashboardSchoolId):currentProfile?.school_id;let attendanceLabel="Non renseignée";if(attendanceSchoolId){const {data:att}=await client.from("attendance_records").select("arrival_status").eq("school_id",attendanceSchoolId).eq("student_id",s.id).eq("attendance_date",attendanceDay()).maybeSingle();attendanceLabel=att?.arrival_status==="present"?"Présent":att?.arrival_status==="absent"?"Absent":"Non renseignée";}
$("studentDetail").innerHTML='<div class="rolebox"><div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><img id="studentPhotoPreview" src="'+escapeHtml(s.photo_url||"")+'" alt="Photo de '+escapeHtml(s.first_name)+'" style="width:86px;height:86px;border-radius:50%;object-fit:cover;background:#edf3ef;border:1px solid var(--line)"><div><h3>'+escapeHtml(s.last_name+" "+s.first_name)+'</h3><p>Identifiant permanent : <strong>'+escapeHtml(s.student_number)+'</strong></p></div></div><div class="field" style="margin:14px 0 6px"><label for="studentPhotoFile">Photo de profil de l’élève</label><input id="studentPhotoFile" type="file" accept="image/*,.heic,.heif"><div style="height:9px;background:#e8eee9;border-radius:20px;overflow:hidden;margin-top:10px"><div id="studentPhotoProgressBar" style="height:100%;width:0;background:#14764b;transition:width .15s"></div></div><small id="studentPhotoProgressText" class="sub" role="status">Choisis une photo pour lancer la conversion WebP.</small><button id="saveStudentPhoto" class="btn primary hidden" type="button" style="width:auto">Enregistrer la photo</button></div></div><div class="detailgrid" style="margin-top:14px"><div class="detailitem"><small>Prénom</small><b>'+escapeHtml(s.first_name)+'</b></div><div class="detailitem"><small>Nom</small><b>'+escapeHtml(s.last_name)+'</b></div><div class="detailitem"><small>Date de naissance</small><b>'+escapeHtml(s.birth_date||"Non renseignée")+'</b></div><div class="detailitem"><small>Âge</small><b>'+escapeHtml(age)+'</b></div><div class="detailitem"><small>Présence aujourd’hui</small><b>'+escapeHtml(attendanceLabel)+'</b></div><div class="detailitem"><small>Genre</small><b>'+escapeHtml(({female:"Féminin",male:"Masculin",other:"Autre"})[s.gender]||"Non renseigné")+'</b></div><div class="detailitem" style="grid-column:1/-1"><small>Établissement(s), classe(s) et année(s)</small><b>'+schoolText+'</b></div><div class="detailitem" style="grid-column:1/-1"><small>Identifiant élève</small><b>'+escapeHtml(s.student_number)+'</b></div></div><div id="guardianAdminBox"></div><p class="sub" style="margin-top:14px">Les notes, absences et devoirs seront ajoutés à ce dossier lorsque leurs modules seront activés.</p>';const firstEnrollment=(s.student_enrollments||[]).find(e=>e.school_id);
const statusSchoolId=currentProfile?.school_id||dashboardSchoolId;
const statusEnrollment=(es||[]).find(e=>e.school_id===statusSchoolId&&e.academic_year===currentAcademicYear())||(es||[]).find(e=>e.school_id===statusSchoolId)||es[0];
const secretaryStatusAccess=currentProfile?.role==="school_staff"&&typeof adminIsSecretary==="function"&&adminIsSecretary();
const leadershipStatusAccess=["school_founder","school_director"].includes(currentProfile?.role);
if(statusEnrollment&&(secretaryStatusAccess||leadershipStatusAccess)){
 const statusAction=document.createElement("div");statusAction.className="rolebox";statusAction.style.marginTop="14px";
 const statusTitle=document.createElement("strong");statusTitle.textContent="Statut de l’inscription";
 const statusText=document.createElement("p");statusText.className="sub";statusText.textContent=statusEnrollment.status==="suspended"?"Cet élève est actuellement suspendu.":"Cet élève est actuellement inscrit et actif.";
 const statusButton=document.createElement("button");statusButton.type="button";statusButton.className="btn "+(statusEnrollment.status==="suspended"?"secondary":"primary");statusButton.style.marginTop="8px";
 if(statusEnrollment.status==="suspended"&&!leadershipStatusAccess){statusButton.textContent="Réactivation réservée à la direction";statusButton.disabled=true;}
 else{statusButton.textContent=statusEnrollment.status==="suspended"?"Réactiver l’élève":"Suspendre l’élève";statusButton.addEventListener("click",async()=>{const nextStatus=statusEnrollment.status==="suspended"?"active":"suspended";if(!confirm(nextStatus==="suspended"?"Suspendre l’inscription de cet élève ?":"Réactiver l’inscription de cet élève ?"))return;statusButton.disabled=true;statusText.textContent="Mise à jour sécurisée du statut…";try{const {data,error}=await client.functions.invoke("create-school-member",{body:{action:"set-student-status",enrollment_id:statusEnrollment.id,status:nextStatus}});if(error||data?.error)throw new Error(data?.error||error?.message);await openStudentDetail(s.id)}catch(err){statusText.textContent="Modification impossible : "+(err.message||String(err));statusButton.disabled=false}});}
 statusAction.append(statusTitle,statusText,statusButton);$("studentDetail").append(statusAction);
}const photoSchoolId=(es[0]||firstEnrollment)?.school_id||dashboardSchoolId;let preparedStudentPhoto=null;const photoInput=$("studentPhotoFile"),photoBar=$("studentPhotoProgressBar"),photoText=$("studentPhotoProgressText"),photoSave=$("saveStudentPhoto");photoInput?.addEventListener("change",async()=>{const file=photoInput.files?.[0];preparedStudentPhoto=null;photoSave.classList.add("hidden");if(!file)return;photoText.textContent="Conversion WebP : 0 %";photoBar.style.width="0%";try{preparedStudentPhoto=await compressPhoto(file,640,350000,p=>{photoBar.style.width=p+"%";photoText.textContent="Conversion WebP : "+p+" %"});const previewUrl=URL.createObjectURL(preparedStudentPhoto);$("studentPhotoPreview").src=previewUrl;photoText.textContent="Conversion terminée à 100 %. Vérifie l’aperçu puis enregistre.";photoSave.classList.remove("hidden")}catch(err){photoText.textContent="Conversion impossible : "+err.message;photoBar.style.width="0%"}});photoSave?.addEventListener("click",async()=>{if(!preparedStudentPhoto||!photoSchoolId){photoText.textContent="Photo prête, mais établissement introuvable.";return}photoSave.disabled=true;photoText.textContent="Enregistrement de la photo…";try{const stamp=Date.now(),path=photoSchoolId+"/"+s.id+"/"+stamp+".webp";const {error:uploadError}=await client.storage.from("student-photos").upload(path,preparedStudentPhoto,{contentType:"image/webp",upsert:false});if(uploadError)throw uploadError;const url=client.storage.from("student-photos").getPublicUrl(path).data.publicUrl+"?v="+stamp;const {error:updateError}=await client.from("students").update({photo_url:url}).eq("id",s.id);if(updateError){await client.storage.from("student-photos").remove([path]);throw updateError}photoText.textContent="Photo enregistrée et publiée dans le dossier de l’élève.";photoSave.classList.add("hidden");preparedStudentPhoto=null;await openStudentDetail(s.id)}catch(err){photoText.textContent="Échec de l’enregistrement : "+err.message}finally{photoSave.disabled=false}});if(firstEnrollment){loadGuardianAdmin(s.id,firstEnrollment.school_id);if(currentProfile?.role==="webmaster_admin"){const btn=document.createElement("button");btn.type="button";btn.className="btn secondary";btn.style.marginTop="12px";btn.textContent="Ouvrir le profil de l’établissement";btn.addEventListener("click",()=>openSchoolProfile(firstEnrollment.school_id));$("studentDetail").append(btn)}}}
async function loadGuardianAdmin(studentId,schoolId){
 if(!currentProfile||!(currentProfile.role==="webmaster_admin"||["school_founder","school_director","school_staff"].includes(currentProfile.role)))return;
 const box=$("guardianAdminBox");if(!box)return;
 box.innerHTML='<div class="empty">Chargement des comptes parents…</div>';
 const [parents,linked]=await Promise.all([
  client.from("profiles").select("user_id,display_name,first_name,last_name").eq("school_id",schoolId).eq("role","parent").order("display_name"),
  client.from("student_guardians").select("parent_user_id").eq("student_id",studentId).eq("school_id",schoolId).eq("is_active",true)
 ]);
 if(parents.error||linked.error){box.innerHTML='<p class="sub">Association parent indisponible : '+escapeHtml((parents.error||linked.error).message)+'</p>';return}
 const existing=new Set((linked.data||[]).map(x=>x.parent_user_id)),available=(parents.data||[]).filter(p=>!existing.has(p.user_id));
 box.innerHTML='<div class="guardian-admin"><strong>Associer un compte parent</strong><p class="sub">Sélectionnez le compte parent qui doit retrouver cet enfant dans JSP.</p><select id="guardianParentSelect"><option value="">Choisir un parent</option></select><button class="btn secondary" id="guardianParentAdd" type="button" style="margin-top:9px">Associer à cet enfant</button><div id="guardianAdminMessage" class="sub" role="status"></div><p class="sub">Parents déjà associés : '+existing.size+'</p></div>';
 const sel=$("guardianParentSelect");available.forEach(p=>{const o=document.createElement("option");o.value=p.user_id;o.textContent=p.display_name||[p.last_name,p.first_name].filter(Boolean).join(" ")||"Compte parent";sel.append(o)});
 $("guardianParentAdd").addEventListener("click",async()=>{const parentId=sel.value,msg=$("guardianAdminMessage");if(!parentId){msg.textContent="Choisissez un compte parent.";return}const {error:err}=await client.from("student_guardians").insert({student_id:studentId,parent_user_id:parentId,school_id:schoolId,relationship:"parent",created_by:currentUser.id});if(err){msg.textContent="Association impossible : "+err.message;return}msg.textContent="Compte parent associé. L’enfant apparaît maintenant dans JSP.";await loadGuardianAdmin(studentId,schoolId)});
}
async function loadClassroomPlaces(){
 const webmaster=typeof adminIsWebmaster==="function"&&adminIsWebmaster(),schoolId=webmaster?adminSelectedSchoolId:currentProfile?.school_id,box=$("classroomPlacesList"),teacherSelect=$("placeClassTeacher"),msg=$("classroomPlaceMessage"),isSecretary=adminIsSecretary();
 if(!schoolId||!webmaster&&!["school_founder","school_director"].includes(currentProfile?.role)&&!isSecretary){box.innerHTML='<div class="empty">Choisissez un établissement ou vérifiez vos autorisations.</div>';return}
 const createBox=$("classroomCreateBox");if(createBox)createBox.classList.toggle("hidden",isSecretary&&!webmaster);
 box.innerHTML='<div class="empty">Chargement des classes et des effectifs…</div>';
 let classes=[],teachers=[];
 try{
  [classes,teachers]=await Promise.all([
   wsFetchAllRows((from,to)=>client.from("classrooms").select("id,name,grade_level,capacity,individual_seat_count,bench_table_count,seats_per_bench,seating_configured").eq("school_id",schoolId).order("name").range(from,to)),
   wsFetchAllRows((from,to)=>client.from("profiles").select("user_id,display_name,first_name,last_name").eq("school_id",schoolId).eq("role","teacher").order("display_name").range(from,to))
  ]);
 }catch(error){box.innerHTML='<div class="empty">Chargement impossible : '+escapeHtml(error.message||String(error))+'</div>';return}
 teacherSelect.innerHTML='<option value="">Affecter plus tard</option>'+teachers.map(t=>'<option value="'+escapeHtml(t.user_id)+'">'+escapeHtml(t.display_name||[t.first_name,t.last_name].filter(Boolean).join(" "))+'</option>').join("");
 if(!classes.length){box.innerHTML='<div class="empty">Aucune salle créée pour le moment.</div>';return}
 const ids=classes.map(c=>c.id),[enrollments,assignments]=await Promise.all([
  wsFetchAllRows((from,to)=>client.from("student_enrollments").select("classroom_id,student_id,students(id,first_name,last_name,student_number)").eq("school_id",schoolId).eq("academic_year",currentAcademicYear()).eq("status","active").in("classroom_id",ids).range(from,to)),
  wsFetchAllRows((from,to)=>client.from("classroom_teachers").select("classroom_id,teacher_user_id").eq("school_id",schoolId).in("classroom_id",ids).range(from,to))
 ]);
 const teacherIds=[...new Set(assignments.map(x=>x.teacher_user_id))],profileRes=teacherIds.length?await client.from("profiles").select("user_id,display_name,first_name,last_name").in("user_id",teacherIds):{data:[]},teacherMap=new Map((profileRes.data||[]).map(p=>[p.user_id,p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")])),counts=new Map(),assigned=new Map();
 enrollments.forEach(e=>counts.set(e.classroom_id,(counts.get(e.classroom_id)||0)+1));assignments.forEach(a=>{if(!assigned.has(a.classroom_id))assigned.set(a.classroom_id,[]);assigned.get(a.classroom_id).push(teacherMap.get(a.teacher_user_id)||"Enseignant")});
 box.innerHTML=classes.map(c=>{const used=counts.get(c.id)||0,capacity=c.seating_configured?Number(c.individual_seat_count||0)+Number(c.bench_table_count||0)*Number(c.seats_per_bench||0):Number(c.capacity)||0,free=Math.max(0,capacity-used),pct=capacity?Math.min(100,Math.round(used/capacity*100)):0,pupils=enrollments.filter(e=>e.classroom_id===c.id&&e.students).map(e=>e.students),roster=pupils.map(st=>'<div class="class-roster-student"><strong>'+escapeHtml([st.last_name,st.first_name].filter(Boolean).join(" ")||"Élève")+'</strong><small>'+escapeHtml(st.student_number||"Sans matricule")+'</small></div>').join("");return '<article class="rolebox ws-class-card" style="margin:10px 0"><button type="button" class="ws-class-open" data-class-roster="'+escapeHtml(c.id)+'" aria-label="Ouvrir les élèves de '+escapeHtml(c.name)+'"><span><strong>'+escapeHtml(c.name)+'</strong><small>'+escapeHtml(c.grade_level||"Niveau non précisé")+' · '+used+' élève(s)</small></span><b aria-hidden="true">↗</b></button><p class="sub">'+escapeHtml((assigned.get(c.id)||[]).join(", ")||"Aucun enseignant affecté")+' · '+used+'/'+capacity+' places occupées · '+free+' place(s) disponible(s)</p><p class="sub">'+Number(c.individual_seat_count||0)+' place(s) individuelles · '+Number(c.bench_table_count||0)+' table(s)-banc</p><div class="class-roster hidden" id="class-roster-'+escapeHtml(c.id)+'">'+(roster||'<p class="empty">Aucun élève inscrit dans cette classe.</p>')+'</div></article>'}).join("");
 box.querySelectorAll("[data-class-roster]").forEach(button=>button.addEventListener("click",()=>{const classId=button.dataset.classRoster;window.__webschoolNavigate?.("students");loadClasses(classId)}));
 if(enrollRes.error)msg.textContent="Attention : le comptage des élèves n’a pas pu être actualisé.";
}
$("placeIndividualSeats")?.addEventListener("input",updatePlaceCapacityPreview);$("placeBenchTables")?.addEventListener("input",updatePlaceCapacityPreview);
function updatePlaceCapacityPreview(){const a=Number($("placeIndividualSeats")?.value)||0,b=Number($("placeBenchTables")?.value)||0,total=a+b*2;$("placeCapacityPreview").textContent="Capacité physique : "+total+" places ("+a+" places individuelles + "+b+" tables-bancs × 2)."+(total<1||total>100?" La capacité doit être comprise entre 1 et 100.":"")}
$("classroomCreateForm")?.addEventListener("submit",async e=>{e.preventDefault();const msg=$("classroomPlaceMessage"),btn=$("saveClassroomPlace"),webmaster=typeof adminIsWebmaster==="function"&&adminIsWebmaster(),schoolId=webmaster?adminSelectedSchoolId:currentProfile?.school_id;if(!schoolId||!webmaster&&!["school_founder","school_director"].includes(currentProfile?.role)){msg.textContent="Choisissez un établissement et vérifiez vos droits de création de classe.";return}const individual=Number($("placeIndividualSeats").value)||0,benches=Number($("placeBenchTables").value)||0,total=individual+benches*2;if(total<1||total>100){msg.textContent="La capacité totale doit être comprise entre 1 et 100 places.";return}btn.disabled=true;msg.textContent="Enregistrement de la salle et du mobilier…";try{const {data:room,error}=await client.from("classrooms").insert({school_id:schoolId,name:$("placeClassName").value.trim(),grade_level:$("placeGradeLevel").value.trim(),individual_seat_count:individual,bench_table_count:benches,seats_per_bench:2,seating_configured:true,capacity:total}).select("id").single();if(error)throw error;const teacherId=$("placeClassTeacher").value;if(teacherId){const {error:assignError}=await client.from("classroom_teachers").insert({school_id:schoolId,classroom_id:room.id,teacher_user_id:teacherId});if(assignError)throw assignError}msg.textContent="Salle créée. "+total+" places physiques enregistrées.";e.target.reset();$("placeIndividualSeats").value="30";$("placeBenchTables").value="0";updatePlaceCapacityPreview();await loadClassroomPlaces()}catch(err){msg.textContent="Création impossible : "+err.message}finally{btn.disabled=false}});
$("refreshClassroomPlaces")?.addEventListener("click",loadClassroomPlaces);
async function loadClasses(classId=null){
 $("classesList").innerHTML='<div class="empty">Chargement des classes et des effectifs…</div>';
 $("classesListPanel").classList.remove("hidden");$("studentListPanel").classList.add("hidden");$("studentDetailPanel").classList.add("hidden");
 let q=client.from("classrooms").select("id,name,grade_level,schools(name)").order("name");
 if(dashboardSchoolId)q=q.eq("school_id",dashboardSchoolId);if(classId)q=q.eq("id",classId);
 const {data,error:err}=await q;
 if(err){$("classesList").innerHTML='<div class="empty">Impossible de charger les classes : '+escapeHtml(err.message)+'</div>';return}
 const classes=data||[];
 if(!classes.length){$("classesList").innerHTML='<div class="empty">Aucune classe n’est encore enregistrée ou accessible.</div>';return}
 const ids=classes.map(x=>x.id);
 let eq=client.from("student_enrollments").select("classroom_id,student_id,students(id,first_name,last_name,gender,student_number)").in("status",["active","suspended"]).in("classroom_id",ids);
 if(dashboardSchoolId)eq=eq.eq("school_id",dashboardSchoolId);
 const {data:enrollments,error:enrollmentError}=await eq;
 if(enrollmentError){$("classesList").innerHTML='<div class="empty">Les classes sont chargées, mais leurs effectifs sont indisponibles : '+escapeHtml(enrollmentError.message)+'</div>';return}
 const rows=enrollments||[];
 $("classesList").innerHTML=classes.map(cl=>{
  const pupils=rows.filter(e=>e.classroom_id===cl.id&&e.students).map(e=>e.students);
  const girls=pupils.filter(s=>s.gender==="female").length,boys=pupils.filter(s=>s.gender==="male").length;
  const roster=pupils.map(s=>'<button type="button" class="btn secondary" style="margin:4px" data-open-student="'+escapeHtml(s.id)+'">'+escapeHtml([s.last_name,s.first_name].filter(Boolean).join(" ")||"Élève")+' · '+escapeHtml(s.student_number||"Sans matricule")+'</button>').join("");
  return '<article class="rolebox" style="margin:10px 0;padding:16px;border-radius:16px"><div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><h3>'+escapeHtml(cl.name)+'</h3><p class="sub">'+escapeHtml(cl.grade_level||"Niveau non précisé")+(cl.schools?.name?" · "+escapeHtml(cl.schools.name):"")+'</p></div><button type="button" class="btn secondary" data-toggle-class="'+escapeHtml(cl.id)+'">Voir la liste des élèves</button></div><div class="metrics" style="margin:12px 0"><div class="metric"><span>Effectif total</span><strong>'+pupils.length+'</strong></div><div class="metric"><span>Filles</span><strong>'+girls+'</strong></div><div class="metric"><span>Garçons</span><strong>'+boys+'</strong></div></div><div id="class-roster-'+escapeHtml(cl.id)+'" class="hidden" style="border-top:1px solid var(--line);padding-top:10px">'+(roster||'<p class="empty">Aucun élève inscrit dans cette classe.</p>')+'</div></article>';
 }).join("");
 $("classesList").querySelectorAll("[data-toggle-class]").forEach(b=>b.addEventListener("click",()=>{const panel=$("class-roster-"+b.dataset.toggleClass);if(!panel)return;panel.classList.toggle("hidden");b.textContent=panel.classList.contains("hidden")?"Voir la liste des élèves":"Masquer la liste"}));
 $("classesList").querySelectorAll("[data-open-student]").forEach(b=>b.addEventListener("click",()=>openStudentDetail(b.dataset.openStudent)));
}
$("studentsMetric").addEventListener("click",()=>{studentSearchTerm="";$("studentSearch").value="";loadStudents(true)});
$("classesMetric").addEventListener("click",loadClasses);
$("searchStudentButton").addEventListener("click",()=>{studentSearchTerm=$("studentSearch").value.trim();loadStudents(true)});
$("studentSearch").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();studentSearchTerm=$("studentSearch").value.trim();loadStudents(true)}});
$("closeStudentList").addEventListener("click",()=>$("studentListPanel").classList.add("hidden"));
$("closeClassesList").addEventListener("click",()=>$("classesListPanel").classList.add("hidden"));
$("closeStudentDetail").addEventListener("click",()=>{$("studentDetailPanel").classList.add("hidden");$("studentListPanel").classList.remove("hidden")});
$("loadMoreStudents").addEventListener("click",()=>loadStudents(false));



// JSP — association sécurisée parent/enfant
let parentLinkedRecords=[];
function fullStudentName(s){return [s?.last_name,s?.first_name].filter(Boolean).join(" ").trim()}
function parentMatches(s,term){return fullStudentName(s).toLocaleLowerCase("fr-FR").includes(term.toLocaleLowerCase("fr-FR"))}
async function fetchParentLinks(){
 const {data,error:err}=await client.from("student_guardians").select("id,student_id,school_id,relationship,students(id,student_number,first_name,last_name,birth_date,gender,photo_url),schools(id,name,motto,logo_url,primary_color,secondary_color,tertiary_color,accent_color,status,address,phone,email)").eq("parent_user_id",currentUser.id).eq("is_active",true).order("created_at",{ascending:false});
 if(err)throw err;parentLinkedRecords=(data||[]).filter(x=>x.students&&x.schools);return parentLinkedRecords;
}
function renderParentJSP(term=""){
 const box=$("parentChildResults");if(!box)return;
 const normalized=term.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("fr-FR");
 const fuzzyNameMatch=(value)=>{const candidate=String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("fr-FR");if(candidate.includes(normalized))return true;if(normalized.length<3||normalized.includes(" "))return false;let i=0;for(const ch of candidate){if(ch===normalized[i])i++;if(i===normalized.length)return true}return false};
 const matches=parentLinkedRecords.filter(x=>!normalized||[x.students?.first_name,x.students?.last_name,x.students?.student_number,fullStudentName(x.students)].some(fuzzyNameMatch));
 if(!matches.length){box.innerHTML=parentLinkedRecords.length?'<div class="empty">Aucun enfant ne correspond à cette recherche.</div>':'<div class="empty">Aucun enfant n’est encore associé à votre compte. Demandez à l’établissement de rattacher votre compte parent au dossier de votre enfant.</div>';return}
 box.innerHTML="";
 matches.forEach(link=>{const b=document.createElement("button");b.type="button";b.className="parent-result";const img=document.createElement("img");img.src=link.students.photo_url||link.schools.logo_url||"";img.alt="";const wrap=document.createElement("span");wrap.style.flex="1";const strong=document.createElement("strong");strong.textContent=fullStudentName(link.students);const small=document.createElement("small");small.textContent=(link.students.student_number||"Élève")+" · "+link.schools.name;wrap.append(strong,small);b.append(img,wrap);b.addEventListener("click",()=>openParentPublicSpace(link.schools,link));box.append(b)});
}
async function loadParentJSP(){
 const box=$("parentChildResults");if(!box)return;box.innerHTML='<div class="empty">Chargement de vos enfants…</div>';$("parentChildDetail").classList.add("hidden");
 try{
  await fetchParentLinks();
  const search=$("parentChildSearch");
  if(search&&!search.dataset.bound){search.dataset.bound="1";search.addEventListener("input",()=>renderParentJSP(search.value))}
  renderParentJSP(search?.value||"");
 }catch(err){box.innerHTML='<div class="empty">Chargement de vos enfants impossible : '+escapeHtml(err.message)+'</div>'}
}
function showParentChildDetail(link){
 const s=link.students,school=link.schools,box=$("parentChildDetail");box.classList.remove("hidden");
 box.innerHTML='<div class="rolebox"><h3>'+escapeHtml(fullStudentName(s))+'</h3><p>Identifiant élève : <strong>'+escapeHtml(s.student_number||"Non attribué")+'</strong></p></div><div class="detailgrid" style="margin-top:12px"><div class="detailitem"><small>Date de naissance</small><b>'+escapeHtml(s.birth_date||"Non renseignée")+'</b></div><div class="detailitem"><small>Établissement</small><b>'+escapeHtml(school.name)+'</b></div></div><div class="parent-school-card"><img class="parent-school-logo" src="'+escapeHtml(school.logo_url||"")+'" alt=""><div><strong>'+escapeHtml(school.name)+'</strong><small>'+escapeHtml(school.motto||"Votre établissement scolaire")+'</small></div><button type="button" class="btn primary" id="openChildSchool">Ouvrir</button></div>';
 $("openChildSchool").addEventListener("click",()=>openParentSchool(school));
}
async function loadParentEstablishments(){
 const box=$("parentEstablishmentsList");if(!box)return;box.innerHTML='<div class="empty">Chargement…</div>';
 try{const links=await fetchParentLinks(),map=new Map();links.forEach(x=>{if(x.schools?.status==="active")map.set(x.school_id,x.schools)});
 if(!map.size){box.innerHTML='<div class="empty">Aucun établissement associé à vos enfants pour le moment.</div>';return}
 box.innerHTML="";map.forEach(s=>{const row=document.createElement("div");row.className="parent-school-card";const img=document.createElement("img");img.className="parent-school-logo";img.src=s.logo_url||"";img.alt="";const wrap=document.createElement("div");const strong=document.createElement("strong");strong.textContent=s.name;const small=document.createElement("small");small.textContent=s.address||s.motto||"Établissement actif";wrap.append(strong,small);const btn=document.createElement("button");btn.type="button";btn.className="btn primary";btn.textContent="Entrer";btn.addEventListener("click",()=>openParentSchool(s));row.append(img,wrap,btn);box.append(row)});
 }catch(err){box.innerHTML='<div class="empty">Impossible de charger les établissements : '+escapeHtml(err.message)+'</div>'}
}
function parentModuleCard(title,description,available=false){
 const state=available?"Disponible":"Module à intégrer";
 return '<div class="rolebox" style="min-width:0"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><strong>'+escapeHtml(title)+'</strong><small>'+state+'</small></div><p class="sub" style="margin:8px 0 0">'+escapeHtml(description)+'</p></div>';
}
async function loadParentCanteen(link){
 const host=$("parentCanteenBox"),student=link.students,school=link.schools;if(!host)return;
 const today=localDateISO();host.innerHTML='<div class="field"><label for="parentCanteenDate">Date du repas</label><input id="parentCanteenDate" type="date" min="'+today+'" value="'+today+'"></div><div id="parentCanteenMenus" class="sub">Chargement des menus…</div>';
 const load=async()=>{const chosen=$("parentCanteenDate").value||today,box=$("parentCanteenMenus");box.textContent="Chargement des menus…";
 const [menusRes,orderRes]=await Promise.all([client.from("canteen_menus").select("id,title,description,price_cfa").eq("school_id",school.id).eq("service_date",chosen).eq("is_available",true).order("created_at"),client.from("canteen_orders").select("id,menu_id,status").eq("student_id",student.id).eq("school_id",school.id).eq("service_date",chosen).maybeSingle()]);
 if(menusRes.error||orderRes.error){box.textContent="Impossible de charger la cantine : "+(menusRes.error?.message||orderRes.error?.message);return}
 const menus=menusRes.data||[],existing=orderRes.data;if(!menus.length){box.textContent="Aucun menu proposé pour cette date. L’établissement doit d’abord publier ses menus.";return}
 box.innerHTML="";if(existing)box.insertAdjacentHTML("beforeend",'<p class="note">'+(existing.status==="cancelled"?"Réservation annulée : choisis à nouveau.":"Repas déjà réservé : "+escapeHtml(menus.find(m=>m.id===existing.menu_id)?.title||"menu enregistré"))+'</p>');
 menus.forEach(menu=>{const card=document.createElement("div");card.className="detailitem";const title=document.createElement("strong");title.textContent=menu.title;const desc=document.createElement("p");desc.className="sub";desc.textContent=(menu.description||"")+(Number(menu.price_cfa)>0?" · "+Number(menu.price_cfa).toLocaleString("fr-FR")+" FCFA":" · Gratuit / tarif à confirmer");const button=document.createElement("button");button.type="button";button.className="btn primary";button.textContent=existing?.menu_id===menu.id&&existing.status!=="cancelled"?"Menu sélectionné":"Choisir ce repas";button.disabled=(existing?.menu_id===menu.id&&existing.status!=="cancelled")||(existing&&!["reserved","cancelled"].includes(existing.status));if(existing&&!["reserved","cancelled"].includes(existing.status))button.textContent="Repas déjà en préparation";button.addEventListener("click",async()=>{button.disabled=true;button.textContent="Enregistrement…";try{if(existing){const {error}=await client.from("canteen_orders").update({menu_id:menu.id,status:"reserved",updated_at:new Date().toISOString()}).eq("id",existing.id);if(error)throw error}else{const {error}=await client.from("canteen_orders").insert({school_id:school.id,student_id:student.id,menu_id:menu.id,parent_user_id:currentUser.id,service_date:chosen,status:"reserved"});if(error)throw error}await load()}catch(err){button.disabled=false;button.textContent="Réessayer";alert("Choix non enregistré : "+err.message)}});card.append(title,desc,button);box.append(card)});
 };
 $("parentCanteenDate").addEventListener("change",load);await load();
}
async function loadParentStudentDashboard(link){
 const s=link.students,school=link.schools,box=$("parentStudentDashboard");
 if(!box||!s||!school)return;
 box.innerHTML='<div class="empty">Chargement du dossier de '+escapeHtml(fullStudentName(s))+'…</div>';
 const {data:enrollments,error}=await client.from("student_enrollments")
  .select("id,academic_year,status,enrolled_at,classroom_id,classrooms(name,grade_level)")
  .eq("student_id",s.id).eq("school_id",school.id).order("created_at",{ascending:false});
 if(error){box.innerHTML='<div class="empty">Impossible de charger la scolarité : '+escapeHtml(error.message)+'</div>';return}
 const rows=enrollments||[];
 const enrollment=rows[0]||null;
 const classroom=enrollment?.classrooms;
 const statusLabel=enrollment?.status==="active"?"Inscription active":(enrollment?.status||"Non renseigné");
 box.innerHTML=
  '<div class="rolebox">'+
  '<div class="detailgrid" style="margin-top:14px"><div class="detailitem"><small>Âge</small><b>'+escapeHtml(s.birth_date?(()=>{const d=new Date(s.birth_date+"T00:00:00"),n=new Date();let a=n.getFullYear()-d.getFullYear();if(n.getMonth()<d.getMonth()||(n.getMonth()===d.getMonth()&&n.getDate()<d.getDate()))a--;return a>=0?a+" ans":"Non renseigné"})():"Non renseigné")+'</b></div><div class="detailitem"><small>Date de naissance</small><b>'+escapeHtml(s.birth_date||"Non renseignée")+'</b></div><div class="detailitem"><small>Sexe</small><b>'+escapeHtml(s.gender||"Non renseigné")+'</b></div><div class="detailitem"><small>Établissement</small><b>'+escapeHtml(school.name||"")+'</b></div><div class="detailitem"><small>Année scolaire</small><b>'+escapeHtml(enrollment?.academic_year||"Non renseignée")+'</b></div><div class="detailitem"><small>Classe</small><b>'+escapeHtml(classroom?.name||"Non affectée")+'</b></div><div class="detailitem"><small>Niveau</small><b>'+escapeHtml(classroom?.grade_level||"Non renseigné")+'</b></div><div class="detailitem"><small>Statut</small><b>'+escapeHtml(statusLabel)+'</b></div><div class="detailitem"><small>Date d’inscription</small><b>'+escapeHtml(enrollment?.enrolled_at?new Date(enrollment.enrolled_at).toLocaleDateString("fr-FR"):"Non renseignée")+'</b></div></div></div>'+
  '<h3 style="margin:18px 0 10px">Suivi complet de mon enfant</h3><div class="grid2">'+
  parentModuleCard("Notes et résultats","Les notes, moyennes, bulletins et appréciations seront affichés ici.")+
  parentModuleCard("Devoirs","Les devoirs à faire, consignes, dates limites et travaux remis seront affichés ici.")+
  parentModuleCard("Absences et retards","Les absences, retards, motifs et justificatifs seront affichés ici.")+
  parentModuleCard("Scolarité et paiements","L’inscription et la classe sont visibles ci-dessus. Les frais, échéances et paiements nécessitent encore leur module de gestion.")+
  '<div class="rolebox"><strong>Cantine — choisir le repas de mon enfant</strong><div id="parentCanteenBox" class="sub" style="margin-top:10px">Chargement des menus…</div></div>'+
  parentModuleCard("Transport scolaire","Le circuit, l’arrêt, les horaires et le suivi du transport seront affichés ici.")+
  '</div><div class="rolebox" style="margin-top:12px"><strong>Contacter l’établissement</strong><p class="sub">'+escapeHtml(school.address||"Adresse non renseignée")+' · '+escapeHtml(school.phone||"Téléphone non renseigné")+' · '+escapeHtml(school.email||"E-mail non renseigné")+'</p></div>';
  await loadParentCanteen(link);
}
async function openParentPublicSpace(school,selectedLink){
 if(!school||school.status!=="active"){alert("Cet établissement n’est pas actuellement accessible.");return}
 applySchoolTheme(school);
 const related=parentLinkedRecords.filter(x=>x.school_id===school.id);
 const selected=selectedLink||related[0]||null;
 const primary=/^#[0-9a-f]{6}$/i.test(school.primary_color||"")?school.primary_color:"#14764b";
 $("parentPublicTitle").textContent=school.name||"Espace parent";
 $("parentPublicSubtitle").textContent="Suivi complet des enfants rattachés à votre compte";
 $("parentPublicContent").innerHTML='<div class="parent-theme-banner" style="background:'+escapeHtml(primary)+'"><img src="'+escapeHtml(school.logo_url||"")+'" alt=""><h2>'+escapeHtml(school.name)+'</h2><div>'+escapeHtml(school.motto||"Bienvenue dans votre établissement")+'</div></div><div id="parentPublicChildren" class="parent-public-child-list" aria-label="Profils des enfants"></div><div id="parentStudentDashboard" style="margin-top:18px"></div>';
 const list=$("parentPublicChildren");
 if(!related.length){list.innerHTML='<div class="empty">Aucun enfant rattaché à cet établissement.</div>'}
 related.forEach(link=>{
  const student=link.students,row=document.createElement("div");row.className="parent-child-green-card";
  const profile=document.createElement("div");profile.className="parent-child-profile";
  const img=document.createElement("img");img.className="parent-child-profile-photo";img.src=student.photo_url||"";img.alt="Photo de "+fullStudentName(student);
  const name=document.createElement("strong");name.className="parent-child-profile-name";name.textContent=fullStudentName(student);
  const ageText=student.birth_date?(()=>{const d=new Date(student.birth_date+"T00:00:00"),n=new Date();let age=n.getFullYear()-d.getFullYear();if(n.getMonth()<d.getMonth()||(n.getMonth()===d.getMonth()&&n.getDate()<d.getDate()))age--;return age>=0?age+" ans":"Âge non renseigné"})():"Âge non renseigné";
  const number=document.createElement("small");number.className="parent-child-profile-meta";number.textContent=(student.student_number||"Élève")+" · "+ageText;
  profile.append(img,name,number);
  const btn=document.createElement("button");btn.type="button";btn.className="btn parent-child-open-btn";btn.textContent="Voir le dossier";
  btn.addEventListener("click",()=>{list.querySelectorAll("button").forEach(b=>b.classList.remove("active"));btn.classList.add("active");loadParentStudentDashboard(link)});
  row.append(profile,btn);list.append(row);
 });
 show("parentPublicView");
 if(selected)await loadParentStudentDashboard(selected);
}
function closeParentPublicSpace(){const isWebmaster=currentProfile?.role==="webmaster_admin";parentViewMode=false;if(currentSchoolData)applySchoolTheme(currentSchoolData);show(isWebmaster?"webmasterView":"memberView");if(isWebmaster)setupQuickNav("webmasterView");else setupQuickNav("memberView")}
$("closeParentPublicView").addEventListener("click",closeParentPublicSpace);
async function openParentSchool(school){
 if(school.status!=="active"){alert("Cet établissement n’est pas actuellement accessible.");return}
 await showWelcome(currentProfile,school);
 applySchoolTheme(school);
 const related=parentLinkedRecords.filter(x=>x.school_id===school.id);
 $("parentSchoolContent").innerHTML='<div class="parent-theme-banner" style="background:'+escapeHtml(primary)+'"><img src="'+escapeHtml(school.logo_url||"")+'" alt=""><h2>'+escapeHtml(school.name)+'</h2><div>'+escapeHtml(school.motto||"Bienvenue dans votre établissement")+'</div></div><h3>Espace famille</h3><p class="sub">Vous consultez l’espace parent de cet établissement.</p><div id="parentSchoolChildren"></div><div id="parentSchoolPublicInfo" style="margin-top:18px"></div><div class="panel blog-school-panel" id="parentSchoolBlogPanel" style="margin-top:18px"><div class="dashhead"><div><h3>Blog de l’établissement</h3><p class="sub">Les actualités et les échanges de votre établissement. Les publications restent visibles 7 jours, puis sont archivées.</p></div><button class="btn secondary" id="parentSchoolBlogRefresh" type="button">Actualiser</button></div><div class="blog-composer"><form id="parentSchoolBlogPostForm"><div class="field"><label for="parentSchoolBlogCaption">Votre texte</label><textarea id="parentSchoolBlogCaption" rows="3" maxlength="3000" required placeholder="Écrivez votre publication…"></textarea></div><div class="blog-attach-row"><label class="blog-attach-pill" for="parentSchoolBlogImage">＋ Photo<input id="parentSchoolBlogImage" type="file" accept="image/*,.heic,.heif"></label><label class="blog-attach-pill" for="parentSchoolBlogCamera">▣ Caméra<input id="parentSchoolBlogCamera" type="file" accept="image/*" capture="environment"></label><span class="blog-photo-hint">Photo facultative</span></div><button class="btn primary" id="parentSchoolBlogPublish" type="submit">Publier</button><p id="parentSchoolBlogStatus" class="sub" role="status"></p></form></div><div id="parentSchoolBlogFeed" class="blog-feed" style="margin-top:12px"><div class="empty">Chargement du blog…</div></div></div><button class="btn secondary" id="backParentSchools" type="button">Retour aux établissements</button>';
 const list=$("parentSchoolChildren");related.forEach(x=>{const row=document.createElement("div");row.className="parent-school-card";const s=x.students;const name=document.createElement("strong");name.textContent=fullStudentName(s);const number=document.createElement("small");number.textContent=s.student_number||"Élève";const wrap=document.createElement("div");wrap.append(name,number);row.append(wrap);list.append(row)});if(!related.length)list.innerHTML='<div class="empty">Aucun enfant rattaché à cet établissement.</div>';
 $("backParentSchools").addEventListener("click",()=> $("memberNav").querySelector('[data-page="establishments"]').click());
 loadSchoolHome(school.id,"parentSchoolPublicInfo");loadSchoolBlog(school.id,"parentSchoolBlogFeed");
 $("parentSchoolBlogPostForm").addEventListener("submit",async e=>{e.preventDefault();const btn=$("parentSchoolBlogPublish"),status=$("parentSchoolBlogStatus"),caption=$("parentSchoolBlogCaption").value.trim(),file=$("parentSchoolBlogCamera").files[0]||$("parentSchoolBlogImage").files[0];if(!caption){status.textContent="Écris un message avant de publier.";return}if(file&&file.size>15*1024*1024){status.textContent="La photo ne doit pas dépasser 15 Mo.";return}btn.disabled=true;status.textContent="Publication en cours…";let path=null;try{if(file){const blob=await compressPhoto(file,1600,1200000);path=school.id+"/"+currentUser.id+"/"+crypto.randomUUID()+".webp";const {error}=await client.storage.from("school-blog").upload(path,blob,{contentType:"image/webp",upsert:false});if(error)throw error}const {error}=await client.from("blog_posts").insert({school_id:school.id,author_id:currentUser.id,caption,image_path:path});if(error)throw error;$("parentSchoolBlogPostForm").reset();status.textContent="Votre publication est visible dans le blog de l’établissement.";await loadSchoolBlog(school.id,"parentSchoolBlogFeed")}catch(err){status.textContent="Publication impossible : "+err.message}finally{btn.disabled=false}});
 $("parentSchoolBlogRefresh").addEventListener("click",()=>loadSchoolBlog(school.id,"parentSchoolBlogFeed"));
 $("memberNav").querySelector('[data-page="parent-school"]').click();
}


function captureGps(targetStatus,onDone){
 if(!navigator.geolocation){targetStatus.textContent="La géolocalisation n'est pas disponible sur cet appareil.";return}
 targetStatus.textContent="Recherche du meilleur signal GPS… Garde le téléphone près d’une fenêtre ou à ciel ouvert.";
 let watchId=null,best=null,finished=false;
 const finish=(message)=>{
  if(finished)return;finished=true;
  if(watchId!==null)navigator.geolocation.clearWatch(watchId);
  if(best){
   const point={latitude:Number(best.coords.latitude.toFixed(7)),longitude:Number(best.coords.longitude.toFixed(7)),accuracy:Math.round(best.coords.accuracy||0)};
   onDone(point);
   targetStatus.textContent=message+" Précision estimée : ±"+point.accuracy+" m.";
  }
 };
 const fail=err=>{
  if(finished)return;
  if(best){finish("Signal GPS obtenu.");return}
  finished=true;
  if(watchId!==null)navigator.geolocation.clearWatch(watchId);
  targetStatus.textContent=err.code===1?"Autorisation GPS refusée. Autorise la localisation précise dans les paramètres du navigateur.":"Signal GPS indisponible. Active la localisation précise du téléphone et réessaie à ciel ouvert.";
 };
 watchId=navigator.geolocation.watchPosition(pos=>{
  if(finished)return;
  if(!best||pos.coords.accuracy<best.coords.accuracy)best=pos;
  const accuracy=Math.round(best.coords.accuracy||0);
  targetStatus.textContent="Recherche de précision GPS… meilleure précision actuelle : ±"+accuracy+" m.";
  if(accuracy>0&&accuracy<=8)finish("Position GPS précise enregistrée.");
 },fail,{enableHighAccuracy:true,timeout:30000,maximumAge:0});
 setTimeout(()=>{
  if(finished)return;
  if(best)finish("Position GPS enregistrée après recherche du meilleur signal.");
  else{
   finished=true;
   if(watchId!==null)navigator.geolocation.clearWatch(watchId);
   targetStatus.textContent="Aucun signal GPS exploitable. Active la localisation précise et réessaie dans un endroit dégagé.";
  }
 },25000);
}
$("captureSchoolGps").addEventListener("click",()=>captureGps($("schoolGpsStatus"),point=>{capturedSchoolGps=point;$("schoolLatitude").value=point.latitude;$("schoolLongitude").value=point.longitude}));
$("schoolForm").addEventListener("reset",()=>{capturedSchoolGps=null;$("schoolGpsStatus").textContent="Autorise la localisation sur ton téléphone lorsque le navigateur le demande.";});
$("forgotPasswordBtn").addEventListener("click",()=>{$("forgotSupportPanel").classList.toggle("hidden");if(!$("forgotSupportPanel").classList.contains("hidden"))$("forgotName").focus()});
$("forgotSupportForm").addEventListener("submit",async e=>{e.preventDefault();const messageNode=$("forgotSupportMessage"),button=$("sendForgotSupport");messageNode.textContent="Envoi de la demande…";button.disabled=true;try{const {data,error:fnError}=await client.functions.invoke("password-reset-requests",{body:{action:"request",school_id:$("forgotSchool").value,name:$("forgotName").value.trim(),phone:$("forgotPhone").value.trim()}});if(fnError||data?.error)throw new Error(data?.error||fnError.message);messageNode.textContent=data.message||"Demande envoyée au Webmaster.";button.textContent="Demande envoyée";}catch(err){messageNode.textContent="Impossible d'envoyer la demande : "+err.message;button.disabled=false;}});
$("settingsForgotPasswordBtn")?.addEventListener("click",()=>{
 const panel=$("settingsForgotPasswordPanel");panel?.classList.toggle("hidden");
 if(panel&&!panel.classList.contains("hidden")){
  $("settingsForgotName").value=currentProfile?.display_name||[currentProfile?.first_name,currentProfile?.last_name].filter(Boolean).join(" ");
  $("settingsForgotPhone").value=currentProfile?.phone||"";$("settingsForgotPhone").focus();
 }
});
$("settingsForgotPasswordForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const button=$("settingsForgotPasswordSubmit"),message=$("settingsForgotPasswordMessage");
 button.disabled=true;message.textContent="Envoi de la demande…";
 try{
  if(!currentProfile?.school_id)throw new Error("Aucun établissement n’est associé à ce compte. Contacte le Webmaster.");
  const {data,error:fnError}=await client.functions.invoke("password-reset-requests",{body:{action:"request",school_id:currentProfile.school_id,name:$("settingsForgotName").value.trim(),phone:$("settingsForgotPhone").value.trim()}});
  if(fnError||data?.error)throw new Error(data?.error||fnError.message);
  message.textContent=data.message||"Demande envoyée au Webmaster.";button.textContent="Demande envoyée";
 }catch(err){message.textContent="Impossible d’envoyer la demande : "+(err.message||String(err));button.disabled=false;}
});
async function loadMyNotifications(){await refreshNotificationBell();return;
 if(!currentUser)return;const box=$("memberNotifications");const {data,error:err}=await client.from("notifications").select("id,title,message,created_at,read_at").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(8);
 if(err){box.textContent="";return}box.innerHTML=(data||[]).map(n=>'<div class="note"><b>'+escapeHtml(n.title)+'</b><br>'+escapeHtml(n.message)+'<br><small>'+new Date(n.created_at).toLocaleString("fr-FR")+'</small></div>').join("")||"Aucune notification pour le moment.";
 const unread=(data||[]).filter(n=>!n.read_at).map(n=>n.id);if(unread.length)await client.from("notifications").update({read_at:new Date().toISOString()}).in("id",unread);
}
function subscribeMemberNotifications(){return;}
async function setSupportStatus(requestId,status,messageNode){
 const {data,error:fnError}=await client.functions.invoke("create-school-head-invite",{body:{action:"support-status",request_id:requestId,status}});
 if(fnError||data?.error){messageNode.textContent="Échec : "+(data?.error||fnError.message);return false}
 messageNode.textContent=data.message;await loadSupportRequests();return true;
}
let wsRouteMap=null,wsRouteWatchId=null,wsRouteCurrentMarker=null,wsRouteDestinationMarker=null,wsRouteLine=null,wsRouteLayers={},wsRouteLastRequest=0,wsRouteDestination=null;
function wsLoadMapLibrary(){
 if(window.L)return Promise.resolve();
 if(window.wsLeafletPromise)return window.wsLeafletPromise;
 window.wsLeafletPromise=new Promise((resolve,reject)=>{
  if(!document.querySelector('link[data-ws-leaflet]')){const css=document.createElement("link");css.rel="stylesheet";css.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";css.dataset.wsLeaflet="1";document.head.append(css)}
  const script=document.createElement("script");script.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";script.onload=resolve;script.onerror=()=>reject(new Error("La bibliothèque cartographique n’a pas pu être chargée."));document.head.append(script);
 });return window.wsLeafletPromise;
}
function wsEnsureRoutePanel(){
 let panel=document.getElementById("wsRouteModal");if(panel)return panel;
 panel=document.createElement("section");panel.id="wsRouteModal";panel.className="ws-route-modal hidden";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-labelledby","wsRouteTitle");
 panel.innerHTML='<div class="ws-route-card"><div class="ws-route-head"><div><div class="eyebrow">Carte intégrée · Web School 241</div><h2 id="wsRouteTitle">Suivi de l’itinéraire</h2><p id="wsRouteStatus" role="status">Préparation de la carte…</p></div><button type="button" class="btn secondary" id="wsRouteClose">Fermer</button></div><div class="ws-route-toolbar"><button type="button" class="btn secondary active" data-ws-layer="standard">Plan</button><button type="button" class="btn secondary" data-ws-layer="satellite">Satellite</button><button type="button" class="btn secondary" data-ws-layer="terrain">Relief</button><button type="button" class="btn secondary" id="wsRouteRecenter">Recentrer</button></div><div id="wsRouteMap" aria-label="Carte interactive avec votre position et la destination"></div><div class="ws-route-legend"><span><i class="ws-route-dot current"></i>Votre position</span><span><i class="ws-route-dot destination"></i>Destination</span><span id="wsRouteDistance">Calcul du trajet…</span></div><p class="ws-route-attribution">Carte et itinéraire chargés dans Web School 241. Une connexion Internet est nécessaire pour les fonds de carte.</p></div>';
 document.body.append(panel);
 panel.querySelector("#wsRouteClose").addEventListener("click",wsCloseRoute);
 panel.addEventListener("click",e=>{if(e.target===panel)wsCloseRoute()});
 panel.querySelector("#wsRouteRecenter").addEventListener("click",()=>{if(wsRouteCurrentMarker&&wsRouteMap)wsRouteMap.setView(wsRouteCurrentMarker.getLatLng(),15)});
 panel.querySelectorAll("[data-ws-layer]").forEach(b=>b.addEventListener("click",()=>wsSetRouteLayer(b.dataset.wsLayer)));
 return panel;
}
function wsSetRouteLayer(name){
 if(!wsRouteMap||!wsRouteLayers[name])return;
 Object.values(wsRouteLayers).forEach(layer=>{if(wsRouteMap.hasLayer(layer))wsRouteMap.removeLayer(layer)});
 wsRouteLayers[name].addTo(wsRouteMap);
 document.querySelectorAll("[data-ws-layer]").forEach(b=>b.classList.toggle("active",b.dataset.wsLayer===name));
}
async function wsUpdateRoute(origin){
 if(!wsRouteDestination||!origin)return;
 const now=Date.now();if(now-wsRouteLastRequest<8000)return;wsRouteLastRequest=now;
 const status=document.getElementById("wsRouteStatus"),distance=document.getElementById("wsRouteDistance");
 try{
  const url="https://router.project-osrm.org/route/v1/driving/"+origin.longitude+","+origin.latitude+";"+wsRouteDestination.longitude+","+wsRouteDestination.latitude+"?overview=full&geometries=geojson&steps=false";
  const response=await fetch(url);if(!response.ok)throw new Error("Calcul d’itinéraire indisponible.");
  const data=await response.json();if(data.code!=="Ok"||!data.routes?.length)throw new Error("Aucun itinéraire routier trouvé.");
  const route=data.routes[0],latlngs=route.geometry.coordinates.map(p=>[p[1],p[0]]);
  if(wsRouteLine)wsRouteLine.setLatLngs(latlngs);else wsRouteLine=window.L.polyline(latlngs,{color:"#14764b",weight:6,opacity:.88,lineJoin:"round"}).addTo(wsRouteMap);
  const km=(route.distance/1000).toFixed(1),mins=Math.max(1,Math.round(route.duration/60));
  distance.textContent=km+" km · environ "+mins+" min";
  status.textContent="Position actualisée · itinéraire recalculé";
 }catch(err){status.textContent=err.message||"Itinéraire temporairement indisponible.";distance.textContent="Votre position reste affichée sur la carte."}
}
function wsCloseRoute(){
 const panel=document.getElementById("wsRouteModal");if(panel)panel.classList.add("hidden");
 if(wsRouteWatchId!==null&&navigator.geolocation){navigator.geolocation.clearWatch(wsRouteWatchId);wsRouteWatchId=null}
}
async function openSchoolRoute(latitude,longitude){
 const lat=Number(latitude),lon=Number(longitude);if(!Number.isFinite(lat)||!Number.isFinite(lon)){alert("La destination ne possède pas de coordonnées GPS valides.");return}
 wsRouteDestination={latitude:lat,longitude:lon};wsRouteLastRequest=0;if(wsRouteLine&&wsRouteMap)wsRouteMap.removeLayer(wsRouteLine);wsRouteLine=null;
 const panel=wsEnsureRoutePanel();panel.classList.remove("hidden");
 const status=panel.querySelector("#wsRouteStatus"),distance=panel.querySelector("#wsRouteDistance");
 status.textContent="Chargement de la carte intégrée…";distance.textContent="En attente de votre position…";
 try{
  await wsLoadMapLibrary();
  if(!wsRouteMap){
   wsRouteMap=window.L.map("wsRouteMap",{zoomControl:true}).setView([lat,lon],14);
   wsRouteLayers.standard=window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors"});
   wsRouteLayers.satellite=window.L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Tiles © Esri"});
   wsRouteLayers.terrain=window.L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",{maxZoom:17,attribution:"© OpenTopoMap · © OpenStreetMap"});
   wsSetRouteLayer("standard");
   wsRouteDestinationMarker=window.L.marker([lat,lon],{icon:wsSchoolMapIcon()}).addTo(wsRouteMap).bindPopup("Destination");
  }
  wsRouteDestinationMarker.setLatLng([lat,lon]);wsRouteMap.invalidateSize();wsRouteMap.setView([lat,lon],14);
  if(wsRouteWatchId!==null&&navigator.geolocation)navigator.geolocation.clearWatch(wsRouteWatchId);
  if(!navigator.geolocation){status.textContent="La géolocalisation n’est pas disponible sur cet appareil.";return}
  status.textContent="Autorisez la localisation pour afficher votre position en direct.";
  wsRouteWatchId=navigator.geolocation.watchPosition(pos=>{
   const origin={latitude:pos.coords.latitude,longitude:pos.coords.longitude};
   if(!wsRouteCurrentMarker)wsRouteCurrentMarker=window.L.circleMarker([origin.latitude,origin.longitude],{radius:9,color:"#fff",weight:3,fillColor:"#1769a6",fillOpacity:1}).addTo(wsRouteMap).bindPopup("Votre position actuelle");
   else wsRouteCurrentMarker.setLatLng([origin.latitude,origin.longitude]);
   if(!wsRouteLine)wsRouteMap.fitBounds([[origin.latitude,origin.longitude],[lat,lon]],{padding:[35,35]});
   status.textContent="Position GPS en direct · précision estimée ±"+Math.round(pos.coords.accuracy||0)+" m.";
   wsUpdateRoute(origin);
  },err=>{
   status.textContent=err.code===1?"Autorisation refusée. Autorisez la localisation dans les réglages du navigateur pour afficher votre position.":"Position GPS indisponible. Vérifiez le GPS et réessayez.";
  },{enableHighAccuracy:true,timeout:30000,maximumAge:0});
 }catch(err){status.textContent=err.message||"Impossible d’afficher la carte. Vérifiez votre connexion Internet."}
}

const attendanceDay=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};

let attendanceRows=[],attendanceClasses=[];
const attTime=v=>v?new Date(v).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}):"—";
async function attParents(id,school){const {data}=await client.from("student_guardians").select("parent_user_id").eq("student_id",id).eq("school_id",school).eq("is_active",true);return [...new Set((data||[]).map(x=>x.parent_user_id))]}
async function attNotice(uid,school,title,message,ref){const {error}=await client.from("notifications").insert({user_id:uid,school_id:school,notification_type:"attendance",title,message,reference_id:ref||null});if(error)console.warn(error.message)}
async function loadAttendanceWorkspace(){
 const role=currentProfile.role,parent=role==="parent",teacher=role==="teacher",admin=["school_founder","school_director","school_staff"].includes(role),school=currentProfile.school_id,st=$("attendanceStatus");
 $("parentCommuteActions").classList.toggle("hidden",!parent);$("schoolAttendanceControls").classList.toggle("hidden",parent);$("attendanceReleaseSettings").classList.toggle("hidden",!admin);$("attendanceGlobalActions").classList.toggle("hidden",!admin&&!teacher);
 $("attendanceIntro").textContent=parent?"Départ du domicile et signalement d’absence. Le départ ne prouve pas l’arrivée à l’école.":"Confirmez les arrivées, suivez les absences et libérez les élèves.";
 if(parent){
  const {data:g,error}=await client.from("student_guardians").select("student_id,school_id").eq("parent_user_id",currentUser.id).eq("is_active",true);if(error){st.textContent=error.message;return}const ids=(g||[]).map(x=>x.student_id);if(!ids.length){$("parentCommuteChildren").textContent="Aucun enfant associé.";return}
  const [ss,ee,rr]=await Promise.all([client.from("students").select("id,first_name,last_name,student_number").in("id",ids),client.from("student_enrollments").select("student_id,school_id,classroom_id").in("student_id",ids).eq("status","active"),client.from("attendance_records").select("*").in("student_id",ids).eq("attendance_date",attendanceDay())]);if(ss.error||ee.error||rr.error){st.textContent=(ss.error||ee.error||rr.error).message;return}
  const rec=Object.fromEntries((rr.data||[]).map(x=>[x.student_id,x]));$("parentCommuteChildren").innerHTML=(ss.data||[]).map(x=>{const r=rec[x.id];return '<div class="rolebox"><b>'+escapeHtml(x.first_name+" "+x.last_name)+'</b><p class="sub">Arrivée : '+(r?.arrival_status||"à confirmer")+' · Départ maison : '+attTime(r?.home_departed_at)+' · Sortie : '+(r?.release_status||"non libéré")+'</p><button class="btn primary" data-home="'+x.id+'">Sorti de la maison</button> <button class="btn secondary" data-sick="'+x.id+'">Signaler maladie / absence</button></div>'}).join("");
  $("parentCommuteChildren").querySelectorAll("[data-home]").forEach(b=>b.onclick=async()=>{const e=ee.data.find(x=>x.student_id===b.dataset.home);const {error}=await client.from("attendance_records").upsert({school_id:e.school_id,student_id:e.student_id,classroom_id:e.classroom_id,attendance_date:attendanceDay(),home_departed_at:new Date().toISOString(),updated_by:currentUser.id},{onConflict:"student_id,attendance_date"});st.textContent=error?.message||"Départ du domicile enregistré. Arrivée à confirmer par l’école.";if(!error)loadAttendanceWorkspace()});
  $("parentCommuteChildren").querySelectorAll("[data-sick]").forEach(b=>b.onclick=async()=>{const reason=prompt("Motif ou état de santé :","Maladie");if(reason===null)return;const e=ee.data.find(x=>x.student_id===b.dataset.sick);const {data,error}=await client.from("attendance_records").upsert({school_id:e.school_id,student_id:e.student_id,classroom_id:e.classroom_id,attendance_date:attendanceDay(),arrival_status:"absent",absence_reason:reason||"Maladie signalée par le parent",updated_by:currentUser.id},{onConflict:"student_id,attendance_date"}).select("id").single();if(error){st.textContent=error.message;return}const {data:staff}=await client.from("profiles").select("user_id").eq("school_id",e.school_id).neq("role","parent").neq("role","webmaster_admin");for(const p of staff||[])await attNotice(p.user_id,e.school_id,"Absence signalée par un parent",reason||"Maladie signalée.",data.id);st.textContent="Signalement transmis à l’établissement.";loadAttendanceWorkspace()});
  $("attendanceHistoryRows").textContent="Départs et signalements horodatés.";return;
 }
 let cq=client.from("classrooms").select("id,name").eq("school_id",school).order("name");if(teacher){const {data:t}=await client.from("classroom_teachers").select("classroom_id").eq("teacher_user_id",currentUser.id);const ids=(t||[]).map(x=>x.classroom_id);cq=cq.in("id",ids.length?ids:["00000000-0000-0000-0000-000000000000"])}
 const {data:cs,error:ce}=await cq;if(ce){st.textContent=ce.message;return}attendanceClasses=cs||[];const sel=$("attendanceClassSelect"),old=sel.value;sel.innerHTML='<option value="">Toutes mes classes</option>'+attendanceClasses.map(c=>'<option value="'+c.id+'">'+escapeHtml(c.name)+'</option>').join("");if(attendanceClasses.some(c=>c.id===old))sel.value=old;
 const {data:en,error:ee}=await client.from("student_enrollments").select("student_id,school_id,classroom_id,students(id,first_name,last_name,student_number)").eq("school_id",school).eq("status","active").not("classroom_id","is",null);if(ee){st.textContent=ee.message;return}
 let list=(en||[]).filter(x=>attendanceClasses.some(c=>c.id===x.classroom_id));if(sel.value)list=list.filter(x=>x.classroom_id===sel.value);const ids=list.map(x=>x.student_id);if(!ids.length){$("attendanceRoster").innerHTML='<p class="empty">Aucun élève dans ces classes.</p>';return}
 const {data:rr,error:re}=await client.from("attendance_records").select("*").eq("school_id",school).eq("attendance_date",attendanceDay()).in("student_id",ids);if(re){st.textContent=re.message;return}const map=Object.fromEntries((rr||[]).map(x=>[x.student_id,x]));attendanceRows=list.map(x=>({...x,record:map[x.student_id]||null}));
 const present=attendanceRows.filter(x=>x.record?.arrival_status==="present").length,absent=attendanceRows.filter(x=>x.record?.arrival_status==="absent").length;$("attendanceCounters").innerHTML='<div class="metric"><span>Présents confirmés</span><strong>'+present+'</strong></div><div class="metric"><span>Absents signalés</span><strong>'+absent+'</strong></div><div class="metric"><span>À confirmer</span><strong>'+(ids.length-present-absent)+'</strong><small>Pas une absence confirmée</small></div>';$("attendanceReleaseMode").value=currentSchoolData.release_mode||"adult_handover";
 $("attendanceRoster").innerHTML=attendanceRows.map(x=>{const r=x.record,n=x.students||{},c=attendanceClasses.find(y=>y.id===x.classroom_id);return '<div class="studentrow" style="display:block"><b>'+escapeHtml(n.first_name+" "+n.last_name)+'</b><small>'+escapeHtml(c?.name||"")+' · '+(r?.arrival_status||"arrivée à confirmer")+' · départ maison '+attTime(r?.home_departed_at)+'</small><div class="profile-actions"><button class="btn secondary" data-present="'+x.student_id+'">Présent</button><button class="btn secondary" data-absent="'+x.student_id+'">Absent</button>'+(r?.release_status==="released"&&currentSchoolData.release_mode!=="autonomous"?'<button class="btn primary" data-handover="'+x.student_id+'">Confirmer remise à l’adulte</button>':'')+'</div></div>'}).join("");
 $("attendanceRoster").querySelectorAll("[data-present]").forEach(b=>b.onclick=()=>attMark(b.dataset.present,"present"));$("attendanceRoster").querySelectorAll("[data-absent]").forEach(b=>b.onclick=()=>attMark(b.dataset.absent,"absent"));$("attendanceRoster").querySelectorAll("[data-handover]").forEach(b=>b.onclick=async()=>{const adult=prompt("Nom de l’adulte autorisé :");if(adult?.trim())attRelease(b.dataset.handover,"handed_over",adult.trim())});$("attendanceHistoryRows").textContent=(rr||[]).length+" dossier(s) de présence aujourd’hui.";st.textContent=attendanceRows.length+" élève(s) chargés.";
}
async function attMark(id,state){const x=attendanceRows.find(y=>y.student_id===id);const {data,error}=await client.from("attendance_records").upsert({school_id:x.school_id,student_id:id,classroom_id:x.classroom_id,attendance_date:attendanceDay(),arrival_status:state,arrival_at:state==="present"?new Date().toISOString():null,absence_reason:state==="absent"?"Absence à vérifier avec la famille":null,updated_by:currentUser.id},{onConflict:"student_id,attendance_date"}).select("id").single();if(error){$("attendanceStatus").textContent=error.message;return}if(state==="absent")for(const u of await attParents(id,x.school_id))await attNotice(u,x.school_id,"Absence signalée","L’arrivée de votre enfant n’a pas été confirmée. Contactez l’établissement.",data.id);loadAttendanceWorkspace()}
async function attRelease(id,state,adult){const x=attendanceRows.find(y=>y.student_id===id);const {data,error}=await client.from("attendance_records").upsert({school_id:x.school_id,student_id:id,classroom_id:x.classroom_id,attendance_date:attendanceDay(),release_status:state,released_at:new Date().toISOString(),handover_to:adult||null,updated_by:currentUser.id},{onConflict:"student_id,attendance_date"}).select("id").single();if(error){$("attendanceStatus").textContent=error.message;return}for(const u of await attParents(id,x.school_id))await attNotice(u,x.school_id,state==="handed_over"?"Enfant remis à l’adulte":"Enfant prêt à être récupéré",state==="handed_over"?"Remis à "+adult+".":"En attente d’un parent ou adulte autorisé.",data.id);loadAttendanceWorkspace()}
$("attendanceRefresh")?.addEventListener("click",loadAttendanceWorkspace);$("attendanceClassSelect")?.addEventListener("change",loadAttendanceWorkspace);
$("saveAttendanceReleaseMode")?.addEventListener("click",async()=>{const mode=$("attendanceReleaseMode").value,{error}=await client.from("schools").update({release_mode:mode}).eq("id",currentProfile.school_id);$("attendanceReleaseModeMessage").textContent=error?"Erreur : "+error.message:"Règle enregistrée.";if(!error)currentSchoolData.release_mode=mode});
$("releaseAllStudents")?.addEventListener("click",async()=>{const mode=currentSchoolData.release_mode||"adult_handover";if(mode==="adult_handover"){const {data:released,error}=await client.from("attendance_records").upsert(attendanceRows.map(x=>({school_id:x.school_id,student_id:x.student_id,classroom_id:x.classroom_id,attendance_date:attendanceDay(),release_status:"released",released_at:new Date().toISOString(),updated_by:currentUser.id})),{onConflict:"student_id,attendance_date"}).select("id,student_id");if(error){$("attendanceStatus").textContent=error.message;return}for(const x of attendanceRows){const rec=(released||[]).find(r=>r.student_id===x.student_id);for(const u of await attParents(x.student_id,x.school_id))await attNotice(u,x.school_id,"Votre enfant est prêt à être récupéré","Il attend la remise à un adulte autorisé.",rec?.id)}$("attendanceStatus").textContent="Élèves en attente de remise. Confirmez chaque remise réelle.";loadAttendanceWorkspace()}else for(const x of attendanceRows)await attRelease(x.student_id,"released",null)});
async function attBulk(ill){const rows=attendanceRows.filter(x=>x.record?.arrival_status==="absent"&&(!ill||/malad|sant/i.test(x.record?.absence_reason||"")));let count=0;for(const x of rows)for(const u of await attParents(x.student_id,x.school_id)){const {error}=await client.from("notifications").insert({user_id:u,school_id:x.school_id,notification_type:"attendance_question",title:ill?"Prise de nouvelles":"Question concernant une absence",message:ill?"Comment va votre enfant ? Nous espérons qu’il se rétablit bien.":"Pourquoi votre enfant n'est-il pas arrivé à l’établissement aujourd’hui ?",reference_id:x.record.id});if(!error)count++}$("attendanceStatus").textContent=count+" message(s) envoyé(s)."}
$("messageAbsentGeneric")?.addEventListener("click",()=>attBulk(false));$("messageAbsentIllness")?.addEventListener("click",()=>attBulk(true));

async function loadWebmasterUserDirectory(search=""){
 const host=$("webmasterUserDirectoryRows"),status=$("webmasterUserDirectoryStatus");if(!host)return;
 host.innerHTML='<div class="empty">Chargement de l’annuaire…</div>';
 const {data,error}=await client.functions.invoke("password-reset-requests",{body:{action:"directory",search}});
 if(error||data?.error){host.innerHTML='<div class="error show">'+escapeHtml(data?.error||error.message)+'</div>';return}
 const users=data.users||[];if(status)status.textContent=users.length+" compte(s) correspondant(s).";
 if(!users.length){host.innerHTML='<div class="empty">Aucun utilisateur trouvé.</div>';return}
 host.innerHTML="";
 users.forEach(user=>{
  const row=document.createElement("article");row.className="personnel-agent-row";
  const name=[user.first_name,user.last_name].filter(Boolean).join(" ")||user.display_name||"Utilisateur";
  const school=user.schools?.name||"Administration globale";
  const roleLabel=({webmaster_admin:"Webmaster",school_founder:"Fondatrice / Fondateur",school_director:"Directeur / Directrice",school_staff:"Personnel administratif",teacher:"Enseignant",parent:"Parent"})[user.role]||user.role||"Fonction non renseignée";
  const functionLabel=user.position_title||roleLabel;
  row.innerHTML='<div class="personnel-agent-main"><strong>'+escapeHtml(name)+'</strong><small>'+escapeHtml(functionLabel)+' · '+escapeHtml(school)+'</small><small>'+escapeHtml(user.phone||"Téléphone non renseigné")+'</small></div><div class="profile-actions"><button type="button" class="btn secondary" data-view-profile>Voir le profil</button></div><div class="sub" data-reset-status role="status"></div>';
  row.querySelector("[data-view-profile]").addEventListener("click",()=>{
   const detail=document.createElement("div");detail.className="rolebox";
   detail.innerHTML='<h3>'+escapeHtml(name)+'</h3><p><b>Fonction :</b> '+escapeHtml(functionLabel)+'</p><p><b>Rôle technique :</b> '+escapeHtml(user.role||"Non renseigné")+'</p><p><b>Établissement :</b> '+escapeHtml(school)+'</p><p><b>Téléphone :</b> '+escapeHtml(user.phone||"Non renseigné")+'</p><p><b>Compte créé :</b> '+(user.created_at?new Date(user.created_at).toLocaleDateString("fr-FR"):"Non renseigné")+'</p>';
   const old=host.querySelector(".webmaster-directory-profile");old?.remove();detail.classList.add("webmaster-directory-profile");row.after(detail);
  });
  const resettable=user.role!=="webmaster_admin";
  if(resettable){
   const actions=row.querySelector(".profile-actions"),reset=document.createElement("button");reset.type="button";reset.className="btn primary";reset.textContent="Réinitialiser le mot de passe";
   reset.addEventListener("click",async()=>{
    if(!confirm("Générer un code temporaire pour "+name+" ? Tout ancien code non utilisé sera invalidé."))return;
    reset.disabled=true;reset.textContent="Génération…";const status=row.querySelector("[data-reset-status]");
    try{
     const {data:result,error:fnError}=await client.functions.invoke("password-reset-requests",{body:{action:"generate-staff-temporary-code",target_user_id:user.user_id}});
     if(fnError||result?.error)throw new Error(result?.error||fnError.message);
     status.replaceChildren();const label=document.createElement("strong");label.textContent="Mot de passe réinitialisé. Communiquez au titulaire le mot de passe initial officiel : il devra le remplacer dès sa prochaine connexion.";status.append(label);status.style.fontWeight="800";reset.textContent="Réinitialisé · changement obligatoire";
    }catch(err){status.textContent="Échec : "+err.message;reset.disabled=false;reset.textContent="Réessayer";}
   });
   actions.append(reset);
  }
  host.append(row);
 });
}
$("webmasterUserDirectorySearch")?.addEventListener("input",()=>{clearTimeout(window.__ws241DirectorySearch);window.__ws241DirectorySearch=setTimeout(()=>loadWebmasterUserDirectory($("webmasterUserDirectorySearch").value.trim()),250)});
async function loadPasswordResetRequests(){
 const box=$("passwordResetRequestsList");if(!box)return;box.innerHTML='<div class="empty">Chargement des demandes…</div>';
 const {data,error:fnError}=await client.functions.invoke("password-reset-requests",{body:{action:"list"}});
 if(fnError||data?.error){box.innerHTML='<div class="error show">Chargement impossible : '+escapeHtml(data?.error||fnError.message)+'</div>';return}
 const rows=data?.requests||[];if(!rows.length){box.innerHTML='<div class="empty">Aucune demande de réinitialisation.</div>';return}
 box.innerHTML="";
 rows.forEach(r=>{
  const card=document.createElement("div");card.className="rolebox";
  const date=new Date(r.created_at).toLocaleString("fr-FR"),codeRow=(r.password_reset_codes||[]).slice().sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0))[0],used=!!codeRow?.used_at,completed=!!codeRow?.completed_at,expired=!!codeRow&&new Date(codeRow.expires_at).getTime()<=Date.now()&&!used,failed=Number(codeRow?.attempts||0)>=5;
  const state=completed?"Mot de passe changé":used?"Code utilisé · mot de passe à définir":failed?"Échec · code bloqué":codeRow?.invalidated_at?"Code invalidé":expired?"Code expiré":codeRow?"Code en attente d’utilisation":"Demande en attente";
  card.innerHTML='<div class="dashhead"><div><h3>'+escapeHtml(r.schools?.name||"Établissement")+'</h3><p>'+escapeHtml(r.requester_name)+' · '+escapeHtml(r.requester_phone||"Sans téléphone")+'</p></div><span class="tag">'+state+'</span></div><p>Demande reçue le '+date+'</p><div class="profile-actions"></div><div class="sub" role="status"></div>';
  const stateTag=card.querySelector(".tag");
  if(completed){stateTag.style.color="#14764b";stateTag.style.background="#e7f5ed"}
  else if(failed||expired||codeRow?.invalidated_at){stateTag.style.color="#b42318";stateTag.style.background="#fef0ef"}
  else{stateTag.style.color="#8a6500";stateTag.style.background="#fff7db"}
  const actions=card.querySelector(".profile-actions"),msg=card.querySelector('[role="status"]');
  const b=document.createElement("button");b.className="btn primary";b.type="button";b.textContent="Générer un code de 24 heures";
  b.addEventListener("click",async()=>{
   if(!confirm("Générer un nouveau code temporaire pour "+r.requester_name+" ? Tout ancien code sera invalidé."))return;
   b.disabled=true;b.textContent="Génération…";
   try{const {data:result,error}=await client.functions.invoke("password-reset-requests",{body:{action:"generate-temporary-code",request_id:r.id}});
    if(error||result?.error)throw new Error(result?.error||error.message);
    msg.innerHTML="";
    const label=document.createElement("strong");label.textContent="Mot de passe réinitialisé. Communiquez le mot de passe initial officiel au titulaire : il ne pourra l'utiliser qu'une fois, puis devra choisir son mot de passe personnel.";
    const messenger=document.createElement("button");messenger.type="button";messenger.className="btn secondary";messenger.textContent="Ouvrir la messagerie";
    messenger.addEventListener("click",()=>{document.querySelector('#drawerMenu [data-page="messaging-hub"]')?.click();setTimeout(()=>document.getElementById("openPlatformMessaging")?.click(),250);});
    msg.append(label,document.createTextNode(" "),messenger);
    const currentStateTag=card.querySelector(".tag");if(currentStateTag){currentStateTag.textContent="Réinitialisé · changement obligatoire";currentStateTag.style.color="#14764b";currentStateTag.style.background="#e7f5ed";}
    msg.style.fontWeight="800";b.textContent="Mot de passe réinitialisé";
   }catch(err){msg.textContent="Échec : "+err.message;b.disabled=false;b.textContent="Réessayer";}
  });
  actions.append(b);box.append(card);
 });
}
async function loadSupportRequests(){
 const box=$("supportRequestsList");if(!box)return;box.innerHTML='<div class="empty">Chargement des demandes…</div>';
 const {data,error:err}=await client.from("support_requests").select("id,school_id,requester_name,requester_email,requester_phone,description,fee_cfa,tip_cfa,status,created_at,schools(name,latitude,longitude)").eq("request_type","support").order("created_at",{ascending:false}).limit(50);
 if(err){box.innerHTML='<div class="error show">Chargement impossible : '+escapeHtml(err.message)+'</div>';return}
 if(!data||!data.length){box.innerHTML='<div class="empty">Aucune demande de dépannage reçue.</div>';return}
 box.innerHTML="";data.forEach(r=>{const card=document.createElement("div");card.className="rolebox";const date=new Date(r.created_at).toLocaleString("fr-FR");const state=({new:"Nouvelle",accepted:"Prise en charge",en_route:"Technicien en route",arrived:"Technicien arrivé",completed:"Terminée",cancelled:"Annulée"})[r.status]||r.status;
 card.innerHTML='<div class="dashhead"><div><h3>'+escapeHtml(r.schools&&r.schools.name||"Établissement")+'</h3><p>'+escapeHtml(r.requester_name)+' · '+escapeHtml(r.requester_email)+' · '+escapeHtml(r.requester_phone||"Sans téléphone")+'</p></div><span class="tag">'+state+'</span></div><p>'+escapeHtml(r.description||"Demande de dépannage")+'</p><p><b>Dépannage inclus dans l’abonnement de 25 000 FCFA/mois</b> · Pourboire facultatif proposé : '+new Intl.NumberFormat("fr-FR").format(r.tip_cfa||0)+' FCFA (maximum 2 000) · '+date+'</p><div class="profile-actions"></div><div class="sub" role="status"></div>';
 const actions=card.querySelector(".profile-actions"),msg=card.querySelector('[role="status"]');
 if(r.schools&&r.schools.latitude!=null&&r.schools.longitude!=null){const map=document.createElement("button");map.className="btn secondary";map.type="button";map.textContent="Suivre l’itinéraire";map.addEventListener("click",()=>openSchoolRoute(r.schools.latitude,r.schools.longitude));actions.append(map)}
 const buttons={new:[["Prendre en charge","accepted"]],accepted:[["Je pars / technicien en route","en_route"]],en_route:[["Je suis arrivé — OK","arrived"]],arrived:[["Terminer l’intervention","completed"]]};
 (buttons[r.status]||[]).forEach(pair=>{const b=document.createElement("button");b.className="btn primary";b.type="button";b.textContent=pair[0];b.addEventListener("click",()=>setSupportStatus(r.id,pair[1],msg));actions.append(b)});box.append(card);
 });
}
$("useTemporaryCode")?.addEventListener("change",e=>{const enabled=e.target.checked,label=$("passwordFieldLabel"),input=$("password");if(label)label.textContent=enabled?"Code temporaire":"Mot de passe";if(input){input.placeholder=enabled?"Saisis le code transmis par l’auditeur":"Votre mot de passe ou code temporaire";input.autocomplete=enabled?"one-time-code":"current-password";input.autocapitalize="characters";}});
$("refreshWebmasterUserDirectory")?.addEventListener("click",()=>loadWebmasterUserDirectory($("webmasterUserDirectorySearch")?.value||""));
async function loadWebmasterNotifications(){await refreshNotificationBell();return;
 if(!currentUser)return;const box=$("webmasterNotifications");const {data,error:err}=await client.from("notifications").select("id,title,message,created_at,read_at").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(8);
 if(err){box.textContent="Les notifications ne sont pas disponibles pour le moment.";return}
 box.innerHTML=(data||[]).map(n=>'<div class="note"><b>'+escapeHtml(n.title)+'</b><br>'+escapeHtml(n.message)+'<br><small>'+new Date(n.created_at).toLocaleString("fr-FR")+'</small></div>').join("")||"Aucune nouvelle notification.";
 const unread=(data||[]).filter(n=>!n.read_at).map(n=>n.id);if(unread.length)await client.from("notifications").update({read_at:new Date().toISOString()}).in("id",unread);
}
let webmasterNotificationChannel=null;
function subscribeWebmasterNotifications(){return;}
function subscribeWebmasterSupport(){
 if(webmasterSupportChannel)client.removeChannel(webmasterSupportChannel);
 webmasterSupportChannel=client.channel("webmaster-support-live").on("postgres_changes",{event:"*",schema:"public",table:"support_requests"},()=>{loadSupportRequests();loadPasswordResetRequests()}).subscribe();
}
$("refreshSupportRequests").addEventListener("click",()=>{loadSupportRequests();loadPasswordResetRequests()});
$("refreshWebmasterUserDirectory")?.addEventListener("click",()=>loadWebmasterUserDirectory($("webmasterUserDirectorySearch")?.value||""));

async function loadSchools(){const {data,error:err}=await client.from("schools").select("id,name,school_code").eq("status","active").order("name");if(err){console.warn("Chargement des établissements:",err.message);return}const forgot=$("forgotSchool");if(forgot)forgot.innerHTML='<option value="">Choisir un établissement</option>';(data||[]).forEach(s=>{if(forgot){const fo=document.createElement("option");fo.value=s.id;fo.textContent=s.name;forgot.append(fo)}});const requestedSchool=new URLSearchParams(location.search).get("school");if(requestedSchool&&(data||[]).some(s=>s.id===requestedSchool)&&forgot)forgot.value=requestedSchool}
async function showSchoolEntryIntro(profile,school){
 const root=$("schoolEntryIntro"),cover=$("schoolEntryCover"),logo=$("schoolEntryLogo"),name=$("schoolEntryName");
 if(!root||!school)return;
 const schoolLogo=school.logo_url||"./app-icon.svg";
 // Le même logo est présenté au premier plan et en arrière-plan flouté.
 if(cover){
  cover.style.backgroundImage="url('"+schoolLogo.replace(/['"\\\\]/g,"\\\\$&")+"')";
  cover.style.backgroundSize="cover";
  cover.style.backgroundPosition="center";
  cover.style.filter="blur(18px)";
 }
 if(logo){logo.src=schoolLogo;logo.alt="Logo de "+(school.name||"l’établissement");}
 if(name)name.textContent=school.name||"Votre établissement";
 root.classList.remove("hidden");
 await new Promise(resolve=>setTimeout(resolve,5000));
 root.classList.add("hidden");
}
function getDailyKnowledgeFact(){
 const facts=[
  "Gabon — La province de l’Estuaire porte le code G1 ; sa capitale provinciale est Libreville.",
  "Gabon — Le Haut-Ogooué porte le code G2 ; Franceville en est le chef-lieu.",
  "Gabon — Le Moyen-Ogooué porte le code G3 ; Lambaréné en est le chef-lieu.",
  "Gabon — La Ngounié porte le code G4 ; Mouila en est le chef-lieu.",
  "Gabon — La Nyanga porte le code G5 ; Tchibanga en est le chef-lieu.",
  "Gabon — L’Ogooué-Ivindo porte le code G6 ; Makokou en est le chef-lieu.",
  "Gabon — L’Ogooué-Lolo porte le code G7 ; Koulamoutou en est le chef-lieu.",
  "Gabon — L’Ogooué-Maritime porte le code G8 ; Port-Gentil en est le chef-lieu.",
  "Gabon — Le Woleu-Ntem porte le code G9 ; Oyem en est le chef-lieu.",
  "Le Gabon est situé en Afrique centrale et sa capitale est Libreville.",
  "L’équateur traverse le territoire gabonais.",
  "La forêt du bassin du Congo est le deuxième grand massif forestier tropical du monde après l’Amazonie.",
  "Le système solaire compte huit planètes reconnues.",
  "L’eau pure gèle à 0 °C et bout à environ 100 °C au niveau de la mer.",
  "La lumière du Soleil met environ huit minutes et vingt secondes à atteindre la Terre.",
  "Les abeilles communiquent notamment par une danse qui indique la direction et la distance d’une source de nourriture.",
  "Le cœur humain est un muscle qui propulse le sang dans tout l’organisme.",
  "Les océans couvrent environ 71 % de la surface de la Terre.",
  "La biodiversité désigne la variété des êtres vivants, de leurs gènes et de leurs écosystèmes.",
  "Un adulte humain possède généralement 206 os."
 ];
 const now=new Date(),start=new Date(now.getFullYear(),0,0),day=Math.floor((now-start)/86400000);
 return facts[((day%facts.length)+facts.length)%facts.length];
}
async function showWelcome(profile,school){const first=(profile.first_name||((profile.display_name||"").trim().split(/\s+/)[0])||"").trim();const civility=profile.civility||({male:"monsieur",female:"madame",other:"bonjour",undisclosed:"bonjour"})[profile.gender]||"";const greeting=civility?("Bonjour "+(civility==="bonjour"?"":civility+" ")+first+" !"):("Bienvenue"+(first?" "+first:"")+" !");$("welcomeGreeting").textContent=greeting;$("welcomeSchool").textContent=school?.name||"Web School 241";$("welcomeMotto").textContent=school?.motto||"Suivi, rigueur et discipline";$("welcomeParent").classList.add("hidden");if(profile.role==="parent"){
  let links=[];
  try{const {data}=await client.from("student_guardians").select("relationship,students(first_name,last_name)").eq("parent_user_id",currentUser.id).eq("school_id",school?.id||profile.school_id).eq("is_active",true);links=data||[]}catch(err){console.warn("Lien parent-enfant non chargé pour le message de bienvenue",err?.message)}
  const children=[...new Set(links.map(x=>[x.students?.first_name,x.students?.last_name].filter(Boolean).join(" ").trim()).filter(Boolean))];
  const relation=String(links[0]?.relationship||"").toLowerCase();
  const isMother=/m[eè]re|mother|maman|tutrice|guardian_female/.test(relation)||profile.gender==="female";
  $("welcomeParent").textContent=(isMother?"Maman de ":"Papa de ")+(children.join(", ")||"votre enfant");
  $("welcomeParent").classList.remove("hidden")
}const logo=school?.logo_url||(profile.role==="webmaster_admin"?(platformLogoUrl||platformOpeningImageUrl):null);$("welcomeLogo").style.borderRadius="50%";$("welcomeLogo").style.objectFit="contain";$("welcomeLogo").alt=school?.name?"Logo de "+school.name:"Logo officiel Web School 241";if(logo){$("welcomeLogo").src=logo;$("welcomeLogo").classList.remove("hidden");$("welcomeLogoFallback").classList.add("hidden")}else{$("welcomeLogo").removeAttribute("src");$("welcomeLogo").classList.add("hidden");$("welcomeLogoFallback").classList.remove("hidden")}const welcomeAvatar=$("welcomeAvatar");if(welcomeAvatar){if(profile.avatar_url){welcomeAvatar.src=profile.avatar_url;welcomeAvatar.classList.remove("hidden")}else{welcomeAvatar.removeAttribute("src");welcomeAvatar.classList.add("hidden")}}const factNode=$("welcomeKnowledgeFact");if(factNode)factNode.textContent=getDailyKnowledgeFact();const root=$("welcomeScreen");const newYearWelcome=window.wsFx?.mode?.()==="newyear";root.classList.toggle("ws-newyear-welcome",newYearWelcome);let newYearTitle=$("welcomeNewYearTitle");if(newYearWelcome){if(!newYearTitle){newYearTitle=document.createElement("div");newYearTitle.id="welcomeNewYearTitle";newYearTitle.className="welcome-newyear-title";newYearTitle.setAttribute("aria-label","Bonne année 2027");newYearTitle.textContent="🎆 BONNE ANNÉE 2027 🎆";$("welcomeGreeting")?.insertAdjacentElement("afterend",newYearTitle)}}else newYearTitle?.remove();root.classList.remove("hidden","leaving");await new Promise(resolve=>setTimeout(resolve,5000));root.classList.add("leaving");await new Promise(resolve=>setTimeout(resolve,750));root.classList.add("hidden");}
async function removeWhiteBackground(file){const decoded=await decodeImageForCompression(file);try{const scale=Math.min(1,1200/Math.max(decoded.width,decoded.height));const w=Math.max(1,Math.round(decoded.width*scale)),h=Math.max(1,Math.round(decoded.height*scale));const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw new Error("Préparation du logo impossible.");ctx.drawImage(decoded.image,0,0,w,h);const image=ctx.getImageData(0,0,w,h),d=image.data,total=w*h,seen=new Uint8Array(total),queue=new Int32Array(total);let head=0,tail=0;const add=(i)=>{if(i>=0&&i<total&&!seen[i]){const p=i*4;if(d[p]>218&&d[p+1]>218&&d[p+2]>218){seen[i]=1;queue[tail++]=i}}};for(let x=0;x<w;x++){add(x);add((h-1)*w+x)}for(let y=0;y<h;y++){add(y*w);add(y*w+w-1)}while(head<tail){const i=queue[head++],x=i%w,y=(i/w)|0;d[i*4+3]=0;if(x>0)add(i-1);if(x<w-1)add(i+1);if(y>0)add(i-w);if(y<h-1)add(i+w)}ctx.putImageData(image,0,0);for(const quality of [.84,.74,.64,.54]){const blob=await canvasToWebP(canvas,quality);if(blob.size<=850000)return blob}throw new Error("Logo trop lourd après compression. Choisis une autre image.")}finally{decoded.close()}}
let globalPresenceChannel=null,schoolPresenceChannel=null,webmasterPresenceTotalProfiles=null;
function updateWebmasterPresenceCounts(){
 if(currentProfile?.role!=="webmaster_admin")return;
 const state=globalPresenceChannel?.presenceState?.()||{};
 const onlineIds=new Set(Object.values(state).flat().map(p=>p?.userId).filter(Boolean));
 const online=onlineIds.size;
 const onlineNode=$("webmasterOnlineCount"),offlineNode=$("webmasterOfflineCount"),status=$("webmasterPresenceStatus");
 if(onlineNode)onlineNode.textContent=online.toLocaleString("fr-FR");
 if(offlineNode)offlineNode.textContent=webmasterPresenceTotalProfiles===null?"—":Math.max(0,webmasterPresenceTotalProfiles-online).toLocaleString("fr-FR");
 if(status)status.textContent=webmasterPresenceTotalProfiles===null?"Présence en direct. Total des comptes en attente de chargement.":"Mise à jour automatique · "+webmasterPresenceTotalProfiles.toLocaleString("fr-FR")+" compte(s) enregistré(s).";
}
function updateSchoolPresence(){
 const node=$("wsSchoolPresence");if(!node||!schoolPresenceChannel)return;
 const state=schoolPresenceChannel.presenceState?.()||{};
 const people=Object.values(state).flat().filter(p=>p?.userId);
 const unique=[...new Map(people.map(p=>[p.userId,p])).values()];
 const count=$("wsSchoolPresenceCount"),list=$("wsSchoolPresenceList"),status=$("wsSchoolPresenceStatus");
 if(count)count.textContent=String(unique.length);
 if(list)list.innerHTML=unique.map(p=>'<span class="ws-presence-person"><i class="ws-presence-dot"></i>'+escapeHtml(p.displayName||"Membre de l’établissement")+' · '+escapeHtml(roleName(p.role||"school_staff"))+'</span>').join("")||'<span class="sub">Aucun autre membre connecté pour le moment.</span>';
 if(status)status.textContent="Présence en direct · "+unique.length+" compte(s) connecté(s) dans cet établissement.";
}
function ensureSchoolPresencePanel(){
 const roles=["school_founder","school_director","school_auditor","auditor","auditeur","auditrice"];
 if(!roles.includes(currentProfile?.role))return;
 const section=$("memberView");if(!section||$("wsSchoolPresence"))return;
 const head=section.querySelector(":scope > .dashhead");
 if(!head)return;
 const panel=document.createElement("div");panel.id="wsSchoolPresence";
 panel.innerHTML='<strong>Présence de l’établissement</strong><div><span class="ws-presence-dot"></span><b id="wsSchoolPresenceCount">—</b> personne(s) en ligne</div><div id="wsSchoolPresenceList" class="ws-presence-list"></div><small id="wsSchoolPresenceStatus" class="sub">Connexion au suivi en direct…</small>';
 head.insertAdjacentElement("afterend",panel);
}
function startWebSchoolGlobalPresence(user){
 if(globalPresenceChannel){client.removeChannel(globalPresenceChannel);globalPresenceChannel=null}
 if(schoolPresenceChannel){client.removeChannel(schoolPresenceChannel);schoolPresenceChannel=null}
 const isWebmaster=currentProfile?.role==="webmaster_admin";
 const schoolId=currentProfile?.school_id||null;
 const channel=client.channel("webschool241-global-presence",{config:{private:true}});
 if(isWebmaster)channel.on("presence",{event:"sync"},updateWebmasterPresenceCounts);
 globalPresenceChannel=channel;
 channel.subscribe(async status=>{
  if(status==="SUBSCRIBED"){
   try{
    await channel.track({userId:user.id,schoolId,role:currentProfile?.role||"",displayName:currentProfile?.display_name||"",onlineAt:new Date().toISOString()});
    if(isWebmaster)updateWebmasterPresenceCounts();
   }catch(err){console.warn("Suivi de présence globale indisponible:",err?.message||err);const node=$("webmasterPresenceStatus");if(isWebmaster&&node)node.textContent="Suivi de présence indisponible pour le moment."}
  }else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED"){
   const node=$("webmasterPresenceStatus");if(isWebmaster&&node)node.textContent="Connexion au suivi de présence interrompue.";
  }
 });
 if(!schoolId||isWebmaster)return;
 ensureSchoolPresencePanel();
 const schoolChannel=client.channel("webschool241-school-presence:"+schoolId,{config:{private:true}});
 schoolChannel.on("presence",{event:"sync"},updateSchoolPresence);
 schoolPresenceChannel=schoolChannel;
 schoolChannel.subscribe(async status=>{
  const statusNode=$("wsSchoolPresenceStatus");
  if(status==="SUBSCRIBED"){
   try{await schoolChannel.track({userId:user.id,schoolId,role:currentProfile?.role||"",displayName:currentProfile?.display_name||"",onlineAt:new Date().toISOString()});updateSchoolPresence()}
   catch(err){console.warn("Présence de l’établissement indisponible:",err?.message||err);if(statusNode)statusNode.textContent="Suivi en direct indisponible pour le moment."}
  }else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED"){
   if(statusNode)statusNode.textContent="Connexion au suivi en direct interrompue.";
  }
 });
}

async function syncAssistantAvailability(){
 const bubble=document.getElementById("wsAssistantBubble"),panel=document.getElementById("wsAssistantPanel");
 if(!bubble||!panel)return;
 const isWebmaster=currentProfile?.role==="webmaster_admin"&&!currentProfile?.school_id;
 let enabled=isWebmaster;
 if(!isWebmaster&&currentProfile?.school_id){
  const {data,error}=await client.from("schools").select("ai_enabled").eq("id",currentProfile.school_id).maybeSingle();
  enabled=!error&&data?.ai_enabled===true;
  if(data&&currentSchoolData)currentSchoolData.ai_enabled=data.ai_enabled;
 }
 bubble.classList.toggle("hidden",!enabled);
 if(!enabled){panel.hidden=true;bubble.setAttribute("aria-expanded","false");return}
 const title=document.getElementById("wsAssistantTitle");
 if(title)title.textContent=isWebmaster?"Assistant IA Webmaster":"Assistant Web School 241";
 if(typeof window.__ws241AiChatSetMode==="function")window.__ws241AiChatSetMode(isWebmaster);
 const intro=panel.querySelector("p");
 if(intro)intro.textContent=isWebmaster?"Espace IA du Webmaster : assistant destiné à accompagner le pilotage général de Web School 241. Le contrôle d’accès de chaque établissement se trouve dans sa fiche.":"Assistant de votre établissement : son accès est géré par le Webmaster.";
}
async function wsSessionTask(label,task){
 try{return await task()}catch(err){console.warn("[Web School 241] "+label+" indisponible :",err?.message||err);return null}
}
function ensureAgentAlmadaPanel(){let p=$("agentAlmadaPanel");if(p)return p;p=document.createElement("section");p.id="agentAlmadaPanel";p.className="panel hidden";p.dataset.navPage="almada";p.innerHTML='<div class="eyebrow">Centre d’aide des agents</div><h2>Almada</h2><p class="sub">Recherchez une aide par code d’erreur ou par tâche.</p><input id="agentAlmadaSearch" type="search" placeholder="Connexion, GPS, établissement, erreur 500…"><div id="agentAlmadaResults" class="webmaster-map-list"></div><section class="rolebox"><h3>Demander l’aide du Webmaster</h3><textarea id="agentAlmadaRequest" rows="3" placeholder="Décrivez votre difficulté"></textarea><button id="agentAlmadaSend" class="btn primary" type="button">Envoyer</button><p id="agentAlmadaStatus" class="sub"></p></section>';$("memberView")?.append(p);return p}
const agentHelp=[["Connexion impossible","connexion mot de passe identifiant","Vérifiez votre identifiant et votre mot de passe. Si le contrat est en attente, contactez le Webmaster."],["Établissement introuvable","école établissement recherche","Recherchez par nom ou code. Vérifiez que l’établissement est bien enregistré."],["Coordonnées GPS absentes","gps carte latitude longitude","La carte utilise les coordonnées GPS renseignées dans la fiche établissement."],["Commission commerciale","commission apport confirmé","La commission de 10 000 FCFA est due uniquement après confirmation de l’apport. Une affectation d’assistance n’est pas un apport."],["Erreur 500","500 serveur edge function","Actualisez la page. Si l’erreur persiste, transmettez le code et l’action au Webmaster."]];
function loadAgentAlmada(){ensureAgentAlmadaPanel();const input=$("agentAlmadaSearch"),out=$("agentAlmadaResults");const render=()=>{const q=(input?.value||"").toLocaleLowerCase("fr");const rows=q.length<2?[]:agentHelp.filter(x=>(x.join(" ")).toLocaleLowerCase("fr").includes(q));out.innerHTML=rows.map(x=>'<article class="webmaster-map-school"><div><strong>'+escapeHtml(x[0])+'</strong><small>'+escapeHtml(x[2])+'</small></div></article>').join("")||'<div class="empty">'+(q.length<2?"Saisissez au moins deux caractères.":"Aucun article trouvé. Envoyez une demande au Webmaster.")+'</div>'};if(input&&!input.dataset.bound){input.dataset.bound="1";input.addEventListener("input",render)}render();const send=$("agentAlmadaSend");if(send&&!send.dataset.bound){send.dataset.bound="1";send.onclick=async()=>{const msg=$("agentAlmadaRequest").value.trim(),status=$("agentAlmadaStatus");if(!msg){status.textContent="Décrivez votre difficulté.";return}send.disabled=true;try{const {data,error}=await client.functions.invoke("manage-commercial-agent",{body:{action:"support-request",message:msg}});if(error||data?.error)throw error||new Error(data.error);status.textContent=data.message||"Demande envoyée au Webmaster.";$("agentAlmadaRequest").value=""}catch(e){status.textContent="Envoi indisponible : "+e.message}finally{send.disabled=false}}}}
async function loadAgentDashboard(){const host=$("agentSchoolsMap");if(!host)return;try{const {data,error}=await client.functions.invoke("manage-commercial-agent",{body:{action:"agent-dashboard"}});if(error||data?.error)throw error||new Error(data.error);await wsLoadMapLibrary();if(window.__ws241AgentMap)window.__ws241AgentMap.remove();const map=window.L.map(host).setView([0.42,9.45],6);window.__ws241AgentMap=map;window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);const schools=data.schools||[],own=new Set((data.origins||[]).map(x=>x.school_id)),located=schools.filter(x=>x.latitude!=null&&x.longitude!=null);located.forEach(x=>window.L.circleMarker([+x.latitude,+x.longitude],{radius:8,color:own.has(x.id)?"#138a45":"#c62828",fillColor:own.has(x.id)?"#20b85a":"#ef4444",fillOpacity:.9}).addTo(map).bindPopup(escapeHtml(x.name)+(own.has(x.id)?" · Votre apport":" · Autre établissement")));if(located.length)map.fitBounds(window.L.latLngBounds(located.map(x=>[+x.latitude,+x.longitude])).pad(.15));$("agentMapRecenter")?.addEventListener("click",()=>located.length?map.fitBounds(window.L.latLngBounds(located.map(x=>[+x.latitude,+x.longitude])).pad(.15)):map.setView([0.42,9.45],6));const confirmed=(data.origins||[]).filter(x=>x.origin_status==="confirmed").length,paid=(data.origins||[]).filter(x=>x.origin_status==="confirmed"&&x.commission_status==="paid").length;$("agentCommissionTotal").textContent=(confirmed*10000).toLocaleString("fr-FR")+" FCFA";$("agentCommissionStatus").textContent=confirmed+" apport(s) confirmé(s) · "+paid+" commission(s) payée(s) · "+(data.origins||[]).filter(x=>x.origin_status==="pending").length+" en attente. Une confirmation du Webmaster est nécessaire.";const search=$("agentOriginSearch"),results=$("agentOriginResults"),declared=new Set((data.origins||[]).map(x=>x.school_id));const renderOrigins=()=>{const q=(search?.value||"").trim().toLocaleLowerCase("fr"),matches=q.length<2?[]:schools.filter(x=>!declared.has(x.id)&&(x.name+" "+(x.school_code||"")).toLocaleLowerCase("fr").includes(q)).slice(0,12);results.innerHTML=matches.map(x=>'<article class="webmaster-map-school"><div><strong>'+escapeHtml(x.name)+'</strong><small>'+escapeHtml(x.school_code||"")+'</small></div><button type="button" class="btn secondary" data-agent-origin="'+escapeHtml(x.id)+'">Déclarer</button></article>').join("")||'<div class="empty">Saisissez au moins deux caractères pour rechercher un établissement non encore déclaré.</div>'};if(search&&!search.dataset.bound){search.dataset.bound="1";search.addEventListener("input",renderOrigins)}if(results&&!results.dataset.bound){results.dataset.bound="1";results.addEventListener("click",async ev=>{const b=ev.target.closest("[data-agent-origin]");if(!b)return;b.disabled=true;try{const {data:reply,error:callError}=await client.functions.invoke("manage-commercial-agent",{body:{action:"register-school-origin",school_id:b.dataset.agentOrigin}});if(callError||reply?.error)throw callError||new Error(reply.error);$("agentOriginStatus").textContent=reply.message||"Déclaration transmise.";await loadAgentDashboard()}catch(err){let detail=err?.message||"Déclaration impossible.";try{const response=err?.context;if(response&&typeof response.clone==="function"){const payload=await response.clone().json();if(payload?.error)detail=payload.error;}}catch(_parseError){}$("agentOriginStatus").textContent=detail;b.disabled=false}})}renderOrigins();}catch(e){host.innerHTML='<div class="empty">Carte indisponible : '+escapeHtml(e.message||"erreur")+'</div>'}}
async function renderCommercialAgentPortal(profile,user){
 const {data,error:agentSessionError}=await client.functions.invoke("manage-commercial-agent",{body:{action:"agent-session"}});
 if(agentSessionError||data?.error||!data?.success){
  show("loginView");
  error("loginError",data?.error||agentSessionError?.message||"Espace agent indisponible. Contacte le Webmaster.");
  return;
 }
 const agent=data.agent||{},assignments=Array.isArray(data.assignments)?data.assignments:[];
 agentPlatformCoverUrl=data.platform_cover_url||"";
 const fullName=[agent.first_name,agent.last_name].filter(Boolean).join(" ")||profile.display_name||"Agent";
 const statusLabel=agent.account_status==="active"&&agent.contract_status==="accepted"?"Compte actif":agent.account_status==="pending_contract"?"Contrat en attente":agent.account_status==="paused"?"Compte en pause":"Statut à vérifier";
 const assignmentsHtml=assignments.length?assignments.map(item=>'<article class="detailitem"><strong>'+escapeHtml(item.school?.name||"Établissement")+'</strong><div class="sub">'+escapeHtml(item.assignment_reason||"Mission d’assistance")+'</div></article>').join(""):'<div class="empty">Aucun établissement ne vous est actuellement affecté. Le Webmaster pourra vous attribuer une mission.</div>';
 $("memberTitle").textContent="Bienvenue, "+fullName;
 $("memberDescription").textContent="Espace agent commercial · "+(agent.matricule||agent.agent_code||"Matricule en attente");
 let panel=$("commercialAgentPortal");
 if(!panel){
  panel=document.createElement("section");
  panel.id="commercialAgentPortal";
  panel.className="panel";
  panel.dataset.navPage="home";
  $("memberView")?.append(panel);
 }
 panel.className="panel";
 panel.dataset.navPage="home";
 panel.innerHTML='<div class="dashhead"><div><div class="eyebrow">Espace agent · Web School 241</div><h2>Accueil</h2><p class="sub">Carte des établissements et suivi de votre activité.</p></div><button type="button" class="btn secondary" id="agentMapRecenter">Recentrer</button></div><div class="webmaster-schools-map" id="agentSchoolsMap" aria-label="Carte GPS des établissements"></div><div class="memory-grid memory-grid-four"><article class="memory-card"><div class="memory-card-head"><strong>Mon statut</strong></div><strong>'+escapeHtml(statusLabel)+'</strong></article><article class="memory-card"><div class="memory-card-head"><strong>Mon matricule</strong></div><strong>'+escapeHtml(agent.matricule||agent.agent_code||"En attente")+'</strong></article><article class="memory-card"><div class="memory-card-head"><strong>Mes affectations</strong></div><strong>'+assignments.length+'</strong></article></div><section class="rolebox"><h3>Commissions</h3><strong id="agentCommissionTotal">0 FCFA</strong><p id="agentCommissionStatus" class="sub">Seuls les apports commerciaux confirmés donnent droit à 10 000 FCFA. Les affectations d’assistance ne génèrent aucune commission.</p></section><section class="rolebox"><h3>Déclarer un établissement apporté</h3><input id="agentOriginSearch" type="search" placeholder="Rechercher un établissement"><div id="agentOriginResults" class="webmaster-map-list"></div><p id="agentOriginStatus" class="sub" role="status"></p></section><section class="rolebox"><h3>Mes missions et affectations</h3><div id="commercialAgentAssignments">'+assignmentsHtml+'</div></section><p id="commercialAgentPortalMessage" class="sub" role="status" aria-live="polite">'+(agent.contract_status==="pending"?"Votre contrat est en attente de signature. Contactez le Webmaster pour finaliser votre activation.":agent.account_status==="active"?"Votre compte agent est activé.":"Votre compte nécessite une vérification par le Webmaster.")+'</p>';

 let contractPanel=$("commercialAgentContractPanel");
 if(!contractPanel){
  contractPanel=document.createElement("section");
  contractPanel.id="commercialAgentContractPanel";
  contractPanel.className="panel";
  contractPanel.dataset.navPage="agent-contract";
  $("memberView")?.append(contractPanel);
 }
 const renderAgentContract=()=>{
  const accepted=agent.contract_status==="accepted"&&!!agent.contract_signed_at;
  const declined=agent.contract_status==="declined";
  const signedDate=agent.contract_signed_at?new Date(agent.contract_signed_at).toLocaleString("fr-FR",{dateStyle:"long",timeStyle:"short"}):"";
  const rejectedDate=agent.contract_rejected_at?new Date(agent.contract_rejected_at).toLocaleString("fr-FR",{dateStyle:"long",timeStyle:"short"}):"";
  contractPanel.innerHTML='<div class="dashhead"><div><div class="eyebrow">DOCUMENT OFFICIEL · WEB SCHOOL 241</div><h2>Mon contrat de mission</h2><p class="sub">Lis l’ensemble des engagements avant de prendre ta décision.</p></div></div>'+
   '<div class="rolebox"><strong>CONTRAT DE MISSION — AGENT COMMERCIAL</strong><p class="sub">Version WS241-AGENT-2026-01 · Web School 241</p><p>Entre Web School 241, plateforme de services numériques dédiés aux établissements scolaires, et <strong>'+escapeHtml(fullName)+'</strong>, ci-après « l’Agent ».</p>'+
   '<h3>1. Objet de la mission</h3><p>L’Agent a pour mission de présenter Web School 241 aux établissements scolaires, d’identifier des établissements intéressés, de transmettre des informations exactes et de faciliter leur prise de contact et leur intégration sur la plateforme. L’Agent agit dans le respect des consignes et informations officielles communiquées par Web School 241.</p>'+
   '<h3>2. Engagements de l’Agent</h3><p>L’Agent s’engage à agir avec honnêteté et loyauté, à ne pas communiquer de fausses informations ni prendre d’engagement au nom de Web School 241 sans autorisation, à protéger ses identifiants de connexion et à préserver la confidentialité des informations auxquelles sa mission lui donne accès, notamment les données des établissements et de leurs membres.</p>'+
   '<h3>3. Commission commerciale</h3><p>Une commission de <strong>10 000 FCFA</strong> est due à l’Agent pour chaque établissement qu’il a effectivement apporté et dont le transfert/paiement client est confirmé par Web School 241. La commission est attribuée à l’Agent à l’origine de l’inscription confirmée. Une simple affectation d’assistance ou de support à un établissement ne donne droit à aucune commission commerciale.</p>'+
   '<h3>4. Fin de collaboration et commissions futures</h3><p>En cas de départ ou de retrait de l’Agent, les commissions futures non acquises ne lui sont plus dues et reviennent à Web School 241. Les commissions déjà confirmées et acquises avant la fin de la collaboration restent distinguées des commissions futures.</p>'+
   '<h3>5. Utilisation de la plateforme et confidentialité</h3><p>L’Agent utilise uniquement les fonctionnalités autorisées pour son rôle. Il ne partage pas son compte, ne consulte pas les données scolaires qui ne lui sont pas destinées et signale au Webmaster toute difficulté ou anomalie liée à sa mission.</p>'+
   '<h3>6. Acceptation électronique</h3><p>La signature électronique consiste à saisir le prénom et le nom correspondant à la fiche de l’Agent et à confirmer explicitement l’acceptation du présent contrat. La date, l’identité du signataire et la version du document sont conservées dans le dossier administratif de l’Agent.</p></div>'+
   (accepted?'<div class="rolebox"><strong>Contrat signé et accepté</strong><p class="sub">Signataire : '+escapeHtml(agent.contract_signature_name||fullName)+' · Date : '+escapeHtml(signedDate)+' · Matricule : '+escapeHtml(agent.matricule||"en attente")+'</p><button type="button" class="btn primary" id="agentDownloadSignedContract">Télécharger mon contrat signé</button></div>':
    declined?'<div class="rolebox"><strong>Contrat refusé</strong><p class="sub">Refus enregistré le '+escapeHtml(rejectedDate)+'. Ton compte est en pause. Contacte le Webmaster si tu souhaites recevoir une nouvelle proposition.</p></div>':
    '<div class="rolebox"><strong>Décision en attente</strong><p class="sub">Ton compte reste accessible pendant que tu prends connaissance du contrat. Tu peux l’accepter ou le refuser.</p><div class="field"><label for="agentContractSignature">Prénom et nom pour la signature électronique</label><input id="agentContractSignature" autocomplete="name" value="'+escapeHtml(fullName)+'" maxlength="160"></div><label style="display:flex;align-items:flex-start;gap:9px;margin:12px 0"><input type="checkbox" id="agentContractAcceptCheck" style="width:auto;margin-top:3px"><span>Je confirme avoir lu le contrat et j’accepte ses conditions.</span></label><p id="agentContractActionStatus" class="sub" role="status" aria-live="polite"></p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn primary" id="agentContractAccept">Signer et accepter</button><button type="button" class="btn secondary" id="agentContractDecline">Refuser le contrat</button></div></div>');
  if(accepted){
   $("agentDownloadSignedContract")?.addEventListener("click",()=>{
    const safeName=escapeHtml(agent.contract_signature_name||fullName),safeDate=escapeHtml(signedDate),safeMatricule=escapeHtml(agent.matricule||"");
    const doc='<!doctype html><html lang="fr"><meta charset="utf-8"><title>Contrat signé — Web School 241</title><body style="font:16px/1.6 Arial,sans-serif;max-width:850px;margin:40px auto;padding:24px;color:#17212b"><h1>Web School 241</h1><h2>Contrat de mission — Agent commercial</h2><p>Version WS241-AGENT-2026-01</p>'+contractPanel.querySelector(".rolebox").innerHTML+'<hr><p><strong>Signature électronique :</strong> '+safeName+'</p><p><strong>Date :</strong> '+safeDate+'</p><p><strong>Matricule :</strong> '+safeMatricule+'</p></body></html>';
    const blob=new Blob([doc],{type:"text/html;charset=utf-8"}),url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="Web-School-241-Contrat-agent-signe.html";document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
   });
  }else if(!declined){
   $("agentContractAccept")?.addEventListener("click",async()=>{
    const button=$("agentContractAccept"),status=$("agentContractActionStatus"),signature=$("agentContractSignature")?.value.trim();
    if(!$("agentContractAcceptCheck")?.checked){status.textContent="Coche la case pour confirmer que tu as lu et accepté le contrat.";return}
    if(signature.toLocaleLowerCase("fr")!==fullName.toLocaleLowerCase("fr")){status.textContent="Saisis exactement ton prénom et ton nom comme sur ta fiche agent.";return}
    button.disabled=true;status.textContent="Enregistrement sécurisé de la signature…";
    try{
     const {data:result,error:invokeError}=await client.functions.invoke("manage-commercial-agent",{body:{action:"accept-contract",signature_name:signature}});
     if(invokeError||result?.error)throw new Error(result?.error||invokeError.message);
     agent.contract_status="accepted";agent.account_status="active";agent.contract_signature_name=signature;agent.contract_signed_at=new Date().toISOString();agent.contract_version="WS241-AGENT-2026-01";agent.matricule=result.matricule;
     if(agentContractNav)agentContractNav.textContent="Mon contrat · Signé";
     $("memberDescription").textContent="Espace agent commercial · "+(agent.matricule||agent.agent_code);
     $("commercialAgentPortalMessage").textContent=result.message||"Contrat signé et accepté.";
     renderAgentContract();
    }catch(err){status.textContent="Signature impossible : "+(err.message||"réessaie.");button.disabled=false}
   });
   $("agentContractDecline")?.addEventListener("click",async()=>{
    if(!window.confirm("Confirmer le refus du contrat ? Ton compte sera mis en pause."))return;
    const button=$("agentContractDecline"),status=$("agentContractActionStatus");button.disabled=true;status.textContent="Enregistrement du refus…";
    try{
     const {data:result,error:invokeError}=await client.functions.invoke("manage-commercial-agent",{body:{action:"decline-contract"}});
     if(invokeError||result?.error)throw new Error(result?.error||invokeError.message);
     agent.contract_status="declined";agent.account_status="paused";agent.contract_rejected_at=new Date().toISOString();
     if(agentContractNav)agentContractNav.textContent="Mon contrat · Refusé";
     $("commercialAgentPortalMessage").textContent=result.message||"Refus enregistré. Ton compte est en pause.";
     renderAgentContract();
    }catch(err){status.textContent="Refus impossible : "+(err.message||"réessaie.");button.disabled=false}
   });
  }
 };
 renderAgentContract();
 show("memberView");
 $("studentWorkspace")?.classList.add("hidden");
 $("memberView")?.querySelectorAll(":scope > [data-nav-page]").forEach(node=>{if(node!==panel)node.classList.add("hidden")});
 ensureAgentAlmadaPanel();
 setupQuickNav("memberView");
 const agentContractNav=$("memberNav")?.querySelector('[data-page="agent-contract"]');
 if(agentContractNav)agentContractNav.textContent=agent.contract_status==="pending"?"Mon contrat · À signer":agent.contract_status==="accepted"?"Mon contrat · Signé":"Mon contrat · Refusé";
 $("globalMessagingShortcut")?.classList.remove("hidden");
 if($("globalMessagingShortcut"))$("globalMessagingShortcut").onclick=()=>$("memberNav")?.querySelector('[data-page="messaging-hub"]')?.click();
 setupDrawerProfile();
}
async function renderSession(user){
 if(!user?.id)throw new Error("Compte authentifié introuvable.");
 currentUser=user;
 const {data:profile,error:profileError}=await client.from("profiles").select("user_id,display_name,first_name,last_name,gender,civility,birth_date,phone,phone_normalized,role,school_id,avatar_url,cover_url,must_change_password").eq("user_id",user.id).maybeSingle();
 if(profileError||!profile){
  console.error("[Web School 241] Profil après authentification",{userId:user.id,error:profileError});
  show("loginView");
  const technical=profileError?[profileError.code,profileError.message,profileError.details,profileError.hint].filter(Boolean).join(" · "):"Aucune fiche de profil liée à ce compte.";
  error("loginError","Identifiants validés, mais le profil du compte est inaccessible. "+technical+" La session reste enregistrée ; contacte le Webmaster.");
  return;
 }
 currentProfile=profile;currentSchoolData=null;
 // Charger les préférences personnelles immédiatement après le profil, avant toute autre étape de connexion.
 loadWebmasterPreferences();
 let pendingAgentContract=false;
 if(profile.role==="commercial_agent"){
  const {data:agentGate,error:agentGateError}=await client.from("commercial_agents").select("contract_status,account_status").eq("auth_user_id",user.id).maybeSingle();
  if(agentGateError){show("loginView");error("loginError","Impossible de vérifier le statut du contrat agent : "+agentGateError.message);return;}
  pendingAgentContract=agentGate?.contract_status==="pending"&&agentGate?.account_status==="pending_contract";
 }
 if(profile.role==="school_staff"&&profile.school_id){
  const {data:activePositions}=await client.from("staff_assignments").select("position_title,position_code").eq("school_id",profile.school_id).eq("user_id",user.id).eq("is_active",true).is("service_schedule_id",null).order("assigned_at",{ascending:false}).limit(5);
  currentProfile.position_title=(activePositions||[]).map(x=>x.position_title||"").find(Boolean)||"";
 }
 window.dispatchEvent(new Event("ws241:profile-ready"));
 void wsSessionTask("Présence globale",()=>startWebSchoolGlobalPresence(user));
 if(profile.must_change_password===true){
  $("activationView")?.querySelector(".eyebrow")&&( $("activationView").querySelector(".eyebrow").textContent="Sécurité du compte");
  $("activationView")?.querySelector("h1")&&( $("activationView").querySelector("h1").textContent="Crée ton nouveau mot de passe");
  $("activationView")?.querySelector("p")&&( $("activationView").querySelector("p").textContent="Le mot de passe par défaut est temporaire. Choisis maintenant ton mot de passe personnel pour continuer.");
  show("activationView");return;
 }
 if(new URLSearchParams(window.location.search).get("activate")==="1"){show("activationView");return}
 if(profile.role==="webmaster_admin"&&!profile.school_id){
  $("webmasterName").textContent="Connecté : "+(profile.display_name||user.email||"Webmaster");
  show("webmasterView");setupQuickNav("webmasterView");subscribeSchoolBranding(null);showNotificationBell(true);
  await wsSessionTask("Écran de bienvenue",()=>showWelcome(profile,null));
  show("webmasterView");
  void wsSessionTask("Assistant",()=>syncAssistantAvailability());
  void wsSessionTask("Notifications",()=>refreshNotificationBell());
  subscribeGlobalNotifications();
  for(const [label,task] of [
   ["Liste des établissements",()=>refreshSchools()],
   ["Demandes d’assistance",()=>loadSupportRequests()],
   ["Demandes de réinitialisation",()=>loadPasswordResetRequests()],
   ["Annuaire global des utilisateurs",()=>loadWebmasterUserDirectory()],
   ["Notifications Webmaster",()=>loadWebmasterNotifications()],
   ["Présence et messagerie d’assistance",()=>{subscribeWebmasterSupport();subscribeWebmasterNotifications()}],
   ["Tableau des élèves",()=>loadStudentDashboard(null)]
  ])void wsSessionTask(label,task);
  return;
 }
 if(profile.role==="commercial_agent"){
  await renderCommercialAgentPortal(profile,user);
  return;
 }
 let schoolIds=[];
 if(profile.role==="parent"){
  const {data:links,error:linksError}=await client.from("student_guardians").select("school_id").eq("parent_user_id",user.id).eq("is_active",true);
  if(linksError){show("loginView");error("loginError","Compte parent authentifié, mais le lien avec l’établissement n’a pas pu être vérifié : "+linksError.message);return}
  schoolIds=[...new Set((links||[]).map(x=>x.school_id).filter(Boolean))];
 }
 if(!schoolIds.length&&profile.school_id)schoolIds=[profile.school_id];
 if(!schoolIds.length){show("loginView");error("loginError","Compte authentifié, mais aucun établissement n’est associé à ce compte. Le Webmaster doit vérifier son affectation.");return}
 const {data:schools,error:schoolsError}=await client.from("schools").select("id,name,status,motto,logo_url,cover_url,primary_color,secondary_color,tertiary_color,accent_color,release_mode,school_level").in("id",schoolIds).eq("status","active").order("name");
 if(schoolsError){show("loginView");error("loginError","Compte authentifié, mais la vérification de l’établissement a échoué : "+schoolsError.message);return}
 if(!schools?.length){show("loginView");error("loginError","Compte authentifié, mais aucun établissement actif n’est actuellement associé à ce compte. Contacte le Webmaster.");return}
 if(profile.role==="parent"&&schools.length>1){
  const list=$("schoolChoiceList");list.replaceChildren();
  schools.forEach(school=>{
   const b=document.createElement("button");b.type="button";b.className="school-choice-item";
   if(school.logo_url){const img=document.createElement("img");img.src=school.logo_url;img.alt="";b.append(img)}
   else{const mark=document.createElement("span");mark.className="school-choice-mark";mark.textContent="🏫";b.append(mark)}
   const name=document.createElement("strong");name.textContent=school.name;b.append(name);
   const arrow=document.createElement("span");arrow.textContent="›";arrow.className="school-choice-arrow";b.append(arrow);
   b.addEventListener("click",()=>void wsSessionTask("Ouverture de l’espace parent",()=>enterSchoolSession(profile,school)));
   list.append(b);
  });
  show("schoolChoiceView");return;
 }
 await enterSchoolSession(profile,schools[0]);
}
function applySchoolTheme(school){const valid=(v,f)=>/^#[0-9a-f]{6}$/i.test(v||"")?v:f;const colors={primary:valid(school?.primary_color,"#14764b"),secondary:valid(school?.secondary_color,"#f3c623"),tertiary:valid(school?.tertiary_color,"#1769a6"),accent:valid(school?.accent_color,"#f3c623"),title:valid(school?.title_color,"#18332a"),subtitle:valid(school?.subtitle_color,"#66786e"),background:valid(school?.background_color,"#f3f7f4"),surface:valid(school?.surface_color,"#ffffff"),text:valid(school?.text_color,"#18332a")};const root=document.documentElement;root.style.setProperty("--g",colors.primary);root.style.setProperty("--gd",colors.primary);root.style.setProperty("--y",colors.secondary);root.style.setProperty("--b",colors.tertiary);root.style.setProperty("--ws-tertiary",colors.tertiary);root.style.setProperty("--ws-accent",colors.accent);root.style.setProperty("--ws-title",colors.title);root.style.setProperty("--ws-subtitle",colors.subtitle);root.style.setProperty("--ws-background",colors.background);root.style.setProperty("--ws-surface",colors.surface);root.style.setProperty("--ws-text",colors.text)}
function loadSchoolThemeSettings(school){const fields={schoolPrimaryColor:["primary_color","#14764b"],schoolSecondaryColor:["secondary_color","#f3c623"],schoolTertiaryColor:["tertiary_color","#1769a6"],schoolAccentColor:["accent_color","#f3c623"],schoolTitleColor:["title_color","#18332a"],schoolSubtitleColor:["subtitle_color","#66786e"],schoolBackgroundColor:["background_color","#f3f7f4"],schoolSurfaceColor:["surface_color","#ffffff"],schoolTextColor:["text_color","#18332a"]};Object.entries(fields).forEach(([id,[key,fallback]])=>{const node=$(id);if(node)node.value=/^#[0-9a-f]{6}$/i.test(school?.[key]||"")?school[key]:fallback})}
async function enterSchoolSession(profile,school){
 if(!school||school.status!=="active"){show("loginView");error("loginError","Cet établissement n’est pas actuellement accessible. Contacte le Webmaster.");return}
 currentProfile={...profile,school_id:school.id};currentSchoolData=school;
 applySchoolTheme(school);
 $("memberTitle").textContent="Bienvenue, "+(profile.display_name||roleName(profile.role,profile.gender||profile.civility));
 $("memberDescription").textContent=(profile.role==="school_staff"?(currentProfile.position_title||"Personnel"):roleName(profile.role,profile.gender||profile.civility))+" · "+school.name;
 show("memberView");setupQuickNav("memberView");showNotificationBell(true);
 void wsSessionTask("Assistant de l’établissement",()=>syncAssistantAvailability());
 void wsSessionTask("Horaires des services",()=>loadSchoolServiceSchedules());
 void wsSessionTask("Identité de l’établissement",()=>subscribeSchoolBranding(school.id));
 if(profile.role==="school_staff"){
  await wsSessionTask("Affectation du personnel",async()=>{
   const {data:assignment,error:assignmentError}=await client.from("staff_assignments").select("position_title").eq("school_id",school.id).eq("user_id",currentUser.id).is("service_schedule_id",null).eq("is_active",true).order("assigned_at",{ascending:false}).limit(1).maybeSingle();
   if(assignmentError)throw assignmentError;
   currentProfile.position_title=assignment?.position_title||"";
   $("memberDescription").textContent=(currentProfile.position_title||"Personnel")+" · "+school.name;
  });
 }
 const canEditSchoolTheme=["school_founder","school_director"].includes(profile.role);
 $("schoolThemeBox")?.classList.toggle("hidden",!canEditSchoolTheme);
 $("settingsThemeShortcut")?.classList.toggle("hidden",!canEditSchoolTheme);
 if(canEditSchoolTheme){
  const preview=$("schoolBrandingPreview");if(preview){preview.src=school.logo_url||"";preview.classList.toggle("hidden",!school.logo_url)}
  const level=$("schoolLevelSetting");if(level)level.value=school.school_level||"";
  loadSchoolThemeSettings(school);
 }
 await wsSessionTask("Présentation du logo de l’établissement",()=>showSchoolEntryIntro(profile,school));
 await wsSessionTask("Écran de bienvenue",()=>showWelcome(currentProfile,school));
 show("memberView");setupQuickNav("memberView");
 void wsSessionTask("Actualisation des notifications",()=>refreshNotificationBell());
 subscribeGlobalNotifications();
 void wsSessionTask("Fil d’actualité",()=>startSchoolBlog());
 if(profile.role==="teacher")void wsSessionTask("Liste des parents",()=>loadTeacherParents());
 if(profile.role!=="parent")void wsSessionTask("Tableau des élèves",()=>loadStudentDashboard(school.id));
 void wsSessionTask("Mes notifications",()=>loadMyNotifications());
 void wsSessionTask("Notifications en direct",()=>subscribeMemberNotifications());
}
let notificationLiveChannel=null,blogLiveChannel=null;
function showNotificationBell(showIt){$("notificationBell")?.classList.toggle("hidden",!showIt)}
async function refreshNotificationBell(){
 if(!currentUser)return;
 const {data,error:err}=await client.from("notifications").select("id,title,message,notification_type,reference_id,created_at,read_at,dismissed_at").eq("user_id",currentUser.id).is("dismissed_at",null).order("created_at",{ascending:false}).limit(30);
 if(err){$("notificationItems").textContent="Notifications indisponibles.";return}
 const rows=data||[],count=rows.length;
 $("notificationCount").textContent=count>99?"99+":String(count);
 $("notificationCount").classList.toggle("hidden",count===0);
 $("notificationItems").innerHTML=rows.length?rows.map(n=>'<button type="button" class="notification-row '+(!n.read_at?'unread':'')+'" data-notification-id="'+n.id+'"><b>'+escapeHtml(n.title||"Notification")+'</b><div>'+escapeHtml(n.message||"")+'</div><small>'+new Date(n.created_at).toLocaleString("fr-FR")+'</small><span class="notification-open-hint">Ouvrir la page concernée →</span></button>').join(""):'<p class="sub notification-empty">Aucune notification en attente.</p>';
 $("notificationItems").querySelectorAll("[data-notification-id]").forEach(row=>row.addEventListener("click",async()=>{
  const n=rows.find(x=>x.id===row.dataset.notificationId);if(!n)return;
  row.disabled=true;row.classList.add("consuming");
  const {data:destination,error}=await client.rpc("ws241_consume_notification",{p_notification_id:n.id});
  if(error){row.disabled=false;row.classList.remove("consuming");const hint=row.querySelector(".notification-open-hint");if(hint)hint.textContent="Impossible d’ouvrir : "+error.message;return}
  await refreshNotificationBell();
  await openNotificationDestination(destination||{route:"home"});
 }));
}
async function openNotificationDestination(destination){
 const view=currentProfile?.role==="webmaster_admin"?"webmasterView":"memberView";
 const nav=$(view==="webmasterView"?"webmasterNav":"memberNav");
 show(view);setupQuickNav(view);
 const route=destination?.route||"home",type=destination?.notification_type||"";
 let page="home";
 if(route==="friends"){
  page=view==="webmasterView"?"friends-global":"friends";
  if(type==="friend_request"&&destination?.target_user_id)window.__wsFriendRequestFocusId=String(destination.target_user_id);
 }else if(route==="blog"){
  page=view==="webmasterView"?"blogs-global":"blog";
 }else if(route==="support"){
  page=view==="webmasterView"?"support":(currentProfile?.role==="commercial_agent"?"almada":"support");
 }else if(route==="attendance"){
  page="attendance";
 }else if(route==="personnel"){
  page=view==="webmasterView"?"staff-directory":"admin";
 }else if(route==="live"){
  page="live";
 }else if(route==="billing"){
  page="settings";
 }
 let button=nav?.querySelector('button[data-page="'+page+'"]');
 if(!button&&route==="support")button=nav?.querySelector('button[data-page="almada"],button[data-page="settings"]');
 if(!button&&route==="personnel")button=nav?.querySelector('button[data-page="students"],button[data-page="home"]');
 if(!button&&route==="attendance")button=nav?.querySelector('button[data-page="jsp"],button[data-page="home"]');
 if(!button&&route==="billing")button=nav?.querySelector('button[data-page="home"]');
 if(!button&&route==="live")button=nav?.querySelector('button[data-page="home"]');
 if(!button&&route==="blog")button=nav?.querySelector('button[data-page="blog-general"],button[data-page="home"]');
 if(button)button.click();
 else if(route==="live")alert("Le menu Live sera disponible après activation du service vidéo sécurisé.");
}
function subscribeGlobalNotifications(){
 if(!currentUser)return;if(notificationLiveChannel)client.removeChannel(notificationLiveChannel);
 notificationLiveChannel=client.channel("all-profile-notifications-"+currentUser.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"user_id=eq."+currentUser.id},payload=>{
  refreshNotificationBell();const n=payload.new;
  if("Notification" in window&&Notification.permission==="granted")try{new Notification(n.title||"Web School 241",{body:n.message||"Nouvelle notification."})}catch(_){}
 }).subscribe();
}

function adminSearchEnabled(){return currentProfile?.role==="webmaster_admin"||["school_founder","school_director","school_staff"].includes(currentProfile?.role)}
function closeGlobalSearch(){$("globalSearchPanel")?.classList.add("hidden");$("globalSearchInput").value="";$("globalSearchResults").replaceChildren()}
function renderAdminSearchEmpty(message){const p=document.createElement("div");p.className="ws-search-empty";p.textContent=message;$("globalSearchResults").append(p)}
function addAdminSearchGroup(title){const h=document.createElement("div");h.className="ws-search-group";h.textContent=title;$("globalSearchResults").append(h)}
function addAdminSearchResult(title,subtitle,handler){const b=document.createElement("button");b.type="button";b.className="ws-search-result";const t=document.createElement("span");t.textContent=title;const s=document.createElement("small");s.textContent=subtitle||"";t.append(s);b.append(t);b.addEventListener("click",handler);$("globalSearchResults").append(b)}
async function runAdminSearch(raw){
 const host=$("globalSearchResults");host.replaceChildren();const term=(raw||"").trim();
 const nav=currentProfile?.role==="webmaster_admin"?$("webmasterNav"):$("memberNav");
 const pages=[...(nav?.querySelectorAll("button[data-page]")||[])].filter(b=>(b.textContent||"").toLocaleLowerCase("fr").includes(term.toLocaleLowerCase("fr")));
 if(term.length>=1&&pages.length){addAdminSearchGroup("Rubriques");pages.forEach(b=>addAdminSearchResult(b.textContent.trim(),"Ouvrir cette rubrique",()=>{b.click();closeGlobalSearch()}))}
 if(term.length>=2){
  const schoolId=currentProfile?.role==="webmaster_admin"?dashboardSchoolId:currentProfile?.school_id;
  if(!schoolId){if(!pages.length)renderAdminSearchEmpty("Sélectionne d’abord un établissement pour rechercher ses élèves.");return}
  addAdminSearchGroup("Élèves de cet établissement");const safe=term.replace(/[%,()]/g," ").trim();
  if(!safe){renderAdminSearchEmpty("Saisis un nom ou un prénom.");return}
  const {data,error}=await client.from("students").select("id,student_number,first_name,last_name,student_enrollments!inner(school_id,academic_year,status,classrooms(name))").eq("student_enrollments.school_id",schoolId).eq("student_enrollments.status","active").eq("student_enrollments.academic_year",currentAcademicYear()).or("first_name.ilike.%"+safe+"%,last_name.ilike.%"+safe+"%,student_number.ilike.%"+safe+"%").order("last_name",{ascending:true}).limit(12);
  if(error){renderAdminSearchEmpty("Recherche indisponible : "+error.message);return}
  const seen=new Set(),students=(data||[]).filter(s=>{if(seen.has(s.id))return false;seen.add(s.id);return true});
  if(!students.length){if(!pages.length)renderAdminSearchEmpty("Aucun élève trouvé dans cet établissement.");return}
  students.forEach(s=>addAdminSearchResult([s.last_name,s.first_name].filter(Boolean).join(" "),(s.student_enrollments||[]).find(e=>e.school_id===schoolId)?.classrooms?.name||"Classe non renseignée",async()=>{dashboardSchoolId=schoolId;const studentNav=nav?.querySelector('[data-page="students"]');if(studentNav)studentNav.click();closeGlobalSearch();await openStudentDetail(s.id)}));
 }else if(!pages.length){renderAdminSearchEmpty(term?"Aucun résultat dans les rubriques.":"Tape un nom d’élève ou une rubrique, par exemple « Cathy » ou « Comptabilité ».")}
}
let wsSearchCloseTimer=0;
function openGlobalSearch(){const panel=$("globalSearchPanel"),toggle=$("globalSearchToggle");if(!panel||!toggle)return;clearTimeout(wsSearchCloseTimer);panel.classList.remove("hidden","ws-search-closing");panel.classList.add("ws-search-opening");toggle.classList.add("ws-search-toggle-hidden");$("globalSearchInput").focus();runAdminSearch("")}
function closeGlobalSearch(){const panel=$("globalSearchPanel"),toggle=$("globalSearchToggle");if(panel&&!panel.classList.contains("hidden")){panel.classList.remove("ws-search-opening");panel.classList.add("ws-search-closing");clearTimeout(wsSearchCloseTimer);wsSearchCloseTimer=setTimeout(()=>{panel.classList.add("hidden");panel.classList.remove("ws-search-closing")},190)}else panel?.classList.add("hidden");toggle?.classList.remove("ws-search-toggle-hidden");if($("globalSearchInput"))$("globalSearchInput").value="";$("globalSearchResults")?.replaceChildren()}
$("globalSearchToggle")?.addEventListener("click",openGlobalSearch);
$("globalSearchInput")?.addEventListener("input",()=>runAdminSearch($("globalSearchInput").value));
$("globalSearchInput")?.addEventListener("keydown",async e=>{if(e.key==="Escape"){e.preventDefault();closeGlobalSearch()}if(e.key==="Enter"){e.preventDefault();await runAdminSearch($("globalSearchInput").value);const first=$("globalSearchResults").querySelector(".ws-search-result");if(first)first.click()}});
document.addEventListener("click",e=>{if(!$("globalSearchPanel")?.contains(e.target)&&e.target!==$("globalSearchToggle"))closeGlobalSearch()});

$("notificationBell").addEventListener("click",openNotifications);
$("closeNotificationPanel").addEventListener("click",()=>{const saved=window.__wsNotificationRibbon;show(dashboardReturnView);setupQuickNav(dashboardReturnView);if(saved?.page){const nav=$(dashboardReturnView==="webmasterView"?"webmasterNav":"memberNav");nav?.querySelector('button[data-page="'+String(saved.page).replace(/["\\]/g,"")+'"]')?.click()}const ribbon=$("activeSectionRibbon");if(ribbon&&saved){ribbon.textContent=saved.text;ribbon.classList.toggle("hidden",saved.hidden)}window.__wsNotificationRibbon=null;});
$("enableBrowserAlerts").addEventListener("click",async()=>{
 const status=$("browserAlertStatus");
 if(!("Notification" in window)){status.textContent="Ce navigateur ne prend pas en charge les notifications.";return}
 const permission=await Notification.requestPermission();
 status.textContent=permission==="granted"?"Alertes autorisées lorsque Web School 241 est ouvert dans ce navigateur.":"Autorisation non accordée.";
});
function blogPersonName(p){return p?.display_name||[p?.first_name,p?.last_name].filter(Boolean).join(" ")||"Membre de l’établissement"}
function blogAuthorFunction(p,authorRows){const meta=authorRows.find(x=>x.user_id===p?.user_id)||{},gender=meta.gender||meta.civility||"",female=/female|femme|madame|mme|^f$/i.test(gender);if(p?.role==="school_founder")return female?"Madame la fondatrice":"Fondateur de l’établissement";if(p?.role==="school_director")return female?"Madame la directrice":"Directeur de l’établissement";if(p?.role==="webmaster_admin")return "Webmaster de la plateforme";if(["school_accounting","accounting"].includes(p?.role))return "Comptabilité";if(["school_treasury","treasury","platform_treasury"].includes(p?.role))return "Trésorerie";if(["platform_high_admin","platform_high_administration","platform_admin","high_administration"].includes(p?.role))return "Haute administration";const assignedTitle=meta.position_title||meta.service_title;if(assignedTitle){const title=String(assignedTitle).trim();if(/^(madame|monsieur|mme|m\.)\b/i.test(title))return title;const feminine=female||/secr[ée]taire|coordinatrice|directrice|fondatrice|diaconesse|ma[iî]tresse|assistante|infirmi[eè]re/i.test(title);if(/^(la|le)\s/i.test(title))return (feminine?"Madame ":"Monsieur ")+title;return feminine?"Madame la "+title.toLocaleLowerCase("fr-FR"):"Monsieur le "+title.toLocaleLowerCase("fr-FR")}if(p?.role==="teacher"){const levels=meta.class_levels||[];return female?"Madame la maîtresse"+(levels.length?" de "+levels.join(", "):""):"Maître"+(levels.length?" de "+levels.join(", "):"")}if(p?.role==="parent"){const rel=String(meta.parent_relationship||"").toLowerCase(),mother=/m[eè]re|mother|maman|tutrice|guardian_female/.test(rel)||female,children=meta.children_names||[];return (mother?"Maman de ":"Papa de ")+(children.join(", ")||"son enfant")}return p?.role==="school_staff"?"Personnel de l’établissement":"Membre de l’établissement"}
function blogPublicationDate(value){const d=new Date(value);return d.toLocaleDateString("fr-FR",{weekday:"short",day:"2-digit",month:"short",year:"numeric"}).toUpperCase()+" · "+d.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit",hour12:false})}
function blogAvatarMarkup(p,sizeClass="blog-mini-avatar"){
 const name=blogPersonName(p),url=p?.avatar_url;
 return url?'<img class="'+sizeClass+'" src="'+escapeHtml(url)+'" alt="">':'<span class="blog-mini-avatar blog-mini-fallback '+sizeClass+'">'+escapeHtml(name.slice(0,1).toUpperCase())+'</span>';
}
function messageAuthorMarkup(person,mine){const name=blogPersonName(person),position=blogAuthorFunction(person,[person||{}]);return '<div class="message-bubble-author">'+blogAvatarMarkup(person,"message-author-avatar")+'<span class="message-author-text"><b>'+escapeHtml(name)+'</b>'+(mine?'<em>Vous</em>':'')+'<small>'+escapeHtml(position)+'</small></span></div>'}
async function loadBlogPeople(schoolId=currentProfile?.school_id||currentSchoolData?.id){
 const select=$("blogMentions");if(!select||!schoolId)return;
 const {data,error:err}=await client.rpc("school_member_directory",{p_school_id:schoolId});
 blogPeopleCache=(data||[]).filter(p=>p.role==="parent").sort((a,b)=>blogPersonName(a).localeCompare(blogPersonName(b),"fr"));
 select.innerHTML=blogPeopleCache.map(p=>'<option value="'+p.user_id+'">'+escapeHtml(blogPersonName(p))+'</option>').join("")||'<option disabled>Aucun parent enregistré</option>';
}

function openBlogAvatarLightbox(url,name){
 if(!url)return;
 document.getElementById("blogAvatarLightbox")?.remove();
 const overlay=document.createElement("div");overlay.id="blogAvatarLightbox";overlay.className="blog-avatar-lightbox";
 overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Photo de profil de "+name);
 const panel=document.createElement("div");panel.className="blog-avatar-lightbox-panel";
 const close=document.createElement("button");close.type="button";close.className="blog-avatar-lightbox-close";close.textContent="×";close.setAttribute("aria-label","Fermer");
 const image=document.createElement("img");image.src=url;image.alt="Photo de profil de "+name;
 const caption=document.createElement("div");caption.className="blog-avatar-lightbox-name";caption.textContent=name;
 const download=document.createElement("button");download.type="button";download.className="btn primary";download.textContent="Télécharger la photo";
 download.addEventListener("click",async()=>{
  try{const response=await fetch(url);if(!response.ok)throw new Error("Téléchargement indisponible");const blob=await response.blob(),objectUrl=URL.createObjectURL(blob),a=document.createElement("a");a.href=objectUrl;a.download="web-school-241-photo-profil.jpg";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1500);}
  catch(err){window.open(url,"_blank","noopener");}
 });
 const closeModal=()=>overlay.remove();close.addEventListener("click",closeModal);overlay.addEventListener("click",e=>{if(e.target===overlay)closeModal()});
 panel.append(close,image,caption,download);overlay.append(panel);document.body.append(overlay);close.focus();
}
function closeBlogPhoto(){ $("blogPhotoLightbox")?.classList.add("hidden");activeBlogPhoto=null; }
async function downloadBlogPhoto(){
 if(!activeBlogPhoto?.signedUrl)return;
 try{
  const response=await fetch(activeBlogPhoto.signedUrl);if(!response.ok)throw new Error("Téléchargement indisponible.");
  const blob=await response.blob(),objectUrl=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=objectUrl;link.download="web-school-241-"+activeBlogPhoto.post.id+".webp";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1500);
  $("blogPhotoOptions")?.removeAttribute("open");
 }catch(err){alert("Impossible de télécharger cette image : "+err.message)}
}
function renderBlogPhotoModal(){
 const data=activeBlogPhoto;if(!data)return;
 const {post:p,signedUrl,profiles,likes,comments,mentions}=data;const authorMeta=data.authorMeta||[];
 const author=profiles.find(x=>x.user_id===p.author_id);
 const count=likes.length,liked=likes.some(x=>x.user_id===currentUser.id);
 const mentionHtml=mentions.map(m=>{const person=profiles.find(x=>x.user_id===m.mentioned_user_id);return person?'<span class="blog-mention-chip">'+blogAvatarMarkup(person)+'<span>'+escapeHtml(blogPersonName(person))+'</span></span>':''}).join("");
 $("blogPhotoDialogContent").innerHTML=
 '<div class="blog-photo-top"><div class="blog-author">'+blogAvatarMarkup(author)+'<div><b>'+escapeHtml(blogPersonName(author))+'</b><span class="blog-author-function">'+escapeHtml(blogAuthorFunction(author,authorMeta))+'</span><div class="blog-author-date">'+escapeHtml(blogPublicationDate(p.created_at))+'</div></div></div><details class="blog-image-menu" id="blogPhotoOptions"><summary aria-label="Options de la photo">⋮</summary><div style="position:absolute;right:12px;top:43px;z-index:8;background:#fff;border:1px solid var(--line);border-radius:9px;padding:5px;box-shadow:0 8px 24px #0002"><button type="button" class="btn secondary" id="blogPhotoDownload">Télécharger</button></div></details></div>'+
 '<div class="blog-photo-stage"><img src="'+escapeHtml(signedUrl)+'" alt="Photo publiée dans le blog"></div>'+
 '<p class="blog-photo-caption">'+escapeHtml(p.caption).replace(/\n/g,"<br>")+'</p>'+
 '<div class="blog-photo-tools"><button type="button" class="btn secondary" id="blogPhotoLike">'+(liked?'♥ J’aime':'♡ J’aime')+' · '+count+'</button><button type="button" class="btn secondary" id="blogPhotoCommentFocus">Commenter · '+comments.length+'</button><button type="button" class="btn secondary" id="blogPhotoTagFocus">Identifier</button><button type="button" class="btn secondary" id="blogPhotoShare">Partager par messagerie</button></div>'+
 '<div class="blog-photo-mentions" id="blogPhotoMentionChips">'+(mentionHtml||'<span class="sub">Personne identifiée pour le moment.</span>')+'</div>'+
 '<div class="blog-tag-search" id="blogPhotoTagSearch"><input id="blogPhotoTagInput" type="search" placeholder="Rechercher un parent par nom ou prénom…"><div class="blog-tag-results hidden" id="blogPhotoTagResults"></div></div>'+
 '<div class="blog-comments" id="blogPhotoComments">'+comments.map(c=>{const person=profiles.find(x=>x.user_id===c.user_id);return '<div class="blog-comment">'+blogAvatarMarkup(person)+'<span><b>'+escapeHtml(blogPersonName(person))+'</b><small class="blog-author-function">'+escapeHtml(blogAuthorFunction(person,authorMeta))+'</small> : '+escapeHtml(c.body)+'</span></div>'}).join("")+'</div>'+
 '<form class="blog-comment-form" id="blogPhotoCommentForm"><input name="comment" maxlength="2000" required placeholder="Écrire un commentaire…"><button class="btn secondary" type="submit">Envoyer</button></form>';
 $("blogPhotoDownload").addEventListener("click",downloadBlogPhoto);
 $("blogPhotoLike").addEventListener("click",async()=>{
  const already=activeBlogPhoto.likes.some(x=>x.user_id===currentUser.id);
  if(already){const {error}=await client.from("blog_likes").delete().eq("post_id",p.id).eq("user_id",currentUser.id);if(error){alert(error.message);return}activeBlogPhoto.likes=activeBlogPhoto.likes.filter(x=>x.user_id!==currentUser.id)}
  else{const {error}=await client.from("blog_likes").insert({post_id:p.id,user_id:currentUser.id});if(error){alert(error.message);return}activeBlogPhoto.likes.push({post_id:p.id,user_id:currentUser.id})}
  renderBlogPhotoModal();loadSchoolBlog(activeBlogPhoto?.schoolId,activeBlogPhoto?.feedId||"blogFeed");
 });
 $("blogPhotoCommentFocus").addEventListener("click",()=>$("blogPhotoCommentForm")?.elements.comment.focus());
 $("blogPhotoTagFocus").addEventListener("click",()=>$("blogPhotoTagInput")?.focus());
 $("blogPhotoShare").addEventListener("click",()=>{
  pendingSharedPostId=p.id;closeBlogPhoto();
  const nav=$("memberNav");nav?.querySelector('[data-page="messaging-hub"]')?.click();
 });
 const tagInput=$("blogPhotoTagInput"),results=$("blogPhotoTagResults");
 tagInput.addEventListener("input",()=>{
  const q=tagInput.value.trim().toLocaleLowerCase("fr");
  if(!q){results.classList.add("hidden");results.innerHTML="";return}
  const matches=profiles.filter(person=>person.role==="parent"&&person.user_id!==currentUser.id&&!mentions.some(m=>m.mentioned_user_id===person.user_id)&&blogPersonName(person).toLocaleLowerCase("fr").includes(q)).slice(0,12);
  results.innerHTML=matches.map(person=>'<button type="button" class="blog-tag-result" data-tag-user="'+person.user_id+'">'+blogAvatarMarkup(person)+'<span>'+escapeHtml(blogPersonName(person))+'</span></button>').join("")||'<div class="empty">Aucun parent correspondant.</div>';
  results.classList.remove("hidden");
  results.querySelectorAll("[data-tag-user]").forEach(btn=>btn.addEventListener("click",async()=>{
   const userId=btn.dataset.tagUser;btn.disabled=true;
   const {error}=await client.from("blog_mentions").insert({post_id:p.id,mentioned_user_id:userId,created_by:currentUser.id});
   if(error){alert("Identification impossible : "+error.message);btn.disabled=false;return}
   activeBlogPhoto.mentions.push({mentioned_user_id:userId});tagInput.value="";results.classList.add("hidden");renderBlogPhotoModal();loadSchoolBlog(activeBlogPhoto?.schoolId,activeBlogPhoto?.feedId||"blogFeed");
  }));
 });
 $("blogPhotoCommentForm").addEventListener("submit",async e=>{
  e.preventDefault();const body=e.currentTarget.elements.comment.value.trim();if(!body)return;
  const {error}=await client.from("blog_comments").insert({post_id:p.id,user_id:currentUser.id,body});
  if(error){alert("Commentaire non envoyé : "+error.message);return}
  e.currentTarget.reset();
  const {data}=await client.from("blog_comments").select("id,post_id,user_id,body,created_at").eq("post_id",p.id).order("created_at");
  activeBlogPhoto.comments=data||[];renderBlogPhotoModal();loadSchoolBlog(activeBlogPhoto?.schoolId,activeBlogPhoto?.feedId||"blogFeed");
 });
}
function showBlogPhoto(post,signedUrl,profiles,likes,comments,mentions,authorMeta=[],schoolId=null,feedId="blogFeed"){
 activeBlogPhoto={post,signedUrl,profiles,likes,comments,mentions,authorMeta,schoolId,feedId};
 $("blogPhotoLightbox").classList.remove("hidden");renderBlogPhotoModal();
}
const schoolBlogLoadVersions=new Map();

let wsFriendHeartbeatTimer=null;
async function wsFriendHeartbeat(){
 if(!currentUser)return;
 const {error}=await client.rpc("ws241_heartbeat");
 if(error)console.warn("Présence amis indisponible :",error.message);
}
function showFriendPublicProfile(person){
 if(!person)return;
 let dialog=$("wsFriendProfileDialog");
 if(!dialog){
  dialog=document.createElement("dialog");dialog.id="wsFriendProfileDialog";
  dialog.innerHTML='<section class="ws-friend-profile-sheet"><button type="button" class="btn secondary ws-friend-profile-close">Fermer</button><div class="ws-friend-profile-content"></div></section>';
  document.body.append(dialog);
  dialog.querySelector(".ws-friend-profile-close").addEventListener("click",()=>dialog.close());
  dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close()});
 }
 const name=person.display_name||[person.first_name,person.last_name].filter(Boolean).join(" ")||"Membre Web School 241";
 const role=roleName(person.role,person.gender||person.civility)||person.role||"Membre";
 const photo=person.avatar_url?'<img class="ws-friend-profile-photo" src="'+escapeHtml(person.avatar_url)+'" alt="Photo de profil de '+escapeHtml(name)+'">':'';
 const isPlatformMember=["webmaster_admin","commercial_agent"].includes(person.role);
 const establishmentLabel=isPlatformMember?"Web School 241 — Certifié":(person.school_name||"Non renseigné");
 const facts=[["Rôle / fonction",role],["Poste",person.position_title||role],["Établissement",establishmentLabel]];
 dialog.querySelector(".ws-friend-profile-content").innerHTML=photo+'<h2>'+escapeHtml(name)+'</h2><div class="ws-friend-profile-facts">'+facts.map(([label,value])=>'<div><small>'+escapeHtml(label)+'</small><strong>'+escapeHtml(value)+'</strong></div>').join("")+'</div><p class="sub">Les informations scolaires et privées (notes, cours, devoirs et dossiers) ne sont pas accessibles depuis le profil d’ami.</p>';
 if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
}
async function loadFriendsWorkspace(prefix="friends"){
 const host=id=>$(prefix+id),search=host("SearchInput"),results=host("SearchResults"),requests=host("Requests"),friends=host("List"),online=host("Online");
 if(!results)return;
 const showError=(node,msg)=>{if(node)node.innerHTML='<div class="empty">'+escapeHtml(msg)+'</div>'};
 try{
  await wsFriendHeartbeat();
  const [requestRes,friendRes,onlineRes]=await Promise.all([
   client.rpc("ws241_list_friend_requests"),
   client.rpc("ws241_list_friends"),
   client.rpc("ws241_online_contacts")
  ]);
  for(const r of [requestRes,friendRes,onlineRes])if(r.error)throw r.error;
  const requestRows=requestRes.data||[],friendRows=friendRes.data||[],onlineRows=onlineRes.data||[];
  const friendProfiles=new Map();
 const personCard=(p,mode)=>{
   const profileId=p.user_id||p.requester_id;if(profileId)friendProfiles.set(profileId,p);
   const name=p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Membre Web School 241";
   const sub=[p.position_title||p.role,p.school_name].filter(Boolean).join(" · ");
   const avatar=p.avatar_url?'<img src="'+escapeHtml(p.avatar_url)+'" alt="" loading="lazy">':'<span class="ws-friend-avatar-fallback">'+escapeHtml(name.slice(0,1).toUpperCase())+'</span>';
   let action="";
   if(mode==="request")action='<div class="ws-friend-actions"><button type="button" class="btn primary" data-friend-accept="'+escapeHtml(p.requester_id)+'">Accepter</button><button type="button" class="btn secondary" data-friend-decline="'+escapeHtml(p.requester_id)+'">Décliner</button></div>';
   if(mode==="search"){
    const status=p.friendship_status==="accepted"?"Déjà ami(e)":p.friendship_status==="pending"?(p.requested_by_me?"Demande envoyée":"Demande reçue"):"Ajouter en ami";
    action='<div class="ws-friend-actions"><button type="button" class="btn secondary" data-profile-like="'+escapeHtml(p.user_id)+'" data-liked="'+String(!!p.liked_by_me)+'">'+(p.liked_by_me?"♥":"♡")+' J’aime · '+Number(p.profile_likes||0)+'</button>'+(p.friendship_status==="accepted"?"":p.friendship_status==="pending"?"":'<button type="button" class="btn primary" data-friend-add="'+escapeHtml(p.user_id)+'">Ajouter en ami</button>')+'</div>';
   }
   return '<article class="ws-friend-row"><div class="ws-friend-avatar">'+avatar+'</div><div class="ws-friend-info"><button type="button" class="ws-friend-name" data-friend-profile="'+escapeHtml(profileId||"")+'">'+escapeHtml(name)+'</button><small>'+escapeHtml(sub||"Membre Web School 241")+'</small></div>'+action+'</article>';
  };
  requests.innerHTML=requestRows.map(p=>personCard(p,"request")).join("")||'<div class="empty">Aucune demande d’amitié en attente.</div>';
  if(window.__wsFriendRequestFocusId){
   const focusId=String(window.__wsFriendRequestFocusId).replace(/[^0-9a-f-]/gi,"");
   const focusRequest=()=>{
    if(!focusId)return false;
    const action=requests.querySelector('[data-friend-accept="'+focusId+'"],[data-friend-decline="'+focusId+'"]');
    if(!action)return false;
    const card=action.closest(".ws-friend-row");card?.classList.add("ws-notification-focus");
    card?.scrollIntoView({behavior:"smooth",block:"center"});action.focus({preventScroll:true});
    window.__wsFriendRequestFocusId=null;return true;
   };
   if(!focusRequest())setTimeout(focusRequest,180);
  }
  friends.innerHTML=friendRows.map(p=>personCard(p,"friend")).join("")||'<div class="empty">Ton répertoire d’amis est encore vide.</div>';
  online.innerHTML=onlineRows.map(p=>{const profileId=p.user_id||p.id;if(profileId)friendProfiles.set(profileId,p);return '<article class="ws-friend-row ws-friend-online"><span class="ws-friend-presence-dot"></span><div class="ws-friend-info"><button type="button" class="ws-friend-name" data-friend-profile="'+escapeHtml(profileId||"")+'">'+escapeHtml(p.display_name||"Membre")+'</button><small>'+escapeHtml([p.position_title||p.role,p.school_name].filter(Boolean).join(" · "))+'</small></div><span class="ws-friend-online-label">En ligne</span></article>'}).join("")||'<div class="empty">Aucun contact autorisé actuellement connecté.</div>';
  const bindActions=()=>{
   [results,requests,friends,online].forEach(container=>container.querySelectorAll("[data-friend-profile]").forEach(button=>button.onclick=()=>showFriendPublicProfile(friendProfiles.get(button.dataset.friendProfile))));
   results.querySelectorAll("[data-friend-add]").forEach(b=>b.onclick=async()=>{b.disabled=true;const {error}=await client.rpc("ws241_send_friend_request",{p_target:b.dataset.friendAdd});if(error){alert("Demande impossible : "+error.message);b.disabled=false;return}await runSearch();await loadFriendsWorkspace(prefix)});
   requests.querySelectorAll("[data-friend-accept],[data-friend-decline]").forEach(b=>b.onclick=async()=>{b.disabled=true;const accept=b.hasAttribute("data-friend-accept"),id=b.dataset.friendAccept||b.dataset.friendDecline;const {error}=await client.rpc("ws241_respond_friend_request",{p_requester:id,p_accept:accept});if(error){alert("Réponse impossible : "+error.message);b.disabled=false;return}await loadFriendsWorkspace(prefix)});
   results.querySelectorAll("[data-profile-like]").forEach(b=>b.onclick=async()=>{b.disabled=true;const liked=b.dataset.liked==="true";const {error}=await client.rpc("ws241_toggle_profile_like",{p_target:b.dataset.profileLike,p_like:!liked});if(error){alert("Action impossible : "+error.message);b.disabled=false;return}await runSearch()});
  };
  let searchVersion=0;
  const runSearch=async()=>{
   const term=(search?.value||"").trim(),version=++searchVersion;
   if(term.length<2){results.innerHTML='<div class="empty">Tape au moins deux lettres pour rechercher un membre dans Web School 241.</div>';return}
   results.innerHTML='<div class="empty">Recherche…</div>';
   const {data,error}=await client.rpc("ws241_search_people",{p_query:term});
   if(version!==searchVersion)return;
   if(error){showError(results,"Recherche indisponible : "+error.message);return}
   results.innerHTML=(data||[]).map(p=>personCard(p,"search")).join("")||'<div class="empty">Aucun profil trouvé.</div>';
   bindActions();
  };
  if(search&&search.dataset.bound!=="true"){search.dataset.bound="true";search.addEventListener("input",runSearch)}
  bindActions();
  if(search?.value?.trim().length>=2)await runSearch();
  if(!wsFriendHeartbeatTimer){wsFriendHeartbeatTimer=setInterval(async()=>{if(currentUser){await wsFriendHeartbeat();if((window.__wsCurrentPage||"")==="friends"||(window.__wsCurrentPage||"")==="friends-global")await loadFriendsWorkspace(prefix)}},45000)}
 }catch(error){
  showError(requests,"Chargement des demandes impossible : "+error.message);
  showError(friends,"Chargement du répertoire impossible : "+error.message);
  showError(online,"Présence indisponible : "+error.message);
 }
}
async function loadWebmasterGlobalBlog(){
 const host=$("webmasterGlobalBlogFeed"),status=$("webmasterGlobalBlogStatus");
 if(!host||!status)return;
 const refreshButton=$("refreshWebmasterGlobalBlog");if(refreshButton&&refreshButton.dataset.bound!=="true"){refreshButton.dataset.bound="true";refreshButton.addEventListener("click",loadWebmasterGlobalBlog)}
 host.innerHTML='<div class="empty">Chargement des blogs des établissements…</div>';
 try{
  const cutoff=new Date(Date.now()-7*24*60*60*1000).toISOString();
  const {data:posts,error}=await client.from("blog_posts").select("id,school_id,author_id,caption,image_path,document_path,link_url,created_at").gte("created_at",cutoff).order("created_at",{ascending:false}).limit(500);
  if(error)throw error;
  if(!posts?.length){host.innerHTML='<div class="empty">Aucune publication dans les sept derniers jours.</div>';status.textContent="0 publication";return}
  const schoolIds=[...new Set(posts.map(p=>p.school_id))],postIds=posts.map(p=>p.id);
  const [schools,likes,comments]=await Promise.all([
   client.from("schools").select("id,name").in("id",schoolIds),
   client.from("blog_likes").select("post_id,user_id").in("post_id",postIds),
   client.from("blog_comments").select("post_id,user_id,body,created_at").in("post_id",postIds).order("created_at",{ascending:true})
  ]);
  for(const r of [schools,likes,comments])if(r.error)throw r.error;
  const userIds=[...new Set([...posts.map(p=>p.author_id),...(likes.data||[]).map(x=>x.user_id),...(comments.data||[]).map(x=>x.user_id)])];
  const [profiles,assignments]=await Promise.all([
   client.from("profiles").select("user_id,display_name,first_name,last_name,role,avatar_url,school_id").in("user_id",userIds),
   client.from("staff_assignments").select("user_id,position_title").eq("is_active",true).is("ended_at",null).in("user_id",userIds)
  ]);
  for(const r of [profiles,assignments])if(r.error)throw r.error;
  const schoolMap=Object.fromEntries((schools.data||[]).map(x=>[x.id,x.name]));
  const people=Object.fromEntries((profiles.data||[]).map(x=>[x.user_id,x]));
  const positions=Object.fromEntries((assignments.data||[]).map(x=>[x.user_id,x.position_title]));
  const likeNames={},commentRows={};(likes.data||[]).forEach(x=>(likeNames[x.post_id]??=[]).push(people[x.user_id]?.display_name||[people[x.user_id]?.first_name,people[x.user_id]?.last_name].filter(Boolean).join(" ")||"Membre"));(comments.data||[]).forEach(x=>(commentRows[x.post_id]??=[]).push(x));
  host.innerHTML="";
  for(const p of posts){
   const author=people[p.author_id],name=author?.display_name||[author?.first_name,author?.last_name].filter(Boolean).join(" ")||"Auteur";
   const {data:signed}=p.image_path||p.document_path?await client.storage.from("school-blog").createSignedUrl(p.image_path||p.document_path,3600):{data:null};
   const authorPosition=positions[p.author_id]||author?.role||"Membre";
   const commentMarkup=(commentRows[p.id]||[]).slice(-5).map(comment=>{const person=people[comment.user_id],commentName=person?.display_name||[person?.first_name,person?.last_name].filter(Boolean).join(" ")||"Membre";return '<div class="blog-comment"><span><b>'+escapeHtml(commentName)+'</b> : '+escapeHtml(comment.body)+'</span></div>'}).join("");
   const likerNames=(likeNames[p.id]||[]).slice(0,8).map(escapeHtml).join(", ");
   const card=document.createElement("article");card.className="blog-card";
   const webmasterCanDelete=currentProfile?.role==="webmaster_admin"&&!currentProfile?.school_id;
   card.innerHTML='<div class="blog-card-head"><div class="blog-author-identity"><div class="blog-author-name-line"><b>'+escapeHtml(name)+'</b><time class="blog-author-date">'+escapeHtml(blogPublicationDate(p.created_at))+'</time></div><span class="blog-author-function">'+escapeHtml(authorPosition)+' · '+escapeHtml(schoolMap[p.school_id]||"Établissement")+'</span></div>'+(webmasterCanDelete?'<button type="button" class="btn danger" data-global-post-delete="'+escapeHtml(p.id)+'" aria-label="Supprimer cette publication">Supprimer</button>':'')+'</div><p>'+escapeHtml(p.caption||"").replace(/\\n/g,"<br>")+'</p>'+(p.image_path&&signed?.signedUrl?'<img class="blog-card-photo" src="'+escapeHtml(signed.signedUrl)+'" alt="Publication du blog" loading="lazy">':p.document_path&&signed?.signedUrl?'<a class="blog-document-link" href="'+escapeHtml(signed.signedUrl)+'" target="_blank" rel="noopener">Ouvrir le document</a>':p.link_url?'<a class="blog-published-link" href="'+escapeHtml(p.link_url)+'" target="_blank" rel="noopener noreferrer">Ouvrir le lien</a>':"")+'<div class="blog-actions"><span>♥ '+(likeNames[p.id]||[]).length+' J’aime</span><span>'+escapeHtml(likerNames||"Aucun like")+'</span><span>Commentaires : '+(commentRows[p.id]||[]).length+'</span></div><div class="blog-comments">'+commentMarkup+'</div>';
   if(webmasterCanDelete){
    card.querySelector("[data-global-post-delete]")?.addEventListener("click",async()=>{
     if(!confirm("Supprimer définitivement cette publication du blog de l’établissement ?"))return;
     const button=card.querySelector("[data-global-post-delete]");if(button)button.disabled=true;
     try{
      const {error:deleteError}=await client.from("blog_posts").delete().eq("id",p.id).eq("school_id",p.school_id);
      if(deleteError)throw deleteError;
      const paths=[p.image_path,p.document_path].filter(Boolean);
      if(paths.length){const {error:storageError}=await client.storage.from("school-blog").remove(paths);if(storageError)console.warn("Publication supprimée, mais fichier à nettoyer dans le stockage :",storageError.message)}
      await loadWebmasterGlobalBlog();
     }catch(error){if(button)button.disabled=false;alert("Suppression impossible : "+error.message)}
    });
   }
   host.appendChild(card);
  }
  status.textContent=posts.length+" publication(s) · "+schoolIds.length+" établissement(s) · suppression disponible pour le Webmaster.";
 }catch(error){host.innerHTML='<div class="empty">Consultation globale impossible : '+escapeHtml(error.message)+'</div>';status.textContent="Vérifie les autorisations du blog Webmaster."}
}

async function loadSchoolServicePromos(){
 const host=$("schoolServicePromoRows"),status=$("schoolServicePromoStatus"),form=$("schoolServicePromoForm");
 if(!host||!currentProfile?.school_id)return;
 if(!isServicePromoAdmin()){host.innerHTML='<div class="empty">Accès réservé à la haute administration.</div>';return}
 if(form&&!form.dataset.bound){form.dataset.bound="true";
  const type=$("schoolOfferType"),period=$("schoolOfferPeriod");
  const syncType=()=>{period?.classList.toggle("hidden",type?.value!=="promotion");$("schoolOfferStartsAt").required=type?.value==="promotion";$("schoolOfferEndsAt").required=type?.value==="promotion"};
  type?.addEventListener("change",syncType);syncType();
  form.addEventListener("submit",async event=>{
   event.preventDefault();const button=$("schoolOfferPublishButton"),message=$("schoolServicePromoStatus");
   const offerType=type.value,title=$("schoolOfferTitle").value.trim(),description=$("schoolOfferDescription").value.trim(),responsible=$("schoolOfferResponsible"),responsibleOption=responsible.selectedOptions[0];
   if(!responsible.value||!responsibleOption){message.textContent="Choisis le responsable de cette offre.";return}
   const starts=$("schoolOfferStartsAt").value,ends=$("schoolOfferEndsAt").value;
   if(offerType==="promotion"&&(!starts||!ends||new Date(ends+"T23:59:59")<=new Date(starts+"T00:00:00"))){message.textContent="Pour une promotion, indique une période valide.";return}
   const file=$("schoolOfferImage").files[0];if(file&&file.size>15*1024*1024){message.textContent="L’image ne doit pas dépasser 15 Mo.";return}
   button.disabled=true;message.textContent="Publication en cours…";let imagePath=null;
   try{
    if(file){const blob=await compressPhoto(file,1400,1000000);imagePath=currentProfile.school_id+"/"+currentUser.id+"/"+crypto.randomUUID()+".webp";const {error:uploadError}=await client.storage.from("school-blog").upload(imagePath,blob,{contentType:"image/webp",upsert:false});if(uploadError)throw uploadError}
    const payload={school_id:currentProfile.school_id,offer_type:offerType,title,description,responsible_user_id:responsible.value,responsible_name:responsibleOption.textContent.split(" · ")[0],conditions:$("schoolOfferConditions").value.trim()||null,starts_at:starts?new Date(starts+"T00:00:00").toISOString():null,ends_at:ends?new Date(ends+"T23:59:59").toISOString():null,image_path:imagePath,status:"published",created_by:currentUser.id};
    const {error:insertError}=await client.from("school_service_promotions").insert(payload);if(insertError)throw insertError;
    form.reset();syncType();message.textContent="Publication ajoutée au Blog général. Tous les utilisateurs peuvent maintenant la consulter.";
    await loadSchoolServicePromos();
   }catch(error){if(imagePath)await client.storage.from("school-blog").remove([imagePath]);message.textContent="Publication impossible : "+error.message}
   finally{button.disabled=false}
  });
 }
 host.innerHTML='<div class="empty">Chargement des offres…</div>';if(status&&!status.textContent)status.textContent="Les services et promotions publiés sont automatiquement visibles dans le Blog général.";
 try{
  const [{data:offers,error},{data:people,error:peopleError}]=await Promise.all([
   client.from("school_service_promotions").select("id,offer_type,title,description,responsible_user_id,responsible_name,conditions,starts_at,ends_at,image_path,status,created_at").eq("school_id",currentProfile.school_id).order("created_at",{ascending:false}).limit(100),
   client.from("profiles").select("user_id,display_name,first_name,last_name,role").eq("school_id",currentProfile.school_id).order("display_name")
  ]);
  if(error)throw error;if(peopleError)throw peopleError;
  const select=$("schoolOfferResponsible");if(select){const current=select.value;select.innerHTML='<option value="">Choisir un responsable</option>'+(people||[]).filter(person=>["school_founder","school_director","school_staff","teacher"].includes(person.role)).map(person=>{const name=person.display_name||[person.first_name,person.last_name].filter(Boolean).join(" ")||"Membre";return '<option value="'+escapeHtml(person.user_id)+'">'+escapeHtml(name)+' · '+escapeHtml(roleName(person.role)||person.role)+'</option>'}).join("");if(current)select.value=current}
  if(!offers?.length){host.innerHTML='<div class="empty">Aucun service ni promotion enregistré pour cet établissement.</div>';return}
  host.innerHTML=offers.map(offer=>'<article class="service-promo-admin-card"><div class="service-promo-card-head"><span class="service-promo-type">'+(offer.offer_type==="promotion"?"Promotion":"Service")+'</span><span class="service-promo-status">'+(offer.status==="published"?"Publié":offer.status==="draft"?"Brouillon":"Archivé")+'</span></div><h3>'+escapeHtml(offer.title)+'</h3><p>'+escapeHtml(offer.description)+'</p><small>Responsable : '+escapeHtml(offer.responsible_name)+'</small>'+(offer.conditions?'<p class="service-promo-conditions">Conditions : '+escapeHtml(offer.conditions)+'</p>':"")+(offer.offer_type==="promotion"?'<small>Du '+escapeHtml(new Date(offer.starts_at).toLocaleDateString("fr-FR"))+' au '+escapeHtml(new Date(offer.ends_at).toLocaleDateString("fr-FR"))+'</small>':"")+'<div class="service-promo-card-actions">'+(offer.status==="published"?'<button type="button" class="btn secondary" data-offer-archive="'+offer.id+'">Retirer du blog</button>':'<button type="button" class="btn secondary" data-offer-publish="'+offer.id+'">Republier</button>')+'</div></article>').join("");
  host.querySelectorAll("[data-offer-archive],[data-offer-publish]").forEach(button=>button.addEventListener("click",async()=>{const id=button.dataset.offerArchive||button.dataset.offerPublish,next=button.dataset.offerArchive?"archived":"published";button.disabled=true;const {error:updateError}=await client.from("school_service_promotions").update({status:next,updated_at:new Date().toISOString()}).eq("id",id).eq("school_id",currentProfile.school_id);if(updateError){status.textContent="Mise à jour impossible : "+updateError.message;button.disabled=false;return}status.textContent=next==="archived"?"Publication retirée du Blog général.":"Publication remise en ligne dans le Blog général.";await loadSchoolServicePromos()}));
 }catch(error){host.innerHTML='<div class="empty">Chargement impossible : '+escapeHtml(error.message)+'</div>'}
}
async function loadPlatformServicePromoBlog(){
 const host=$("platformServicePromoFeed");if(!host)return;
 const refresh=$("refreshPlatformServicePromoBlog");if(refresh&&!refresh.dataset.bound){refresh.dataset.bound="true";refresh.addEventListener("click",loadPlatformServicePromoBlog)}
 host.innerHTML='<div class="empty">Chargement du Blog général…</div>';
 try{
  const {data:offers,error}=await client.from("school_service_promotions").select("id,school_id,offer_type,title,description,responsible_name,conditions,starts_at,ends_at,image_path,created_at,schools(name)").eq("status","published").order("created_at",{ascending:false}).limit(150);
  if(error)throw error;if(!offers?.length){host.innerHTML='<div class="empty">Aucun service ou promotion publié pour le moment.</div>';return}
  host.innerHTML="";
  for(const offer of offers){
   const card=document.createElement("article");card.className="blog-card service-promo-public-card";
   const {data:signed}=offer.image_path?await client.storage.from("school-blog").createSignedUrl(offer.image_path,3600):{data:null};
   const schoolName=offer.schools?.name||"Établissement";
   card.innerHTML='<div class="blog-card-head"><div><span class="service-promo-type">'+(offer.offer_type==="promotion"?"PROMOTION":"NOUVEAU SERVICE")+'</span><strong class="service-promo-school">'+escapeHtml(schoolName)+'</strong></div><time class="blog-author-date">'+escapeHtml(blogPublicationDate(offer.created_at))+'</time></div><h3>'+escapeHtml(offer.title)+'</h3><p>'+escapeHtml(offer.description).replace(/\n/g,"<br>")+'</p>'+(signed?.signedUrl?'<img class="blog-card-photo" src="'+escapeHtml(signed.signedUrl)+'" alt="'+escapeHtml(offer.title)+'">':"")+'<p class="service-promo-responsible">Responsable : <b>'+escapeHtml(offer.responsible_name)+'</b></p>'+(offer.conditions?'<p class="service-promo-conditions">Conditions : '+escapeHtml(offer.conditions)+'</p>':"")+(offer.offer_type==="promotion"?'<small class="service-promo-dates">Offre valable du '+escapeHtml(new Date(offer.starts_at).toLocaleDateString("fr-FR"))+' au '+escapeHtml(new Date(offer.ends_at).toLocaleDateString("fr-FR"))+'</small>':"");
   host.appendChild(card);
  }
 }catch(error){host.innerHTML='<div class="empty">Blog général indisponible : '+escapeHtml(error.message)+'</div>'}
}
async function loadSchoolBlog(schoolId=currentProfile?.school_id||currentSchoolData?.id,feedId="blogFeed"){
 if(typeof schoolId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(schoolId)){schoolId=currentProfile?.school_id||currentSchoolData?.id}
 const feed=$(feedId);if(!feed||!schoolId)return;
 const requestVersion=(schoolBlogLoadVersions.get(feedId)||0)+1;schoolBlogLoadVersions.set(feedId,requestVersion);
 const isCurrent=()=>schoolBlogLoadVersions.get(feedId)===requestVersion;
 feed.innerHTML='<div class="empty">Chargement…</div>';
 try{
  const cutoff=new Date(Date.now()-7*24*60*60*1000).toISOString();let posts=[],offset=0;const pageSize=500;
  while(true){const {data:page,error:err}=await client.from("blog_posts").select("id,author_id,caption,image_path,document_path,link_url,created_at").eq("school_id",schoolId).gte("created_at",cutoff).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+pageSize-1);if(err)throw err;posts.push(...(page||[]));if(!page||page.length<pageSize)break;offset+=pageSize}
  if(!isCurrent())return;
  if(!posts.length){feed.innerHTML='<div class="empty">Aucune publication au cours des 7 derniers jours. Les anciennes publications sont conservées dans les archives de l’établissement.</div>';return}
  const ids=posts.map(p=>p.id);
 const [likesRes,commentsRes,profilesRes,myLikesRes,mentionsRes]=await Promise.all([
  client.from("blog_likes").select("post_id,user_id").in("post_id",ids),
  client.from("blog_comments").select("id,post_id,user_id,body,created_at").in("post_id",ids).order("created_at"),
  client.rpc("school_member_directory",{p_school_id:schoolId}),
  client.from("blog_likes").select("post_id").eq("user_id",currentUser.id).in("post_id",ids),
  client.from("blog_mentions").select("id,post_id,mentioned_user_id,created_by").in("post_id",ids)
 ]);
 if(!isCurrent())return;
 for(const result of [likesRes,commentsRes,profilesRes,myLikesRes,mentionsRes])if(result.error)throw result.error;
 const profiles=profilesRes.data||[],people=Object.fromEntries(profiles.map(p=>[p.user_id,blogPersonName(p)]));
 const {data:authorMetaRows,error:authorMetaError}=await client.rpc("school_blog_author_directory",{p_school_id:schoolId});if(authorMetaError)console.warn("Métadonnées auteurs indisponibles",authorMetaError.message);const authorMeta=authorMetaRows||[];
 const myLikes=new Set((myLikesRes.data||[]).map(x=>x.post_id)),likes=likesRes.data||[],comments=commentsRes.data||[],mentions=mentionsRes.data||[];
 if(!isCurrent())return;feed.innerHTML="";
 for(const p of posts){
  const attachmentPath=p.image_path||p.document_path;const {data:signed}=attachmentPath?await client.storage.from("school-blog").createSignedUrl(attachmentPath,3600):{data:null};
  const card=document.createElement("article");card.className="blog-card";
  const ownLikes=likes.filter(x=>x.post_id===p.id),ownComments=comments.filter(x=>x.post_id===p.id),ownMentions=mentions.filter(x=>x.post_id===p.id);
  const author=profiles.find(x=>x.user_id===p.author_id);
  const blogExpiryMs=7*24*60*60*1000-(Date.now()-new Date(p.created_at).getTime());
  const expiryReminder=blogExpiryMs>0&&blogExpiryMs<=24*60*60*1000?'<p class="blog-expiry-reminder" role="status">Rappel : cette publication sera archivée dans les prochaines 24 heures.</p>':"";
  const canDeletePost=p.author_id===currentUser.id||currentProfile?.role==="school_director";
  card.innerHTML='<div class="blog-card-head"><div class="blog-author">'+(author?.avatar_url?'<button type="button" class="blog-avatar-open" data-avatar-open="'+escapeHtml(author.avatar_url)+'" data-avatar-name="'+escapeHtml(people[p.author_id]||"Membre de l’établissement")+'" aria-label="Agrandir la photo de '+escapeHtml(people[p.author_id]||"l’auteur")+'">'+blogAvatarMarkup(author,'blog-mini-avatar')+'</button>':blogAvatarMarkup(author))+'<div class="blog-author-identity"><div class="blog-author-name-line"><b>'+escapeHtml(people[p.author_id]||"Membre de l’établissement")+'</b><time class="blog-author-date" datetime="'+escapeHtml(p.created_at)+'">'+escapeHtml(blogPublicationDate(p.created_at))+'</time></div><span class="blog-author-function">'+escapeHtml(blogAuthorFunction(author,authorMeta))+'</span></div></div>'+(canDeletePost?'<button type="button" class="btn danger" data-post-delete="'+p.id+'" aria-label="Supprimer cette publication">Supprimer</button>':'')+'</div>'+
   expiryReminder+'<p>'+escapeHtml(p.caption).replace(/\n/g,"<br>")+'</p>'+
   (p.image_path&&signed?.signedUrl?'<img class="blog-card-photo" data-open-photo="'+p.id+'" src="'+escapeHtml(signed.signedUrl)+'" alt="Ouvrir la photo en grand" tabindex="0">':p.document_path&&signed?.signedUrl?'<a class="blog-document-link" href="'+escapeHtml(signed.signedUrl)+'" target="_blank" rel="noopener">📄 Ouvrir le document</a>':p.link_url?'<a class="blog-published-link" href="'+escapeHtml(p.link_url)+'" target="_blank" rel="noopener noreferrer">🔗 Ouvrir le lien</a>':'')+
   '<div class="blog-actions"><button class="btn secondary" data-like="'+p.id+'">'+(myLikes.has(p.id)?"♥ J’aime déjà":"♡ J’aime")+' · '+ownLikes.length+'</button><button class="btn secondary" data-comment-focus="'+p.id+'">Commenter · '+ownComments.length+'</button><button class="btn secondary" data-tag-open="'+p.id+'">Identifier</button></div>'+
   '<div class="blog-photo-mentions">'+ownMentions.map(m=>{const person=profiles.find(x=>x.user_id===m.mentioned_user_id);return person?'<span class="blog-mention-chip">'+blogAvatarMarkup(person)+'<span>'+escapeHtml(blogPersonName(person))+'</span></span>':''}).join("")+'</div>'+
   '<div class="blog-comments">'+ownComments.slice(-3).map(c=>{const commenter=profiles.find(x=>x.user_id===c.user_id);return '<div class="blog-comment">'+blogAvatarMarkup(commenter)+'<span><b>'+escapeHtml(people[c.user_id]||"Utilisateur")+'</b><small class="blog-author-function">'+escapeHtml(blogAuthorFunction(commenter,authorMeta))+'</small> : '+escapeHtml(c.body)+'</span></div>'}).join("")+'</div>'+
   '<form class="blog-comment-form" data-comment="'+p.id+'"><input name="comment" maxlength="2000" required placeholder="Écrire un commentaire…"><button class="btn secondary" type="submit">Envoyer</button></form>';
  const open=()=>showBlogPhoto(p,signed.signedUrl,profiles,ownLikes,ownComments,ownMentions,authorMeta,schoolId,feedId);
  card.querySelector("[data-post-delete]")?.addEventListener("click",async()=>{
   if(!confirm("Supprimer définitivement cette publication ?"))return;
   const deleteButton=card.querySelector("[data-post-delete]");if(deleteButton)deleteButton.disabled=true;
   const {error:deleteError}=await client.from("blog_posts").delete().eq("id",p.id).eq("school_id",schoolId);
   if(deleteError){if(deleteButton)deleteButton.disabled=false;alert("Suppression impossible : "+deleteError.message);return}
   if(p.image_path){const {error:storageError}=await client.storage.from("school-blog").remove([p.image_path]);if(storageError)console.warn("Publication supprimée, mais photo à nettoyer dans le stockage :",storageError.message)}
   await loadSchoolBlog(schoolId,feedId);
  });
  card.querySelector("[data-open-photo]")?.addEventListener("click",open);
  card.querySelector("[data-avatar-open]")?.addEventListener("click",e=>openBlogAvatarLightbox(e.currentTarget.dataset.avatarOpen,e.currentTarget.dataset.avatarName||"Membre de l’établissement"));
  card.querySelector("[data-open-photo]")?.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open()}});
  card.querySelector("[data-like]").addEventListener("click",async()=>{
   if(myLikes.has(p.id)){const {error}=await client.from("blog_likes").delete().eq("post_id",p.id).eq("user_id",currentUser.id);if(error){alert(error.message);return}}
   else{const {error}=await client.from("blog_likes").insert({post_id:p.id,user_id:currentUser.id});if(error){alert(error.message);return}}
   await loadSchoolBlog(schoolId,feedId);
  });
  card.querySelector("[data-comment-focus]").addEventListener("click",()=>card.querySelector('input[name="comment"]')?.focus());
  card.querySelector("[data-tag-open]").addEventListener("click",()=>signed?.signedUrl&&open());
  card.querySelector("form").addEventListener("submit",async e=>{
   e.preventDefault();const input=e.currentTarget.elements.comment,body=input.value.trim();if(!body)return;
   const {error:e2}=await client.from("blog_comments").insert({post_id:p.id,user_id:currentUser.id,body});
   if(e2){alert("Commentaire non envoyé : "+e2.message);return}await loadSchoolBlog(schoolId,feedId);
  });
  feed.append(card);
 }
 }catch(err){if(isCurrent())feed.textContent="Impossible de charger le blog : "+(err?.message||String(err))}
}
$("blogPhotoClose")?.addEventListener("click",closeBlogPhoto);
$("blogPhotoLightbox")?.addEventListener("click",e=>{if(e.target===$("blogPhotoLightbox"))closeBlogPhoto()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&activeBlogPhoto)closeBlogPhoto()});
$("blogPostForm").addEventListener("submit",async e=>{
 e.preventDefault();const status=$("blogPostStatus"),button=$("publishBlogPost"),photoFile=$("blogCamera")?.files[0]||$("blogImage").files[0],documentFile=$("blogDocument")?.files[0],caption=$("blogCaption").value.trim(),linkUrl=$("blogLinkUrl")?.value.trim()||"";
 const schoolId=currentProfile?.school_id||currentSchoolData?.id;if(!schoolId){status.textContent="Aucun établissement associé à ce profil.";return}
 const attachmentCount=[photoFile,documentFile,linkUrl].filter(Boolean).length;
 if(!caption&&!attachmentCount){status.textContent="Écris un texte ou ajoute une photo, un document ou un lien avant de publier.";return}
 if(attachmentCount>1){status.textContent="Choisis une seule pièce jointe par publication : photo, document ou lien.";return}
 if(photoFile&&photoFile.size>15*1024*1024){status.textContent="La photo ne doit pas dépasser 15 Mo.";return}
 if(documentFile&&documentFile.size>10*1024*1024){status.textContent="Le document ne doit pas dépasser 10 Mo.";return}
 if(linkUrl&&!/^https?:\/\//i.test(linkUrl)){status.textContent="Le lien doit commencer par https:// ou http://.";return}
 button.disabled=true;status.textContent="Publication en cours…";let path=null,documentPath=null;
 try{
  if(photoFile){const optimizedImage=await compressPhoto(photoFile,1600,1200000);path=schoolId+"/"+currentUser.id+"/"+crypto.randomUUID()+".webp";const {error:upErr}=await client.storage.from("school-blog").upload(path,optimizedImage,{contentType:"image/webp",upsert:false});if(upErr)throw upErr;}
  if(documentFile){const extension=(documentFile.name.split(".").pop()||"").toLowerCase(),mimeByExtension={pdf:"application/pdf",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",xls:"application/vnd.ms-excel",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",ppt:"application/vnd.ms-powerpoint",pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",odt:"application/vnd.oasis.opendocument.text",ods:"application/vnd.oasis.opendocument.spreadsheet",txt:"text/plain",csv:"text/csv"},allowedMimes=Object.values(mimeByExtension),documentMime=allowedMimes.includes(documentFile.type)?documentFile.type:mimeByExtension[extension];if(!documentMime)throw new Error("Format de document non pris en charge. Utilise PDF, Word, Excel, PowerPoint, ODT, ODS, TXT ou CSV.");const safeName=documentFile.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-100)||"document";documentPath=schoolId+"/"+currentUser.id+"/"+crypto.randomUUID()+"-"+safeName;const {error:upErr}=await client.storage.from("school-blog").upload(documentPath,documentFile,{contentType:documentMime,upsert:false});if(upErr)throw upErr;}
  const {data:post,error:postErr}=await client.from("blog_posts").insert({school_id:schoolId,author_id:currentUser.id,caption,image_path:path,document_path:documentPath,link_url:linkUrl||null}).select("id").single();if(postErr)throw postErr;
  const selected=[...$("blogMentions").selectedOptions].map(o=>o.value);
  if(selected.length){const {error:mentionErr}=await client.from("blog_mentions").insert(selected.map(mentioned_user_id=>({post_id:post.id,mentioned_user_id,created_by:currentUser.id})));if(mentionErr)status.textContent="Publication créée, mais les identifications n’ont pas toutes été enregistrées : "+mentionErr.message}
  $("blogCaption").value="";$("blogImage").value="";if($("blogCamera"))$("blogCamera").value="";if($("blogDocument"))$("blogDocument").value="";if($("blogLinkUrl"))$("blogLinkUrl").value="";$("blogLinkField")?.classList.add("hidden");$("blogMentions").selectedIndex=-1;
  if(!status.textContent.startsWith("Publication créée"))status.textContent="Publication partagée avec l’établissement.";
  await loadSchoolBlog();
 }catch(err){if(path||documentPath){const uploaded=[path,documentPath].filter(Boolean);await client.storage.from("school-blog").remove(uploaded).catch(()=>{})}status.textContent="Publication impossible : "+err.message}
 finally{button.disabled=false}
});
$("blogLinkToggle")?.addEventListener("click",()=>{$("blogLinkField")?.classList.toggle("hidden");if(!$("blogLinkField")?.classList.contains("hidden"))$("blogLinkUrl")?.focus()});
$("refreshBlog").addEventListener("click",()=>loadSchoolBlog());
function blogArrayBufferToBase64(buffer){const bytes=new Uint8Array(buffer);let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary)}
async function downloadSchoolBlogArchives(){
 const schoolId=currentProfile?.school_id||currentSchoolData?.id,status=$("blogArchiveStatus"),link=$("downloadBlogArchives");
 if(!schoolId||!["school_founder","school_director"].includes(currentProfile?.role))return;
 if(!("CompressionStream" in window)){status.textContent="La compression n’est pas prise en charge par ce navigateur.";return}
 link?.setAttribute("aria-disabled","true");if(link)link.classList.add("is-downloading");status.textContent="Récupération de toutes les publications et des photos…";
 try{
  const [{data:rows,error:archiveError},{data:livePosts,error:postsError}]=await Promise.all([
   client.rpc("school_blog_archive_directory",{p_school_id:schoolId}),
   client.from("blog_posts").select("id,author_id,caption,image_path,created_at").eq("school_id",schoolId).order("created_at",{ascending:false}).order("id",{ascending:false})
  ]);
  if(archiveError)throw archiveError;if(postsError)throw postsError;
  const archive={format:"Web School 241 — Archives complètes du blog",version:2,school:{id:schoolId,name:currentSchoolData?.name||""},exported_at:new Date().toISOString(),retention_days:7,archives:rows||[],current_posts:livePosts||[]};
  let imagesIncluded=0,imagesUnavailable=0;
  const attachPhoto=async(entry,path)=>{if(!path)return;const {data:file,error:fileError}=await client.storage.from("school-blog").download(path);if(fileError||!file){entry.photo_archive_status="photo indisponible dans le stockage";imagesUnavailable++;return}entry.photo_archive={file_name:path.split("/").pop(),content_type:file.type||"image/webp",encoding:"base64",data:blogArrayBufferToBase64(await file.arrayBuffer())};imagesIncluded++};
  for(const batch of archive.archives){for(const entry of batch.archive_data?.posts||[])await attachPhoto(entry,entry.post?.image_path)}
  for(const entry of archive.current_posts)await attachPhoto(entry,entry.image_path);
  const raw=new Blob([JSON.stringify(archive)]),compressed=await new Response(raw.stream().pipeThrough(new CompressionStream("gzip"))).blob();
  const url=URL.createObjectURL(compressed),download=document.createElement("a");download.href=url;download.download="web-school-241-archives-completes-"+new Date().toISOString().slice(0,10)+".json.gz";document.body.appendChild(download);download.click();download.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
  const archivedCount=archive.archives.reduce((n,x)=>n+(Number(x.posts_count)||0),0),totalPosts=archivedCount+archive.current_posts.length;
  status.textContent="Téléchargement terminé : "+totalPosts+" publications et "+imagesIncluded+" photos incluses."+(imagesUnavailable?" "+imagesUnavailable+" photo(s) n’ont pas pu être récupérées.":"");
 }catch(err){status.textContent="Téléchargement des archives impossible : "+(err?.message||String(err))}
 finally{link?.removeAttribute("aria-disabled");link?.classList.remove("is-downloading")}
}
$("downloadBlogArchives")?.addEventListener("click",e=>{e.preventDefault();if(e.currentTarget.getAttribute("aria-disabled")!=="true")downloadSchoolBlogArchives()});
function startSchoolBlog(){
 const schoolId=currentProfile?.school_id||currentSchoolData?.id;if(!schoolId)return;$("blogComposer").classList.toggle("hidden",!["school_founder","school_director","school_staff","teacher","parent"].includes(currentProfile.role));$("downloadBlogArchives")?.classList.toggle("hidden",!["school_founder","school_director"].includes(currentProfile.role));$("blogMentionsWrap")?.classList.toggle("hidden",currentProfile.role==="parent");loadBlogPeople(schoolId);loadSchoolBlog(schoolId);
 if(blogLiveChannel)client.removeChannel(blogLiveChannel);
 blogLiveChannel=client.channel("school-blog-"+schoolId).on("postgres_changes",{event:"*",schema:"public",table:"blog_posts",filter:"school_id=eq."+schoolId},()=>loadSchoolBlog(schoolId)).on("postgres_changes",{event:"*",schema:"public",table:"blog_comments"},()=>loadSchoolBlog(schoolId)).on("postgres_changes",{event:"*",schema:"public",table:"blog_likes"},()=>loadSchoolBlog(schoolId)).subscribe();
}
function messagingSchoolId(){return currentProfile?.school_id||currentSchoolData?.id||null}
function ensureMessageInboxControls(panelId,formId,layoutId,threadId){
 const panel=$(panelId),form=$(formId),layout=$(layoutId);if(!panel||!form||!layout)return;
 let toggle=panel.querySelector("[data-message-new-toggle]");
 if(!toggle){toggle=document.createElement("button");toggle.type="button";toggle.className="btn secondary message-new-toggle";toggle.dataset.messageNewToggle="1";toggle.textContent="＋ Nouveau message";form.parentElement.insertBefore(toggle,form);toggle.addEventListener("click",()=>{form.classList.toggle("message-form-open");toggle.textContent=form.classList.contains("message-form-open")?"Fermer le nouveau message":"＋ Nouveau message";if(form.classList.contains("message-form-open"))form.scrollIntoView({block:"nearest",behavior:"smooth"})})}
 const thread=$(threadId);if(thread&&!thread.dataset.backControl){thread.dataset.backControl="1";thread.addEventListener("click",e=>{if(e.target.closest("[data-message-back]")){layout.classList.remove("message-thread-open");layout.classList.add("message-inbox-open");if(panelId==="platformMessagingPanel"||panelId==="schoolMessagingPanel"){window.__webschoolNavigate?.("messaging-hub");loadMessagingInbox();}}})}
 layout.classList.add("message-inbox-open");
}

let schoolMessageContacts=[];
function messageContactLabel(p){
 const name=p.display_name||"Membre";
 const role=roleName(p.role,p.gender||p.civility);
 const extra=(p.role==="teacher"||(p.class_levels||[]).length)?(p.class_levels||[]).join(", "):p.service_title||"";
 return name+" — "+role+(extra?" · "+extra:"");
}
function populateMessageRecipients(kind){
 const field=$("messagePersonField"),select=$("messagePerson"),hint=$("messageRecipientHint");
 const self=currentUser.id;
 let candidates=schoolMessageContacts.filter(p=>p.user_id!==self);
 if(kind==="direction")candidates=candidates.filter(p=>["school_founder","school_director"].includes(p.role));
 else if(kind==="secretariat")candidates=candidates.filter(p=>p.role==="school_staff"&&/secr[ée]tariat|secr[ée]taire/i.test(p.service_title||""));
 else if(kind==="teachers")candidates=candidates.filter(p=>p.role==="teacher"||(p.class_levels||[]).length>0);
 else if(kind==="parents")candidates=candidates.filter(p=>p.role==="parent");
 else if(kind==="all_staff")candidates=candidates.filter(p=>["school_staff","teacher"].includes(p.role));
 else if(kind==="direct")candidates=schoolMessageContacts.filter(p=>p.user_id!==self);
 candidates.sort((a,b)=>messageContactLabel(a).localeCompare(messageContactLabel(b),"fr"));
 select.innerHTML=candidates.map(p=>'<option value="'+p.user_id+'">'+escapeHtml(messageContactLabel(p))+'</option>').join("")||'<option disabled value="">Aucun destinataire disponible</option>';
 field.classList.toggle("hidden",!["direction","secretariat","teachers","parents","all_staff","direct"].includes(kind));
 const singleRecipient=!["school_founder","school_director"].includes(currentProfile?.role)||kind==="parents";
 hint.textContent=candidates.length?(candidates.length+" personne(s) autorisée(s). "+(singleRecipient?"Choisissez un seul correspondant pour préserver la confidentialité.":"Vous pouvez sélectionner plusieurs personnes.")):"Aucun membre correspondant n’est encore enregistré.";
 select.multiple=!singleRecipient;
 select.size=singleRecipient?1:6;
 $("selectAllRecipients").classList.toggle("hidden",singleRecipient);
 $("clearAllRecipients").classList.toggle("hidden",singleRecipient);
 $("selectAllRecipients").disabled=!candidates.length;$("clearAllRecipients").disabled=!candidates.length;
}
async function loadSchoolMessaging(){
 ensureMessageInboxControls("schoolMessagingPanel","messageNewForm","schoolMessagingPanel","schoolMessageThread");
 const schoolId=messagingSchoolId();if(!schoolId){$("schoolConversationList").innerHTML='<div class="empty">Ouvrez d’abord l’espace d’un établissement pour accéder à sa messagerie.</div>';return}
 $("schoolConversationList").innerHTML='<div class="empty">Chargement…</div>';
 const {data:people,error:peopleError}=await client.rpc("school_message_identity_directory",{p_school_id:schoolId});
 if(peopleError){$("schoolConversationList").textContent="Contacts indisponibles : "+peopleError.message;return}
 schoolMessageContacts=people||[];
 const targetType=$("messageTargetType"),actorRole=currentProfile?.role;
 const recipientOptions=actorRole==="parent"
  ?[["direction","Direction / fondatrice"],["teachers","Enseignants de mes enfants"],["direct","Une personne autorisée"]]
  :["school_founder","school_director"].includes(actorRole)
   ?[["direction","Direction / fondatrice"],["secretariat","Secrétariat"],["teachers","Enseignants"],["parents","Parents d’élèves"],["all_staff","Équipe de l’établissement"],["direct","Une personne précise"]]
   :[["direction","Direction / fondatrice"],["parents","Parents de mes élèves"],["all_staff","Équipe de l’établissement"],["direct","Une personne autorisée"]];
 const previousKind=targetType.value;
 targetType.innerHTML=recipientOptions.map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join("");
 targetType.value=recipientOptions.some(([value])=>value===previousKind)?previousKind:recipientOptions[0][0];
 targetType.onchange=()=>populateMessageRecipients(targetType.value);
 $("selectAllRecipients").onclick=()=>[...$("messagePerson").options].forEach(o=>{if(!o.disabled)o.selected=true});
 $("clearAllRecipients").onclick=()=>[...$("messagePerson").options].forEach(o=>o.selected=false);
 populateMessageRecipients($("messageTargetType").value);
 const {data:members,error:memberError}=await client.from("school_conversation_members").select("conversation_id,last_read_at").eq("user_id",currentUser.id).eq("school_id",schoolId);
 if(memberError){$("schoolConversationList").textContent="Conversations indisponibles : "+memberError.message;return}
 const ids=(members||[]).map(x=>x.conversation_id);
 if(!ids.length){$("schoolConversationList").innerHTML='<div class="empty">Aucune conversation. Démarrez un échange avec un service ou une personne.</div>';return}
 const {data:conversations,error:convError}=await client.from("school_conversations").select("id,subject,conversation_type,service_key,last_message_at,created_by").in("id",ids).order("last_message_at",{ascending:false});
 if(convError){$("schoolConversationList").textContent="Conversations indisponibles : "+convError.message;return}
 const {data:allMembers}=await client.from("school_conversation_members").select("conversation_id,user_id").in("conversation_id",ids);
 $("schoolConversationList").innerHTML="";
 (conversations||[]).forEach(c=>{
  const button=document.createElement("button");button.type="button";button.className="message-conversation-row"+(activeSchoolConversationId===c.id?" active":"");const membership=(members||[]).find(m=>m.conversation_id===c.id);const unread=!membership?.last_read_at||new Date(c.last_message_at)>new Date(membership.last_read_at);const peers=(allMembers||[]).filter(m=>m.conversation_id===c.id&&m.user_id!==currentUser.id).map(m=>schoolMessageContacts.find(p=>p.user_id===m.user_id)?.display_name||"Correspondant");const peerLabel=peers.length?peers.join(", "):"Conversation";button.innerHTML="<b>"+escapeHtml(peerLabel)+(unread?' <span style="color:var(--g)">• Nouveau</span>':"")+"</b><small>"+escapeHtml(c.subject||"Échange")+" · "+new Date(c.last_message_at).toLocaleString("fr-FR")+"</small>";
  button.addEventListener("click",()=>openSchoolConversation(c.id,c.subject));$("schoolConversationList").append(button);
 });
 if(activeSchoolConversationId&&ids.includes(activeSchoolConversationId))await openSchoolConversation(activeSchoolConversationId,(conversations||[]).find(c=>c.id===activeSchoolConversationId)?.subject);
}
function messageContentMarkup(rawBody){
 const body=String(rawBody||"");
 const match=body.match(/^\[\[WS241_LOCATION:([-+]?\d+(?:\.\d+)?),([-+]?\d+(?:\.\d+)?)\]\](?:\n([\s\S]*))?$/);
 if(!match)return '<div class="message-bubble-text">'+escapeHtml(body)+'</div>';
 const lat=Number(match[1]),lng=Number(match[2]),caption=match[3]||"Position partagée";
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return '<div class="message-bubble-text">Position partagée invalide.</div>';
 const d=.004,bbox=[lng-d,lat-d,lng+d,lat+d].join("%2C"),mapUrl="https://www.openstreetmap.org/?mlat="+lat+"&mlon="+lng+"#map=16/"+lat+"/"+lng;
 const embed="https://www.openstreetmap.org/export/embed.html?bbox="+bbox+"&layer=mapnik&marker="+lat+"%2C"+lng;
 return '<div class="message-location-card"><div class="message-location-caption">📍 '+escapeHtml(caption)+'</div><iframe title="Carte de la position partagée" loading="lazy" referrerpolicy="no-referrer" src="'+embed+'"></iframe><a href="'+mapUrl+'" target="_blank" rel="noopener noreferrer">Ouvrir la carte</a></div>';
}
async function shareCurrentMessageLocation(kind,conversationId,schoolId,subject,button){
 if(!navigator.geolocation){alert("La géolocalisation n’est pas disponible sur cet appareil.");return}
 if(!window.isSecureContext){alert("Le partage de position nécessite une connexion sécurisée HTTPS.");return}
 button.disabled=true;const previous=button.textContent;button.textContent="Localisation…";
 try{
  const position=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:15000,maximumAge:30000}));
  const lat=Number(position.coords.latitude.toFixed(6)),lng=Number(position.coords.longitude.toFixed(6));
  const row={conversation_id:conversationId,sender_id:currentUser.id,body:"[[WS241_LOCATION:"+lat+","+lng+"]]\nMa position"};
  if(kind==="school")row.school_id=schoolId;
  const {error}=await client.from(kind==="school"?"school_messages":"platform_messages").insert(row);
  if(error)throw error;
  if(kind==="school"){await openSchoolConversation(conversationId,subject);await loadSchoolMessaging()}
  else{await openPlatformConversation(conversationId,subject);await loadPlatformMessaging()}
 }catch(err){
  const message=err?.code===1?"Autorise l’accès à ta position dans les réglages du navigateur.":err?.code===2?"Position introuvable. Vérifie le GPS et réessaie.":err?.code===3?"La localisation a pris trop de temps. Réessaie.":(err?.message||"Impossible de partager la position.");
  alert("Partage de position impossible : "+message);
 }finally{button.disabled=false;button.textContent=previous}
}
async function openSchoolConversation(conversationId,subject){
 activeSchoolConversationId=conversationId;
 await client.from("school_conversation_members").update({last_read_at:new Date().toISOString()}).eq("conversation_id",conversationId).eq("user_id",currentUser.id);
 const {data:members}=await client.from("school_conversation_members").select("user_id").eq("conversation_id",conversationId);
 const ids=(members||[]).map(x=>x.user_id);
 const {data:profiles,error:profilesError}=await client.rpc("school_message_identity_directory",{p_school_id:messagingSchoolId()});
 if(profilesError){$("schoolMessageThread").textContent="Profils des correspondants indisponibles : "+profilesError.message;return}
 const people=(profiles||[]).filter(p=>ids.includes(p.user_id));
 const {data:messages,error}=await client.from("school_messages").select("id,sender_id,body,created_at,shared_post_id").eq("conversation_id",conversationId).order("created_at",{ascending:true}).limit(100);
 if(error){$("schoolMessageThread").textContent="Messages indisponibles : "+error.message;return}
 let html='<div class="message-thread-head"><button type="button" class="message-back-button" data-message-back aria-label="Retour aux conversations">‹</button><div><b>'+escapeHtml(subject||"Conversation")+'</b><small>Conversation privée</small></div><span class="message-online-dot" aria-label="Messagerie active"></span></div><div class="message-thread-body" id="schoolMessageThreadBody">';
 for(const m of messages||[]){
  const mine=m.sender_id===currentUser.id,author=people.find(p=>p.user_id===m.sender_id)||(mine?currentProfile:null);
  html+='<div class="message-bubble'+(mine?" mine":"")+'">'+messageAuthorMarkup(author,mine)+messageContentMarkup(m.body);
  if(m.shared_post_id){
   const {data:post}=await client.from("blog_posts").select("caption,image_path").eq("id",m.shared_post_id).maybeSingle();
   if(post?.image_path){const {data:signed}=await client.storage.from("school-blog").createSignedUrl(post.image_path,3600);if(signed?.signedUrl)html+='<img src="'+escapeHtml(signed.signedUrl)+'" alt="Photo partagée">'}
   if(post?.caption)html+='<div>'+escapeHtml(post.caption)+'</div>';
  }
  html+='<small>'+new Date(m.created_at).toLocaleString("fr-FR")+'</small></div>';
 }
 html+='</div><div class="message-emoji-tools" aria-label="Émojis rapides">'+["😀","😂","😊","😍","🙏","👏","👍","❤️","🎉","😢","🤔","📚"].map(e=>'<button type="button" data-message-emoji="'+e+'" aria-label="Ajouter '+e+'">'+e+'</button>').join("")+'</div><div class="message-compose-tools"><button type="button" class="btn secondary message-location-button" id="schoolShareLocation">📍 Position</button></div><form id="schoolMessageForm" class="message-compose"><input name="message" maxlength="5000" placeholder="'+(pendingSharedPostId?"Ajouter un message avec la photo…":"Écrire un message…")+'"><button class="btn primary message-send-icon" type="submit" aria-label="Envoyer" title="Envoyer">➤</button></form>';
 $("schoolMessageThread").innerHTML=html;
 const body=$("schoolMessageThreadBody");body.scrollTop=body.scrollHeight;
 $("schoolMessageThread").querySelectorAll("[data-message-emoji]").forEach(btn=>btn.addEventListener("click",()=>{const input=$("schoolMessageForm")?.elements.message;if(!input)return;const a=input.selectionStart??input.value.length,b=input.selectionEnd??input.value.length,emoji=btn.dataset.messageEmoji;input.value=input.value.slice(0,a)+emoji+input.value.slice(b);input.focus();input.setSelectionRange(a+emoji.length,a+emoji.length)}));
 $("schoolShareLocation")?.addEventListener("click",e=>shareCurrentMessageLocation("school",conversationId,messagingSchoolId(),subject,e.currentTarget));
 $("schoolMessageForm").addEventListener("submit",async e=>{
  e.preventDefault();const input=e.currentTarget.elements.message,bodyText=input.value.trim(),shared=pendingSharedPostId;
  if(!bodyText&&!shared)return;
  const {error:sendError}=await client.from("school_messages").insert({conversation_id:conversationId,school_id:messagingSchoolId(),sender_id:currentUser.id,body:bodyText||(shared?"Photo partagée":"Message"),shared_post_id:shared||null});
  if(sendError){alert("Message non envoyé : "+sendError.message);return}
  pendingSharedPostId=null;await openSchoolConversation(conversationId,subject);await loadSchoolMessaging();
 });
 if(messagingLiveChannel)client.removeChannel(messagingLiveChannel);
 messagingLiveChannel=client.channel("school-messages-"+conversationId).on("postgres_changes",{event:"INSERT",schema:"public",table:"school_messages",filter:"conversation_id=eq."+conversationId},()=>openSchoolConversation(conversationId,subject)).subscribe();
}
$("messageNewForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const schoolId=messagingSchoolId(),status=$("messageStartStatus"),kind=$("messageTargetType").value,subject=$("messageSubject").value.trim();
 if(!schoolId){status.textContent="Aucun établissement sélectionné.";return}
 let recipients=[...$("messagePerson").selectedOptions].filter(o=>!o.disabled).map(o=>o.value);
 recipients=[...new Set(recipients.filter(id=>id&&id!==currentUser.id))];
 const firstMessage=$("messageFirstBody").value.trim();
 if(!recipients.length){status.textContent="Sélectionnez au moins un destinataire.";return}
 if(!subject||!firstMessage){status.textContent="Indiquez un objet et rédigez votre message.";return}
 const button=$("startSchoolConversation");button.disabled=true;status.textContent="Envoi du message…";
 try{
  const {data:conversation,error}=await client.from("school_conversations").insert({school_id:schoolId,subject:subject||"Nouvelle conversation",conversation_type:recipients.length>1?"service":"direct",service_key:kind==="direct"?null:kind,created_by:currentUser.id}).select("id,subject").single();
  if(error)throw error;
  const participants=[currentUser.id,...recipients].map(user_id=>({conversation_id:conversation.id,school_id:schoolId,user_id}));
  const {error:memberError}=await client.from("school_conversation_members").insert(participants);
  if(memberError)throw memberError;
  const {error:messageError}=await client.from("school_messages").insert({conversation_id:conversation.id,school_id:schoolId,sender_id:currentUser.id,body:firstMessage});
  if(messageError)throw messageError;
  $("messageSubject").value="";$("messageFirstBody").value="";status.textContent="Message envoyé. Conversation créée avec "+recipients.length+" destinataire(s).";
  activeSchoolConversationId=conversation.id;await loadSchoolMessaging();await openSchoolConversation(conversation.id,conversation.subject);
 }catch(err){
  status.textContent="Envoi impossible : "+(err?.message||String(err))+". Vérifiez le destinataire et réessayez.";
  status.setAttribute("role","alert");
  status.scrollIntoView({block:"nearest",behavior:"smooth"});
  console.error("Web School 241 — échec création conversation établissement :",err);
 }
 finally{button.disabled=false}
});
$("refreshSchoolMessaging")?.addEventListener("click",loadSchoolMessaging);
let platformMessageContacts=[],activePlatformConversationId=null,platformMessagingLiveChannel=null;
let platformSelectedRecipientIds=new Set(),platformRecipientSelectionMode=false,platformLongPressTimer=null,platformLongPressTriggered=false;
function platformVisibleMessageContacts(){
 if(currentProfile?.role==="webmaster_admin"){
  const schoolId=$("platformSchoolFilter")?.value||"";
  return schoolId?platformMessageContacts.filter(p=>p.school_id===schoolId):[];
 }
 return platformMessageContacts;
}
function populatePlatformSchoolFilter(){
 const field=$("platformSchoolFilterField"),select=$("platformSchoolFilter");
 if(!field||!select)return;
 const isWebmaster=currentProfile?.role==="webmaster_admin";
 field.classList.toggle("hidden",!isWebmaster);
 if(!isWebmaster)return;
 const previous=select.value;
 const schools=[...new Map(platformMessageContacts.filter(p=>p.school_id).map(p=>[p.school_id,{id:p.school_id,name:p.school_name||"Établissement"}])).values()].sort((a,b)=>a.name.localeCompare(b.name,"fr"));
 select.innerHTML='<option value="">Choisir un établissement…</option>'+schools.map(s=>'<option value="'+s.id+'">'+escapeHtml(s.name)+'</option>').join("");
 if(schools.some(s=>s.id===previous))select.value=previous;
 select.onchange=()=>{platformSelectedRecipientIds.clear();platformRecipientSelectionMode=false;renderPlatformRecipientList()};
}
function updatePlatformRecipientSelectionUI(){
 const header=$("platformRecipientSelectionHeader"),list=$("platformRecipientList"),all=$("platformSelectAllCheckbox"),count=$("platformSelectionCount"),visible=platformVisibleMessageContacts();
 if(header)header.classList.toggle("hidden",!platformRecipientSelectionMode);
 if(list)list.classList.toggle("platform-selection-active",platformRecipientSelectionMode);
 if(all){all.checked=visible.length>0&&visible.every(p=>platformSelectedRecipientIds.has(p.user_id));all.indeterminate=visible.some(p=>platformSelectedRecipientIds.has(p.user_id))&&!all.checked}
 if(count)count.textContent=visible.filter(p=>platformSelectedRecipientIds.has(p.user_id)).length+" sélectionné(s)";
 if(list)list.querySelectorAll("[data-platform-recipient]").forEach(row=>{const checked=platformSelectedRecipientIds.has(row.dataset.platformRecipient);row.classList.toggle("selected",checked);row.setAttribute("aria-selected",String(checked));const box=row.querySelector("input");if(box)box.checked=checked});
}
function togglePlatformRecipient(id){if(platformSelectedRecipientIds.has(id))platformSelectedRecipientIds.delete(id);else platformSelectedRecipientIds.add(id);updatePlatformRecipientSelectionUI()}
function renderPlatformRecipientList(){
 const list=$("platformRecipientList");if(!list)return;
 const visible=platformVisibleMessageContacts();
 if(currentProfile?.role==="webmaster_admin"&&!$("platformSchoolFilter")?.value){list.innerHTML='<div class="empty">Choisissez un établissement pour afficher ses correspondants.</div>';updatePlatformRecipientSelectionUI();return}
 list.innerHTML=visible.map(p=>'<button type="button" role="option" aria-selected="false" class="platform-recipient-row" data-platform-recipient="'+p.user_id+'"><input class="platform-recipient-check" type="checkbox" tabindex="-1" aria-hidden="true"><span class="platform-recipient-info"><b>'+escapeHtml(p.display_name||"Membre")+'</b><small>'+escapeHtml([p.recipient_group||p.role,p.school_name,p.service_title].filter(Boolean).join(" — "))+'</small></span></button>').join("")||'<div class="empty">Aucun contact autorisé pour cet établissement.</div>';
 list.querySelectorAll("[data-platform-recipient]").forEach(row=>{
  const id=row.dataset.platformRecipient;
  row.addEventListener("pointerdown",()=>{platformLongPressTriggered=false;platformLongPressTimer=setTimeout(()=>{platformLongPressTriggered=true;if(!platformRecipientSelectionMode){platformRecipientSelectionMode=true;platformSelectedRecipientIds.clear()}if(!platformSelectedRecipientIds.has(id))platformSelectedRecipientIds.add(id);updatePlatformRecipientSelectionUI()},480)});
  ["pointerup","pointerleave","pointercancel"].forEach(ev=>row.addEventListener(ev,()=>{if(platformLongPressTimer){clearTimeout(platformLongPressTimer);platformLongPressTimer=null}}));
  row.addEventListener("contextmenu",e=>e.preventDefault());
  row.addEventListener("click",()=>{if(platformLongPressTriggered){platformLongPressTriggered=false;return}if(!platformRecipientSelectionMode){platformRecipientSelectionMode=true;platformSelectedRecipientIds.clear()}togglePlatformRecipient(id)});
 });
 updatePlatformRecipientSelectionUI();
}
$("platformSelectAllCheckbox")?.addEventListener("change",e=>{const visible=platformVisibleMessageContacts();if(e.target.checked)visible.forEach(p=>platformSelectedRecipientIds.add(p.user_id));else visible.forEach(p=>platformSelectedRecipientIds.delete(p.user_id));updatePlatformRecipientSelectionUI()});

function platformContactLabel(p){return [p.recipient_group||p.role||"Contact",p.display_name||"Membre",p.school_name,p.service_title].filter(Boolean).join(" — ")}
async function loadPlatformMessaging(){
 ensureMessageInboxControls("platformMessagingPanel","platformMessageNewForm","platformMessagingPanel","platformMessageThread");
 const list=$("platformConversationList"),hint=$("platformMessageDirectoryHint"),status=$("platformMessageStatus");if(!list)return;list.innerHTML='<div class="empty">Chargement…</div>';
 const {data:people,error:de}=await client.rpc("platform_message_identity_directory");if(de){list.textContent="Accès indisponible : "+de.message;if(hint)hint.textContent="Vérifiez les droits du compte.";return}
 platformMessageContacts=people||[];platformSelectedRecipientIds.clear();platformRecipientSelectionMode=false;populatePlatformSchoolFilter();renderPlatformRecipientList();
 if(hint)hint.textContent=platformMessageContacts.length?platformMessageContacts.length+" contact(s) disponible(s).":"Aucun correspondant autorisé n’est encore enregistré.";
 if(status&&!platformMessageContacts.length)status.textContent="Aucun destinataire disponible pour votre fonction.";
 const {data:members,error:me}=await client.from("platform_conversation_members").select("conversation_id,last_read_at").eq("user_id",currentUser.id);if(me){list.textContent="Conversations indisponibles : "+me.message;return}
 const ids=(members||[]).map(x=>x.conversation_id);if(!ids.length){list.innerHTML='<div class="empty">Aucun échange officiel pour le moment.</div>';$("platformMessageThread").innerHTML='<div class="empty">Choisissez un destinataire pour commencer.</div>';return}
 const {data:convs,error:ce}=await client.from("platform_conversations").select("id,subject,last_message_at,created_by").in("id",ids).order("last_message_at",{ascending:false});if(ce){list.textContent=ce.message;return}
 const {data:allMembers}=await client.from("platform_conversation_members").select("conversation_id,user_id").in("conversation_id",ids);
 list.innerHTML="";(convs||[]).forEach(c=>{const m=(members||[]).find(x=>x.conversation_id===c.id),unread=!m?.last_read_at||new Date(c.last_message_at)>new Date(m.last_read_at),b=document.createElement("button");b.type="button";b.className="message-conversation-row"+(activePlatformConversationId===c.id?" active":"");const peers=(allMembers||[]).filter(x=>x.conversation_id===c.id&&x.user_id!==currentUser.id).map(x=>platformMessageContacts.find(p=>p.user_id===x.user_id)?.display_name||platformMessageContacts.find(p=>p.user_id===x.user_id)?.school_name||"Correspondant");const peerLabel=peers.length?peers.join(", "):"Échange officiel";b.innerHTML="<b>"+escapeHtml(peerLabel)+(unread?' <span style="color:var(--g)">• Nouveau</span>':"")+"</b><small>"+escapeHtml(c.subject||"Échange officiel")+" · "+new Date(c.last_message_at).toLocaleString("fr-FR")+"</small>";b.onclick=()=>openPlatformConversation(c.id,c.subject);list.append(b)});
 if(activePlatformConversationId&&ids.includes(activePlatformConversationId))await openPlatformConversation(activePlatformConversationId,(convs||[]).find(c=>c.id===activePlatformConversationId)?.subject);
}
async function openPlatformConversation(id,subject){
 activePlatformConversationId=id;await client.from("platform_conversation_members").update({last_read_at:new Date().toISOString()}).eq("conversation_id",id).eq("user_id",currentUser.id);
 const {data:members,error:me}=await client.from("platform_conversation_members").select("user_id").eq("conversation_id",id);if(me){$("platformMessageThread").textContent=me.message;return}
 const ids=(members||[]).map(x=>x.user_id),self={...currentProfile,user_id:currentUser.id,display_name:currentProfile?.display_name||currentUser?.email||"Mon compte"},people=[self,...platformMessageContacts].filter((p,i,a)=>ids.includes(p.user_id)&&a.findIndex(x=>x.user_id===p.user_id)===i);
 const {data:msgs,error}=await client.from("platform_messages").select("id,sender_id,body,created_at").eq("conversation_id",id).order("created_at",{ascending:true}).limit(150);if(error){$("platformMessageThread").textContent=error.message;return}
 let html='<div class="message-thread-head"><button type="button" class="message-back-button" data-message-back aria-label="Retour aux conversations">‹</button><div><b>'+escapeHtml(subject||"Échange officiel")+'</b><small>Correspondance officielle</small></div><span class="message-online-dot" aria-label="Messagerie active"></span></div><div class="message-thread-body" id="platformMessageThreadBody">';
 for(const m of msgs||[]){const mine=m.sender_id===currentUser.id,a=people.find(p=>p.user_id===m.sender_id)||(mine?self:null);html+='<div class="message-bubble'+(mine?" mine":"")+'">'+messageAuthorMarkup(a,mine)+messageContentMarkup(m.body)+'<small>'+new Date(m.created_at).toLocaleString("fr-FR")+'</small></div>'}
 html+='</div><div class="message-emoji-tools">'+["😀","😊","🙏","👏","👍","❤️","📚","📄"].map(e=>'<button type="button" data-platform-emoji="'+e+'">'+e+'</button>').join("")+'</div><div class="message-compose-tools"><button type="button" class="btn secondary message-location-button" id="platformShareLocation">📍 Position</button></div><form id="platformMessageForm" class="message-compose"><input name="message" maxlength="5000" placeholder="Écrire un message officiel…" required><button class="btn primary message-send-icon" type="submit" aria-label="Envoyer" title="Envoyer">➤</button></form>';
 $("platformMessageThread").innerHTML=html;$("platformMessagingPanel")?.classList.remove("message-inbox-open");$("platformMessagingPanel")?.classList.add("message-thread-open");const body=$("platformMessageThreadBody");body.scrollTop=body.scrollHeight;
 $("platformMessageThread").querySelectorAll("[data-platform-emoji]").forEach(b=>b.onclick=()=>{const i=$("platformMessageForm")?.elements.message;if(!i)return;const a=i.selectionStart??i.value.length,z=i.selectionEnd??i.value.length,e=b.dataset.platformEmoji;i.value=i.value.slice(0,a)+e+i.value.slice(z);i.focus();i.setSelectionRange(a+e.length,a+e.length)});
 $("platformShareLocation")?.addEventListener("click",e=>shareCurrentMessageLocation("platform",id,null,subject,e.currentTarget));
 $("platformMessageForm").onsubmit=async e=>{e.preventDefault();const input=e.currentTarget.elements.message,bodyText=input.value.trim();if(!bodyText)return;const b=e.currentTarget.querySelector("button");b.disabled=true;const {error:se}=await client.from("platform_messages").insert({conversation_id:id,sender_id:currentUser.id,body:bodyText});b.disabled=false;if(se){alert("Message non envoyé : "+se.message);return}await openPlatformConversation(id,subject);await loadPlatformMessaging()};
 if(platformMessagingLiveChannel)client.removeChannel(platformMessagingLiveChannel);platformMessagingLiveChannel=client.channel("platform-messages-"+id).on("postgres_changes",{event:"INSERT",schema:"public",table:"platform_messages",filter:"conversation_id=eq."+id},()=>openPlatformConversation(id,subject)).subscribe();
}
$("platformMessageNewForm")?.addEventListener("submit",async e=>{e.preventDefault();const status=$("platformMessageStatus"),subject=$("platformMessageSubject").value.trim(),firstMessage=$("platformMessageFirstBody").value.trim(),recipients=[...platformSelectedRecipientIds].filter(x=>x&&x!==currentUser.id);if(currentProfile?.role==="webmaster_admin"&&!$("platformSchoolFilter")?.value){status.textContent="Choisissez d’abord un établissement.";return}if(!recipients.length){status.textContent="Sélectionnez au moins un destinataire.";return}if(!firstMessage){status.textContent="Rédigez votre message avant de l’envoyer.";return}const b=$("platformMessageStart");b.disabled=true;status.textContent="Envoi du message…";try{const {data:c,error:ce}=await client.from("platform_conversations").insert({subject:subject||"Échange officiel",created_by:currentUser.id}).select("id,subject").single();if(ce)throw ce;const participants=[...new Set([currentUser.id,...recipients])].map(user_id=>({conversation_id:c.id,user_id}));const {error:me}=await client.from("platform_conversation_members").insert(participants);if(me)throw me;const {error:messageError}=await client.from("platform_messages").insert({conversation_id:c.id,sender_id:currentUser.id,body:firstMessage});if(messageError)throw messageError;$("platformMessageSubject").value="";$("platformMessageFirstBody").value="";platformSelectedRecipientIds.clear();platformRecipientSelectionMode=false;renderPlatformRecipientList();status.textContent="Message envoyé à "+recipients.length+" destinataire(s).";activePlatformConversationId=c.id;await loadPlatformMessaging();await openPlatformConversation(c.id,c.subject)}catch(err){status.textContent="Envoi impossible : "+(err?.message||String(err))+". Vérifiez le destinataire et réessayez.";status.setAttribute("role","alert");status.scrollIntoView({block:"nearest",behavior:"smooth"});console.error("Web School 241 — échec création conversation officielle :",err)}finally{b.disabled=false}});
$("schoolRecipientConfirm")?.addEventListener("click",()=>{const recipients=[...($("messagePerson")?.selectedOptions||[])].filter(o=>!o.disabled&&o.value&&o.value!==currentUser?.id);if(!recipients.length){$("messageStartStatus").textContent="Sélectionnez au moins un destinataire avant de continuer.";return}$("schoolMessageDetails")?.classList.remove("hidden");$("schoolRecipientConfirm")?.classList.add("hidden");$("messageSubject")?.focus({preventScroll:true})});
$("platformRecipientConfirm")?.addEventListener("click",()=>{const recipients=[...platformSelectedRecipientIds].filter(id=>id&&id!==currentUser?.id);if(currentProfile?.role==="webmaster_admin"&&!$("platformSchoolFilter")?.value){$("platformMessageStatus").textContent="Choisissez d’abord un établissement.";return}if(!recipients.length){$("platformMessageStatus").textContent="Sélectionnez au moins un destinataire avant de continuer.";return}$("platformMessageDetails")?.classList.remove("hidden");$("platformRecipientConfirm")?.classList.add("hidden");$("platformMessageSubject")?.focus({preventScroll:true})});
$("refreshPlatformMessaging")?.addEventListener("click",loadPlatformMessaging);


async function wsFetchAllRows(buildQuery){
 const rows=[];
 for(let offset=0;;offset+=1000){
  const {data,error}=await buildQuery(offset,offset+999);
  if(error)throw error;
  rows.push(...(data||[]));
  if(!data||data.length<1000)break;
 }
 return rows;
}
function renderStorageBucketSegments(barId,legendId,bucketUsage,scalePercent=null){
 const bar=$(barId),legend=$(legendId);if(!bar)return;
 const entries=Object.entries(bucketUsage||{}).map(([name,value])=>({name,bytes:Math.max(0,Number(value?.bytes)||0),files:Math.max(0,Number(value?.files)||0)})).filter(item=>item.bytes>0).sort((a,b)=>b.bytes-a.bytes);
 const total=entries.reduce((sum,item)=>sum+item.bytes,0);
 if(!entries.length){bar.classList.remove("segmented");bar.innerHTML="";bar.style.display="";if(legend)legend.textContent="Répartition par espace indisponible.";return}
 const colors=["#14764b","#e2bd31","#1769a6","#9b59b6","#e76f51","#0f766e","#64748b","#c084fc"];
 const bucketLabels={"platform-assets":"Identité de la plateforme","profile-avatars":"Photos de profil","school-blog":"Médias du blog","school-logos":"Logos et couvertures des écoles","student-photos":"Photos des élèves"};
 const label=name=>bucketLabels[name]||name;
 const format=bytes=>bytes>=1073741824?(bytes/1073741824).toLocaleString("fr-FR",{maximumFractionDigits:2})+" Go":bytes>=1048576?(bytes/1048576).toLocaleString("fr-FR",{maximumFractionDigits:2})+" Mo":bytes>=1024?(bytes/1024).toLocaleString("fr-FR",{maximumFractionDigits:1})+" Ko":Math.round(bytes)+" octets";
 bar.classList.add("segmented");bar.style.display="flex";const scale=scalePercent===null?1:Math.max(0,Math.min(100,Number(scalePercent)||0))/100;bar.style.transform="scaleX("+scale+")";
 bar.innerHTML=entries.map((item,index)=>'<span title="'+escapeHtml(label(item.name))+' · '+format(item.bytes)+' · '+item.files+' fichier(s)'+'" style="width:'+(item.bytes/total*100).toFixed(3)+'%;background:'+colors[index%colors.length]+'"></span>').join("");
 if(legend)legend.innerHTML=entries.map((item,index)=>'<span><i style="background:'+colors[index%colors.length]+'"></i><b>'+escapeHtml(label(item.name))+'</b> · '+format(item.bytes)+' ('+item.files+')</span>').join("");
}

async function renderSchoolAllocatedMemory(){
 const role=currentProfile?.role,host=$("memberNewBase"),storageGrid=$("schoolStorageMetrics"),storageNote=$("schoolStorageNote"),summary=$("schoolDashboardSummary");
 if(!host)return;
 let isDirector=role==="school_director";
 if(role==="school_founder"&&currentProfile?.school_id&&currentUser?.id){
  const {data:directorAssignments}=await client.from("staff_assignments").select("position_code,position_title").eq("school_id",currentProfile.school_id).eq("user_id",currentUser.id).eq("is_active",true).is("service_schedule_id",null);
  isDirector=(directorAssignments||[]).some(item=>item.position_code==="school_director"||/directeur/i.test(item.position_title||""));
 }
 const isSecretary=role==="school_staff"&&typeof adminIsSecretary==="function"&&adminIsSecretary();
 const isLeadership=["school_founder","school_director"].includes(role);
 const isSchoolAdmin=isLeadership||isSecretary;
 storageGrid?.classList.toggle("hidden",!isDirector);
 storageNote?.classList.toggle("hidden",!isDirector);
 if(summary)summary.classList.toggle("hidden",!isSchoolAdmin&&role!=="teacher");
 const welcome=$("schoolMemoryWelcome"),description=$("schoolMemoryDescription");
 if(welcome)welcome.textContent=currentSchoolData?.name||"Accueil de l’établissement";
 if(description)description.textContent=isDirector?"Vue d’ensemble administrative et capacité de stockage de votre établissement.":isSchoolAdmin?"Vue d’ensemble chiffrée de l’administration de votre établissement.":role==="teacher"?"Indicateurs de votre ou vos classes uniquement.":"Votre espace personnel Web School 241.";
 if(!isDirector){
  ["schoolMemoryUsedPercent","schoolMemoryRemainingPercent"].forEach(id=>{if($(id))$(id).textContent="—"});
  ["schoolMemoryUsedCapacity","schoolMemoryRemainingCapacity"].forEach(id=>{if($(id))$(id).textContent="Le suivi du stockage est réservé au directeur de l’établissement."});
  ["schoolMemoryUsedBar","schoolMemoryRemainingBar"].forEach(id=>{if($(id))$(id).style.transform="scaleX(0)"});
 }
 if(!isSchoolAdmin&&role!=="teacher")return;
 const target=$("schoolDashboardSummary");
 if(!target)return;
 target.innerHTML='<div class="empty">Actualisation des indicateurs…</div>';
 try{
  const {data,error}=await client.functions.invoke("create-school-member",{body:{action:"school-dashboard-summary"}});
  if(error||data?.error||data?.success!==true)throw new Error(data?.error||error?.message||"Indicateurs indisponibles.");
  const number=n=>Number(n||0).toLocaleString("fr-FR");
  const bar=(value,max)=>'<div class="school-summary-track"><span style="width:'+Math.max(0,Math.min(100,max?Number(value)/max*100:0))+'%"></span></div>';
  if(data.role==="teacher"){
   const classes=data.classes||[];
   target.innerHTML='<div class="school-summary-heading"><h3>Mes classes</h3><span>Année '+escapeHtml(data.academic_year||"")+'</span></div>'+(classes.length?classes.map(cl=>{
    const capacity=cl.capacity_configured?number(cl.capacity):"Non configurée";
    const count=Number(cl.student_count||0),cap=Number(cl.capacity||0),pct=cl.capacity_configured&&cap?Math.min(100,count/cap*100):0;
    return '<article class="school-summary-class"><div class="school-summary-class-head"><div><strong>'+escapeHtml(cl.name)+'</strong><small>'+escapeHtml(cl.grade_level||"Niveau non précisé")+'</small></div><b>'+number(count)+' élève(s)</b></div><div class="school-summary-track"><span style="width:'+pct+'%"></span></div><div class="school-summary-facts"><span>Filles <b>'+number(cl.girls_count)+'</b></span><span>Garçons <b>'+number(cl.boys_count)+'</b></span><span>Capacité <b>'+capacity+'</b></span><span>Places libres <b>'+(cl.capacity_configured?number(cl.places_remaining):"—")+'</b></span></div><p class="school-summary-note">'+number(cl.individual_seat_count)+' place(s) individuelle(s) · '+number(cl.bench_table_count)+' table(s)-banc × '+number(cl.seats_per_bench)+' place(s)</p></article>';
   }).join(""):'<div class="empty">'+escapeHtml(data.message||"Aucune classe ne vous est affectée.")+'</div>');
   return;
  }
  const max=Math.max(1,Number(data.classroom_count||0),Number(data.student_count||0),Number(data.staff_count||0),Number(data.total_capacity||0),Number(data.total_bench_tables||0),Number(data.total_individual_seats||0));
  const metrics=[
   ["Élèves inscrits",number(data.student_count),number(data.girls_count)+" filles · "+number(data.boys_count)+" garçons","students","👩‍🎓"],
   ["Salles de classe",number(data.classroom_count),"Consulter les classes et leurs élèves","classes","🏫"],
   ["Personnel",number(data.staff_count),"Comptes actifs de l’établissement","admin","👥"],
   ["Places disponibles",number(data.available_places),number(data.unconfigured_classroom_count)+" salle(s) sans capacité configurée","classes","🪑"],
   ["Capacité totale",number(data.total_capacity),number(data.configured_classroom_count)+" salle(s) configurée(s)","classes","📐"],
   ["Tables-bancs",number(data.total_bench_tables),"Mobilier déclaré dans les salles","classes","🪑"],
   ["Places individuelles",number(data.total_individual_seats),"Tables et chaises configurées","classes","🧑‍🎓"]
  ];
  target.innerHTML='<div class="school-summary-heading"><div><h3>Vue générale de l’administration</h3><p class="school-summary-intro">Chaque indicateur est un accès direct à sa rubrique de gestion.</p></div><span>Année '+escapeHtml(data.academic_year||"")+'</span></div><div class="school-summary-grid">'+metrics.map(item=>'<button type="button" class="school-summary-metric school-summary-link" data-dashboard-route="'+item[3]+'" aria-label="Ouvrir la gestion : '+item[0]+'"><span class="school-summary-metric-label"><i aria-hidden="true">'+item[4]+'</i>'+item[0]+'</span><strong>'+item[1]+'</strong><small>'+item[2]+'</small>'+bar(Number(item[1])||0,max)+'<span class="school-summary-action">Gérer <b aria-hidden="true">↗</b></span></button>').join("")+'</div><button type="button" class="school-summary-inventory school-summary-inventory-link" data-dashboard-route="classes" aria-label="Ouvrir la gestion des classes et des ressources"><span class="school-summary-inventory-head"><strong>Mobilier et autres ressources</strong><span>'+(data.resource_count?number(data.resource_count)+" référence(s) en stock":"Inventaire non renseigné")+'</span><b aria-hidden="true">↗</b></span><span class="school-summary-resource-list">'+((data.resources||[]).length?data.resources.map(item=>'<span><b>'+escapeHtml(item.name)+'</b><small>'+number(item.quantity)+' '+escapeHtml(item.unit)+'</small></span>').join(""):'<span class="empty">Les quantités apparaîtront dès que l’inventaire sera renseigné.</span>')+'</span><span class="school-summary-note">Consulter, ajouter, modifier ou retirer les équipements dans la gestion des locaux.</span></button>';
 }catch(error){
  target.innerHTML='<div class="empty">Indicateurs indisponibles : '+escapeHtml(error.message||"Erreur de chargement.")+'</div>';
 }
 if(!target.dataset.dashboardLinksBound){
  target.dataset.dashboardLinksBound="1";
  target.addEventListener("click",event=>{
   const link=event.target.closest("[data-dashboard-route]");
   if(!link)return;
   const route=link.dataset.dashboardRoute;
   const navButton=document.querySelector('#drawerMenu button[data-page="'+route+'"]')||document.querySelector('button[data-page="'+route+'"]');
   if(navButton)navButton.click();
  });
 }
 if(isDirector){
  const setText=(id,value)=>{if($(id))$(id).textContent=value};
  const setBar=(id,pct,kind)=>{const barNode=$(id);if(!barNode)return;barNode.style.transform="scaleX("+Math.max(0,Math.min(100,pct))/100+")";barNode.classList.remove("level-green","level-yellow","level-red");barNode.classList.add(kind)};
  try{
   const {data,error}=await client.functions.invoke("webmaster-storage-manager",{body:{action:"school-storage-usage"}});
   if(error||data?.error||data?.success!==true)throw new Error(data?.error||error?.message||"Mesure indisponible.");
   const quota=Math.max(0,Number(data.quota_bytes)||0),used=Math.max(0,Number(data.used_bytes)||0),remaining=Math.max(0,Number(data.remaining_bytes)||0);
   const format=bytes=>bytes>=1073741824?(bytes/1073741824).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" Go":bytes>=1048576?(bytes/1048576).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" Mo":bytes>=1024?(bytes/1024).toLocaleString("fr-FR",{maximumFractionDigits:1})+" Ko":Math.round(bytes)+" octets";
   const usedPct=quota?Math.min(100,used/quota*100):0,remainingPct=quota?Math.max(0,remaining/quota*100):0;
   setText("schoolMemoryUsedPercent",usedPct.toLocaleString("fr-FR",{maximumFractionDigits:2})+" %");
   setText("schoolMemoryRemainingPercent",remainingPct.toLocaleString("fr-FR",{maximumFractionDigits:2})+" %");
   setText("schoolMemoryUsedCapacity","Utilisé : "+format(used)+" / "+format(quota)+" · "+Number(data.file_count||0).toLocaleString("fr-FR")+" fichier(s)");
   setText("schoolMemoryRemainingCapacity","Disponible : "+format(remaining)+" sur "+format(quota));
   setBar("schoolMemoryUsedBar",usedPct,usedPct>=90?"level-red":usedPct>=80?"level-yellow":"level-green");
   setBar("schoolMemoryRemainingBar",remainingPct,remainingPct<=10?"level-red":remainingPct<=40?"level-yellow":"level-green");
   renderStorageBucketSegments("schoolMemoryUsedBar","schoolMemoryBucketLegend",data.bucket_usage,usedPct);
  }catch(error){
   setText("schoolMemoryUsedPercent","—");setText("schoolMemoryRemainingPercent","—");
   setText("schoolMemoryUsedCapacity","Mesure indisponible : "+error.message);
   setText("schoolMemoryRemainingCapacity","Le quota attribué n’a pas pu être vérifié.");
  }
 }
}
async function loadWebmasterSchoolStaffDirectory(){
 const host=$("webmasterSchoolStaffRows"),status=$("webmasterSchoolStaffStatus"),search=$("webmasterSchoolStaffSearch");
 if(!host||currentProfile?.role!=="webmaster_admin")return;
 host.innerHTML='<div class="empty">Chargement des comptes des établissements…</div>';
 if(status)status.textContent="Lecture des comptes administrateurs et de leurs établissements…";
 try{
  const {data:profiles,error}=await client.from("profiles")
   .select("user_id,display_name,first_name,last_name,role,gender,civility,phone,avatar_url,school_id,created_at")
   .in("role",["school_founder","school_director","school_staff","teacher"])
   .order("role",{ascending:true}).order("last_name",{ascending:true}).limit(2000);
  if(error)throw error;
  const schoolIds=[...new Set((profiles||[]).map(p=>p.school_id).filter(Boolean))];
  let schoolMap=new Map();
  if(schoolIds.length){
   const {data:schools,error:schoolError}=await client.from("schools").select("id,name,status").in("id",schoolIds);
   if(schoolError)throw schoolError;
   schoolMap=new Map((schools||[]).map(s=>[s.id,s]));
  }
  webmasterSchoolStaffCache=(profiles||[]).map(p=>{
   const school=schoolMap.get(p.school_id);
   return {...p,school_name:school?.name||"Établissement non renseigné",school_status:school?.status||""};
  });
  const render=()=>{
   const term=String(search?.value||"").trim().toLocaleLowerCase("fr");
   const rows=webmasterSchoolStaffCache.filter(p=>[p.display_name,p.first_name,p.last_name,p.phone,p.role,p.school_name].some(v=>String(v||"").toLocaleLowerCase("fr").includes(term)));
   host.innerHTML=rows.length?rows.map(p=>{
    const name=p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Compte sans nom";
    const role=roleName(p.role,p.gender||p.civility)||p.role;
    return '<article class="personnel-agent-row">'+
     (p.avatar_url?'<img src="'+escapeHtml(p.avatar_url)+'" alt="" style="width:38px;height:38px;border-radius:50%;object-fit:cover">':'<span class="admin-staff-list-avatar">'+escapeHtml(name.split(/\\s+/).map(x=>x[0]||"").slice(0,2).join("").toUpperCase())+'</span>')+
     '<div class="personnel-agent-main"><button type="button" class="webmaster-profile-link" data-webmaster-profile="'+escapeHtml(p.user_id)+'">'+escapeHtml(name)+'</button><small>'+escapeHtml(role)+' · '+escapeHtml(p.school_name)+'</small><small>'+escapeHtml(p.phone||"Téléphone non renseigné")+'</small></div>'+
     '<span class="personnel-agent-status">'+escapeHtml(p.role==="school_founder"?"Fondatrice":p.role==="school_director"?"Directeur":p.role==="teacher"?"Enseignant":"Personnel")+'</span></article>';
   }).join(""):'<div class="empty">'+(term?"Aucun compte ne correspond à cette recherche.":"Aucun compte de personnel d’établissement enregistré.")+'</div>';
   if(status)status.textContent=rows.length+" compte(s) affiché(s) · "+webmasterSchoolStaffCache.length+" compte(s) rattaché(s) à un établissement.";
  };
  if(search&&search.dataset.bound!=="true"){search.dataset.bound="true";search.addEventListener("input",render)}
  render();
 }catch(error){
  host.innerHTML='<div class="empty">Impossible de charger le personnel des établissements : '+escapeHtml(error?.message||"Erreur inconnue")+'</div>';
  if(status)status.textContent="Vérifie les autorisations de lecture des profils et des établissements.";
  console.error("Personnel global Webmaster",error);
 }
}
let webmasterSchoolStaffCache=[];
async function openWebmasterStaffProfile(userId){
 if(currentProfile?.role!=="webmaster_admin")return;
 let person=webmasterSchoolStaffCache.find(item=>item.user_id===userId);
 if(!person){
  const {data,error}=await client.from("profiles").select("user_id,display_name,first_name,last_name,role,gender,civility,phone,avatar_url,school_id,created_at").eq("user_id",userId).maybeSingle();
  if(error||!data)return;
  let schoolName="";
  if(data.school_id){const school=await client.from("schools").select("name").eq("id",data.school_id).maybeSingle();schoolName=school.data?.name||"";}
  person={...data,school_name:schoolName};
 }
 let dialog=$("webmasterStaffProfileDialog");
 if(!dialog){
  dialog=document.createElement("dialog");dialog.id="webmasterStaffProfileDialog";
  dialog.innerHTML='<section class="ws-profile-sheet"><button type="button" class="btn secondary ws-profile-close">Fermer</button><div class="ws-profile-content"></div></section>';
  document.body.append(dialog);dialog.querySelector(".ws-profile-close").addEventListener("click",()=>dialog.close());
  dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close()});
 }
 const name=person.display_name||[person.first_name,person.last_name].filter(Boolean).join(" ")||"Compte sans nom";
 const role=roleName(person.role,person.gender||person.civility)||person.role;
 const photo=person.avatar_url?'<img src="'+escapeHtml(person.avatar_url)+'" alt="" class="ws-profile-photo">':'';
 const rows=[["Fonction",role],["Établissement",person.school_name],["Téléphone",person.phone],["Compte créé",person.created_at?new Date(person.created_at).toLocaleDateString("fr-FR"):""]];
 dialog.querySelector(".ws-profile-content").innerHTML=photo+'<h2>'+escapeHtml(name)+'</h2><div class="ws-profile-fields">'+rows.map(([label,value])=>'<div><small>'+escapeHtml(label)+'</small><strong>'+escapeHtml(value||"Non renseigné")+'</strong></div>').join("")+'</div>';
 if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
}
document.addEventListener("click",event=>{
 const trigger=event.target.closest("[data-webmaster-profile]");
 if(trigger){event.preventDefault();openWebmasterStaffProfile(trigger.dataset.webmasterProfile);}
});
async function loadStorageUsage(){
 try{
  const {data,error:fnError}=await client.functions.invoke("webmaster-storage-manager",{body:{action:"storage-usage"}});
  if(fnError||data?.error){const message=data?.error||fnError?.message||"Réponse Supabase invalide";console.warn("Suivi du stockage indisponible",message);return {success:false,error:message}}
  return data;
 }catch(err){const message=err?.message||String(err);console.warn("Suivi du stockage indisponible",message);return {success:false,error:message}}
}
async function renderWebmasterMemory(){
 renderWebmasterCountsChart();
 if(!window.__ws241MemoryRefreshTimer){
  window.__ws241MemoryRefreshTimer=setInterval(()=>{
   if(currentProfile?.role==="webmaster_admin"&&document.visibilityState==="visible")renderWebmasterMemory();
  },60000);
 }
 const ids=["memoryDatabaseGlobalBar","memoryFilesGlobalBar"];
 if(!$(ids[0])||currentProfile?.role!=="webmaster_admin")return;
 const data=await loadStorageUsage();
 const setGauge=(barId,percentId,percent)=>{
  const bar=$(barId),label=$(percentId);if(!bar||!label)return;
  const value=Math.max(0,Math.min(100,Number(percent)||0));
  label.textContent=value.toFixed(2).replace(".",",")+" %";
  bar.classList.remove("level-green","level-yellow","level-red","segmented");
  bar.classList.add(value>=90?"level-red":value>=49?"level-yellow":"level-green");
  bar.innerHTML="";
  bar.style.display="block";bar.style.width="100%";bar.style.transformOrigin="left center";
  bar.style.transform="scaleX("+(value/100)+")";
 };
 if(!data||data.success!==true){
  ids.forEach(id=>{const bar=$(id);if(bar){bar.style.transform="scaleX(0)";bar.classList.remove("level-green","level-yellow","level-red","segmented");bar.innerHTML="";}});
  ["memoryDatabaseGlobalPercent","memoryFilesGlobalPercent"].forEach(id=>{if($(id))$(id).textContent="—"});
  ["memoryDatabaseCapacityGlobal","memoryFilesCapacityGlobal"].forEach(id=>{if($(id))$(id).textContent="Mesure Supabase indisponible : "+String(data?.error||"réponse serveur absente")});
  const legend=$("memoryFilesBucketLegend");if(legend)legend.textContent="Répartition des fichiers indisponible.";
  return;
 }
 const dbQuota=Number(data.database_quota_bytes);
 const dbUsed=Number(data.database_usage_bytes);
 const filesQuota=Number(data.global_quota_bytes);
 const filesUsed=Number(data.global_usage_bytes);
 const formatBytes=bytes=>{
  const value=Math.max(0,Number(bytes)||0);
  if(value>=1073741824)return (value/1073741824).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" Go";
  if(value>=1048576)return (value/1048576).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" Mo";
  if(value>=1024)return (value/1024).toLocaleString("fr-FR",{minimumFractionDigits:1,maximumFractionDigits:1})+" Ko";
  return Math.round(value)+" octets";
 };
 const setCapacity=(id,used,quota)=>{
  const node=$(id);
  if(!node)return;
  if(!Number.isFinite(quota)||quota<=0||!Number.isFinite(used)){
   node.textContent="Capacité du forfait non confirmée · utilisation mesurée : "+formatBytes(used);
   return;
  }
  node.textContent="Utilisé : "+formatBytes(used)+" / "+formatBytes(quota)+" · Restant : "+formatBytes(Math.max(0,quota-used));
 };
 if(data.database_usage_error||data.database_usage_bytes===null||data.database_quota_bytes===null){
  if($("memoryDatabaseGlobalPercent"))$("memoryDatabaseGlobalPercent").textContent="—";
  if($("memoryDatabaseCapacityGlobal"))$("memoryDatabaseCapacityGlobal").textContent=data.database_usage_error||"Mesure de la base de données indisponible.";
  const dbBar=$("memoryDatabaseGlobalBar");if(dbBar){dbBar.style.transform="scaleX(0)";dbBar.classList.remove("level-green","level-yellow","level-red","segmented");dbBar.innerHTML="";}
 }else{
  setCapacity("memoryDatabaseCapacityGlobal",dbUsed,dbQuota);
  if(Number.isFinite(dbQuota)&&dbQuota>0&&Number.isFinite(dbUsed))setGauge("memoryDatabaseGlobalBar","memoryDatabaseGlobalPercent",dbUsed/dbQuota*100);
  else {const bar=$(ids[0]);if(bar){bar.style.transform="scaleX(0)";bar.classList.remove("level-green","level-yellow","level-red");}if($("memoryDatabaseGlobalPercent"))$("memoryDatabaseGlobalPercent").textContent="—";}
 }
 setCapacity("memoryFilesCapacityGlobal",filesUsed,filesQuota);
 if(Number.isFinite(filesQuota)&&filesQuota>0&&Number.isFinite(filesUsed))setGauge("memoryFilesGlobalBar","memoryFilesGlobalPercent",filesUsed/filesQuota*100);
 else {const fileBar=$(ids[1]);if(fileBar){fileBar.style.transform="scaleX(0)";fileBar.classList.remove("level-green","level-yellow","level-red");}if($("memoryFilesGlobalPercent"))$("memoryFilesGlobalPercent").textContent="—";}
 const legend=$("memoryFilesBucketLegend");
 if(legend){
  const entries=Object.entries(data.bucket_usage||{}).map(([name,value])=>({name,bytes:Math.max(0,Number(value?.bytes)||0),files:Math.max(0,Number(value?.files)||0)})).filter(item=>item.bytes>0).sort((a,b)=>b.bytes-a.bytes);
  const labels={"platform-assets":"Identité de la plateforme","profile-avatars":"Photos de profil","school-blog":"Médias du blog","school-logos":"Logos et couvertures des écoles","student-photos":"Photos des élèves"};
  legend.innerHTML=entries.length?entries.map(item=>'<span><b>'+escapeHtml(labels[item.name]||item.name)+'</b> · '+formatBytes(item.bytes)+' ('+item.files+' fichier(s))</span>').join(""):"Aucun fichier stocké pour le moment.";
 }
}

const webmasterDirectoryConfig={schools:{title:"Écoles"},agents:{title:"Agents"},staff:{title:"Personnel",staffRoles:{school_founder:"Fondateurs / Fondatrices",school_director:"Directeurs / Directrices",school_staff:"Secrétaires et personnel administratif",teacher:"Enseignants"}},students:{title:"Élèves"},parents:{title:"Parent.E",empty:"Aucun parent enregistré."},"platform-opening":{title:"Image de démarrage"}};
let webmasterDirectoryType=null,webmasterDirectoryRows=[],webmasterStaffRoleFilter=null,webmasterStudentSchoolFilter=null,webmasterStudentClassFilter=null;
function ensureWebmasterDirectoryScreen(){
 let root=$("webmasterDirectoryScreen");if(root)return root;
 root=document.createElement("section");root.id="webmasterDirectoryScreen";root.className="hidden";root.setAttribute("aria-hidden","true");root.setAttribute("role","region");root.setAttribute("aria-label","Répertoire Webmaster");
 root.innerHTML='<div class="wd-head"><button type="button" class="btn secondary" id="webmasterDirectoryBack">← Accueil</button><h2 id="webmasterDirectoryTitle">Rubrique</h2><button type="button" class="btn primary hidden" id="webmasterDirectoryCreateSchool">＋ Créer un établissement</button><button type="button" class="btn secondary" id="webmasterDirectoryClose">Fermer</button></div><div id="webmasterDirectoryList" class="wd-list"></div><div id="webmasterDirectoryDetail" class="wd-detail hidden"></div>';
 document.body.appendChild(root);
 $("webmasterDirectoryBack").addEventListener("click",()=>{if(!$("webmasterDirectoryDetail").classList.contains("hidden")){if(webmasterDirectoryType==="students"){showWebmasterDirectoryList();}else if(webmasterDirectoryType==="staff"&&webmasterStaffRoleFilter){webmasterStaffRoleFilter=null;showWebmasterDirectoryList();}else showWebmasterDirectoryList();}else if(webmasterDirectoryType==="staff"&&webmasterStaffRoleFilter){webmasterStaffRoleFilter=null;showWebmasterDirectoryList();}else if(webmasterDirectoryType==="students"&&webmasterStudentClassFilter){webmasterStudentClassFilter=null;showWebmasterDirectoryList();}else if(webmasterDirectoryType==="students"&&webmasterStudentSchoolFilter){webmasterStudentSchoolFilter=null;showWebmasterDirectoryList();}else closeWebmasterDirectory()});
 $("webmasterDirectoryClose").addEventListener("click",()=>closeWebmasterDirectory());
 $("webmasterDirectoryCreateSchool").addEventListener("click",()=>{closeWebmasterDirectory();window.__webschoolNavigate?.("create");window.setTimeout(()=>{$("schoolForm")?.scrollIntoView({behavior:"smooth",block:"start"});$("schoolName")?.focus({preventScroll:true});},120)});
 return root;
}
function closeWebmasterDirectory(){webmasterStaffRoleFilter=null;webmasterStudentSchoolFilter=null;webmasterStudentClassFilter=null;const root=$("webmasterDirectoryScreen");if(root){root.classList.add("hidden");root.setAttribute("aria-hidden","true");root.style.removeProperty("display");}document.body.classList.remove("webmaster-directory-open");}
function showWebmasterDirectoryList(){
 ensureWebmasterDirectoryScreen();$("webmasterDirectoryDetail").classList.add("hidden");$("webmasterDirectoryList").classList.remove("hidden");
 $("webmasterDirectoryBack").classList.toggle("hidden",!(webmasterDirectoryType==="staff"&&webmasterStaffRoleFilter)&&!(webmasterDirectoryType==="students"&&(webmasterStudentSchoolFilter||webmasterStudentClassFilter)));
 $("webmasterDirectoryBack").textContent=webmasterStaffRoleFilter?"← Personnel":webmasterDirectoryType==="students"&&webmasterStudentClassFilter?"← Classes":webmasterDirectoryType==="students"&&webmasterStudentSchoolFilter?"← Établissements":"← Accueil";
 $("webmasterDirectoryTitle").textContent=webmasterStaffRoleFilter?(webmasterDirectoryConfig.staff.staffRoles?.[webmasterStaffRoleFilter]||"Personnel"):webmasterDirectoryType==="students"&&webmasterStudentClassFilter?webmasterStudentClassFilter:webmasterDirectoryType==="students"&&webmasterStudentSchoolFilter?webmasterStudentSchoolFilter:webmasterDirectoryConfig[webmasterDirectoryType]?.title||"Répertoire";
 renderWebmasterDirectoryRows();
}
function renderWebmasterDirectoryRows(){
 const host=$("webmasterDirectoryList");if(!host)return;const rows=webmasterDirectoryRows||[];
 if(webmasterDirectoryType==="staff"&&!webmasterStaffRoleFilter){
  const roleLabels=webmasterDirectoryConfig.staff.staffRoles;
  const roles=["school_founder","school_director","school_staff","teacher"];
  host.innerHTML=roles.map(role=>{const people=rows.filter(r=>r.data?.role===role);return '<button type="button" class="wd-row" data-staff-role="'+role+'"><span><strong>'+escapeHtml(roleLabels[role])+'</strong><small>Comptes enregistrés dans tous les établissements</small></span><strong>'+people.length+'</strong></button>'}).join("");
  host.querySelectorAll("[data-staff-role]").forEach(button=>button.addEventListener("click",()=>{webmasterStaffRoleFilter=button.dataset.staffRole;showWebmasterDirectoryList()}));
  return;
 }
 if(webmasterDirectoryType==="students"){
  const age=birth=>{if(!birth)return "—";const d=new Date(birth+"T00:00:00");if(Number.isNaN(d.getTime()))return "—";const now=new Date();let n=now.getFullYear()-d.getFullYear();if(now.getMonth()<d.getMonth()||(now.getMonth()===d.getMonth()&&now.getDate()<d.getDate()))n--;return n>=0?n+" ans":"—"};
  if(!webmasterStudentSchoolFilter){
   const groups=new Map();rows.forEach(r=>{const id=r.data?.school_id,studentId=r.data?.student_id;if(!id||!studentId)return;const current=groups.get(id)||{name:r.data.school_name||"Établissement",studentIds:new Set()};current.studentIds.add(studentId);groups.set(id,current)});
   const total=new Set(rows.map(r=>r.data?.student_id).filter(Boolean)).size;
   host.innerHTML='<div class="wd-total-count"><h2>Élèves global</h2><strong>'+total.toLocaleString("fr-FR")+'</strong></div>'+(groups.size?[...groups].sort((a,b)=>a[1].name.localeCompare(b[1].name,"fr")).map(([id,item])=>'<button type="button" class="wd-row" data-student-school="'+escapeHtml(id)+'"><span><strong>'+escapeHtml(item.name)+'</strong></span><strong>'+item.studentIds.size+'</strong></button>').join(""):'<div class="empty">Aucun élève inscrit pour l’année scolaire en cours.</div>');
   host.querySelectorAll("[data-student-school]").forEach(button=>button.addEventListener("click",()=>{webmasterStudentSchoolFilter=button.dataset.studentSchool;showWebmasterDirectoryList()}));return;
  }
  const schoolRows=rows.filter(r=>r.data?.school_id===webmasterStudentSchoolFilter);
  if(!webmasterStudentClassFilter){
   const groups=new Map();schoolRows.forEach(r=>{const id=r.data?.classroom_id||"unassigned";const current=groups.get(id)||{name:r.data?.class_name||"Classe non renseignée",count:0};current.count++;groups.set(id,current)});
   host.innerHTML='<p class="wd-total-count"><strong>'+schoolRows.length.toLocaleString("fr-FR")+'</strong> élève(s) dans cet établissement</p>'+([...groups].sort((a,b)=>a[1].name.localeCompare(b[1].name,"fr")).map(([id,item])=>'<button type="button" class="wd-row" data-student-class="'+escapeHtml(id)+'"><span><strong>'+escapeHtml(item.name)+'</strong><small>'+escapeHtml(schoolRows[0]?.data?.school_name||"")+'</small></span><strong>'+item.count+'</strong></button>').join("")||'<div class="empty">Aucune classe trouvée.</div>');
   host.querySelectorAll("[data-student-class]").forEach(button=>button.addEventListener("click",()=>{webmasterStudentClassFilter=button.dataset.studentClass;showWebmasterDirectoryList()}));return;
  }
  const visible=schoolRows.filter(r=>(r.data?.classroom_id||"unassigned")===webmasterStudentClassFilter);
  host.innerHTML=visible.length?'<div class="wd-table-wrap"><table class="wd-table"><thead><tr><th>Élève</th><th>Âge</th><th>Classe</th></tr></thead><tbody>'+visible.map(r=>'<tr><td><button type="button" class="webmaster-profile-link" data-student-profile="'+escapeHtml(r.id)+'">'+escapeHtml(r.title||"Sans nom")+'</button></td><td>'+age(r.data?.birth_date)+'</td><td>'+escapeHtml(r.data?.class_name||"—")+'</td></tr>').join("")+'</tbody></table></div>':'<div class="empty">Aucun élève dans cette classe.</div>';
  host.querySelectorAll("[data-student-profile]").forEach(button=>button.addEventListener("click",()=>openWebmasterStudentProfile(button.dataset.studentProfile)));return;
 }
 if(webmasterDirectoryType==="staff"&&webmasterStaffRoleFilter){
  host.innerHTML=rows.filter(r=>r.data?.role===webmasterStaffRoleFilter).length?'<div class="wd-table-wrap"><table class="wd-table"><thead><tr><th>Nom</th><th>Téléphone</th><th>Établissement</th></tr></thead><tbody>'+rows.filter(r=>r.data?.role===webmasterStaffRoleFilter).map(r=>'<tr><td><button type="button" class="webmaster-profile-link" data-staff-user="'+escapeHtml(r.id)+'">'+escapeHtml(r.title)+'</button></td><td>'+escapeHtml(r.data?.phone||"Non renseigné")+'</td><td>'+escapeHtml(r.data?.school_name||"Non renseigné")+'</td></tr>').join("")+'</tbody></table></div>':'<div class="empty">Aucun compte dans cette fonction.</div>';
  host.querySelectorAll("[data-staff-user]").forEach(button=>button.addEventListener("click",()=>openWebmasterStaffProfile(button.dataset.staffUser)));
  return;
 }
 if(webmasterDirectoryType==="parents"){
  host.innerHTML=rows.length?'<div class="wd-table-wrap"><table class="wd-table"><thead><tr><th>Nom du parent</th><th>Téléphone</th><th>Nom de l’établissement</th></tr></thead><tbody>'+rows.map((r,i)=>'<tr data-wd-index="'+i+'" tabindex="0" role="button" aria-label="Ouvrir la fiche de '+escapeHtml(r.title||"Parent")+'"><td>'+escapeHtml(r.title||"Sans nom")+'</td><td>'+escapeHtml(r.data?.phone||"Non renseigné")+'</td><td>'+escapeHtml((r.data?.school_names||[]).join(", ")||"Non renseigné")+'</td></tr>').join("")+'</tbody></table></div>':'<div class="empty">'+escapeHtml(webmasterDirectoryConfig.parents.empty)+'</div>';
 }else{
  host.innerHTML=rows.length?rows.map((r,i)=>'<button type="button" class="wd-row" data-wd-index="'+i+'"><span><strong>'+escapeHtml(r.title||"Sans nom")+'</strong><small>'+escapeHtml(r.subtitle||"")+'</small></span><span aria-hidden="true">›</span></button>').join(""):'<div class="empty">'+escapeHtml(webmasterDirectoryConfig[webmasterDirectoryType]?.empty||"Aucun résultat.")+'</div>';
 }
 host.querySelectorAll("[data-wd-index]").forEach(b=>{const open=()=>openWebmasterDirectoryDetail(Number(b.dataset.wdIndex));b.addEventListener("click",open);if(b.tagName==="TR")b.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open()}})});
}
async function loadWebmasterDirectoryRows(type){
 const host=$("webmasterDirectoryList");if(!host)return;
 host.innerHTML='<div class="empty">Chargement de la liste…</div>';
 try{
  let rows=[];
  if(type==="schools"){
   const {data,error}=await client.from("schools").select("id,name,school_code,status,address,phone,email,created_at").is("deleted_at",null).order("name",{ascending:true}).limit(1000);if(error)throw error;
   rows=(data||[]).map(s=>({id:s.id,title:s.name||"Établissement sans nom",subtitle:[s.school_code,s.status==="active"?"Actif":s.status||"Statut non renseigné",s.address].filter(Boolean).join(" · "),data:s}));
  }else if(type==="agents"){
   const [{data:agents,error},{data:profiles,error:profileError}]=await Promise.all([
    client.from("commercial_agents").select("id,auth_user_id,first_name,last_name,phone,email,zone,status,agent_code,account_status,contract_status,created_at").neq("status","terminated").order("last_name",{ascending:true}).limit(1000),
    client.from("profiles").select("user_id,first_name,last_name,display_name,phone,role").eq("role","commercial_agent").limit(1000)
   ]);
   if(error)throw error;if(profileError)throw profileError;
   const linkedUsers=new Set((agents||[]).map(agent=>agent.auth_user_id).filter(Boolean));
   rows=(agents||[]).map(agent=>({id:agent.id,title:[agent.first_name,agent.last_name].filter(Boolean).join(" ")||"Agent sans nom",subtitle:[agent.agent_code,agent.phone,agent.status].filter(Boolean).join(" · "),data:agent}));
   (profiles||[]).forEach(profile=>{
    if(linkedUsers.has(profile.user_id))return;
    rows.push({id:profile.user_id,title:profile.display_name||[profile.first_name,profile.last_name].filter(Boolean).join(" ")||"Agent sans nom",subtitle:[profile.phone,"Compte de connexion · fiche agent à régulariser"].filter(Boolean).join(" · "),data:{first_name:profile.first_name,last_name:profile.last_name,phone:profile.phone,account_status:"profile_only",status:"Compte repéré",role:profile.role}});
   });
   rows.sort((x,y)=>x.title.localeCompare(y.title,"fr"));
  }else if(type==="staff"){
   const {data,error}=await client.from("profiles").select("user_id,display_name,first_name,last_name,role,gender,civility,phone,avatar_url,school_id").in("role",["school_founder","school_director","school_staff","teacher"]).order("display_name",{ascending:true}).limit(2000);if(error)throw error;
   const schoolIds=[...new Set((data||[]).map(p=>p.school_id).filter(Boolean))];let schoolMap=new Map();
   if(schoolIds.length){const sr=await client.from("schools").select("id,name").in("id",schoolIds);if(sr.error)throw sr.error;schoolMap=new Map((sr.data||[]).map(s=>[s.id,s.name]));}
   rows=(data||[]).map(p=>({id:p.user_id,title:p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Personnel sans nom",subtitle:[roleName(p.role,p.gender||p.civility),schoolMap.get(p.school_id)].filter(Boolean).join(" · "),data:{...p,school_name:schoolMap.get(p.school_id)||""}}));
  }else if(type==="students"){
   const {data,error}=await client.rpc("webmaster_student_directory",{p_academic_year:currentAcademicYear()});if(error)throw error;
   rows=(data||[]).map(s=>({id:s.student_id,title:[s.last_name,s.first_name].filter(Boolean).join(" ")||"Élève sans nom",subtitle:s.school_name||"",data:{...s,id:s.student_id,class_name:s.class_name||"",school_name:s.school_name||"",school_history:Array.isArray(s.school_history)?s.school_history:[]}}));
  }else if(type==="parents"){
   const {data,error}=await client.from("profiles").select("user_id,display_name,first_name,last_name,phone,avatar_url,school_id,role").eq("role","parent").order("display_name",{ascending:true}).limit(5000);if(error)throw error;
   const schoolIds=[...new Set((data||[]).map(p=>p.school_id).filter(Boolean))];let schoolMap=new Map();
   if(schoolIds.length){const sr=await client.from("schools").select("id,name").in("id",schoolIds);if(sr.error)throw sr.error;schoolMap=new Map((sr.data||[]).map(s=>[s.id,s.name]));}
   rows=(data||[]).map(p=>({id:p.user_id,title:p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Parent sans nom",subtitle:schoolMap.get(p.school_id)||"Établissement non renseigné",data:{...p,school_names:p.school_id?[schoolMap.get(p.school_id)].filter(Boolean):[],children_count:0}}));
  }
  webmasterDirectoryRows=rows;renderWebmasterDirectoryRows();
 }catch(error){webmasterDirectoryRows=[];host.innerHTML='<div class="empty">Impossible de charger cette liste : '+escapeHtml(error?.message||"Erreur inconnue")+'</div>';console.error("Répertoire Webmaster "+type,error);}
}
async function openWebmasterDirectory(type){
 if(currentProfile?.role!=="webmaster_admin")return;
 const config=webmasterDirectoryConfig[type];if(!config)return;
 webmasterDirectoryType=type;webmasterDirectoryRows=[];webmasterStaffRoleFilter=null;webmasterStudentSchoolFilter=null;webmasterStudentClassFilter=null;
 const screen=ensureWebmasterDirectoryScreen();screen.dataset.directoryType=type;$("webmasterDirectoryCreateSchool")?.classList.toggle("hidden",type!=="schools");screen.classList.remove("hidden");screen.setAttribute("aria-hidden","false");screen.style.display="flex";document.body.classList.add("webmaster-directory-open");
 $("webmasterDirectoryTitle").textContent=config.title;
 $("webmasterDirectoryList").replaceChildren();$("webmasterDirectoryList").classList.remove("hidden");
 $("webmasterDirectoryDetail").classList.add("hidden");$("webmasterDirectoryBack").classList.remove("hidden");
 await loadWebmasterDirectoryRows(type);
}
window.__ws241OpenDirectory=openWebmasterDirectory;
window.__ws241CloseDirectory=closeWebmasterDirectory;
function openWebmasterStudentProfile(studentId){
 const row=webmasterDirectoryRows.find(r=>String(r.id)===String(studentId));if(!row)return;
 const d=row.data||{},history=d.school_history||[],years=new Set(history.map(h=>h.academic_year).filter(Boolean));
 const age=d.birth_date?(()=>{const b=new Date(d.birth_date+"T00:00:00"),n=new Date();let y=n.getFullYear()-b.getFullYear();if(n.getMonth()<b.getMonth()||(n.getMonth()===b.getMonth()&&n.getDate()<b.getDate()))y--;return y>=0?y+" ans":"—"})():"—";
 const repeated=new Map();history.forEach(h=>{if(h.school_id&&h.grade_level){const k=h.school_id+"|"+h.grade_level;repeated.set(k,(repeated.get(k)||0)+1)}});
 const repeatCount=[...repeated.values()].reduce((sum,n)=>sum+Math.max(0,n-1),0);
 const detail=$("webmasterDirectoryDetail"),list=$("webmasterDirectoryList");
 const historyHtml=history.length?'<div class="wd-history">'+history.map(h=>'<div class="wd-history-row"><strong>'+escapeHtml(h.academic_year||"Année non renseignée")+'</strong><span>'+escapeHtml(h.school_name||"Établissement")+' · '+escapeHtml(h.class_name||"Classe non renseignée")+'</span><small>'+escapeHtml(h.status||"")+'</small></div>').join("")+'</div>':'<p>Aucun historique d’inscription disponible.</p>';
 const photo=d.photo_url?'<div class="wd-student-photo"><img src="'+escapeHtml(d.photo_url)+'" alt="Photo de '+escapeHtml(row.title)+'"></div>':'';
 detail.innerHTML='<h3>'+escapeHtml(row.title)+'</h3>'+photo+'<div class="wd-detail-grid"><div class="wd-detail-item"><small>Matricule</small><strong>'+escapeHtml(d.student_number||"Non renseigné")+'</strong></div><div class="wd-detail-item"><small>Âge</small><strong>'+escapeHtml(age)+'</strong></div><div class="wd-detail-item"><small>Établissement actuel</small><strong>'+escapeHtml(d.school_name||"Non renseigné")+'</strong></div><div class="wd-detail-item"><small>Classe actuelle</small><strong>'+escapeHtml(d.class_name||"Non renseignée")+'</strong></div><div class="wd-detail-item"><small>Années d’inscription enregistrées</small><strong>'+years.size+'</strong></div><div class="wd-detail-item"><small>Redoublements détectables dans l’historique</small><strong>'+repeatCount+'</strong></div></div><h4>Parcours scolaire</h4>'+historyHtml+'<p class="wd-privacy-note">Les notes, moyennes détaillées et devoirs ne sont pas accessibles dans cet espace Webmaster. Les résultats annuels de passage ou d’échec seront affichés lorsqu’ils seront enregistrés dans le suivi officiel des années scolaires.</p>';
 list.classList.add("hidden");detail.classList.remove("hidden");$("webmasterDirectoryTitle").textContent=row.title;$("webmasterDirectoryBack").classList.remove("hidden");$("webmasterDirectoryBack").textContent="← Liste des élèves";
}
function openWebmasterDirectoryDetail(index){
 const row=webmasterDirectoryRows[index];if(!row)return;if(webmasterDirectoryType==="schools"){closeWebmasterDirectory();openSchoolProfile(row.id);return}
 const detail=$("webmasterDirectoryDetail"),list=$("webmasterDirectoryList"),d=row.data||{},fields=[];
 const add=(label,value)=>fields.push('<div class="wd-detail-item"><small>'+escapeHtml(label)+'</small><strong>'+escapeHtml(value===null||value===undefined||value===""?"Non renseigné":String(value))+'</strong></div>');
 if(webmasterDirectoryType==="agents"){add("Prénom",d.first_name);add("Nom",d.last_name);add("Matricule",d.agent_code);add("Téléphone",d.phone);add("E-mail",d.email);add("Zone",d.zone);add("Statut",d.status);add("Compte",d.account_status);add("Contrat",d.contract_status);if(d.role)add("Rôle",d.role);add("Créé le",d.created_at?new Date(d.created_at).toLocaleDateString("fr-FR"):"Non renseigné")}
 else if(webmasterDirectoryType==="staff"){add("Nom complet",row.title);add("Fonction",roleName(d.role,d.gender||d.civility)||d.role);add("Établissement",d.school_name);add("Téléphone",d.phone);add("E-mail",d.email);if(d.avatar_url)fields.unshift('<div style="grid-column:1/-1;text-align:center"><img src="'+escapeHtml(d.avatar_url)+'" alt="" style="width:88px;height:88px;border-radius:50%;object-fit:cover"></div>')}
 else if(webmasterDirectoryType==="students"){openWebmasterStudentProfile(row.id);return}
 else if(webmasterDirectoryType==="parents"){add("Nom complet",row.title);add("Téléphone",d.phone);add("E-mail",d.email);add("Établissement(s)",(d.school_names||[]).join(", "));if(d.avatar_url)fields.unshift('<div style="grid-column:1/-1;text-align:center"><img src="'+escapeHtml(d.avatar_url)+'" alt="" style="width:88px;height:88px;border-radius:50%;object-fit:cover"></div>')}
 $("webmasterDirectoryTitle").textContent=row.title;detail.innerHTML='<h3 style="margin:0 0 8px">'+escapeHtml(row.title)+'</h3><div class="wd-detail-grid">'+fields.join("")+'</div>';
 list.classList.add("hidden");detail.classList.remove("hidden");$("webmasterDirectoryBack").classList.remove("hidden");
}

async function renderWebmasterCountsChart(){
 const host=$("webmasterCountsChart");
 if(!host||currentProfile?.role!=="webmaster_admin")return;
 const ids=["webmasterCountSchools","webmasterCountAgents","webmasterCountStaff","webmasterCountStudents","webmasterCountParents","webmasterCountPhotos","webmasterCountDocuments","webmasterCountLinks"];
 const bars=["webmasterCountSchoolsBar","webmasterCountAgentsBar","webmasterCountStaffBar","webmasterCountStudentsBar","webmasterCountParentsBar","webmasterCountPhotosBar","webmasterCountDocumentsBar","webmasterCountLinksBar"];
 const values=Array(8).fill(null),errors=[];
 const set=(index,value)=>{const n=Math.max(0,Number(value)||0);values[index]=n;const label=$(ids[index]),bar=$(bars[index]);if(label)label.textContent=n.toLocaleString("fr-FR");if(bar)bar.style.width="0%";};
 const markUnavailable=(index,label)=>{const node=$(ids[index]),bar=$(bars[index]);if(node)node.textContent="—";if(bar)bar.style.width="0%";errors.push(label);};
 const tasks=await Promise.allSettled([
  client.rpc("webmaster_platform_totals",{p_academic_year:currentAcademicYear()}),
  client.from("commercial_agents").select("id",{count:"exact",head:true}).neq("status","terminated"),
  client.from("profiles").select("user_id",{count:"exact",head:true}).in("role",["school_founder","school_director","school_staff","teacher"]),
  client.rpc("webmaster_school_people_totals",{p_academic_year:currentAcademicYear()}),
  client.rpc("webmaster_published_content_totals"),
  loadStorageUsage()
 ]);
 const read=(index,label)=>{const result=tasks[index];if(result.status!=="fulfilled"||result.value?.error){markUnavailable(index,label);return null;}return result.value;};
 const totals=read(0,"Établissements et élèves"),agents=read(1,"Agents"),staff=read(2,"Personnel"),people=read(3,"Parents"),content=read(4,"Publications");
 const totalRow=totals?.data?.[0];
 if(totalRow){set(0,totalRow.establishment_count);set(3,totalRow.student_count);} 
 if(agents)set(1,agents.count);
 if(staff)set(2,staff.count);
 if(people)set(4,(people.data||[]).reduce((sum,row)=>sum+Number(row.parent_count||0),0));
 const storageResult=tasks[5];
 let storedPhotoFiles=null;
 if(storageResult.status==="fulfilled"&&storageResult.value?.success===true){
  const buckets=storageResult.value.bucket_usage||{};
  storedPhotoFiles=["platform-assets","profile-avatars","school-blog","school-logos","student-photos"].reduce((sum,name)=>sum+Math.max(0,Number(buckets[name]?.files)||0),0);
 }else errors.push("Fichiers");
 if(content){
  const row=content.data?.[0]||{};
  if(storedPhotoFiles!==null)set(5,Math.max(storedPhotoFiles,Number(row.photo_count)||0));else if(row.photo_count!==undefined)set(5,row.photo_count);else markUnavailable(5,"Photos");
  if(row.document_count!==undefined&&row.document_count!==null)set(6,row.document_count);else markUnavailable(6,"Documents");
  if(row.link_count!==undefined&&row.link_count!==null)set(7,row.link_count);else markUnavailable(7,"Liens");
 }else{
  if(storedPhotoFiles!==null)set(5,storedPhotoFiles);else markUnavailable(5,"Photos");
  markUnavailable(6,"Documents");markUnavailable(7,"Liens");
 }
 const available=values.filter(v=>v!==null),max=Math.max(1,...available);
 values.forEach((value,index)=>{const bar=$(bars[index]);if(bar)bar.style.width(value===null?"0%":(value/max*100)+"%")});
 const directoryByIndex={0:"schools",1:"agents",2:"staff",3:"students",4:"parents"};
 host.querySelectorAll(".webmaster-count-row").forEach((row,index)=>{
  const type=directoryByIndex[index];if(!type)return;
  row.setAttribute("role","button");row.setAttribute("tabindex","0");row.setAttribute("aria-label","Ouvrir la liste : "+row.querySelector(".webmaster-count-label")?.textContent);
  if(row.dataset.directoryBound==="true")return;row.dataset.directoryBound="true";
  const open=()=>type==="agents"?openWebmasterDirectory("agents"):openWebmasterDirectory(type);
  row.addEventListener("click",open);row.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();open()}});
 });
 const status=$("webmasterContentCountsStatus");
 if(status)status.textContent=errors.length?"Certaines mesures sont indisponibles : "+[...new Set(errors)].join(", ")+". Les autres effectifs restent affichés.":"Effectifs et fichiers comptés à partir des données réelles de tous les établissements.";
}
async function loadCommercialAgents(){
 const host=$("commercialAgentList");if(!host)return;
 host.innerHTML='<div class="empty">Chargement des agents…</div>';
 const {data:agents,error}=await client.from("commercial_agents").select("id,first_name,last_name,phone,email,zone,status,agent_code,account_status,contract_status,created_at").neq("status","terminated").order("created_at",{ascending:true});
 if(error){host.innerHTML='<div class="empty">Liste indisponible : '+escapeHtml(error.message)+'</div>';return}
 const allAgents=agents||[],active=allAgents.filter(a=>a.status==="active");
 $("commercialAgentCount").textContent=allAgents.length+" personnel(s)";
 const opts='<option value="">Choisir un agent actif</option>'+active.map(a=>'<option value="'+escapeHtml(a.id)+'">'+escapeHtml([a.first_name,a.last_name].filter(Boolean).join(" "))+' — '+escapeHtml(a.agent_code||"Matricule après acceptation")+'</option>').join("");
 ["commercialAssignAgent"].forEach(id=>{const el=$(id);if(el){const prev=el.value;el.innerHTML=opts;if(active.some(a=>a.id===prev))el.value=prev}});
 const {data:schools,error:schoolError}=await client.from("schools").select("id,name,status").is("deleted_at",null).order("name",{ascending:true});
 const schoolSelect=$("commercialAssignSchool");if(schoolSelect){const prev=schoolSelect.value;schoolSelect.innerHTML='<option value="">Choisir un établissement</option>'+(schools||[]).map(x=>'<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.name)+'</option>').join("");if((schools||[]).some(x=>x.id===prev))schoolSelect.value=prev}
 if(schoolError) $("commercialAssignStatus").textContent="Établissements indisponibles : "+schoolError.message;
 if(!allAgents.length){host.innerHTML='<div class="empty">Aucun personnel enregistré. Utilise ＋ pour ajouter le premier agent.</div>';return}
 host.innerHTML=allAgents.map(a=>{
  const name=[a.first_name,a.last_name].filter(Boolean).join(" ")||"Agent sans nom";
  const statusLabel=a.status==="active"?"Actif":a.status==="pending"?"En attente":a.status==="suspended"?"Suspendu":a.status||"Non défini";
  const contractLabel=a.contract_status==="accepted"?"Contrat accepté":a.contract_status==="declined"?"Contrat refusé":"Contrat en attente";
  return '<div class="commercial-agent-row"><div><strong>'+escapeHtml(name)+'</strong><div class="sub">'+escapeHtml(a.phone||"Téléphone non renseigné")+' · '+escapeHtml(a.zone||"Zone non définie")+'</div><small>'+escapeHtml(a.agent_code||"Matricule en attente")+' · '+escapeHtml(statusLabel)+' · '+escapeHtml(contractLabel)+'</small></div><button type="button" class="btn secondary commercial-remove-hidden" data-commercial-remove="'+escapeHtml(a.id)+'" aria-label="Retirer '+escapeHtml(name)+'">− Retirer</button></div>';
 }).join("");
 host.querySelectorAll("[data-commercial-remove]").forEach(button=>button.addEventListener("click",async()=>{
  const agent=allAgents.find(a=>a.id===button.dataset.commercialRemove);if(!agent)return;
  if(!confirm("Retirer "+[agent.first_name,agent.last_name].filter(Boolean).join(" ")+" ? Son compte de connexion sera clôturé, ses affectations seront terminées et son historique administratif conservé."))return;
  button.disabled=true;
  try{const {data,error}=await client.functions.invoke("manage-commercial-agent",{body:{action:"delete-account",agent_id:agent.id}});if(error||data?.error)throw new Error(data?.error||error?.message||"Retrait impossible.");await loadCommercialAgents();$("commercialAssignStatus").textContent=data.message||"Agent retiré."}
  catch(err){button.disabled=false;$("commercialAssignStatus").textContent="Retrait impossible : "+err.message}
 }));
}
function setCommercialActionMode(mode){
 const add=$("commercialAddPanel"),assign=$("commercialAssignPanel"),remove=$("toggleCommercialRemove");
 const addButton=$("toggleCommercialAdd"),assignButton=$("toggleCommercialAssign");
 const addOpen=mode==="add"&&!add.classList.contains("hidden"),assignOpen=mode==="assign"&&!assign.classList.contains("hidden");
 add.classList.toggle("hidden",mode!=="add"||addOpen);
 assign.classList.toggle("hidden",mode!=="assign"||assignOpen);
 addButton.setAttribute("aria-expanded",String(!add.classList.contains("hidden")));
 assignButton.setAttribute("aria-expanded",String(!assign.classList.contains("hidden")));
 const removing=mode==="remove"&&remove.getAttribute("aria-pressed")!=="true";
 remove.setAttribute("aria-pressed",String(removing));
 document.querySelectorAll("#commercialAgentList [data-commercial-remove]").forEach(button=>button.classList.toggle("commercial-remove-hidden",!removing));
}
$("toggleCommercialAdd")?.addEventListener("click",()=>setCommercialActionMode("add"));
$("toggleCommercialAssign")?.addEventListener("click",()=>setCommercialActionMode("assign"));
$("toggleCommercialRemove")?.addEventListener("click",()=>setCommercialActionMode("remove"));
$("commercialAgentCreateForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const button=e.submitter||e.target.querySelector('button[type="submit"]'),status=$("commercialAgentCreateStatus"),credentials=$("commercialAgentCredentials");button.disabled=true;credentials.classList.add("hidden");credentials.textContent="";status.textContent="Création du compte agent…";
 try{
  const body={action:"create-agent",first_name:$("commercialAgentFirst").value.trim(),last_name:$("commercialAgentLast").value.trim(),phone:$("commercialAgentPhone").value.trim(),email:$("commercialAgentEmail").value.trim(),zone:$("commercialAgentZone").value.trim(),notes:$("commercialAgentNotes").value.trim()};
  const {data,error}=await client.functions.invoke("manage-commercial-agent",{body});if(error||data?.error)throw new Error(data?.error||error?.message||"Création impossible.");
  credentials.classList.remove("hidden");credentials.innerHTML='<div class="detailitem"><strong>Compte créé — identifiants à remettre confidentiellement</strong><p>Identifiant initial : <b>'+escapeHtml(data.login_identifier||"—")+'</b></p><p>Mot de passe provisoire : <b>'+escapeHtml("attribué automatiquement")+'</b></p><p class="sub">Le matricule professionnel définitif est attribué après acceptation du contrat.</p></div>';
  status.textContent="Agent créé. Conserve les identifiants provisoires pour les transmettre à l’agent.";e.target.reset();await loadCommercialAgents();
 }catch(err){status.textContent="Création impossible : "+err.message}
 finally{button.disabled=false}
});
$("commercialAssignButton")?.addEventListener("click",async()=>{
 const agentId=$("commercialAssignAgent").value,schoolId=$("commercialAssignSchool").value,status=$("commercialAssignStatus"),button=$("commercialAssignButton"),mission=$("commercialAssignReason").value.trim();
 if(!agentId||!schoolId||!mission){status.textContent="Choisis un agent, un établissement et décris la mission.";return}
 button.disabled=true;status.textContent="Enregistrement de l’affectation…";
 try{const {data,error}=await client.rpc("webmaster_assign_support_agent",{p_school_id:schoolId,p_agent_id:agentId,p_reason:mission});if(error)throw error;status.textContent="Mission affectée. L’origine commerciale de l’agent et ses commissions restent inchangées."}
 catch(err){status.textContent="Affectation impossible : "+(err.message||String(err))}
 finally{button.disabled=false}
});
function formatStorage(bytes){const mb=(Number(bytes)||0)/1048576;return mb>=1024?(mb/1024).toFixed(2)+" Go":mb.toFixed(mb<10?2:1)+" Mo"}
function storageState(percent){return percent>=90?"critical":percent>=80?"orange":percent>=60?"warning":"normal"}
function storageMarkup(usage,quota){const rawPercent=quota>0?(Number(usage)||0)/quota*100:0,percent=Math.max(0,Math.min(100,Number.isFinite(rawPercent)?rawPercent:0)),state=storageState(percent);return '<div class="storage-mini" aria-label="Utilisation du stockage : '+percent.toFixed(1)+' pour cent"><div class="storage-mini-line"><div class="storage-track" role="img" aria-label="'+percent.toFixed(1)+' % utilisés"><div class="storage-fill '+state+'" style="width:'+(percent===0?'2px':percent.toFixed(1)+'%')+'"></div></div><small>'+formatStorage(usage)+' / '+formatStorage(quota)+' · '+Math.round(percent)+'%</small></div><div class="storage-thresholds" aria-hidden="true"><span>0 %</span><span class="yellow">60 %</span><span class="orange">80 %</span><span class="red">90 %</span><span>100 %</span></div></div>'}
function storageAllocationMarkup(allocated,total){const remaining=Math.max(0,Number(total)-Number(allocated)),percent=total>0?Math.min(100,allocated/total*100):0;return '<div class="storage-mini"><div class="storage-mini-line"><div class="storage-track"><div class="storage-fill '+storageState(percent)+'" style="width:'+(percent===0?'2px':percent.toFixed(1)+'%')+'"></div></div><small>'+formatStorage(allocated)+' attribués / '+formatStorage(total)+'</small></div><p class="sub" style="margin:6px 0 0">Encore distribuable : <strong>'+formatStorage(remaining)+'</strong></p></div>'}
function storageGlobalMarkup(storage){if(!storage)return '<div class="empty">Les statistiques globales de stockage sont momentanément indisponibles. Réessaie avec Actualiser.</div>';const total=Number(storage.global_quota_bytes)||0,used=Number(storage.global_usage_bytes)||0,allocated=Number(storage.allocated_quota_bytes)||0,remaining=Math.max(0,total-allocated),percent=total?used/total*100:0,mode=storage.allocation_mode||"least_active";return '<div class="dashhead"><div><div class="eyebrow">Capacité du fournisseur</div><h3 style="margin:0">Stockage global Supabase</h3><p class="sub">'+escapeHtml(storage.plan_label||"Quota configuré")+' · '+(Number(storage.school_count)||0)+' établissement(s)</p></div><strong>'+formatStorage(total)+'</strong></div><p class="sub"><b>Consommation réelle de tous les fichiers</b></p>'+storageMarkup(used,total)+'<p class="sub" style="margin-top:14px"><b>Répartition des quotas accordés aux établissements</b></p>'+storageAllocationMarkup(allocated,total)+'<div class="detailgrid" style="margin-top:10px"><div class="detailitem"><small>Capacité globale</small><b>'+formatStorage(total)+'</b></div><div class="detailitem"><small>Déjà attribuée</small><b>'+formatStorage(allocated)+'</b></div><div class="detailitem"><small>Encore disponible à attribuer</small><b>'+formatStorage(remaining)+'</b></div><div class="detailitem"><small>Fichiers actuellement stockés</small><b>'+formatStorage(used)+'</b></div><div class="detailitem"><small>Nombre de fichiers</small><b>'+Number(storage.global_file_count||0).toLocaleString("fr-FR")+'</b></div></div><form id="storageAllocationModeForm" class="rolebox" style="margin-top:14px"><h3>Mode de réallocation des capacités</h3><p class="sub">Ce choix s’applique lorsqu’un établissement reçoit une augmentation de mémoire.</p><div class="field"><label for="storageAllocationMode">Méthode de prélèvement</label><select id="storageAllocationMode"><option value="least_active" '+(mode==="least_active"?"selected":"")+'>Priorité aux établissements les moins actifs (plus grand espace inutilisé)</option><option value="proportional" '+(mode==="proportional"?"selected":"")+'>Réduction proportionnelle de tous les autres établissements</option></select></div><button class="btn secondary" id="saveStorageAllocationMode" type="submit">Enregistrer le mode</button><p class="sub" id="storageAllocationModeStatus" role="status"></p></form><p class="sub" style="margin-top:8px">À la création d’un établissement, le quota est automatiquement redistribué à parts équitables, tout en préservant l’espace déjà consommé. Une augmentation manuelle prélève sur les autres établissements selon le mode choisi. Si tu changes de forfait Supabase, la capacité globale de référence devra être actualisée.</p>'}
function bindStorageAllocationMode(){
 const form=$("storageAllocationModeForm");if(!form)return;
 form.addEventListener("submit",async event=>{
  event.preventDefault();
  const button=$("saveStorageAllocationMode"),status=$("storageAllocationModeStatus"),mode=$("storageAllocationMode")?.value;
  button.disabled=true;status.textContent="Enregistrement du mode…";
  try{
   const {data,error}=await client.functions.invoke("webmaster-storage-manager",{body:{action:"set-allocation-mode",mode}});
   if(error||data?.error)throw new Error(data?.error||error?.message||"Enregistrement impossible.");
   status.textContent=mode==="least_active"?"Mode enregistré : priorité aux établissements les moins actifs.":"Mode enregistré : réduction proportionnelle.";
  }catch(err){status.textContent="Impossible d’enregistrer : "+(err?.message||err)}
  finally{button.disabled=false}
 });
}
function storageManageMarkup(usage,quota,percent){const state=storageState(percent);if(state==="normal")return "";const urgent=state==="critical",orange=state==="orange";return '<div class="storage-detail"><b>'+(urgent?"Alerte rouge — action urgente":orange?"Alerte orange — préparer l’augmentation":"Alerte jaune — action à prévoir")+'</b><p>'+(urgent?"Le quota de cet établissement est presque atteint. Vérifie ses besoins et augmente son allocation si nécessaire.":orange?"Cet établissement dépasse 80 % de son quota. Prépare une éventuelle augmentation.":"Cet établissement atteint 60 % de son quota. Surveille sa consommation.")+'</p><p>Fichiers attribués : '+formatStorage(usage)+' sur '+formatStorage(quota)+'.</p><a href="https://supabase.com/dashboard/project/moqqalncnmgjowwgiabb/settings/billing" target="_blank" rel="noopener">Ouvrir Supabase pour gérer le forfait global</a></div>'}

async function refreshSchools(){
 const box=$("schoolsList");box.innerHTML='<div class="empty">Chargement…</div>';
 const {data,error:err}=await client.from("schools").select("id,name,school_code,address,status,created_at,deleted_at,logo_url,storage_quota_mb").is("deleted_at",null).order("created_at",{ascending:false});
 if(err){box.innerHTML='<div class="empty">Impossible de charger la liste : '+escapeHtml(err.message)+'</div>';return}

 let storage=null;try{storage=await Promise.race([loadStorageUsage(),new Promise(resolve=>setTimeout(()=>resolve(null),12000))])}catch(err){console.warn("La liste des établissements reste disponible sans les statistiques de stockage.",err)}
 const overview=$("webmasterStorageOverview");if(overview){overview.innerHTML=storageGlobalMarkup(storage);bindStorageAllocationMode();}
 if(!data||!data.length){box.innerHTML='<div class="empty">Aucun établissement enregistré pour le moment.</div>';return}
 box.innerHTML="";
 data.forEach(s=>{const row=document.createElement("div");row.className="schoolrow";row.tabIndex=0;row.setAttribute("role","button");row.setAttribute("aria-label","Ouvrir le profil de "+s.name);
 const left=document.createElement("div");if(s.logo_url){const logo=document.createElement("img");logo.src=s.logo_url;logo.alt="";logo.className="school-row-logo";left.append(logo)}const name=document.createElement("strong");name.textContent=s.name;const sub=document.createElement("small");sub.textContent=(s.school_code||"Identifiant en attente")+" · "+(s.address||"Adresse non renseignée");
 const quotaBytes=Math.max(1,Number(s.storage_quota_mb)||1)*1048576,used=storage?.usage?.[s.id]?.bytes||0,percent=quotaBytes?used/quotaBytes*100:0;const line=document.createElement("div");line.innerHTML=storageMarkup(used,quotaBytes);left.append(name,sub,line);
 const side=document.createElement("div");side.className="schoolrow-side";const tag=document.createElement("span");tag.className="tag";tag.textContent=({active:"Actif",paused:"En pause",suspended:"Suspendu",banned:"Banni"})[s.status]||s.status;side.append(tag);
 if(storageState(percent)!=="normal"){const manage=document.createElement("button");manage.type="button";manage.className="storage-manage";manage.textContent="Gérer";manage.addEventListener("click",e=>{e.stopPropagation();openSchoolProfile(s.id,true)});side.append(manage)}
 const remind=document.createElement("button");remind.type="button";remind.className="school-reminder-btn";remind.textContent="Relancer";remind.addEventListener("click",e=>{e.stopPropagation();sendSchoolReminder(s.id,s.name)});side.append(remind);
 row.append(left,side);row.addEventListener("click",()=>openSchoolProfile(s.id));row.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openSchoolProfile(s.id)}});box.append(row);
 });
}

async function openSchoolProfile(id,openStorageManager=false){
 openedSchoolProfileId=id;const panel=$("schoolProfilePanel");if(panel.parentElement!==document.body)document.body.appendChild(panel);panel.classList.remove("hidden");panel.classList.add("is-open");panel.innerHTML='<div class="empty">Chargement du profil de l’établissement…</div>';
 try{
  const {data:s,error:se}=await client.from("schools").select("*").eq("id",id).single();if(se)throw se;
  const [studentsResult,staffResult,classesResult,headsResult,logoResult,enrollmentsResult,storageData]=await Promise.all([
   client.from("student_enrollments").select("id",{count:"exact",head:true}).eq("school_id",id).eq("status","active"),
   client.from("staff_assignments").select("id",{count:"exact",head:true}).eq("school_id",id).eq("is_active",true),
   client.from("classrooms").select("id,name,grade_level,capacity,is_demo").eq("school_id",id).order("name"),
   client.from("profiles").select("user_id,display_name,first_name,last_name,role").eq("school_id",id).in("role",["school_founder","school_director"]),
   client.storage.from("school-logos").list(id,{limit:100}),
   client.from("student_enrollments").select("classroom_id").eq("school_id",id).eq("status","active"),
   loadStorageUsage()
  ]);
  if(studentsResult.error)throw studentsResult.error;if(staffResult.error)throw staffResult.error;if(classesResult.error)throw classesResult.error;if(enrollmentsResult.error)throw enrollmentsResult.error;
  const classes=classesResult.data||[],heads=headsResult.data||[],head=heads[0]||null,headName=s.responsible_name||(head?.display_name||[head?.first_name,head?.last_name].filter(Boolean).join(" "))||"Non renseigné";
  const counts={};(enrollmentsResult.data||[]).forEach(e=>{if(e.classroom_id)counts[e.classroom_id]=(counts[e.classroom_id]||0)+1});
  const fmt=n=>new Intl.NumberFormat("fr-FR").format(n||0);const storageQuota=Math.max(1,Number(s.storage_quota_mb)||1)*1048576,storageBytes=storageData?.usage?.[id]?.bytes||0,storagePercent=storageQuota?storageBytes/storageQuota*100:0;let logoBytes=0;(logoResult.data||[]).forEach(x=>logoBytes+=Number(x.metadata?.size||0));
  const logo=s.logo_url?'<img class="profile-logo" src="'+escapeHtml(s.logo_url)+'" alt="Logo de l’établissement">':'<div class="profile-logo" style="display:grid;place-items:center;color:var(--muted)">Logo absent</div>';
  const classRows=classes.length?classes.map(c=>'<div class="detailitem"><small>'+escapeHtml(c.grade_level||"Niveau non précisé")+'</small><b>'+escapeHtml(c.name)+'</b><span class="sub">'+fmt(counts[c.id]||0)+' / '+fmt(c.capacity||30)+' élèves maximum'+(c.is_demo?' · Test':'')+'</span></div>').join(""):'<p class="sub">Aucune salle de classe enregistrée.</p>';
  panel.innerHTML='<div class="dashhead"><div><div class="eyebrow">Fiche complète de l’établissement</div><h2>'+escapeHtml(s.name)+'</h2><p class="sub">'+escapeHtml(s.school_code||"Identifiant en attente")+'</p></div><button class="btn secondary" id="closeSchoolProfile" type="button">Fermer</button></div><div class="profile-head">'+logo+'<div><h3>'+escapeHtml(s.motto||"Devise non renseignée")+'</h3><p class="sub">'+escapeHtml(s.address||"Adresse non renseignée")+'</p><span class="tag">'+escapeHtml(({active:"Actif",paused:"En pause",suspended:"Suspendu",banned:"Banni"})[s.status]||s.status)+'</span></div></div><div class="profile-metrics"><div class="profile-metric"><strong>'+fmt(studentsResult.count)+'</strong><small>Élèves inscrits actifs</small></div><div class="profile-metric"><strong>'+fmt(staffResult.count)+'</strong><small>Personnel actif</small></div><div class="profile-metric"><strong>'+fmt(classes.length)+'</strong><small>Salles de classe</small></div></div><h3>Effectifs par salle de classe</h3><div class="detailgrid">'+classRows+'</div><h3 style="margin-top:22px">Responsable principal</h3><div class="profile-info"><div><small>Fondateur / Directeur</small><strong>'+escapeHtml(headName)+'</strong></div><div><small>Fonction du compte</small><strong>'+escapeHtml(head?.role==="school_founder"?"Fondateur":head?.role==="school_director"?"Directeur":"Compte non associé")+'</strong></div><div><small>Téléphone</small><strong>'+escapeHtml(s.responsible_phone||s.phone||"Non renseigné")+'</strong></div><div><small>E-mail</small><strong>'+escapeHtml(s.responsible_email||s.email||"Non renseigné")+'</strong></div><div><small>Création de l’établissement</small><strong>'+escapeHtml(new Date(s.created_at).toLocaleDateString("fr-FR"))+'</strong></div><div><small>Fichiers de l’établissement</small><strong>'+formatStorage(storageBytes)+' / '+formatStorage(storageQuota)+'</strong></div><div><small>Quota individuel attribué</small><strong>'+formatStorage(storageQuota)+'</strong></div><div><small>Seuil d’alerte</small><strong>Jaune 60 % · Orange 80 % · Rouge 90 %</strong></div></div><div class="rolebox" id="schoolAiAccessBox" style="margin-top:18px"><h3>Assistant IA de l’établissement</h3><p class="sub">Contrôle l’accès à la bulle IA pour les comptes rattachés à cet établissement. Le Webmaster conserve toujours son propre accès.</p><div class="row" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><strong id="schoolAiAccessState">'+(s.ai_enabled===true?"Activée":"Désactivée")+'</strong><button class="btn '+(s.ai_enabled===true?"danger":"primary")+'" id="schoolAiToggle" type="button">'+(s.ai_enabled===true?"Désactiver l’IA":"Activer l’IA")+'</button></div><p id="schoolAiAccessMessage" class="sub" role="status" style="margin-top:8px">L’activation autorise l’affichage de l’assistant pour cet établissement. Le moteur de réponses doit encore être raccordé au service IA sécurisé.</p></div><div id="schoolStoragePanel">'+storageMarkup(storageBytes,storageQuota)+storageManageMarkup(storageBytes,storageQuota,storagePercent)+'</div><div class="rolebox" id="schoolStorageAllocationBox" style="margin-top:14px"><h3>Allocation de stockage</h3><p class="sub">Attribue une capacité à cet établissement. Si tu l’augmentes, le système récupère automatiquement la différence sur les autres établissements selon le mode de réallocation choisi, sans descendre sous leur consommation réelle.</p><form id="schoolStorageQuotaForm"><div class="field"><label for="schoolStorageQuotaMb">Capacité attribuée (Mo)</label><input id="schoolStorageQuotaMb" type="number" min="1" step="1" value="'+String(s.storage_quota_mb||1)+'" required></div><div id="schoolStorageQuotaPreview" class="sub" style="white-space:pre-line;margin:8px 0;padding:9px;border-radius:8px;background:var(--surface)"></div><button class="btn primary" id="saveSchoolStorageQuota" type="submit">Enregistrer l’allocation</button><p class="sub" id="schoolStorageQuotaStatus" role="status"></p></form></div>'+(head?'<div class="rolebox"><h3>Modifier le responsable principal</h3><form id="editHeadForm"><div class="field"><label for="editHeadName">Nom complet</label><input id="editHeadName" required value="'+escapeHtml(headName)+'"></div><div class="field"><label for="editHeadEmail">Adresse e-mail de connexion</label><input id="editHeadEmail" type="email" required value="'+escapeHtml(s.responsible_email||s.email||"")+'"></div><div class="field"><label for="editHeadPhone">Téléphone</label><input id="editHeadPhone" value="'+escapeHtml(s.responsible_phone||s.phone||"")+'"></div><div class="field"><label for="editHeadRole">Fonction</label><select id="editHeadRole"><option value="school_director" '+(head.role==="school_director"?"selected":"")+'>Directeur / Directrice</option><option value="school_founder" '+(head.role==="school_founder"?"selected":"")+'>Fondateur / Fondatrice</option></select></div><div id="editHeadMessage" class="sub" role="status"></div><button class="btn secondary" type="submit">Enregistrer les modifications</button></form></div>':'<p class="note">Aucun compte de directeur ou fondateur n’est encore associé à cet établissement.</p>')+'<div class="rolebox" id="webmasterAddDirectorBox" style="margin-top:18px"><h3>Ajouter un directeur</h3><p class="sub">Créer un compte de direction rattaché à cet établissement Web School 241.</p><form id="webmasterAddDirectorForm"><div class="field"><label for="webmasterDirectorFirst">Prénom</label><input id="webmasterDirectorFirst" required maxlength="80"></div><div class="field"><label for="webmasterDirectorLast">Nom</label><input id="webmasterDirectorLast" required maxlength="80"></div><div class="field"><label for="webmasterDirectorEmail">E-mail de connexion</label><input id="webmasterDirectorEmail" type="email" required></div><div class="field"><label for="webmasterDirectorPhone">Téléphone</label><input id="webmasterDirectorPhone" type="tel"></div><p class="sub">Le mot de passe initial Web School 241 sera attribué automatiquement. Le directeur devra le remplacer à sa première connexion.</p><button class="btn primary" type="submit" id="webmasterCreateDirectorBtn">Créer le directeur</button><p id="webmasterDirectorMessage" class="sub" role="status"></p></form></div><div class="rolebox" style="margin-top:18px"><h3>Comptes de simulation</h3><p class="sub">Créer les accès de démonstration pour les responsables, le personnel, l’enseignant et le parent. Les identifiants seront affichés une seule fois.</p><button class="btn primary" id="createDemoAccounts" type="button">Créer les comptes de test</button><div id="demoAccountsResult" class="sub" style="margin-top:12px"></div></div><div class="profile-actions"><button class="btn '+(s.status==="paused"?"resume-action":"pause-action")+'" data-school-action="toggle-pause" type="button">'+(s.status==="paused"?"Reprendre":"Mettre en pause")+'</button><button class="btn archive-action" data-school-action="archive" type="button">Archiver</button><button class="btn danger delete-action" data-school-action="delete" type="button">Supprimer</button></div><div id="schoolProfileMessage" class="sub" role="status" style="margin-top:12px"></div>';
  const updateStorageQuotaPreview=()=>{
   const preview=$("schoolStorageQuotaPreview"),quotaMb=Number($("schoolStorageQuotaMb")?.value);
   if(!preview)return;
   if(!Number.isSafeInteger(quotaMb)||quotaMb<1){preview.textContent="Saisis une capacité entière d’au moins 1 Mo.";return}
   const allocations=storageData?.school_allocations||[];
   const current=allocations.find(item=>item.id===id);
   if(!current){preview.textContent="Aperçu indisponible : les allocations et consommations ne sont pas chargées.";return}
   const usageMap=storageData?.usage||{},mb=1048576;
   const minimum=bytes=>Math.max(1,Math.ceil(Number(bytes||0)/mb));
   const used=Number(usageMap[id]?.bytes||0);
   if(quotaMb<minimum(used)){preview.textContent="Impossible : cet établissement consomme déjà l’équivalent de "+minimum(used)+" Mo. Sa capacité ne peut pas descendre en dessous.";return}
   const increase=Math.max(0,quotaMb-Number(current.storage_quota_mb||0));
   if(increase===0){preview.textContent=quotaMb<Number(current.storage_quota_mb||0)?"La capacité libérée restera disponible dans le quota global. Aucun autre établissement ne sera augmenté automatiquement.":"Aucune modification de capacité prévue.";return}
   const donors=allocations.filter(item=>item.id!==id).map(item=>{
    const bytes=Number(usageMap[item.id]?.bytes||0),min=minimum(bytes),capacity=Number(item.storage_quota_mb||0);
    return {id:item.id,name:item.name,current:capacity,free:Math.max(0,capacity-min),bytes};
   });
   const totalFree=donors.reduce((sum,item)=>sum+item.free,0);
   if(increase>totalFree){preview.textContent="Augmentation impossible : les autres établissements ne disposent que de "+totalFree+" Mo réellement inutilisés. La capacité demandée serait inférieure à la consommation d’un établissement.";return}
   const cuts=new Map();
   if((storageData?.allocation_mode||"least_active")==="proportional"){
    let left=increase;
    const shares=donors.map(d=>{const exact=totalFree?increase*d.free/totalFree:0,cut=Math.min(d.free,Math.floor(exact));left-=cut;return {...d,cut,fraction:exact-Math.floor(exact)}});
    shares.sort((a,b)=>b.fraction-a.fraction||b.free-a.free);
    while(left>0){let progressed=false;for(const d of shares){if(left<=0)break;if(d.cut<d.free){d.cut++;left--;progressed=true}}if(!progressed)break}
    shares.forEach(d=>{if(d.cut)cuts.set(d.id,d.cut)});
   }else{
    donors.sort((a,b)=>b.free-a.free||a.bytes-b.bytes);
    let left=increase;for(const d of donors){if(left<=0)break;const cut=Math.min(left,d.free);if(cut)cuts.set(d.id,cut);left-=cut}
   }
   const lines=["Aperçu de la réallocation :", "• "+current.name+" : "+current.storage_quota_mb+" → "+quotaMb+" Mo"];
   for(const d of donors){const cut=cuts.get(d.id)||0;if(cut)lines.push("• "+d.name+" : "+d.current+" → "+(d.current-cut)+" Mo (−"+cut+" Mo)")}
   lines.push("Mode : "+((storageData?.allocation_mode||"least_active")==="proportional"?"réduction proportionnelle":"priorité aux plus grands espaces inutilisés"));
   preview.textContent=lines.join("\n");
  };
  $("schoolStorageQuotaMb")?.addEventListener("input",updateStorageQuotaPreview);
  updateStorageQuotaPreview();
  $("schoolStorageQuotaForm")?.addEventListener("submit",async event=>{
   event.preventDefault();const input=$("schoolStorageQuotaMb"),status=$("schoolStorageQuotaStatus"),button=$("saveSchoolStorageQuota"),quotaMb=Number(input?.value);
   if(!Number.isSafeInteger(quotaMb)||quotaMb<1){status.textContent="Saisis une quantité entière d’au moins 1 Mo.";return}
   button.disabled=true;status.textContent="Enregistrement de la réallocation…";
   try{
    const {data,error}=await client.functions.invoke("webmaster-storage-manager",{body:{action:"set-storage-quota",school_id:id,quota_mb:quotaMb}});
    if(error){
     let detail=error?.message||"Allocation impossible.";
     try{const response=error?.context;const payload=response?.clone?await response.clone().json():null;if(payload?.error)detail=payload.error}catch(_){}
     throw new Error(detail);
    }
    if(data?.error)throw new Error(data.error);
    const changes=(data.reallocations||[]).map(item=>item.school_name+" : "+item.previous_quota_mb+" → "+item.new_quota_mb+" Mo");
    status.textContent="Allocation enregistrée. "+(changes.length?"Répartition : "+changes.join(" ; "):"Aucun autre établissement n’a été modifié.")+" Reliquat global : "+formatStorage(data.remaining_allocation_bytes)+".";
    await refreshSchools();await openSchoolProfile(id,true);
   }catch(err){status.textContent="Impossible d’enregistrer : "+(err?.message||err)}
   finally{button.disabled=false}
  });
  $("schoolAiToggle")?.addEventListener("click",async()=>{
   const btn=$("schoolAiToggle"),state=$("schoolAiAccessState"),msg=$("schoolAiAccessMessage"),next=!s.ai_enabled;
   btn.disabled=true;msg.textContent="Mise à jour de l’autorisation IA…";
   try{
    const {data,error}=await client.from("schools").update({ai_enabled:next}).eq("id",id).select("ai_enabled,ai_enabled_updated_at").single();
    if(error)throw error;if(!data)throw new Error("Aucune modification autorisée.");
    s.ai_enabled=data.ai_enabled;state.textContent=data.ai_enabled?"Activée":"Désactivée";
    btn.textContent=data.ai_enabled?"Désactiver l’IA":"Activer l’IA";
    btn.classList.toggle("danger",data.ai_enabled);btn.classList.toggle("primary",!data.ai_enabled);
    msg.textContent=data.ai_enabled?"IA autorisée pour les membres de cet établissement.":"IA désactivée pour les membres de cet établissement.";
   }catch(err){msg.textContent="Modification impossible : "+err.message}
   finally{btn.disabled=false}
  });
 $("closeSchoolProfile").addEventListener("click",()=>{panel.classList.add("hidden");panel.classList.remove("is-open");openedSchoolProfileId=null});if(openStorageManager&&storageState(storagePercent)!=="normal")$("schoolStoragePanel")?.classList.add("storage-attention");
  if(s.latitude!=null&&s.longitude!=null){
   const gps=document.createElement("div");gps.className="rolebox";
   gps.innerHTML='<h3>Position GPS de l’établissement</h3><p>Coordonnées enregistrées : '+escapeHtml(s.latitude)+', '+escapeHtml(s.longitude)+'</p><div class="ws-school-map-note">La carte et le suivi du trajet s’ouvriront directement dans Web School 241.</div><button class="btn primary" id="schoolRouteButton" type="button">Suivre l’itinéraire</button>';
   panel.insertBefore(gps,panel.querySelector(".profile-actions"));
   $("schoolRouteButton").addEventListener("click",()=>openSchoolRoute(s.latitude,s.longitude));
  }else{
   const gps=document.createElement("div");gps.className="rolebox";gps.innerHTML="<h3>Position GPS non enregistrée</h3><p>Capture la position de cet établissement pour activer la carte et l’itinéraire.</p><button class=\"btn secondary\" id=\"captureExistingSchoolGps\" type=\"button\">Capturer la position GPS</button><div id=\"existingGpsMessage\" class=\"sub\" role=\"status\"></div>";panel.insertBefore(gps,panel.querySelector(".profile-actions"));$("captureExistingSchoolGps").addEventListener("click",()=>captureGps($("existingGpsMessage"),async point=>{const {error}=await client.from("schools").update({latitude:point.latitude,longitude:point.longitude,gps_captured_at:new Date().toISOString()}).eq("id",id);if(error){$("existingGpsMessage").textContent="Enregistrement impossible : "+error.message;return}await openSchoolProfile(id)}));
  }
  if(head){
   const reset=document.createElement("div");reset.className="rolebox";
   reset.innerHTML='<h3>Remplacer le mot de passe du responsable</h3><p>Tu ne peux pas consulter son ancien mot de passe. Tu peux définir un nouveau mot de passe et le lui communiquer de façon sécurisée.</p><form id="resetHeadPasswordForm"><div class="field"><label for="newHeadPassword">Nouveau mot de passe</label><input id="newHeadPassword" type="password" minlength="12" autocomplete="new-password" required placeholder="12 caractères minimum"></div><div class="field"><label for="confirmHeadPassword">Confirmer le nouveau mot de passe</label><input id="confirmHeadPassword" type="password" minlength="12" autocomplete="new-password" required></div><div id="resetHeadPasswordMessage" class="sub" role="status"></div><button class="btn secondary" type="submit">Remplacer le mot de passe</button></form>';
   panel.insertBefore(reset,panel.querySelector(".profile-actions"));
   $("resetHeadPasswordForm").addEventListener("submit",async e=>{e.preventDefault();const p=$("newHeadPassword").value,c=$("confirmHeadPassword").value,msg=$("resetHeadPasswordMessage");if(p.length<12){msg.textContent="Le nouveau mot de passe doit contenir au moins 12 caractères.";return}if(p!==c){msg.textContent="Les deux mots de passe ne correspondent pas.";return}if(!confirm("Remplacer immédiatement le mot de passe de "+headName+" ?"))return;msg.textContent="Remplacement en cours…";const {data,error:fnError}=await client.functions.invoke("create-school-head-invite",{body:{action:"reset-head-password",school_id:id,user_id:head.user_id,new_password:p}});if(fnError||data?.error){msg.textContent="Échec : "+(data?.error||fnError.message);return}msg.textContent="Mot de passe remplacé. Transmets le nouveau mot de passe au responsable par un canal privé.";$("resetHeadPasswordForm").reset();});
  }
  if(head){$("editHeadForm").addEventListener("submit",async e=>{e.preventDefault();const msg=$("editHeadMessage");msg.textContent="Enregistrement…";const {data,error:fnError}=await client.functions.invoke("create-school-head-invite",{body:{action:"update-head",school_id:id,user_id:head.user_id,responsible_name:$("editHeadName").value.trim(),responsible_email:$("editHeadEmail").value.trim().toLowerCase(),responsible_phone:$("editHeadPhone").value.trim(),responsible_role:$("editHeadRole").value}});if(fnError||data?.error){msg.textContent="Échec : "+(data?.error||fnError.message);return}msg.textContent="Informations du responsable mises à jour.";await refreshSchools();});
  }
  const directorForm=panel.querySelector("#webmasterAddDirectorForm");
  directorForm?.addEventListener("submit",async e=>{
   e.preventDefault();const btn=panel.querySelector("#webmasterCreateDirectorBtn"),msg=panel.querySelector("#webmasterDirectorMessage");
   btn.disabled=true;msg.textContent="Création du compte directeur…";
   try{const {data,error}=await client.functions.invoke("create-school-head-invite",{body:{action:"create-director",school_id:id,first_name:panel.querySelector("#webmasterDirectorFirst").value.trim(),last_name:panel.querySelector("#webmasterDirectorLast").value.trim(),email:panel.querySelector("#webmasterDirectorEmail").value.trim().toLowerCase(),phone:panel.querySelector("#webmasterDirectorPhone").value.trim()}});
    if(error||data?.error)throw new Error(data?.error||error?.message||"Création impossible.");
    msg.textContent=(data.message||"Compte directeur créé.")+" Le mot de passe initial est attribué automatiquement ; changement obligatoire à la première connexion.";directorForm.reset();await refreshSchools();
   }catch(err){msg.textContent="Création impossible : "+(err.message||String(err))}
   finally{btn.disabled=false}
  });
  const demoButton=panel.querySelector("#createDemoAccounts");
  if(demoButton)demoButton.addEventListener("click",async()=>{
   const output=panel.querySelector("#demoAccountsResult");
   if(!confirm("Créer 7 comptes de simulation pour "+s.name+" ?"))return;
   demoButton.disabled=true;demoButton.textContent="Création…";output.textContent="Création sécurisée des comptes…";
   try{
    const {data,error}=await client.functions.invoke("create-demo-school-accounts",{body:{school_id:id}});
    if(error)throw error;
    if(!data?.success)throw new Error(data?.error||"La création a échoué.");
    output.innerHTML='<p><b>Comptes créés pour '+escapeHtml(data.school)+'. Copie ces identifiants et conserve-les.</b></p>'+data.accounts.map(a=>'<div class="detailitem"><b>'+escapeHtml(a.role)+'</b><div>'+escapeHtml(a.email)+'</div><div>Mot de passe : <code>'+escapeHtml(a.password)+'</code></div></div>').join("")+'<p class="note">'+escapeHtml(data.note||"")+'</p>';
   }catch(err){output.textContent="Erreur : "+(err.message||String(err));}
   finally{demoButton.disabled=false;demoButton.textContent="Créer les comptes de test";}
  });
  panel.querySelectorAll("[data-school-action]").forEach(btn=>btn.addEventListener("click",async()=>{
   const action=btn.dataset.schoolAction,msg=$("schoolProfileMessage");
   if(action==="toggle-pause"){
    const nextStatus=s.status==="paused"?"active":"paused";
    if(!confirm("Confirmer : "+(nextStatus==="paused"?"mettre en pause":"reprendre")+" cet établissement ?"))return;
    btn.disabled=true;msg.textContent="Mise à jour…";
    const {error}=await client.from("schools").update({status:nextStatus,status_reason:nextStatus==="paused"?"Mise en pause par le Webmaster":null,status_changed_at:new Date().toISOString()}).eq("id",id);
    btn.disabled=false;if(error){msg.textContent="Échec : "+error.message;return}
    msg.textContent=nextStatus==="paused"?"Établissement mis en pause.":"Établissement réactivé.";
    await refreshSchools();await openSchoolProfile(id);return;
   }
   if(action==="archive"){
    btn.disabled=true;msg.textContent="Préparation de la sauvegarde…";
    try{
     const tables=["classrooms","classroom_teachers","staff_assignments","student_enrollments","profiles","blog_posts","notifications","platform_payments","school_status_events","support_requests"];
     const archive={format:"Web School 241 — Archive établissement",version:1,exported_at:new Date().toISOString(),school:s,storage_note:"Les enregistrements de base de données associés sont inclus. Les fichiers binaires du stockage ne sont pas encore inclus.",data:{}};
     for(const table of tables){const {data,error}=await client.from(table).select("*").eq("school_id",id);if(error)throw new Error("Lecture de "+table+" impossible : "+error.message);archive.data[table]=data||[];}
     const enrollmentIds=(archive.data.student_enrollments||[]).map(x=>x.student_id).filter(Boolean);
     if(enrollmentIds.length){const {data,error}=await client.from("students").select("*").in("id",enrollmentIds);if(error)throw new Error("Lecture des élèves impossible : "+error.message);archive.data.students=data||[];}else archive.data.students=[];
     const blob=new Blob([JSON.stringify(archive,null,2)],{type:"application/json;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
     a.href=url;a.download="web-school-241-"+String(s.name||"etablissement").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9_-]+/g,"-").toLowerCase()+"-"+new Date().toISOString().slice(0,10)+".json";
     document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
     const total=Object.values(archive.data).reduce((n,rows)=>n+(rows?.length||0),0);
     msg.textContent="Archive JSON téléchargée : "+total+" enregistrements. Les fichiers photos et documents du stockage ne sont pas inclus.";
    }catch(err){msg.textContent="Sauvegarde incomplète : "+(err.message||String(err));}finally{btn.disabled=false}return;
   }
   if(action==="delete"){
    if(!confirm("ATTENTION : supprimer définitivement "+s.name+" et toutes ses données (élèves, classes, personnels affiliés, parents affiliés, présences, notes, cantine, publications et fichiers) ? Les comptes encore utilisés dans un autre établissement seront conservés."))return;
    const code=prompt("Pour confirmer, saisis le code de cet établissement : "+(s.school_code||"Code indisponible"));
    if(code===null)return;
    if(!s.school_code||code.trim().toUpperCase()!==String(s.school_code).toUpperCase()){msg.textContent="Code incorrect. Aucune suppression effectuée.";return;}
    const phrase=prompt("Dernière confirmation : tape exactement SUPPRIMER DEFINITIVEMENT");
    if(phrase===null)return;
    if(phrase!=="SUPPRIMER DEFINITIVEMENT"){msg.textContent="Phrase de confirmation incorrecte. Aucune suppression effectuée.";return;}
    btn.disabled=true;msg.textContent="Suppression sécurisée en cours. Ne ferme pas cette page…";
    try{
     const {data,error:fnError}=await client.functions.invoke("delete-school",{body:{school_id:id,confirm_school_code:code.trim().toUpperCase(),confirmation_phrase:phrase}});
     if(fnError||data?.error||!data?.success)throw new Error(data?.error||fnError?.message||"La suppression n’a pas abouti.");
     msg.textContent=data.message||"Établissement supprimé.";
     await refreshSchools();panel.classList.add("hidden");panel.classList.remove("is-open");openedSchoolProfileId=null;
    }catch(err){msg.textContent="Suppression non confirmée : "+(err.message||String(err));btn.disabled=false;}
    return;
   }
  }));
 }catch(err){panel.innerHTML='<div class="error">Impossible d’ouvrir cette fiche : '+escapeHtml(err.message||String(err))+'</div><button class="btn secondary" id="closeSchoolProfile" type="button">Fermer</button>';$("closeSchoolProfile").addEventListener("click",()=>panel.classList.add("hidden"))}
}

function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
let selectedSchoolLogoPalette=null;
let pendingSchoolLogoPalette=null;
async function extractSchoolLogoPalette(file){
 const defaults={primary_color:"#14764b",secondary_color:"#f3c623",tertiary_color:"#1769a6",accent_color:"#f3c623",title_color:"#18332a",subtitle_color:"#66786e",background_color:"#f3f7f4",surface_color:"#ffffff",text_color:"#18332a"};
 const decoded=await decodeImageForCompression(file);
 try{
  const canvas=document.createElement("canvas");canvas.width=72;canvas.height=72;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)return defaults;
  ctx.drawImage(decoded.image,0,0,72,72);
  const pixels=ctx.getImageData(0,0,72,72).data,buckets=new Map();
  for(let i=0;i<pixels.length;i+=16){const r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];if(a<100)continue;const max=Math.max(r,g,b),min=Math.min(r,g,b),brightness=(r+g+b)/3,saturation=max===0?0:(max-min)/max;if(brightness<34||brightness>246||saturation<.18)continue;const key=[Math.round(r/32)*32,Math.round(g/32)*32,Math.round(b/32)*32].join(",");const v=buckets.get(key)||{r:0,g:0,b:0,n:0};v.r+=r;v.g+=g;v.b+=b;v.n++;buckets.set(key,v)}
  const ranked=[...buckets.values()].sort((a,b)=>b.n-a.n),chosen=[];
  for(const v of ranked){const c=[Math.round(v.r/v.n),Math.round(v.g/v.n),Math.round(v.b/v.n)];if(chosen.every(p=>Math.hypot(p[0]-c[0],p[1]-c[1],p[2]-c[2])>58))chosen.push(c);if(chosen.length===3)break}
  const hex=c=>"#"+c.map(v=>Math.max(0,Math.min(255,v)).toString(16).padStart(2,"0")).join("");
  return {...defaults,primary_color:chosen[0]?hex(chosen[0]):defaults.primary_color,secondary_color:chosen[1]?hex(chosen[1]):defaults.secondary_color,tertiary_color:chosen[2]?hex(chosen[2]):defaults.tertiary_color,accent_color:chosen[1]?hex(chosen[1]):defaults.accent_color};
 }finally{decoded.close()}
}
$("schoolLogo").addEventListener("change",async()=>{const file=$("schoolLogo").files[0];if(!file){selectedSchoolLogoPalette=null;$("schoolLogoPreview").classList.add("hidden");$("schoolLogoHint").textContent="Aucun logo sélectionné.";return}if(file.size>15*1024*1024){error("schoolError","Le fichier source dépasse 15 Mo. Choisis une image moins lourde.");$("schoolLogo").value="";return}try{const png=await removeWhiteBackground(file);selectedSchoolLogoPalette=await extractSchoolLogoPalette(file);const url=URL.createObjectURL(png);$("schoolLogoPreview").src=url;$("schoolLogoPreview").classList.remove("hidden");$("schoolLogoHint").textContent="Logo préparé. Couleurs extraites : "+selectedSchoolLogoPalette.primary_color+" · "+selectedSchoolLogoPalette.secondary_color+" · "+selectedSchoolLogoPalette.tertiary_color+". Ajustables ensuite dans Paramètres > Thème."}catch(err){$("schoolLogoHint").textContent="Aperçu indisponible : le fichier original sera conservé.";console.warn(err)}});
$("schoolForm").addEventListener("submit",async e=>{
 e.preventDefault();clearError("schoolError");
 const button=$("createSchoolButton");button.disabled=true;button.textContent="Enregistrement…";
 try{
  const palette=selectedSchoolLogoPalette||{primary_color:"#14764b",secondary_color:"#f3c623",tertiary_color:"#1769a6",accent_color:"#f3c623",title_color:"#18332a",subtitle_color:"#66786e",background_color:"#f3f7f4",surface_color:"#ffffff",text_color:"#18332a"};
  const financeMerged=$("schoolFinanceMerged")?.checked===true;const payload={finance_accounting_enabled:financeMerged||$("schoolFinanceAccounting")?.checked===true,finance_treasury_enabled:financeMerged||$("schoolFinanceTreasury")?.checked===true,finance_roles_merged:financeMerged,name:$("schoolName").value.trim(),address:[$("schoolNeighborhood").value.trim(),$("schoolCity").value.trim(),$("schoolCountry").value.trim()||"Gabon"].filter(Boolean).join(", "),neighborhood:$("schoolNeighborhood").value.trim()||null,city:$("schoolCity").value.trim()||null,country:$("schoolCountry").value.trim()||"Gabon",phone:$("schoolPhone").value.trim()||null,email:$("schoolEmail").value.trim()||null,motto:$("schoolMotto").value.trim()||null,responsible_name:$("responsibleName").value.trim(),responsible_phone:$("responsiblePhone").value.trim()||null,responsible_email:$("responsibleEmail").value.trim().toLowerCase(),created_by:currentUser.id,school_level:$("schoolLevel").value,...palette};
  const {data:created,error:fnError}=await client.functions.invoke("create-school-head-invite",{body:{
   action:"create-school",school:payload,
   responsible_name:$("responsibleName").value.trim(),
   responsible_email:$("responsibleEmail").value.trim().toLowerCase(),
   responsible_phone:$("responsiblePhone").value.trim(),
   responsible_role:$("responsibleRole").value
  }});
  if(fnError)throw new Error(created?.error||fnError.message||"Création impossible.");
  if(created?.error||!created?.success||!created?.school_id)throw new Error(created?.error||"La création n’a pas été confirmée.");
  const school={id:created.school_id};
  const file=$("schoolLogo").files[0];
  if(file){
   try{const png=await removeWhiteBackground(file);const uploadedPath=school.id+"/"+Date.now()+".webp";const {error:uploadError}=await client.storage.from("school-logos").upload(uploadedPath,png,{contentType:"image/webp",upsert:false});if(uploadError)throw uploadError;const logoUrl=client.storage.from("school-logos").getPublicUrl(uploadedPath).data.publicUrl;const {error:updateError}=await client.from("schools").update({logo_url:logoUrl}).eq("id",school.id);if(updateError)throw updateError}
   catch(logoError){console.warn("Établissement créé, mais logo à ajouter ultérieurement :",logoError);created.logo_warning=true;}
  }
  $("schoolError").textContent="Établissement créé avec son responsable. Le mot de passe initial est attribué automatiquement et devra être remplacé à la première connexion. Le code provincial sera attribué après validation GPS sur place par le fondateur."; $("schoolError").className="success";$("schoolForm").reset();selectedSchoolLogoPalette=null;$("schoolCountry").value="Gabon";$("schoolLogoPreview").classList.add("hidden");$("schoolLogoHint").textContent="Le fond blanc connecté aux bords sera automatiquement rendu transparent lorsque possible.";await loadSchools();await refreshSchools();
 }catch(err){$("schoolError").className="error show";$("schoolError").textContent=err.message+". Vérifie la fiche dans la liste avant de recommencer pour éviter un doublon."}
 finally{button.disabled=false;button.textContent="Créer l’établissement et le compte"}
});
$("activationForm").addEventListener("submit",async e=>{e.preventDefault();clearError("activationError");const p=$("activationPassword").value,c=$("activationPasswordConfirm").value;if(p.length<12){error("activationError","Le nouveau mot de passe doit contenir au moins 12 caractères.");return}if(p!==c){error("activationError","Les deux mots de passe ne correspondent pas.");return}const button=$("activateAccountButton");button.disabled=true;button.textContent="Activation…";try{const {data:clearData,error:clearError}=await client.functions.invoke("password-reset-requests",{body:{action:"complete-password-change",new_password:p}});if(clearError||clearData?.error)throw new Error(clearData?.error||clearError.message||"Validation du nouveau mot de passe impossible.");window.history.replaceState({},document.title,window.location.pathname);$("activationPassword").value="";$("activationPasswordConfirm").value="";await renderSession(currentUser)}catch(err){error("activationError","Activation impossible : "+err.message)}finally{button.disabled=false;button.textContent="Activer mon compte"}});

$("refreshSchools").addEventListener("click",refreshSchools);
$("cleanupOrphanedStorage")?.addEventListener("click",async()=>{const msg=$("storageCleanupMessage"),btn=$("cleanupOrphanedStorage");if(!confirm("Nettoyer les fichiers appartenant aux établissements, élèves et comptes supprimés ? Le logo de l’application et ton avatar Webmaster seront conservés."))return;btn.disabled=true;msg.textContent="Nettoyage du stockage en cours…";try{const {data,error}=await client.functions.invoke("webmaster-cleanup-orphaned-storage",{body:{}});if(error||data?.error||!data?.success)throw new Error(data?.error||error?.message||data?.message||"Nettoyage incomplet.");msg.textContent=data.message+" Fichiers supprimés : "+data.removed_files;}catch(err){msg.textContent="Échec : "+(err.message||String(err));}finally{btn.disabled=false;}});

$("platformOpeningShortcut").addEventListener("click",()=>openWebmasterDirectory("platform-opening"));

const accountingMoney=n=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Number(n)||0)+" FCFA";
const accountingMonthValue=()=>{const v=$("accountingMonth")?.value;return v?v+"-01":new Date().toISOString().slice(0,7)+"-01"};
const accountingCategoryName=v=>({database:"Base de données",hosting:"Hébergement",domain:"Nom de domaine",other:"Autre"})[v]||v;
let accountingRowsCache=[],accountingDueDay=10;
function accountingPaymentState(remaining,month,dueDay){
 if(remaining<=0)return {label:"À jour",kind:"paid"};
 const [y,m]=month.split("-").map(Number),due=new Date(y,m-1,dueDay,23,59,59),today=new Date();
 const delta=Math.ceil((due-today)/86400000);
 if(delta<0)return {label:"En retard",kind:"late"};
 if(delta<=3)return {label:"Échéance proche",kind:"soon"};
 return {label:"À payer avant le "+dueDay,kind:""};
}
function renderAccountingSchoolRows(){
 const box=$("accountingSchoolRows");if(!box)return;
 box.innerHTML=accountingRowsCache.length?accountingRowsCache.map(r=>{const state=accountingPaymentState(r.remaining,accountingMonthValue().slice(0,7),accountingDueDay);return '<div class="accounting-school-row"><div><strong>'+escapeHtml(r.s.name||"Établissement")+'</strong><small>'+escapeHtml(r.s.school_code||"Sans identifiant")+' · '+accountingMoney(r.remaining)+' restant · <span class="accounting-payment-state '+state.kind+'">'+state.label+'</span></small></div><button type="button" class="btn reminder-action" data-remind-school="'+r.s.id+'">Relancer</button></div>'}).join(""):'<p class="empty">Aucun établissement enregistré.</p>';
 box.querySelectorAll("[data-remind-school]").forEach(b=>b.addEventListener("click",()=>{const r=accountingRowsCache.find(x=>x.s.id===b.dataset.remindSchool);if(r)sendSchoolReminder(r.s.id,r.s.name,r.remaining)}));
}
async function sendSchoolReminder(schoolId,schoolName,knownRemaining){
 const status=$("accountingReminderStatus");if(status)status.textContent="Préparation de la relance…";
 try{
  const month=accountingMonthValue(),[settingsRes,paymentsRes,profilesRes,staffRes]=await Promise.all([
   client.from("platform_finance_settings").select("monthly_subscription_cfa,payment_due_day").eq("id",true).maybeSingle(),
   client.from("platform_payments").select("amount_cfa").eq("school_id",schoolId).eq("billing_month",month),
   client.from("profiles").select("user_id,display_name,first_name,last_name,role").eq("school_id",schoolId),
   client.from("staff_assignments").select("user_id,position_code,position_title").eq("school_id",schoolId).eq("is_active",true)
  ]);
  const err=[settingsRes,paymentsRes,profilesRes,staffRes].find(x=>x.error)?.error;if(err)throw err;
  const due=Number(settingsRes.data?.monthly_subscription_cfa??25000),paid=(paymentsRes.data||[]).reduce((n,p)=>n+Number(p.amount_cfa||0),0),remaining=Math.max(0,due-paid),dueDay=Number(settingsRes.data?.payment_due_day||10);
  if(remaining<=0){if(status)status.textContent="Cet établissement est à jour pour cette période. Aucune relance envoyée.";else alert("Cet établissement est à jour pour cette période.");return}
  const profileMap=new Map((profilesRes.data||[]).map(p=>[p.user_id,p]));
  const candidates=[];
  (profilesRes.data||[]).forEach(p=>{if(["school_founder","school_director"].includes(p.role))candidates.push({id:p.user_id,role:p.role,title:p.role==="school_founder"?"Fondateur":"Directeur"})});
  (staffRes.data||[]).forEach(a=>{const p=profileMap.get(a.user_id),label=((a.position_title||"")+" "+(a.position_code||"")).toLocaleLowerCase("fr");if(p&&/(secr[ée]tair|tr[ée]sor|coordinat)/i.test(label))candidates.push({id:a.user_id,role:p.role,title:a.position_title||a.position_code||"Responsable administratif"})});
  const priority=t=>/fondateur/i.test(t)?0:/directeur/i.test(t)?1:/secr[ée]tair/i.test(t)?2:/tr[ée]sor/i.test(t)?3:4;
  const unique=[...new Map(candidates.map(x=>[x.id,x])).values()].sort((a,b)=>priority(a.title)-priority(b.title));
  if(!unique.length){const msg="Aucun compte fondateur, directeur, secrétaire, trésorier ou coordinateur n’est encore associé à cet établissement. La relance n’a pas été envoyée.";if(status)status.textContent=msg;else alert(msg);return}
  const monthLabel=new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1,1).toLocaleDateString("fr-FR",{month:"long",year:"numeric"});
  const message="Madame, Monsieur,\n\nNous nous permettons de vous adresser ce rappel courtois concernant l’abonnement Web School 241 de "+monthLabel+". À ce jour, sauf erreur ou paiement en cours de traitement, le montant restant dû est de "+accountingMoney(remaining)+".\n\nL’échéance mensuelle est fixée au "+dueDay+" de chaque mois. Nous vous serions reconnaissants de bien vouloir procéder au règlement dès que possible ou de nous informer si le paiement a déjà été effectué.\n\nNous vous remercions pour votre confiance et votre collaboration.\n\nCordialement,\nL’administration de Web School 241";
  const payload=unique.map(u=>({user_id:u.id,school_id:schoolId,notification_type:"billing_reminder",title:"Rappel courtois – abonnement Web School 241",message}));
  const {error:insertError}=await client.from("notifications").insert(payload);if(insertError)throw insertError;
  const msg="Relance envoyée à "+unique.length+" responsable(s) : "+unique.map(x=>x.title).join(", ")+".";
  if(status)status.textContent=msg;else alert(msg);
 }catch(err){const msg="Échec de l’envoi de la relance : "+(err.message||err);if(status)status.textContent=msg;else alert(msg)}
}
async function openAccountingSchools(){await refreshAccounting();$("accountingSchoolsModal")?.classList.remove("hidden");renderAccountingSchoolRows()}
$("accountingSchoolCount")?.addEventListener("click",openAccountingSchools);
$("openAccountingSchools")?.addEventListener("click",openAccountingSchools);
$("closeAccountingSchools")?.addEventListener("click",()=>$("accountingSchoolsModal")?.classList.add("hidden"));
$("accountingSchoolsModal")?.addEventListener("click",e=>{if(e.target.id==="accountingSchoolsModal")e.currentTarget.classList.add("hidden")});
async function refreshAccounting(){
 const month=accountingMonthValue(),start=month,parts=month.split("-").map(Number),end=new Date(Date.UTC(parts[0],parts[1],1)).toISOString().slice(0,10);
 const [settingsRes,schoolsRes,paymentsRes,expensesRes]=await Promise.all([
  client.from("platform_finance_settings").select("monthly_subscription_cfa,payment_due_day").eq("id",true).maybeSingle(),
  client.from("schools").select("id,name,school_code,status").is("deleted_at",null).order("name"),
  client.from("platform_payments").select("id,school_id,billing_month,amount_cfa,paid_at,payment_method,reference,notes,schools(name)").or("billing_month.eq."+month+",and(paid_at.gte."+start+",paid_at.lt."+end+")").order("paid_at",{ascending:false}),
  client.from("platform_expenses").select("id,category,label,provider,amount_due_cfa,amount_paid_cfa,due_date,paid_at,is_recurring,notes").eq("billing_month",month).order("created_at",{ascending:false})
 ]);
 const err=[settingsRes,schoolsRes,paymentsRes,expensesRes].find(x=>x.error)?.error;
 if(err){$("accountingSchoolRows").innerHTML='<p class="error show">Erreur de chargement : '+escapeHtml(err.message)+'</p>';return}
 const rate=Number(settingsRes.data?.monthly_subscription_cfa??25000),schools=schoolsRes.data||[],payments=paymentsRes.data||[],expenses=expensesRes.data||[];
 $("accountingSubscription").value=rate;accountingDueDay=Number(settingsRes.data?.payment_due_day||10);$("accountingDueDay").value=accountingDueDay;
 const paidBySchool={};payments.forEach(p=>{if(p.billing_month===month)paidBySchool[p.school_id]=(paidBySchool[p.school_id]||0)+Number(p.amount_cfa||0)});
 let expected=0;
 const rows=schools.map(s=>{const due=rate,paid=paidBySchool[s.id]||0,remaining=Math.max(0,due-paid);expected+=due;return {s,due,paid,remaining}});
 accountingRowsCache=rows;
 const missing=rows.reduce((n,r)=>n+r.remaining,0);
 $("accountingExpected").textContent=accountingMoney(expected);$("accountingOutstanding").textContent=accountingMoney(missing);
 $("accountingSchoolCount").innerHTML='<strong>'+schools.length+'</strong><span>établissements · Voir la liste</span>';
 $("accountingDeadlineLabel").textContent="Paiement attendu le "+accountingDueDay+" de chaque mois";
 const lateCount=rows.filter(r=>accountingPaymentState(r.remaining,month.slice(0,7),accountingDueDay).kind==="late").length;
 const allPaid=rows.length>0&&missing===0,deadline=$("accountingDeadlineStatus");
 deadline.textContent=allPaid?"Tous les paiements sont à jour":lateCount?lateCount+" établissement(s) en retard":"Suivi des échéances";
 deadline.className="accounting-deadline-status"+(lateCount?" late":allPaid?"":" soon");
 renderAccountingSchoolRows();
 const expenseDue=expenses.reduce((n,x)=>n+Number(x.amount_due_cfa||0),0),expensePaid=expenses.reduce((n,x)=>n+Number(x.amount_paid_cfa||0),0);
 $("accountingCosts").textContent=accountingMoney(expenseDue);$("accountingCostsPaid").textContent=accountingMoney(expensePaid);$("accountingCostsDue").textContent=accountingMoney(Math.max(0,expenseDue-expensePaid));$("accountingNet").textContent=accountingMoney(expected-expenseDue);
 const select=$("accountingPaymentSchool"),old=select.value;select.innerHTML='<option value="">Choisir un établissement</option>'+schools.map(s=>'<option value="'+s.id+'">'+escapeHtml(s.name)+' · '+escapeHtml(s.school_code||"sans code")+'</option>').join("");if(schools.some(s=>s.id===old))select.value=old;
 const cats=["database","hosting","domain","other"];
 $("accountingExpenseSummary").innerHTML=cats.map(cat=>{const xs=expenses.filter(x=>x.category===cat),d=xs.reduce((n,x)=>n+Number(x.amount_due_cfa||0),0),p=xs.reduce((n,x)=>n+Number(x.amount_paid_cfa||0),0);return '<tr><td>'+accountingCategoryName(cat)+'</td><td>'+accountingMoney(d)+'</td><td>'+accountingMoney(p)+'</td><td>'+accountingMoney(Math.max(0,d-p))+'</td></tr>'}).join("");
 $("accountingExpenseRows").innerHTML=expenses.length?expenses.map(x=>'<tr><td>'+escapeHtml(x.label)+'</td><td>'+accountingMoney(x.amount_due_cfa)+'</td><td>'+accountingMoney(x.amount_paid_cfa)+'</td><td>'+escapeHtml(x.provider||"—")+'</td></tr>').join(""):'<tr><td colspan="4">Aucune dépense enregistrée pour ce mois.</td></tr>';
}
$("refreshAccounting").addEventListener("click",refreshAccounting);
$("accountingMonth").value=new Date().toISOString().slice(0,7);
$("accountingMonth").addEventListener("change",refreshAccounting);
$("saveAccountingSettings").addEventListener("click",async()=>{const amount=Number($("accountingSubscription").value);if(!Number.isInteger(amount)||amount<0){alert("Saisis un tarif mensuel valide en FCFA.");return}const dueDay=Number($("accountingDueDay").value);if(!Number.isInteger(dueDay)||dueDay<1||dueDay>28){alert("Choisis un jour d’échéance entre 1 et 28.");return}const {error}=await client.from("platform_finance_settings").upsert({id:true,monthly_subscription_cfa:amount,payment_due_day:dueDay,updated_by:currentUser.id,updated_at:new Date().toISOString()},{onConflict:"id"});if(error){alert("Impossible d’enregistrer le tarif : "+error.message);return}await refreshAccounting();alert("Tarif mensuel enregistré.")});
$("accountingPaymentForm").addEventListener("submit",async e=>{e.preventDefault();const msg=$("accountingPaymentMessage"),button=e.submitter;msg.textContent="Enregistrement…";const payload={school_id:$("accountingPaymentSchool").value,billing_month:accountingMonthValue(),amount_cfa:Number($("accountingPaymentAmount").value),paid_at:$("accountingPaymentDate").value,payment_method:$("accountingPaymentMethod").value||null,reference:$("accountingPaymentReference").value.trim()||null,notes:$("accountingPaymentNotes").value.trim()||null};if(!payload.school_id||!Number.isInteger(payload.amount_cfa)||payload.amount_cfa<=0){msg.textContent="Vérifie l’établissement et le montant.";return}button.disabled=true;const {error}=await client.from("platform_payments").insert(payload);button.disabled=false;if(error){msg.textContent="Erreur : "+error.message;return}e.target.reset();$("accountingPaymentDate").value=new Date().toISOString().slice(0,10);msg.textContent="Paiement enregistré.";await refreshAccounting()});
$("accountingExpenseForm").addEventListener("submit",async e=>{e.preventDefault();const msg=$("accountingExpenseMessage"),button=e.submitter,due=Number($("accountingExpenseDue").value),paid=Number($("accountingExpensePaid").value);if(!Number.isInteger(due)||!Number.isInteger(paid)||due<0||paid<0||paid>due){msg.textContent="Le montant payé doit être compris entre 0 et le montant à payer.";return}const payload={category:$("accountingExpenseCategory").value,label:$("accountingExpenseLabel").value.trim(),provider:$("accountingExpenseProvider").value.trim()||null,billing_month:accountingMonthValue(),amount_due_cfa:due,amount_paid_cfa:paid,due_date:$("accountingExpenseDueDate").value||null,paid_at:$("accountingExpensePaidDate").value||null,is_recurring:$("accountingExpenseRecurring").value==="true",notes:$("accountingExpenseNotes").value.trim()||null};button.disabled=true;msg.textContent="Enregistrement…";const {error}=await client.from("platform_expenses").insert(payload);button.disabled=false;if(error){msg.textContent="Erreur : "+error.message;return}e.target.reset();$("accountingExpensePaid").value="0";msg.textContent="Dépense enregistrée.";await refreshAccounting()});
$("accountingPaymentDate").value=new Date().toISOString().slice(0,10);

let logoutInProgress=false;
async function logout(){
 if(logoutInProgress)return;
 logoutInProgress=true;
 const logoutButton=$("drawerLogout");
 if(logoutButton){logoutButton.disabled=true;logoutButton.textContent="Déconnexion…"}
 // Effacer immédiatement l'espace affiché : aucun écran privé ne doit rester visible.
 try{
  if(typeof closeDrawer==="function")closeDrawer();
  ["webmasterView","memberView","notificationPage","parentPublicView","schoolChoiceView","activationView"].forEach(id=>$(id)?.classList.add("hidden"));
  $("loginView")?.classList.remove("hidden");
  $("password")&&($("password").value="");
 }catch(err){console.warn("Fermeture de l’espace :",err)}
 // Arrêter les canaux temps réel, sans laisser leur fermeture bloquer la déconnexion.
 const channels=[globalPresenceChannel,schoolPresenceChannel,schoolBrandingChannel,webmasterSupportChannel,webmasterNotificationChannel,memberNotificationChannel].filter(Boolean);
 globalPresenceChannel=null;schoolPresenceChannel=null;schoolBrandingChannel=null;webmasterSupportChannel=null;webmasterNotificationChannel=null;memberNotificationChannel=null;
 channels.forEach(channel=>{try{const pending=client.removeChannel(channel);pending?.catch?.(()=>{})}catch(_){}});
 // Supabase ferme la session locale. Le nettoyage explicite garantit le retour à l'écran de connexion même si le réseau est indisponible.
 let signOutTask;
 try{signOutTask=client.auth.signOut({scope:"local"})}catch(err){console.warn("Supabase signOut :",err)}
 currentUser=null;currentProfile=null;currentSchoolData=null;parentViewMode=false;
 const authKey=client.auth.storageKey||"sb-moqqalncnmgjowwgiabb-auth-token";
 const authPattern=/^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i;
 const clearAuthStorage=storage=>{
  try{
   const keys=[];
   for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key&&(key===authKey||authPattern.test(key)))keys.push(key)}
   keys.forEach(key=>storage.removeItem(key));
  }catch(err){console.warn("Nettoyage de la session :",err)}
 };
 try{await Promise.race([Promise.resolve(signOutTask),new Promise(resolve=>setTimeout(resolve,900))])}catch(err){console.warn("Fin de session Supabase :",err)}
 clearAuthStorage(localStorage);clearAuthStorage(sessionStorage);
 // Supprimer aussi les cookies d'auth éventuels, y compris les variantes chunkées.
 try{document.cookie.split(";").map(v=>v.trim().split("=")[0]).filter(name=>/^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i.test(name)).forEach(name=>{document.cookie=name+"=; Max-Age=0; path=/; SameSite=Lax"})}catch(_){}
 try{
  $("goodbyeScreen")?.classList.add("hidden");
  $("platformOpeningSplash")?.classList.add("hidden");
  show("loginView");
  document.body.classList.remove("webmaster-dashboard","member-dashboard","dashboard-fixed");
 }catch(err){console.warn("Réinitialisation visuelle :",err)}
 // Retour fiable à l’écran de connexion, y compris dans la PWA et si la première navigation échoue.
 const signedOutUrl=window.location.origin+"/?signedout="+Date.now();
 try{window.location.replace(signedOutUrl)}catch(navError){console.warn("Navigation après déconnexion :",navError);window.location.href=signedOutUrl}
 window.setTimeout(()=>{
  if(!/[?&]signedout=/.test(window.location.search))window.location.href=signedOutUrl;
 },1400);
}
window.__ws241Logout=logout;
// Gestionnaire de secours : le module webmaster-actions.js reprend aussi ce clic si le script principal ne termine pas son initialisation.
document.addEventListener("click",event=>{
 const button=event.target?.closest?.("#drawerLogout");
 if(!button)return;
 event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
 void logout();
},true);
const sharedLogoutButton=$("drawerLogout");
if(sharedLogoutButton){sharedLogoutButton.type="button";sharedLogoutButton.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();void logout()})}
(async()=>{const {data}=await client.auth.getSession();await loadPlatformOpeningImage();await loadSchools();if(data.session)await renderSession(data.session.user)})().catch(err=>{console.error("Initialisation Web School 241 :",err);show("loginView");error("loginError","Le chargement a rencontré un problème. Actualise la page et réessaie.")});


/* CODE 00 — Neutraliser les commandes de retour/fermeture dans tous les en-têtes,
   quel que soit le rôle ou la page affichée. La navigation reste assurée par
   le menu principal et le bouton Retour natif de l’appareil. */
(function(){
 const navHeaderSelector=".wd-head,.dashhead,.sectionhead,.notification-page-head";
 const isNavigationLabel=value=>/^(?:←\s*)?(?:accueil|retour(?:\s+.*)?|fermer)$/i.test(String(value||"").replace(/\s+/g," ").trim());
 function hideHeaderNavigation(root){
  const headers=[];
  if(root?.matches?.(navHeaderSelector))headers.push(root);
  root?.querySelectorAll?.(navHeaderSelector).forEach(node=>headers.push(node));
  headers.forEach(header=>header.querySelectorAll("button").forEach(button=>{
   const label=button.getAttribute("aria-label")||button.textContent||button.title||"";
   if(!isNavigationLabel(label))return;
   button.hidden=true;
   button.setAttribute("aria-hidden","true");
   button.tabIndex=-1;
  }));
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>hideHeaderNavigation(document),{once:true});
 else hideHeaderNavigation(document);
 new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
  if(node.nodeType===1)hideHeaderNavigation(node);
 }))).observe(document.documentElement,{childList:true,subtree:true});
})();

// CODE 01 — même navigation pour tous les profils, avec accent national cyclique.
(()=>{
 let nationalStep=0;
 document.addEventListener("click",event=>{
  const selected=event.target.closest("#drawerMenu .quicknav button[data-page]");
  if(!selected)return;
  const tone=["green","yellow","blue"][nationalStep%3];
  nationalStep=(nationalStep+1)%3;
  window.setTimeout(()=>{
   const active=document.querySelector("#drawerMenu .quicknav button[data-page].active");
   if(!active)return;
   active.dataset.nationalTone=tone;
   document.querySelectorAll("#drawerMenu .quicknav button[data-page]").forEach(button=>{
    if(button!==active)button.removeAttribute("data-national-tone");
   });
  },0);
 },false);
 const merged=document.getElementById("schoolFinanceMerged");
 const accounting=document.getElementById("schoolFinanceAccounting");
 const treasury=document.getElementById("schoolFinanceTreasury");
 const syncFinance=()=>{
  if(!merged||!accounting||!treasury)return;
  if(merged.checked){accounting.checked=true;treasury.checked=true;}
  accounting.disabled=merged.checked;treasury.disabled=merged.checked;
 };
 merged?.addEventListener("change",syncFinance);
 syncFinance();
})();
