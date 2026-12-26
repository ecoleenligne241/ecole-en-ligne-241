(() => {
 "use strict";
 const $=id=>document.getElementById(id);
 const state={data:null,profileCount:null,profileError:null,updatedAt:0,loading:false,tab:"overview"};
 const tabs=["overview","database","storage","accounts","services"];
 const formatNumber=value=>Number(value||0).toLocaleString("fr-FR");
 const formatBytes=value=>{const n=Math.max(0,Number(value)||0);if(n>=1073741824)return(n/1073741824).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" Go";if(n>=1048576)return(n/1048576).toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2})+" Mo";if(n>=1024)return(n/1024).toLocaleString("fr-FR",{maximumFractionDigits:1})+" Ko";return Math.round(n)+" octets"};
 const formatPercent=(used,quota)=>quota>0?Math.min(100,Math.max(0,used/quota*100)).toLocaleString("fr-FR",{minimumFractionDigits:1,maximumFractionDigits:1})+" %":"Non calculable";
 const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const setState=(label,kind="")=>{const n=$("wsSupabaseConnectionState");if(n){n.textContent=label;n.className="ws-supabase-state"+(kind?" "+kind:"")}};
 const metric=(label,value,detail="",icon="")=>'<article class="ws-supa-metric"><div class="ws-supa-metric-label">'+(icon?'<span aria-hidden="true">'+icon+'</span> ':"")+esc(label)+'</div><strong>'+esc(value)+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':"")+'</article>';
 const progress=(label,used,quota,note)=>{const pct=quota>0?Math.min(100,Math.max(0,used/quota*100)):0,level=pct>=90?"red":pct>=49?"yellow":"green";return'<div class="ws-supa-progress"><div class="ws-supa-progress-head"><strong>'+esc(label)+'</strong><span>'+esc(quota>0?formatPercent(used,quota):"Quota non confirmé")+'</span></div><div class="ws-supa-track"><i class="'+level+'" style="width:'+pct.toFixed(2)+'%"></i></div><p>'+esc(note)+'</p></div>'};
 function renderOverview(){
  const d=state.data,dbUsed=Number(d.database_usage_bytes),dbQuota=Number(d.database_quota_bytes),filesUsed=Number(d.global_usage_bytes),filesQuota=Number(d.global_quota_bytes),bucketCount=Object.keys(d.bucket_usage||{}).length;
  $("wsSupabaseConsoleContent").innerHTML='<div class="ws-supa-metrics">'+
   metric("Base de données",d.database_usage_bytes===null||d.database_usage_error?"Indisponible":formatBytes(dbUsed),dbQuota>0?"Quota de référence : "+formatBytes(dbQuota):"Quota du forfait non confirmé","▤")+
   metric("Fichiers stockés",formatBytes(filesUsed),formatNumber(d.global_file_count)+" fichier(s) mesuré(s)","▣")+
   metric("Capacité fichiers configurée",formatBytes(filesQuota),filesQuota>0?formatBytes(Math.max(0,filesQuota-filesUsed))+" restants selon la capacité Web School 241":"Capacité non configurée","◫")+
   metric("Espaces de stockage",formatNumber(bucketCount),"Bucket(s) mesuré(s)","▦")+
   metric("Établissements",formatNumber(d.school_count),"Établissements actifs pris en compte","⌂")+
   metric("Comptes de profil",state.profileCount===null?"Indisponible":formatNumber(state.profileCount),"Profils applicatifs visibles pour le Webmaster","♙")+
   '</div><div class="ws-supa-section"><h3>Utilisation des capacités</h3>'+
   progress("Base de données",Number.isFinite(dbUsed)?dbUsed:0,dbQuota,d.database_usage_error||(dbQuota>0?"Utilisé : "+formatBytes(dbUsed)+" sur "+formatBytes(dbQuota):"Utilisation mesurée ; quota du forfait non confirmé."))+
   progress("Stockage fichiers Web School 241",filesUsed,filesQuota,"Utilisé : "+formatBytes(filesUsed)+" · Capacité configurée : "+formatBytes(filesQuota)+". Cette capacité est le plafond interne de la plateforme, pas le quota commercial Supabase.")+
   '</div><div class="ws-supa-note">Dernière actualisation : '+esc(new Date(state.updatedAt).toLocaleString("fr-FR"))+'.</div>';
 }
 function renderDatabase(){
  const d=state.data,used=d.database_usage_bytes,quota=Number(d.database_quota_bytes),unavailable=used===null||d.database_usage_error;
  $("wsSupabaseConsoleContent").innerHTML='<div class="ws-supa-metrics">'+metric("Taille mesurée de la base",unavailable?"Indisponible":formatBytes(used),"Mesure fournie par la fonction SQL de supervision","▤")+metric("Quota de référence",quota>0?formatBytes(quota):"Non confirmé",d.plan_label?"Forfait configuré : "+d.plan_label:"Forfait non renseigné","◴")+metric("Espace restant",!unavailable&&quota>0?formatBytes(Math.max(0,quota-Number(used))):"Non calculable","Calculé uniquement si le quota est confirmé","＋")+'</div><div class="ws-supa-section">'+(unavailable?'<div class="ws-supa-warning">'+esc(d.database_usage_error||"La mesure de la base de données n’est pas disponible.")+'</div>':progress("Occupation de la base",Number(used),quota,quota>0?"Utilisé : "+formatBytes(used)+" · Restant : "+formatBytes(Math.max(0,quota-Number(used))):"La taille réelle est mesurée, mais le quota du forfait n’est pas confirmé."))+'<h3>Ce que couvre cette mesure</h3><p>Cette jauge mesure la taille de la base PostgreSQL. Elle ne représente pas les photos et documents, comptabilisés séparément dans Storage.</p><p class="ws-supa-muted">L’inventaire détaillé des tables, index, requêtes et connexions n’est pas exposé par la passerelle actuelle. Aucune valeur approximative n’est affichée.</p></div>';
 }
 function renderStorage(){
  const d=state.data,buckets=d.bucket_usage||{},rows=Object.entries(buckets).sort((a,b)=>Number(b[1]?.bytes||0)-Number(a[1]?.bytes||0));
  const bucketRows=rows.length?rows.map(([name,item])=>'<tr><td><strong>'+esc(name)+'</strong></td><td>'+esc(formatBytes(item.bytes))+'</td><td>'+esc(formatNumber(item.files))+'</td></tr>').join(""):'<tr><td colspan="3">Aucun fichier mesuré dans les buckets.</td></tr>';
  const allocations=(d.school_allocations||[]).map(s=>{const usage=(d.usage||{})[s.id]||{},quota=Math.max(0,Number(s.storage_quota_mb)||0)*1048576,used=Math.max(0,Number(usage.bytes)||0);return'<tr><td><strong>'+esc(s.name)+'</strong></td><td>'+esc(formatBytes(used))+'</td><td>'+esc(formatBytes(quota))+'</td><td>'+esc(formatBytes(Math.max(0,quota-used)))+'</td><td>'+esc(formatNumber(usage.files||0))+'</td></tr>'}).join("")||'<tr><td colspan="5">Aucune allocation trouvée.</td></tr>';
  $("wsSupabaseConsoleContent").innerHTML='<div class="ws-supa-metrics">'+metric("Volume total mesuré",formatBytes(d.global_usage_bytes),"Tous les buckets confondus","▣")+metric("Fichiers",formatNumber(d.global_file_count),"Nombre de fichiers parcourus","▤")+metric("Capacité configurée",formatBytes(d.global_quota_bytes),"Plafond interne Web School 241","◫")+metric("Capacité non attribuée",formatBytes(d.remaining_allocation_bytes),"Réserve encore non attribuée aux établissements","＋")+'</div><div class="ws-supa-section"><h3>Détail par bucket</h3><div class="ws-supa-table-wrap"><table class="ws-supa-table"><thead><tr><th>Bucket</th><th>Volume</th><th>Fichiers</th></tr></thead><tbody>'+bucketRows+'</tbody></table></div></div><div class="ws-supa-section"><h3>Répartition par établissement</h3><div class="ws-supa-table-wrap"><table class="ws-supa-table"><thead><tr><th>Établissement</th><th>Utilisé</th><th>Quota attribué</th><th>Restant</th><th>Fichiers</th></tr></thead><tbody>'+allocations+'</tbody></table></div></div><p class="ws-supa-muted">'+esc(d.attribution_rule||"Les fichiers sont mesurés dans les espaces de stockage Supabase.")+'</p>';
 }
 function renderAccounts(){
  $("wsSupabaseConsoleContent").innerHTML='<div class="ws-supa-metrics">'+metric("Profils enregistrés",state.profileCount===null?"Indisponible":formatNumber(state.profileCount),"Comptage exact de la table profiles accessible au Webmaster","♙")+metric("Forfait configuré",state.data.plan_label||"Non renseigné","Libellé de capacité enregistré dans Web School 241","◴")+'</div><div class="ws-supa-section"><h3>Authentification et profils</h3><p>Le chiffre affiché correspond aux profils applicatifs Web School 241, pas nécessairement au nombre exact d’identités Auth Supabase. Les identités Auth et leurs sessions ne sont pas exposées par cette passerelle en lecture seule.</p>'+(state.profileError?'<div class="ws-supa-warning">'+esc(state.profileError)+'</div>':"")+'</div>';
 }
 function renderServices(){
  const items=[["Edge Functions","État et durée des exécutions","Journaux d’exécution non exposés par la passerelle actuelle."],["API et requêtes","Trafic, latence et codes HTTP","Les statistiques API ne sont pas disponibles dans la mesure intégrée."],["Performances","CPU, mémoire, connexions et I/O","Les métriques de calcul nécessitent une source de supervision dédiée."],["Journaux","PostgreSQL, Auth, Storage et Functions","Les journaux ne sont pas chargés dans le miroir pour l’instant."],["Sécurité","Conseillers, politiques et alertes","Les contrôles détaillés ne sont pas encore accessibles depuis cette interface."],["Facturation et quotas","Consommation du forfait Supabase","Le quota commercial exact doit être lu depuis les rapports de facturation Supabase."]];
  $("wsSupabaseConsoleContent").innerHTML='<div class="ws-supa-service-grid">'+items.map((item,i)=>'<article class="ws-supa-service"><span class="ws-supa-service-number">'+(i+1)+'</span><div><strong>'+esc(item[0])+'</strong><p>'+esc(item[1])+'</p><small>'+esc(item[2])+'</small></div><span class="ws-supa-unavailable">Non exposé</span></article>').join("")+'</div><div class="ws-supa-warning">Aucune donnée n’est inventée. La connexion actuelle permet déjà de mesurer la base de données, les fichiers, les buckets et les profils applicatifs.</div>';
 }
 function renderTab(){
  if(!state.data){$("wsSupabaseConsoleContent").innerHTML='<div class="empty">Aucune mesure chargée.</div>';return}
  if(state.tab==="database")renderDatabase();else if(state.tab==="storage")renderStorage();else if(state.tab==="accounts")renderAccounts();else if(state.tab==="services")renderServices();else renderOverview();
  $("wsSupabaseTabs")?.querySelectorAll("[data-supa-tab]").forEach(b=>b.classList.toggle("active",b.dataset.supaTab===state.tab));
 }
 async function readFunctionError(error,data){
  if(data?.error)return data.error;
  try{const response=error?.context;if(response?.clone){const body=await response.clone().json();if(body?.error)return body.error}}catch(_){}
  return error?.message||"La lecture Supabase a échoué.";
 }
 async function refresh(){
  if(state.loading)return;
  if(typeof window.__ws241IsWebmaster!=="function"||!window.__ws241IsWebmaster()){setState("Accès refusé","error");return}
  const client=window.__ws241Client;if(!client){setState("Client Supabase absent","error");return}
  state.loading=true;const button=$("wsSupabaseRefresh");if(button){button.disabled=true;button.textContent="Actualisation…"}setState("Lecture en cours…","loading");
  try{
   const [storageResult,profilesResult]=await Promise.all([client.functions.invoke("webmaster-storage-manager",{body:{action:"storage-usage"}}),client.from("profiles").select("user_id",{count:"exact",head:true})]);
   if(storageResult.error||storageResult.data?.success!==true)throw new Error(await readFunctionError(storageResult.error,storageResult.data));
   state.data=storageResult.data;state.profileCount=profilesResult.error?null:Number(profilesResult.count||0);state.profileError=profilesResult.error?profilesResult.error.message:null;state.updatedAt=Date.now();
   setState("Connecté · données réelles","success");renderTab();
  }catch(error){
   console.error("[Web School 241] Supervision Supabase :",error);setState("Lecture impossible","error");
   $("wsSupabaseConsoleContent").innerHTML='<div class="ws-supa-warning">Impossible de charger les informations Supabase : '+esc(error?.message||String(error))+'</div><p class="ws-supa-muted">Vérifie que ta session Webmaster est toujours active, puis réessaie.</p>';
  }finally{state.loading=false;if(button){button.disabled=false;button.textContent="↻ Actualiser"}}
 }
 function setTab(tab){if(!tabs.includes(tab))return;state.tab=tab;if(state.data)renderTab();else if(!state.loading)refresh();$("wsSupabaseTabs")?.querySelectorAll("[data-supa-tab]").forEach(b=>b.classList.toggle("active",b.dataset.supaTab===tab))}
 $("wsSupabaseTabs")?.addEventListener("click",event=>{const button=event.target.closest("[data-supa-tab]");if(button)setTab(button.dataset.supaTab)});
 $("wsSupabaseRefresh")?.addEventListener("click",refresh);
 window.__ws241OpenSupabaseConsole=()=>{if(!window.__ws241IsWebmaster?.()){setState("Accès réservé au Webmaster","error");return}if(!state.data||Date.now()-state.updatedAt>60000)refresh();else renderTab()};
})();
