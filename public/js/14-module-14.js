/* Web School 241 — CODE 01: messagerie connectée à Supabase. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
let directory=[],conversations=[],activeConversation=null,busy=false,booted=false,opening=false,refreshPromise=null,refreshTimer=null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const isWM=()=>typeof currentProfile!=="undefined"&&currentProfile?.role==="webmaster_admin";
const uid=()=>typeof currentUser!=="undefined"?currentUser?.id:null;
const sid=()=>typeof currentProfile!=="undefined"?currentProfile?.school_id:null;
const role=()=>typeof currentProfile!=="undefined"?currentProfile?.role:"";
const personName=p=>p?.display_name||[p?.first_name,p?.last_name].filter(Boolean).join(" ")||"Membre";
const dateLabel=v=>v?new Date(v).toLocaleString("fr-FR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}):"";
const css="#messagingHubPanel{padding:0!important;min-height:0!important;overflow:hidden!important;background:#f4f8f6!important}#ws241MessagingApp{height:100%;min-height:calc(100dvh - 150px);display:flex;flex-direction:column;background:#f4f8f6;color:#18332a}#ws241MessagingApp .head{padding:14px 16px;background:#126344;color:white}#ws241MessagingApp .head h2{margin:0;font-size:21px}#ws241MessagingApp .head p{margin:5px 0 0;color:#e6f5ed;font-size:13px}#ws241MessagingApp .compose{padding:12px;background:#fff;border-bottom:1px solid #dce8e1;display:grid;gap:9px}#ws241MessagingApp label{font-size:13px;font-weight:700}#ws241MessagingApp input,#ws241MessagingApp select,#ws241MessagingApp textarea{width:100%;min-width:0;padding:11px 12px;border:1px solid #d5e1da;border-radius:11px;background:white;color:#18332a;font:inherit}#ws241MessagingApp textarea{min-height:78px;resize:vertical}#ws241MessagingApp .field{display:grid;gap:5px}#ws241MessagingApp .send{width:100%;border:0;border-radius:12px;background:#14764b;color:#fff;font-weight:800;padding:13px;min-height:46px}#ws241MessagingApp .send:disabled{opacity:.55}#ws241MessagingApp .status{font-size:12px;min-height:17px;color:#52675d}#ws241MessagingApp .main{display:grid;grid-template-columns:minmax(0,34%) minmax(0,66%);flex:1;min-height:260px;overflow:hidden}#ws241MessagingApp .list{overflow:auto;background:#fff;border-right:1px solid #dce8e1}#ws241MessagingApp .item{display:block;width:100%;text-align:left;padding:12px;border:0;border-bottom:1px solid #edf1ee;background:#fff;color:#18332a}#ws241MessagingApp .item.active{background:#e8f5ee;border-left:4px solid #14764b}#ws241MessagingApp .item strong,#ws241MessagingApp .item small{display:block;overflow-wrap:anywhere}#ws241MessagingApp .item small{margin-top:4px;color:#64766d;font-size:11px}#ws241MessagingApp .thread{display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}#ws241MessagingApp .threadhead{padding:11px 12px;background:#fff;border-bottom:1px solid #dce8e1;font-weight:800}#ws241MessagingApp .body{flex:1;min-height:150px;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px}#ws241MessagingApp .bubble{max-width:88%;padding:9px 11px;border-radius:13px;background:white;border:1px solid #e0e9e3;align-self:flex-start;white-space:pre-wrap;overflow-wrap:anywhere}#ws241MessagingApp .bubble.mine{align-self:flex-end;background:#dff3e7;border-color:#c8e8d4}#ws241MessagingApp .bubble small{display:block;margin-top:5px;color:#65776d;font-size:10px}#ws241MessagingApp .reply{padding:9px;background:#fff;border-top:1px solid #dce8e1;display:grid;gap:7px}#ws241MessagingApp .empty{padding:18px;color:#687a70;text-align:center;font-size:13px}@media(max-width:680px){#ws241MessagingApp{min-height:calc(100dvh - 125px)}#ws241MessagingApp .main{grid-template-columns:1fr;grid-template-rows:minmax(100px,27%) minmax(250px,73%)}#ws241MessagingApp .list{border-right:0;border-bottom:1px solid #dce8e1;display:flex;overflow-x:auto;overflow-y:hidden}#ws241MessagingApp .item{min-width:175px;max-width:220px;border-right:1px solid #edf1ee;border-bottom:0}#ws241MessagingApp .thread{min-height:250px}}";
function ensureUI(){
 const host=$("messagingHubPanel");if(!host)return false;
 if(!$("ws241MessagingApp")){
  if(!$("ws241MessagingStyles")){const st=document.createElement("style");st.id="ws241MessagingStyles";st.textContent=css;document.head.appendChild(st)}
  host.innerHTML='<div id="ws241MessagingApp"><header class="head"><h2>Messagerie</h2><p>Échanges privés et sécurisés dans Web School 241.</p></header><form class="compose" id="wsMsgCompose"><div class="field"><label for="wsMsgRecipients">Destinataire(s)</label><select id="wsMsgRecipients" multiple size="3" required aria-label="Sélectionner les destinataires"></select><small id="wsMsgHint" class="sub"></small></div><div class="field"><label for="wsMsgSubject">Objet</label><input id="wsMsgSubject" maxlength="120" required placeholder="Objet de votre message"></div><div class="field"><label for="wsMsgFirstBody">Votre message</label><textarea id="wsMsgFirstBody" maxlength="5000" required placeholder="Écrivez votre message…"></textarea></div><button class="send" id="wsMsgSend" type="submit">➤ Envoyer</button><div id="wsMsgStatus" class="status" role="status" aria-live="polite"></div></form><div class="main"><aside class="list" id="wsMsgList"><div class="empty">Chargement des conversations…</div></aside><section class="thread"><div class="threadhead" id="wsMsgThreadHead">Sélectionnez une conversation</div><div class="body" id="wsMsgThreadBody"><div class="empty">Vos échanges apparaîtront ici.</div></div><form class="reply" id="wsMsgReply"><textarea id="wsMsgReplyBody" rows="2" maxlength="5000" required placeholder="Répondre à cette conversation…" disabled></textarea><button class="send" id="wsMsgReplySend" type="submit" disabled>Envoyer la réponse</button><div id="wsMsgReplyStatus" class="status" role="status"></div></form></section></div></div>';
  $("wsMsgCompose").addEventListener("submit",startConversation);$("wsMsgReply").addEventListener("submit",sendReply);
 }
 return true;
}
async function rpc(name,args){const {data,error}=await client.rpc(name,args||{});if(error)throw error;return data||[]}
function selected(){return Array.from($("wsMsgRecipients")?.selectedOptions||[]).map(o=>o.value).filter(Boolean)}
async function loadDirectory(){
 const sel=$("wsMsgRecipients"),hint=$("wsMsgHint"),send=$("wsMsgSend");
 try{
  const rows=isWM()?await rpc("platform_message_identity_directory"):await rpc("school_message_identity_directory",{p_school_id:sid()});
  directory=(rows||[]).filter(p=>p.user_id&&p.user_id!==uid());const old=new Set(selected());
  sel.innerHTML=directory.map(p=>'<option value="'+esc(p.user_id)+'">'+esc(personName(p))+' · '+esc(p.recipient_group||p.service_title||p.role||"Membre")+(p.school_name?' · '+esc(p.school_name):"")+'</option>').join("");
  Array.from(sel.options).forEach(o=>{if(old.has(o.value))o.selected=true});
  hint.textContent=directory.length?(isWM()||["school_founder","school_director"].includes(role())?"Plusieurs destinataires autorisés peuvent être sélectionnés.":"Pour ce rôle, sélectionnez une seule personne à la fois."):"Aucun destinataire n’est autorisé pour ce compte.";
  send.disabled=!directory.length;
 }catch(err){
  directory=[];if(sel)sel.replaceChildren();if(hint)hint.textContent="Répertoire des destinataires indisponible : "+(err.message||"erreur de chargement");
  if(send)send.disabled=true;console.error("[WS241 messagerie] Répertoire :",err);
 }
}
async function startConversation(e){
 e.preventDefault();if(busy)return;const recipients=selected(),subject=$("wsMsgSubject").value.trim(),body=$("wsMsgFirstBody").value.trim(),canGroup=isWM()||["school_founder","school_director"].includes(role());
 if(!recipients.length){$("wsMsgStatus").textContent="Sélectionnez au moins un destinataire autorisé.";return}
 if(!canGroup&&recipients.length>1){$("wsMsgStatus").textContent="Les échanges de ce rôle sont individuels : choisissez une seule personne.";return}
 if(!subject||!body){$("wsMsgStatus").textContent="Renseignez l’objet et le message.";return}
 busy=true;$("wsMsgSend").disabled=true;$("wsMsgSend").textContent="Envoi en cours…";$("wsMsgStatus").textContent="Création de la conversation…";
 try{let id;
  if(isWM()){
   const {data:c,error:ce}=await client.from("platform_conversations").insert({created_by:uid(),subject}).select("id").single();if(ce)throw ce;id=c.id;
   const {error:me}=await client.from("platform_conversation_members").insert(recipients.map(user_id=>({conversation_id:id,user_id})));if(me)throw me;
   const {error:se}=await client.from("platform_messages").insert({conversation_id:id,sender_id:uid(),body});if(se)throw se;
  }else{
   if(!sid())throw new Error("Aucun établissement n’est associé à ce compte.");
   const {data:c,error:ce}=await client.from("school_conversations").insert({school_id:sid(),conversation_type:recipients.length>1?"group":"direct",subject,created_by:uid()}).select("id").single();if(ce)throw ce;id=c.id;
   const {error:me}=await client.from("school_conversation_members").insert([uid(),...recipients].map(user_id=>({conversation_id:id,school_id:sid(),user_id})));if(me)throw me;
   const {error:se}=await client.from("school_messages").insert({conversation_id:id,school_id:sid(),sender_id:uid(),body});if(se)throw se;
  }
  $("wsMsgCompose").reset();$("wsMsgStatus").textContent="Message envoyé et enregistré.";await refreshAll();await openConversation(id);
 }catch(err){console.error("[WS241 messagerie] Envoi :",err);$("wsMsgStatus").textContent="Échec de l’envoi : "+(err.message||"Vérifiez la connexion et les autorisations.")}
 finally{busy=false;$("wsMsgSend").disabled=!directory.length;$("wsMsgSend").textContent="➤ Envoyer"}
}
async function loadConversations(){
 const mt=isWM()?"platform_conversation_members":"school_conversation_members";let q=client.from(mt).select("conversation_id,last_read_at").eq("user_id",uid());if(!isWM())q=q.eq("school_id",sid());
 const {data:m,error}=await q;if(error)throw error;const ids=[...new Set((m||[]).map(x=>x.conversation_id))];if(!ids.length){conversations=[];renderList();return}
 const {data:c,error:ce}=await client.from(isWM()?"platform_conversations":"school_conversations").select("*").in("id",ids).order("last_message_at",{ascending:false});if(ce)throw ce;conversations=c||[];renderList();
}
function renderList(){
 const host=$("wsMsgList"),term=($("messagingHistorySearch")?.value||"").trim().toLocaleLowerCase("fr"),rows=conversations.filter(c=>!term||(c.subject||"").toLocaleLowerCase("fr").includes(term));
 host.innerHTML=rows.length?rows.map(c=>'<button type="button" class="item '+(activeConversation===c.id?"active":"")+'" data-ws-conv="'+esc(c.id)+'"><strong>'+esc(c.subject||"Conversation")+'</strong><small>'+esc(dateLabel(c.last_message_at||c.created_at))+'</small></button>').join(""):'<div class="empty">Aucune conversation pour le moment.</div>';
 host.querySelectorAll("[data-ws-conv]").forEach(b=>b.addEventListener("click",()=>openConversation(b.dataset.wsConv)));
}
async function openConversation(id){
 activeConversation=id;renderList();const c=conversations.find(x=>x.id===id);$("wsMsgThreadHead").textContent=c?.subject||"Conversation";$("wsMsgThreadBody").innerHTML='<div class="empty">Chargement des messages…</div>';$("wsMsgReplyBody").disabled=false;$("wsMsgReplySend").disabled=false;
 const table=isWM()?"platform_messages":"school_messages";let q=client.from(table).select("id,conversation_id,sender_id,body,created_at").eq("conversation_id",id).order("created_at",{ascending:true});if(!isWM())q=q.eq("school_id",sid());
 const {data,error}=await q;if(error){$("wsMsgThreadBody").innerHTML='<div class="empty">Impossible de charger les messages : '+esc(error.message)+'</div>';return}
 const names=new Map(directory.map(p=>[p.user_id,personName(p)]));names.set(uid(),personName(typeof currentProfile!=="undefined"?currentProfile:null)||"Moi");
 $("wsMsgThreadBody").innerHTML=(data||[]).length?(data||[]).map(m=>'<article class="bubble '+(m.sender_id===uid()?"mine":"")+'">'+esc(m.body)+'<small>'+esc(names.get(m.sender_id)||"Correspondant")+' · '+esc(dateLabel(m.created_at))+'</small></article>').join(""):'<div class="empty">Aucun message dans cette conversation.</div>';$("wsMsgThreadBody").scrollTop=$("wsMsgThreadBody").scrollHeight;
 const mt=isWM()?"platform_conversation_members":"school_conversation_members";let u=client.from(mt).update({last_read_at:new Date().toISOString()}).eq("conversation_id",id).eq("user_id",uid());if(!isWM())u=u.eq("school_id",sid());const {error:ue}=await u;if(ue)console.warn("[WS241] Marquage lecture :",ue.message);
}
async function sendReply(e){
 e.preventDefault();if(busy||!activeConversation)return;const body=$("wsMsgReplyBody").value.trim();if(!body)return;busy=true;$("wsMsgReplySend").disabled=true;$("wsMsgReplyStatus").textContent="Envoi…";
 try{const payload={conversation_id:activeConversation,sender_id:uid(),body};if(!isWM())payload.school_id=sid();const {error}=await client.from(isWM()?"platform_messages":"school_messages").insert(payload);if(error)throw error;$("wsMsgReplyBody").value="";$("wsMsgReplyStatus").textContent="Réponse envoyée.";await refreshAll();await openConversation(activeConversation)}
 catch(err){console.error("[WS241 messagerie] Réponse :",err);$("wsMsgReplyStatus").textContent="Échec de l’envoi : "+(err.message||"Erreur inconnue.")}
 finally{busy=false;$("wsMsgReplySend").disabled=false}
}
async function refreshAll(){
 if(!uid()||!ensureUI())return;
 if(refreshPromise)return refreshPromise;
 refreshPromise=(async()=>{
  try{
   await Promise.all([loadDirectory(),loadConversations()]);
   if(activeConversation&&conversations.some(c=>c.id===activeConversation))await openConversation(activeConversation);
   else if(activeConversation){activeConversation=null;$("wsMsgThreadHead").textContent="Sélectionnez une conversation";$("wsMsgThreadBody").innerHTML='<div class="empty">Vos échanges apparaîtront ici.</div>';$("wsMsgReplyBody").disabled=true;$("wsMsgReplySend").disabled=true}
  }catch(err){console.error("[WS241 messagerie] Chargement :",err);const status=$("wsMsgStatus");if(status)status.textContent="Messagerie indisponible : "+(err.message||"Erreur de chargement.");const list=$("wsMsgList");if(list)list.innerHTML='<div class="empty">Impossible de charger les conversations. Réessayez dans quelques instants.</div>'}
 })();
 try{return await refreshPromise}finally{refreshPromise=null}
}
function openMessaging(){
 if(opening)return;
 opening=true;
 try{
  if(!uid()||!ensureUI())return;
  const host=$("messagingHubPanel");
  document.querySelectorAll("[data-nav-page]").forEach(el=>{if(el!==host)el.classList.add("hidden")});
  host.classList.remove("hidden");
  const view=isWM()?"webmasterView":"memberView";
  ["webmasterView","memberView"].forEach(id=>$(id)?.classList.toggle("hidden",id!==view));
  $("studentWorkspace")?.classList.add("hidden");
  document.body.classList.add("dashboard-fixed");
  document.body.classList.toggle("webmaster-dashboard",isWM());
  document.body.classList.toggle("member-dashboard",!isWM());
  if(!booted){
   booted=true;
   refreshTimer=setInterval(()=>{if(!document.hidden&&uid()&&!busy)void refreshAll()},30000);
  }
  // Chaque ouverture réinitialise l’état de chargement, sans effacer les conversations.
  void refreshAll();
 }finally{opening=false}
}
function bind(){
 document.addEventListener("click",e=>{
  if(e.target.closest("#globalMessagingShortcut")){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();openMessaging();return}
  if(e.target.closest('[data-nav-target="messaging-hub"],[data-page="messaging-hub"],[data-nav-page-link="messaging-hub"]'))setTimeout(openMessaging,0);
  if(e.target.closest("#messagingRefresh"))refreshAll();
 },true);
 ["schoolMessagingPanel","platformMessagingPanel"].forEach(id=>{const panel=$(id);if(panel)new MutationObserver(()=>{if(!panel.classList.contains("hidden")&&uid())openMessaging()}).observe(panel,{attributes:true,attributeFilter:["class"]})});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden&&booted)refreshAll()});
}
function start(){if(!ensureUI())return;bind();if(uid()&&["schoolMessagingPanel","platformMessagingPanel"].some(id=>$(id)&&!$(id).classList.contains("hidden")))openMessaging()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
window.__ws241OpenMessaging=openMessaging;
})();