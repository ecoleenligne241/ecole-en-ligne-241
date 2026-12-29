
let adminClassOptions=[];
const adminRoleLabels={school_founder:"Fondateur / Fondatrice",school_director:"Directeur / Directrice",school_staff:"Personnel administratif",teacher:"Enseignant(e)"};
let adminSelectedSchoolId="";
function adminIsWebmaster(){return currentProfile?.role==="webmaster_admin"}
function adminManagedSchoolId(){return adminIsWebmaster()?adminSelectedSchoolId:currentProfile?.school_id||""}
function adminIsSecretary(){return currentProfile?.role==="school_staff"&&/secr[ée]tariat|secr[ée]taire/i.test(String(currentProfile?.position_title||""))}
function adminCanManageStaff(){return adminIsWebmaster()||["school_founder","school_director"].includes(currentProfile?.role)||adminIsSecretary()}
function adminAllowedRoles(){
 const role=currentProfile?.role;
 if(adminIsWebmaster()||role==="school_founder")return ["school_director","school_staff","teacher"];
 if(role==="school_director"||adminIsSecretary())return ["school_staff","teacher"];
 return [];
}
function adminPopulateRoleOptions(){
 const select=$("adminStaffRole");if(!select)return;
 const roles=adminAllowedRoles(),previous=select.value;
 const fragment=document.createDocumentFragment();
 roles.forEach(role=>{
  const option=document.createElement("option");
  option.value=role;option.textContent=adminRoleLabels[role]||role;
  fragment.append(option);
 });
 select.replaceChildren(fragment);
 select.disabled=roles.length===0;
 select.setAttribute("aria-disabled",String(roles.length===0));
 if(roles.includes(previous))select.value=previous;
 else select.value=roles[0]||"";
 adminToggleClassField(select.value,$("adminStaffClassWrap"),$("adminStaffClass"));
 adminTogglePositionField(select.value,$("adminStaffPositionWrap"),$("adminStaffPosition"));
}
function adminEnsureRoleOptions(){
 const select=$("adminStaffRole");if(!select)return;
 if(!select.options.length||select.disabled)adminPopulateRoleOptions();
}
window.__ws241RefreshStaffRoleOptions=adminPopulateRoleOptions;
async function adminInvokeMember(body){
 const {data,error}=await client.functions.invoke("create-school-member",{body});
 if(error){
  let detail="";
  try{const response=error.context;const payload=response?.clone?await response.clone().json():response?.json?await response.json():null;detail=payload?.error||payload?.message||""}catch(_){}
  if(detail)throw new Error(detail);
  if(error.name==="FunctionsHttpError")throw new Error("L’enregistrement n’a pas été accepté. Vérifie les informations obligatoires puis réessaie.");
  throw new Error("Le service d’enregistrement est momentanément indisponible. Réessaie dans un instant.");
 }
 if(data?.error)throw new Error(data.error);
 if(!data?.success)throw new Error(data?.message||"Le serveur n’a pas confirmé l’enregistrement.");
 return data;
}
async function loadAdminSchoolOptions(){
 const wrap=$("adminSchoolScope"),select=$("adminSchoolSelect");if(!adminIsWebmaster()||!wrap||!select)return;
 wrap.classList.remove("hidden");select.disabled=true;select.innerHTML='<option value="">Chargement des établissements…</option>';
 try{
  const result=await Promise.race([client.from("schools").select("id,name,status").order("name"),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Le chargement des établissements dépasse le délai prévu.")),12000))]);
  const {data,error}=result;if(error)throw error;
  select.innerHTML='<option value="">Choisir un établissement</option>'+(data||[]).map(s=>'<option value="'+escapeHtml(s.id)+'">'+escapeHtml(s.name)+(s.status==="active"?"":" — "+escapeHtml(s.status||"inactif"))+'</option>').join("");
  select.disabled=false;select.value=adminSelectedSchoolId||"";
  if(!select.dataset.bound){select.addEventListener("change",()=>{adminSelectedSchoolId=select.value;adminManagementInitKey="";adminStaffClose();if(adminSelectedSchoolId)void loadAdminClassOptions();else{$("adminStaffList").innerHTML='<div class="empty">Choisissez un établissement pour afficher son personnel.</div>';$("adminStaffCount").textContent="—";$("adminCreateStaffBox")?.classList.add("hidden")}});select.dataset.bound="1"}
  if(adminSelectedSchoolId)await loadAdminClassOptions();
  else{$("adminHierarchyHint").textContent="Choisissez un établissement pour gérer ses membres et leurs fonctions.";$("adminStaffList").innerHTML='<div class="empty">Choisissez un établissement pour afficher son personnel.</div>';$("adminStaffCount").textContent="—";$("adminCreateStaffBox")?.classList.add("hidden")}
 }catch(err){
  select.disabled=false;select.innerHTML='<option value="">Établissements indisponibles — Réessayer</option>';
  $("adminHierarchyHint").textContent="Impossible de charger les établissements : "+(err.message||String(err));
  $("adminStaffList").innerHTML='<div class="empty">La liste du personnel attend la sélection d’un établissement.</div>';
  $("adminStaffCount").textContent="—";
 }
}
function adminClassSelectOptions(selected=""){return '<option value="">'+(selected?"Aucune classe":"Choisir une classe")+'</option>'+adminClassOptions.map(c=>'<option value="'+escapeHtml(c.id)+'" '+(c.id===selected?"selected":"")+'>'+escapeHtml(c.name)+(c.grade_level?' — '+escapeHtml(c.grade_level):'')+'</option>').join("")}
function adminToggleClassField(role,wrap,select){if(wrap)wrap.classList.toggle("hidden",role!=="teacher");if(select)select.required=role==="teacher"}
function adminTogglePositionField(role,wrap,select){if(wrap)wrap.classList.toggle("hidden",role!=="school_staff");if(select)select.required=role==="school_staff"}
function adminPositionSelect(selected="Personnel administratif"){const options=[["Personnel administratif","Personnel administratif"],["Secrétariat","Responsable du secrétariat"],["Coordination pédagogique","Coordinateur / Coordinatrice pédagogique"],["Vie scolaire","Responsable de vie scolaire"],["Cantine","Responsable de cantine"],["Comptabilité","Responsable de la comptabilité"],["Trésorerie","Responsable de la trésorerie"]];return options.map(([value,label])=>'<option value="'+value+'" '+(selected===value?"selected":"")+'>'+label+'</option>').join("")}
async function loadAdminClassOptions(){
 const secretary=adminIsSecretary(),staffAllowed=adminCanManageStaff(),schoolId=adminManagedSchoolId();
 adminPopulateRoleOptions();
 if((!staffAllowed&&!secretary)||!schoolId){$("adminCreateStaffBox")?.classList.add("hidden");$("adminAddStudentBox")?.classList.add("hidden");return;}
 const founder=currentProfile.role==="school_founder",director=currentProfile.role==="school_director",webmaster=adminIsWebmaster();
 $("adminCreateStaffBox")?.classList.toggle("hidden",!staffAllowed);
 $("adminStaffList")?.closest(".rolebox")?.classList.toggle("hidden",!staffAllowed&&!secretary);
 $("adminJumpAddStaff")?.classList.toggle("hidden",!staffAllowed);
 $("adminAddStudentBox")?.classList.toggle("hidden",!(webmaster||founder||director||secretary));
 $("adminHierarchyHint").textContent=secretary?"Le secrétariat peut inscrire des élèves dans les classes existantes et consulter le personnel.":webmaster?"Le Webmaster peut administrer les classes, les élèves et le personnel de l’établissement sélectionné.":founder?"La fondatrice peut gérer les élèves, les classes et tous les membres de son établissement.":"Le directeur peut gérer les élèves, les classes et les membres placés sous son autorité.";
 const classSelect=$("adminStaffClass"),studentSelect=$("adminStudentClass");
 if(classSelect)classSelect.innerHTML='<option value="">Chargement des classes…</option>';
 if(studentSelect)studentSelect.innerHTML='<option value="">Chargement des classes…</option>';
 try{
  const result=await Promise.race([client.from("classrooms").select("id,name,grade_level").eq("school_id",schoolId).order("name"),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Le chargement des classes dépasse le délai prévu.")),12000))]);
  const {data:classes,error}=result;if(error)throw error;
  adminClassOptions=classes||[];
  if(classSelect)classSelect.innerHTML=adminClassSelectOptions();
  if(studentSelect)studentSelect.innerHTML=adminClassSelectOptions();
  adminToggleClassField($("adminStaffRole")?.value,$("adminStaffClassWrap"),classSelect);
  adminTogglePositionField($("adminStaffRole")?.value,$("adminStaffPositionWrap"),$("adminStaffPosition"));
 }catch(err){
  adminClassOptions=[];
  if(classSelect)classSelect.innerHTML='<option value="">Classes indisponibles — Réessayer</option>';
  if(studentSelect)studentSelect.innerHTML='<option value="">Classes indisponibles — Réessayer</option>';
  $("adminStaffMessage").textContent="Chargement des classes impossible : "+(err.message||String(err));
 }
 if(staffAllowed||secretary)await loadAdminStaff();
 else{$("adminStaffCount").textContent="";$("adminStaffList").replaceChildren()}
}
let adminStaffCache=[];
function adminStaffName(p){return [p.first_name,p.last_name].filter(Boolean).join(" ")||p.display_name||"Membre du personnel"}
function adminStaffTitle(p){return p.position_title||adminRoleLabels[p.role]||p.role}
function adminStaffClose(){const panel=$("adminManagementPanel"),detail=$("adminStaffDetailView");panel?.classList.remove("staff-detail-open");detail?.classList.add("hidden");if(detail)detail.replaceChildren()}
async function adminStaffOpen(p){
 const panel=$("adminManagementPanel"),detail=$("adminStaffDetailView");if(!panel||!detail)return;
 panel.classList.add("staff-detail-open");detail.classList.remove("hidden");detail.scrollTop=0;
 detail.innerHTML='<div class="empty">Chargement de la fiche…</div>';
 const classes=p.classrooms||[];
 const managedSchoolId=adminManagedSchoolId();
 const [counts,totalClassesResult]=await Promise.all([
  Promise.all(classes.map(async c=>{const {count,error}=await client.from("student_enrollments").select("id",{count:"exact",head:true}).eq("school_id",managedSchoolId).eq("classroom_id",c.id).eq("status","active");return {...c,studentCount:error?null:Number(count||0)}})),
  client.from("classrooms").select("id",{count:"exact",head:true}).eq("school_id",managedSchoolId)
 ]);
 const totalStudents=counts.reduce((n,c)=>n+(c.studentCount||0),0);
 const totalSchoolClasses=Number(totalClassesResult.count||0);
 const initials=adminStaffName(p).split(/\s+/).map(x=>x[0]||"").slice(0,2).join("").toUpperCase();
 const avatar=p.avatar_url?'<img class="admin-staff-hero-avatar" src="'+escapeHtml(p.avatar_url)+'" alt="Photo de profil de '+escapeHtml(adminStaffName(p))+'">':'<div class="admin-staff-hero-avatar admin-staff-avatar-fallback">'+escapeHtml(initials)+'</div>';
 const canManage=p.user_id!==currentUser.id&&((adminIsWebmaster()||currentProfile.role==="school_founder")?p.role!=="school_founder":(p.role!=="school_founder"&&p.role!=="school_director"));
 const classCards=counts.length?counts.map(c=>'<div class="admin-staff-class-card"><div><strong>'+escapeHtml(c.name||"Classe")+'</strong><small>Classe attribuée</small></div><b>'+(c.studentCount===null?"—":c.studentCount)+' <small>élèves</small></b></div>').join(""):'<div class="admin-staff-no-class">Aucune classe attribuée à cette personne.</div>';
 const isTeacher=p.role==="teacher";
 detail.innerHTML='<div class="admin-staff-fullpage"><div class="admin-staff-topbar"><button type="button" class="btn secondary" id="adminStaffBack">← Retour</button><span>FICHE DU PERSONNEL</span></div><section class="admin-staff-identity">'+avatar+'<h1>'+escapeHtml(adminStaffName(p))+'</h1><div class="admin-staff-profession">'+escapeHtml(adminStaffTitle(p))+'</div></section><section class="admin-staff-contact"><div class="admin-staff-phone"><span class="admin-staff-info-icon">☎</span><div><small>NUMÉRO DE TÉLÉPHONE</small><strong>'+(p.phone?'<a href="tel:'+escapeHtml(p.phone)+'">'+escapeHtml(p.phone)+'</a>':'Non renseigné')+'</strong></div></div><div class="admin-staff-phone"><span class="admin-staff-info-icon">✉</span><div><small>ADRESSE E-MAIL</small><strong>'+escapeHtml(p.email||"Non renseignée")+'</strong></div></div></section><section class="admin-staff-assignment"><h2>Affectations professionnelles</h2><div class="admin-staff-stats"><div><strong>'+counts.length+'</strong><span>Classe(s) attribuée(s)</span></div><div><strong>'+(isTeacher?totalStudents:"—")+'</strong><span>Élèves encadrés</span></div><div><strong>'+totalSchoolClasses+'</strong><span>Classes dans l’établissement</span></div></div><h3>'+ (isTeacher?"Classes prises en charge":"Classes de l’établissement")+'</h3><div class="admin-staff-class-list">'+(isTeacher?classCards:'<div class="admin-staff-no-class">Les affectations par classe concernent les enseignants.</div>')+'</div></section>'+(p.effective_date?'<p class="admin-staff-effective">En fonction depuis le '+new Date(p.effective_date).toLocaleDateString("fr-FR")+'</p>':'')+(canManage?'<section class="admin-staff-actions"><h2>Gestion du personnel</h2><button class="admin-staff-action-btn admin-staff-fire" id="adminStaffFire" type="button"><span>Virer</span><small>Retirer immédiatement tous ses droits dans cet établissement.</small></button><button class="admin-staff-action-btn admin-staff-replace" id="adminStaffReplace" type="button"><span>Remplacer</span><small>Créer le compte du nouveau titulaire puis retirer l’ancien.</small></button><button class="admin-staff-action-btn admin-staff-delete" id="adminStaffDelete" type="button"><span>Supprimer</span><small>Retirer définitivement sa fiche de la liste du personnel. L’historique administratif est conservé.</small></button><div id="adminStaffActionArea"></div></section>':'<p class="admin-staff-readonly">Vous pouvez consulter cette fiche, mais vous ne pouvez pas modifier ce profil.</p>')+(p.user_id!==currentUser.id&&["school_staff","teacher","school_director"].includes(p.role)?'<section class="admin-staff-actions"><h2>Sécurité du compte</h2><button class="admin-staff-action-btn" id="adminStaffResetPassword" type="button"><span>Réinitialiser le mot de passe</span><small>Créer un code temporaire valable 24 heures, utilisable une seule fois.</small></button><div id="adminStaffResetResult" class="admin-staff-action-form" role="status" aria-live="polite"></div></section>':'')+'</div>';
 $("adminStaffBack").addEventListener("click",adminStaffClose);
 const resetButton=$("adminStaffResetPassword");
 resetButton?.addEventListener("click",async()=>{
  if(!confirm("Générer un code temporaire pour "+adminStaffName(p)+" ? Tout ancien code encore actif sera invalidé."))return;
  resetButton.disabled=true;resetButton.textContent="Génération du code…";
  const output=$("adminStaffResetResult");if(output)output.textContent="Création d’un code sécurisé…";
  try{
   const {data,error}=await client.functions.invoke("password-reset-requests",{body:{action:"generate-staff-temporary-code",target_user_id:p.user_id}});
   if(error||data?.error)throw new Error(data?.error||error?.message||"Génération impossible.");
   if(!output)throw new Error("Zone d’affichage du code indisponible.");
   output.replaceChildren();
   const code=document.createElement("strong");code.textContent=data.temporary_code;code.style.cssText="display:block;font-size:24px;letter-spacing:3px;user-select:text;padding:12px 0";
   const expiry=document.createElement("p");expiry.className="sub";expiry.textContent="Valable jusqu’au "+new Date(data.expires_at).toLocaleString("fr-FR")+". Utilisable une seule fois.";
   const copy=document.createElement("button");copy.type="button";copy.className="btn secondary";copy.textContent="Copier le code";
   copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(data.temporary_code);copy.textContent="Code copié";}catch(_){expiry.textContent+=" Sélectionne le code pour le copier.";}});
   output.append(code,expiry,copy);resetButton.textContent="Code généré";output.style.userSelect="text";
  }catch(err){if(output)output.textContent="Échec : "+(err.message||String(err));resetButton.disabled=false;resetButton.textContent="Réessayer";}
 });
 const removeStaff=async(kind)=>{
  const message=kind==="delete-staff"?"Supprimer cette fiche du répertoire du personnel ? Les historiques administratifs seront conservés.":"Virer "+adminStaffName(p)+" ? Tous ses droits dans cet établissement seront retirés immédiatement. Son compte et l’historique administratif seront conservés.";
  if(!confirm(message))return;
  const b=kind==="delete-staff"?$("adminStaffDelete"):$("adminStaffFire");b.disabled=true;
  try{const {data,error}=await client.functions.invoke("create-school-member",{body:{action:kind,user_id:p.user_id,school_id:adminManagedSchoolId()}});if(error||data?.error)throw new Error(data?.error||error?.message);adminStaffClose();await loadAdminStaff();$("adminStaffMessage").textContent=data.message||"Accès retiré."}
  catch(e){$("adminStaffActionArea").textContent="Opération impossible : "+(e.message||String(e));b.disabled=false}
 };
 $("adminStaffFire")?.addEventListener("click",()=>removeStaff("remove-staff"));
 $("adminStaffDelete")?.addEventListener("click",()=>removeStaff("delete-staff"));
 $("adminStaffReplace")?.addEventListener("click",()=>{
  const area=$("adminStaffActionArea"),roles=adminAllowedRoles().map(r=>'<option value="'+r+'" '+(p.role===r?"selected":"")+'>'+adminRoleLabels[r]+'</option>').join("");
  area.innerHTML='<form class="admin-staff-action-form" id="staffReplaceForm"><h3>Informations du nouveau titulaire</h3><p class="sub">Le nouveau membre recevra ses propres identifiants. L’ancien titulaire perdra ses droits dans cet établissement après la création réussie du nouveau compte.</p><div class="field"><label>Prénom</label><input id="newStaffFirst" required></div><div class="field"><label>Nom</label><input id="newStaffLast" required></div><div class="field"><label>Numéro de téléphone</label><input id="newStaffPhone" type="tel" required></div><div class="field"><label>Adresse e-mail de contact (facultative)</label><input id="newStaffEmail" type="email"></div><p class="sub">Mot de passe initial attribué automatiquement ; changement obligatoire à la première connexion.</p><div class="field"><label>Profession / fonction</label><select id="newStaffRole">'+roles+'</select></div><div class="field" id="newStaffPosWrap"><label>Service / responsabilité</label><select id="newStaffPos">'+adminPositionSelect(p.position_title||"Personnel administratif")+'</select></div><div class="field" id="newStaffClassWrap"><label>Classe à attribuer</label><select id="newStaffClass">'+adminClassSelectOptions(counts[0]?.id||"")+'</select></div><div class="field"><label>Date de prise de fonction</label><input id="newStaffDate" type="date" value="'+new Date().toISOString().slice(0,10)+'" required></div><button class="btn primary" type="submit">Créer le nouveau compte et remplacer</button></form>';
  const role=$("newStaffRole"),toggle=()=>{adminToggleClassField(role.value,$("newStaffClassWrap"),$("newStaffClass"));adminTogglePositionField(role.value,$("newStaffPosWrap"),$("newStaffPos"))};role.addEventListener("change",toggle);toggle();
  $("staffReplaceForm").addEventListener("submit",async e=>{e.preventDefault();if(role.value==="teacher"&&!$("newStaffClass").value){alert("Choisissez une classe pour le nouvel enseignant.");return}const b=e.submitter;b.disabled=true;b.textContent="Création du compte…";
   try{
    const created=await adminInvokeMember({action:"create-staff",school_id:adminManagedSchoolId(),first_name:$("newStaffFirst").value,last_name:$("newStaffLast").value,email:$("newStaffEmail").value,phone:$("newStaffPhone").value,role:role.value,position_title:$("newStaffPos").value,classroom_id:$("newStaffClass").value,effective_date:$("newStaffDate").value});
    const removed=await adminInvokeMember({action:"remove-staff",user_id:p.user_id,school_id:adminManagedSchoolId()});
    if(!removed?.success)throw new Error("Le nouveau compte est créé, mais le retrait de l’ancien titulaire n’a pas été confirmé. Contactez le Webmaster.");
    adminStaffClose();await loadAdminStaff();$("adminStaffMessage").textContent="Remplacement effectué. Identifiant de connexion : "+$("newStaffPhone").value+" · Mot de passe initial : 123456789012345+" · Changement obligatoire à la première connexion.";
   }catch(err){area.insertAdjacentHTML("beforeend",'<p class="sub">Remplacement incomplet : '+escapeHtml(err.message||String(err))+'</p>');b.disabled=false;b.textContent="Créer le nouveau compte et remplacer"}
  });
 });
}
async function loadAdminStaff(){
 const host=$("adminStaffList");if(!host)return;
 const schoolId=adminManagedSchoolId();
 if(!schoolId){host.innerHTML='<div class="empty">Choisissez un établissement pour afficher son personnel.</div>'; $("adminStaffCount").textContent="—";return}
 host.innerHTML='<div class="empty">Chargement du personnel…</div>';
 try{
  const result=await Promise.race([client.functions.invoke("create-school-member",{body:{action:"list-staff",school_id:schoolId}}),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Le serveur met trop de temps à répondre. Appuyez sur Actualiser pour réessayer.")),15000))]);
  const {data,error}=result;
  if(error||data?.error)throw new Error(data?.error||error?.message||"erreur inconnue");
  adminStaffCache=data?.staff||[];$("adminStaffCount").textContent=adminStaffCache.length+" membre(s)";
  if(!adminStaffCache.length){host.innerHTML='<div class="empty">Aucun membre du personnel enregistré.</div>';return}
  host.innerHTML=adminStaffCache.map(p=>'<button type="button" class="admin-staff-list-row" data-staff-open="'+escapeHtml(p.user_id)+'">'+(p.avatar_url?'<img src="'+escapeHtml(p.avatar_url)+'" alt="">':'<span class="admin-staff-list-avatar">'+escapeHtml(adminStaffName(p).split(/\s+/).map(x=>x[0]||"").slice(0,2).join("").toUpperCase())+'</span>')+'<span style="flex:1;min-width:0"><strong>'+escapeHtml(adminStaffName(p))+'</strong><small>'+escapeHtml(adminStaffTitle(p))+(p.classrooms?.length?' · '+escapeHtml(p.classrooms.map(c=>c.name).join(", ")):"")+'</small></span><span>›</span></button>').join("");
  host.querySelectorAll("[data-staff-open]").forEach(b=>b.addEventListener("click",()=>{const p=adminStaffCache.find(x=>x.user_id===b.dataset.staffOpen);if(p)adminStaffOpen(p)}));
 }catch(err){$("adminStaffCount").textContent="—";host.innerHTML='<div class="empty">Liste indisponible : '+escapeHtml(err.message||String(err))+'</div>'}
}
$("refreshAdminClasses")?.addEventListener("click",loadAdminClassOptions);
$("adminStaffRole")?.addEventListener("change",()=>{adminToggleClassField($("adminStaffRole").value,$("adminStaffClassWrap"),$("adminStaffClass"));adminTogglePositionField($("adminStaffRole").value,$("adminStaffPositionWrap"),$("adminStaffPosition"))});
$("adminStaffRole")?.addEventListener("pointerdown",adminEnsureRoleOptions);
$("adminStaffRole")?.addEventListener("focus",adminEnsureRoleOptions);
document.addEventListener("change",e=>{if(e.target?.id==="adminStaffRole"){adminPopulateRoleOptions();adminToggleClassField(e.target.value,$("adminStaffClassWrap"),$("adminStaffClass"));adminTogglePositionField(e.target.value,$("adminStaffPositionWrap"),$("adminStaffPosition"))}});
$("adminJumpAddStaff")?.addEventListener("click",()=>{$("adminCreateStaffBox")?.scrollIntoView({behavior:"smooth",block:"start"});$("adminStaffFirst")?.focus({preventScroll:true})});
$("adminAddStaffForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const btn=$("adminCreateStaffBtn"),msg=$("adminStaffCreateMessage"),role=$("adminStaffRole").value;
 if(role==="teacher"&&!$("adminStaffClass").value){msg.textContent="Choisissez une classe pour cet enseignant.";return}
 btn.disabled=true;msg.textContent="Création du compte et attribution du poste…";
 try{const data=await adminInvokeMember({action:"create-staff",school_id:adminManagedSchoolId(),first_name:$("adminStaffFirst").value,last_name:$("adminStaffLast").value,email:$("adminStaffEmail").value,phone:$("adminStaffPhone").value,role,position_title:$("adminStaffPosition").value,classroom_id:$("adminStaffClass").value,effective_date:$("adminStaffStartDate").value});msg.textContent=(data.message||"Membre créé.")+" Identifiant de connexion : "+$("adminStaffPhone").value+" · Mot de passe initial : 123456789012345 · Changement obligatoire à la première connexion.";e.target.reset();$("adminStaffStartDate").value=new Date().toISOString().slice(0,10);$("adminStaffRole").value=adminAllowedRoles().includes("teacher")?"teacher":adminAllowedRoles()[0];adminToggleClassField($("adminStaffRole").value,$("adminStaffClassWrap"),$("adminStaffClass"));adminTogglePositionField($("adminStaffRole").value,$("adminStaffPositionWrap"),$("adminStaffPosition"));await loadAdminStaff()}catch(err){msg.textContent="Création impossible : "+(err.message||String(err))}finally{btn.disabled=false}
});
$("adminAddStudentForm")?.addEventListener("submit",async e=>{
 e.preventDefault();if(!["school_founder","school_director"].includes(currentProfile?.role)&&!adminIsSecretary())return;const btn=$("adminCreateStudentBtn"),msg=$("adminStudentMessage");btn.disabled=true;msg.textContent="Inscription de l’élève…";
 try{const {data,error}=await client.functions.invoke("create-school-member",{body:{action:"create-student",school_id:adminManagedSchoolId(),classroom_id:$("adminStudentClass").value,first_name:$("adminStudentFirst").value,last_name:$("adminStudentLast").value,birth_date:$("adminStudentBirth").value||null,gender:$("adminStudentGender").value||null}});if(error||data?.error)throw new Error(data?.error||error?.message);msg.textContent=(data.message||"Élève inscrit.")+(data.student_number?" Numéro : "+data.student_number:"");e.target.reset();await loadAdminClassOptions()}catch(err){msg.textContent="Inscription impossible : "+(err.message||String(err))}finally{btn.disabled=false}
});
document.addEventListener("click",e=>{if(e.target.closest('#memberNav [data-page="admin"]')||e.target.closest('#webmasterNav [data-page="admin"]')||e.target.closest('[data-page="administration"]')){adminPopulateRoleOptions();if(adminIsWebmaster())loadAdminSchoolOptions();else loadAdminClassOptions()}});
let adminManagementInitKey="";
async function adminInitializeManagement(){if(!$("adminManagementPanel")||!currentProfile)return;adminPopulateRoleOptions();const key=[currentProfile.user_id,currentProfile.role,currentProfile.school_id||"",adminSelectedSchoolId].join("|");if(key===adminManagementInitKey)return;adminManagementInitKey=key;if(adminIsWebmaster())await loadAdminSchoolOptions();else if(adminManagedSchoolId()&&(adminCanManageStaff()||adminIsSecretary()))await loadAdminClassOptions()}
window.addEventListener("ws241:profile-ready",()=>{adminManagementInitKey="";void adminInitializeManagement()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&currentProfile&&$("adminManagementPanel")&&!$("adminManagementPanel").classList.contains("hidden"))void adminInitializeManagement()});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",adminInitializeManagement,{once:true});else void adminInitializeManagement();
