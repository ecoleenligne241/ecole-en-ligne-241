/* Web School 241 — CODE 01: messagerie unifiée, sécurisée et temps réel. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
let directory=[],conversations=[],activeConversation=null,busy=false,booted=false,opening=false,refreshPromise=null,refreshTimer=null,liveChannel=null,liveUid=null,liveRefreshTimer=null,activeFilter="all";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>typeof currentUser!=="undefined"?currentUser?.id:null;
const role=()=>typeof currentProfile!=="undefined"?currentProfile?.role||"":"";
const sid=()=>typeof currentProfile!=="undefined"?currentProfile?.school_id:null;
const isWM=()=>role()==="webmaster_admin",isAgent=()=>role()==="commercial_agent";
const isPlatformOnly=()=>isWM()||isAgent();
const canUsePlatform=()=>isWM()||isAgent()||["school_founder","school_director","school_staff"].includes(role());
const personName=p=>p?.display_name||[p?.first_name,p?.last_name].filter(Boolean).join(" ")||"Membre";
const dateLabel=v=>v?new Date(v).toLocaleString("fr-FR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}):"";
const channelLabel=c=>c==="platform"?"Plateforme":"Établissement";
function ensureUI(){
 const host=$("messagingHubPanel");if(!host)return false;
 if(!$("ws241MessagingApp")){
  if(!$("ws241MessagingStyles")){const st=document.createElement("style");st.id="ws241MessagingStyles";st.textContent="#messagingHubPanel{padding:0!important;min-height:0!important;overflow:hidden!important;background:#f4f8f6!important}#ws241MessagingApp{height:100%;min-height:calc(100dvh - 140px);display:flex;flex-direction:column;background:#f4f8f6;color:#18332a}#ws241MessagingApp .head{padding:12px 15px;background:#126344;color:#fff}#ws241MessagingApp .head h2{margin:0;font-size:19px}#ws241MessagingApp .head p{margin:4px 0 0;color:#e6f5ed;font-size:12px}#ws241MessagingApp .toolbar{padding:9px 11px;background:#fff;border-bottom:1px solid #dce8e1;display:grid;gap:8px}#ws241MessagingApp input,#ws241MessagingApp select,#ws241MessagingApp textarea{width:100%;min-width:0;padding:10px 11px;border:1px solid #d5e1da;border-radius:10px;background:#fff;color:#18332a;font:inherit}#ws241MessagingApp .tabs{display:flex;gap:6px;overflow-x:auto}#ws241MessagingApp .tabs button{border:1px solid #dce8e1;border-radius:18px;background:#fff;padding:6px 11px;font-size:11px;white-space:nowrap;color:#29483a}#ws241MessagingApp .tabs button.active{background:#14764b;color:#fff;border-color:#14764b}#ws241MessagingApp .compose{padding:11px;background:#fff;border-bottom:1px solid #dce8e1;display:grid;gap:8px}#ws241MessagingApp label{font-size:12px;font-weight:700}#ws241MessagingApp textarea{min-height:70px;resize:vertical}#ws241MessagingApp .field{display:grid;gap:4px}#ws241MessagingApp .send{width:100%;border:0;border-radius:11px;background:#14764b;color:#fff;font-weight:800;padding:11px;min-height:42px}#ws241MessagingApp .send:disabled{opacity:.55}#ws241MessagingApp .status{font-size:12px;min-height:16px;color:#52675d}#ws241MessagingApp .main{display:grid;grid-template-columns:minmax(0,34%) minmax(0,66%);flex:1;min-height:260px;overflow:hidden}#ws241MessagingApp .list{overflow:auto;background:#fff;border-right:1px solid #dce8e1}#ws241MessagingApp .item{display:block;width:100%;text-align:left;padding:11px;border:0;border-bottom:1px solid #edf1ee;background:#fff;color:#18332a}#ws241MessagingApp .item.active{background:#e8f5ee;border-left:4px solid #14764b}#ws241MessagingApp .item strong,#ws241MessagingApp .item small{display:block;overflow-wrap:anywhere}#ws241MessagingApp .item small{margin-top:4px;color:#64766d;font-size:10px}#ws241MessagingApp .item .meta{display:flex;justify-content:space-between;gap:5px}#ws241MessagingApp .unread{display:inline-grid;place-items:center;min-width:17px;height:17px;padding:0 4px;border-radius:20px;background:#e11d48;color:#fff;font-size:10px;font-weight:800}#ws241MessagingApp .thread{display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}#ws241MessagingApp .threadhead{padding:10px 12px;background:#fff;border-bottom:1px solid #dce8e1;font-weight:800;font-size:13px}#ws241MessagingApp .body{flex:1;min-height:150px;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px}#ws241MessagingApp .bubble{max-width:88%;padding:9px 11px;border-radius:13px;background:#fff;border:1px solid #e0e9e3;align-self:flex-start;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}#ws241MessagingApp .bubble.mine{align-self:flex-end;background:#dff3e7;border-color:#c8e8d4}#ws241MessagingApp .bubble small{display:block;margin-top:5px;color:#65776d;font-size:10px}#ws241MessagingApp .reply{padding:9px;background:#fff;border-top:1px solid #dce8e1;display:grid;gap:7px}#ws241MessagingApp .empty{padding:18px;color:#687a70;text-align:center;font-size:13px}@media(max-width:680px){#ws241MessagingApp{min-height:calc(100dvh - 115px)}#ws241MessagingApp .main{grid-template-columns:1fr;grid-template-rows:minmax(95px,25%) minmax(250px,75%)}#ws241MessagingApp .list{border-right:0;border-bottom:1px solid #dce8e1;display:flex;overflow-x:auto;overflow-y:hidden}#ws241MessagingApp .item{min-width:170px;max-width:220px;border-right:1px solid #edf1ee;border-bottom:0}#ws241MessagingApp .thread{min-height:250px}}";document.head.appendChild(st)}
  host.innerHTML='<div id="ws241MessagingApp"><header class="head"><h2>Messagerie</h2><p>Vos échanges privés et sécurisés · '+esc(personName(typeof currentProfile!=="undefined"?currentProfile:null))+'</p></header><div class="toolbar"><input id="wsMsgSearch" type="search" placeholder="Rechercher une conversation…" aria-label="Rechercher une conversation"><div class="tabs" aria-label="Filtres"><button type="button" class="active" data-ws-filter="all">Tous</button><button type="button" data-ws-filter="unread">Non lus</button><button type="button" data-ws-filter="read">Lus</button><button type="button" data-ws-filter="received">Reçus</button></div></div><form class="compose" id="wsMsgCompose"><div class="field"><label for="wsMsgRecipients">Destinataire(s)</label><select id="wsMsgRecipients" multiple size="3" required aria-label="Sélectionner les destinataires"></select><small id="wsMsgHint" class="status"></small></div><div class="field"><label for="wsMsgSubject">Objet</label><input id="wsMsgSubject" maxlength="120" required placeholder="Objet de votre message"></div><div class="field"><label for="wsMsgFirstBody">Votre message</label><textarea id="wsMsgFirstBody" maxlength="5000" required placeholder="Écrivez votre message…"></textarea></div><button class="send" id="wsMsgSend" type="submit">➤ Envoyer</button><div id="wsMsgStatus" class="status" role="status" aria-live="polite"></div></form><div class="main"><aside class="list" id="wsMsgList"><div class="empty">Chargement des conversations…</div></aside><section class="thread"><div class="threadhead" id="wsMsgThreadHead">Sélectionnez une conversation</div><div class="body" id="wsMsgThreadBody"><div class="empty">Vos échanges apparaîtront ici.</div></div><form class="reply" id="wsMsgReply"><textarea id="wsMsgReplyBody" rows="2" maxlength="5000" required placeholder="Répondre à cette conversation…" disabled></textarea><button class="send" id="wsMsgReplySend" type="submit" disabled>Envoyer la réponse</button><div id="wsMsgReplyStatus" class="status" role="status"></div></form></section></div></div>';
  $("wsMsgCompose").addEventListener("submit",startConversation);$("wsMsgReply").addEventListener("submit",sendReply);$("wsMsgSearch").addEventListener("input",renderList);
  host.querySelectorAll("[data-ws-filter]").forEach(b=>b.addEventListener("click",()=>{activeFilter=b.dataset.wsFilter;host.querySelectorAll("[data-ws-filter]").forEach(x=>x.classList.toggle("active",x===b));renderList()}));
 }
 return true;
}
async function rpc(name,args){const {data,error}=await client.rpc(name,args||{});if(error)throw error;return data}
function selected(){return Array.from($("wsMsgRecipients")?.selectedOptions||[]).map(o=>o.value).filter(Boolean)}
async function loadDirectory(){
 const sel=$("wsMsgRecipients"),hint=$("wsMsgHint"),send=$("wsMsgSend");
 try{
  const jobs=[];
  if(canUsePlatform())jobs.push(rpc("platform_message_identity_directory").then(rows=>(rows||[]).map(p=>({...p,_channel:"platform"}))));
  if(sid()&&!isPlatformOnly())jobs.push(rpc("school_message_identity_directory",{p_school_id:sid()}).then(rows=>(rows||[]).map(p=>({...p,_channel:"school"}))));
  const groups=await Promise.all(jobs);directory=groups.flat().filter(p=>p.user_id&&p.user_id!==uid());
  const previous=new Set(selected());
  sel.innerHTML=directory.map(p=>'<option value="'+p._channel+':'+esc(p.user_id)+'">'+esc(personName(p))+' · '+esc(p.recipient_group||p.service_title||p.role||"Membre")+(p.school_name?' · '+esc(p.school_name):"")+' ['+channelLabel(p._channel)+']</option>').join("");
  Array.from(sel.options).forEach(o=>{if(previous.has(o.value))o.selected=true});
  const canGroup=isWM()||["school_founder","school_director"].includes(role());
  hint.textContent=directory.length?(canGroup?"Plusieurs destinataires peuvent être sélectionnés lorsque les règles du canal l’autorisent.":"Choisissez une seule personne par conversation."):"Aucun destinataire n’est actuellement autorisé pour ce compte.";
  send.disabled=!directory.length;
 }catch(err){directory=[];if(sel)sel.replaceChildren();if(hint)hint.textContent="Répertoire indisponible : "+(err.message||"erreur de chargement");if(send)send.disabled=true;console.error("[WS241 messagerie] Répertoire :",err)}
}
async function startConversation(e){
 e.preventDefault();if(busy)return;
 const chosen=selected().map(v=>{const i=v.indexOf(":");return {channel:v.slice(0,i),id:v.slice(i+1)}}),subject=$("wsMsgSubject").value.trim(),body=$("wsMsgFirstBody").value.trim();
 if(!chosen.length){$("wsMsgStatus").textContent="Sélectionnez au moins un destinataire autorisé.";return}
 const channels=[...new Set(chosen.map(x=>x.channel))];if(channels.length!==1){$("wsMsgStatus").textContent="Séparez les destinataires de la plateforme et de l’établissement.";return}
 const channel=channels[0],canGroup=channel==="platform"?isWM():["school_founder","school_director"].includes(role());
 if(!canGroup&&chosen.length>1){$("wsMsgStatus").textContent="Les échanges de ce rôle sont individuels : choisissez une seule personne.";return}
 if(!subject||!body){$("wsMsgStatus").textContent="Renseignez l’objet et le message.";return}
 busy=true;$("wsMsgSend").disabled=true;$("wsMsgSend").textContent="Envoi en cours…";$("wsMsgStatus").textContent="Enregistrement sécurisé…";
 try{
  const result=channel==="platform"
   ?await rpc("create_platform_message_conversation",{p_subject:subject,p_body:body,p_recipients:chosen.map(x=>x.id)})
   :await rpc("create_school_message_conversation",{p_school_id:sid(),p_subject:subject,p_body:body,p_recipients:chosen.map(x=>x.id)});
  const id=typeof result==="string"?result:result?.create_platform_message_conversation||result?.create_school_message_conversation||result?.id;
  if(!id)throw new Error("Le serveur n’a pas retourné l’identifiant de la conversation.");
  $("wsMsgCompose").reset();$("wsMsgStatus").textContent="Message envoyé et enregistré.";await refreshAll();await openConversation(id,channel);
 }catch(err){console.error("[WS241 messagerie] Envoi :",err);$("wsMsgStatus").textContent="Échec de l’envoi : "+(err.message||"Vérifiez la connexion et les autorisations.")}
 finally{busy=false;$("wsMsgSend").disabled=!directory.length;$("wsMsgSend").textContent="➤ Envoyer"}
}
async function loadConversations(){
 const jobs=[];
 if(canUsePlatform())jobs.push((async()=>{
  const {data:m,error}=await client.from("platform_conversation_members").select("conversation_id,last_read_at").eq("user_id",uid());if(error)throw error;
  const ids=[...new Set((m||[]).map(x=>x.conversation_id))];if(!ids.length)return [];
  const [{data:c,error:ce},{data:msgs,error:me}]=await Promise.all([
   client.from("platform_conversations").select("*").in("id",ids).order("last_message_at",{ascending:false}),
   client.from("platform_messages").select("conversation_id,sender_id,body,created_at").in("conversation_id",ids).order("created_at",{ascending:false}).limit(500)
  ]);if(ce)throw ce;if(me)throw me;return (c||[]).map(x=>decorateConversation(x,"platform",m||[],msgs||[]));
 })());
 if(sid()&&!isPlatformOnly())jobs.push((async()=>{
  const {data:m,error}=await client.from("school_conversation_members").select("conversation_id,last_read_at").eq("user_id",uid()).eq("school_id",sid());if(error)throw error;
  const ids=[...new Set((m||[]).map(x=>x.conversation_id))];if(!ids.length)return [];
  const [{data:c,error:ce},{data:msgs,error:me}]=await Promise.all([
   client.from("school_conversations").select("*").in("id",ids).eq("school_id",sid()).order("last_message_at",{ascending:false}),
   client.from("school_messages").select("conversation_id,sender_id,body,created_at").in("conversation_id",ids).eq("school_id",sid()).order("created_at",{ascending:false}).limit(500)
  ]);if(ce)throw ce;if(me)throw me;return (c||[]).map(x=>decorateConversation(x,"school",m||[],msgs||[]));
 })());
 const groups=await Promise.all(jobs);conversations=groups.flat().sort((a,b)=>new Date(b.last_message_at||b.created_at)-new Date(a.last_message_at||a.created_at));renderList();
}
function decorateConversation(c,channel,members,msgs){
 const member=members.find(x=>x.conversation_id===c.id),thread=msgs.filter(x=>x.conversation_id===c.id),latest=thread[0]||null;
 return {...c,_channel:channel,_lastReadAt:member?.last_read_at||null,_unreadCount:thread.filter(x=>x.sender_id!==uid()&&(!member?.last_read_at||new Date(x.created_at)>new Date(member.last_read_at))).length,_lastSenderId:latest?.sender_id||null,_preview:latest?.body||""};
}
function renderList(){
 const host=$("wsMsgList");if(!host)return;const term=($("wsMsgSearch")?.value||"").trim().toLocaleLowerCase("fr");
 let rows=conversations.filter(c=>!term||[c.subject,c._preview].some(v=>String(v||"").toLocaleLowerCase("fr").includes(term)));
 if(activeFilter==="unread")rows=rows.filter(c=>c._unreadCount>0);if(activeFilter==="read")rows=rows.filter(c=>!c._unreadCount);if(activeFilter==="received")rows=rows.filter(c=>c._lastSenderId&&c._lastSenderId!==uid());
 host.innerHTML=rows.length?rows.map(c=>'<button type="button" class="item '+(activeConversation?.id===c.id&&activeConversation?.channel===c._channel?"active":"")+'" data-ws-conv="'+esc(c.id)+'" data-ws-channel="'+c._channel+'"><div class="meta"><strong>'+esc(c.subject||"Conversation")+'</strong>'+(c._unreadCount?'<span class="unread">'+c._unreadCount+'</span>':"")+'</div><small>'+esc(channelLabel(c._channel))+' · '+esc(dateLabel(c.last_message_at||c.created_at))+'</small><small>'+esc(c._preview.slice(0,90))+'</small></button>').join(""):'<div class="empty">Aucune conversation pour ce filtre.</div>';
 host.querySelectorAll("[data-ws-conv]").forEach(b=>b.addEventListener("click",()=>openConversation(b.dataset.wsConv,b.dataset.wsChannel)));
}
async function openConversation(id,channel){
 const c=conversations.find(x=>x.id===id&&(!channel||x._channel===channel));if(!c)return;activeConversation={id,channel:c._channel};renderList();
 $("wsMsgThreadHead").textContent=(c.subject||"Conversation")+" · "+channelLabel(c._channel);$("wsMsgThreadBody").innerHTML='<div class="empty">Chargement des messages…</div>';$("wsMsgReplyBody").disabled=false;$("wsMsgReplySend").disabled=false;
 const table=c._channel==="platform"?"platform_messages":"school_messages";let q=client.from(table).select("id,conversation_id,sender_id,body,created_at").eq("conversation_id",id).order("created_at",{ascending:true});if(c._channel==="school")q=q.eq("school_id",sid());
 const {data,error}=await q;if(error){$("wsMsgThreadBody").innerHTML='<div class="empty">Impossible de charger les messages : '+esc(error.message)+'</div>';return}
 const names=new Map(directory.map(p=>[p.user_id,personName(p)]));names.set(uid(),personName(typeof currentProfile!=="undefined"?currentProfile:null)||"Moi");
 $("wsMsgThreadBody").innerHTML=(data||[]).length?(data||[]).map(m=>'<article class="bubble '+(m.sender_id===uid()?"mine":"")+'">'+esc(m.body)+'<small>'+esc(names.get(m.sender_id)||"Correspondant")+' · '+esc(dateLabel(m.created_at))+'</small></article>').join(""):'<div class="empty">Aucun message dans cette conversation.</div>';
 $("wsMsgThreadBody").scrollTop=$("wsMsgThreadBody").scrollHeight;
 const mt=c._channel==="platform"?"platform_conversation_members":"school_conversation_members";let u=client.from(mt).update({last_read_at:new Date().toISOString()}).eq("conversation_id",id).eq("user_id",uid());if(c._channel==="school")u=u.eq("school_id",sid());
 const {error:ue}=await u;if(ue)console.warn("[WS241] Marquage lecture :",ue.message);c._unreadCount=0;renderList();
}
async function sendReply(e){
 e.preventDefault();if(busy||!activeConversation)return;const body=$("wsMsgReplyBody").value.trim();if(!body)return;busy=true;$("wsMsgReplySend").disabled=true;$("wsMsgReplyStatus").textContent="Envoi…";
 try{const payload={conversation_id:activeConversation.id,sender_id:uid(),body},table=activeConversation.channel==="platform"?"platform_messages":"school_messages";if(activeConversation.channel==="school")payload.school_id=sid();const {error}=await client.from(table).insert(payload);if(error)throw error;$("wsMsgReplyBody").value="";$("wsMsgReplyStatus").textContent="Réponse envoyée.";await refreshAll();await openConversation(activeConversation.id,activeConversation.channel)}
 catch(err){console.error("[WS241 messagerie] Réponse :",err);$("wsMsgReplyStatus").textContent="Échec de l’envoi : "+(err.message||"Erreur inconnue.")}
 finally{busy=false;$("wsMsgReplySend").disabled=false}
}
async function refreshAll(){
 if(!uid()||!ensureUI())return;if(refreshPromise)return refreshPromise;
 refreshPromise=(async()=>{try{await Promise.all([loadDirectory(),loadConversations()]);if(activeConversation&&conversations.some(c=>c.id===activeConversation.id&&c._channel===activeConversation.channel))await openConversation(activeConversation.id,activeConversation.channel);else if(activeConversation){activeConversation=null;$("wsMsgThreadHead").textContent="Sélectionnez une conversation";$("wsMsgThreadBody").innerHTML='<div class="empty">Vos échanges apparaîtront ici.</div>';$("wsMsgReplyBody").disabled=true;$("wsMsgReplySend").disabled=true}}
 catch(err){console.error("[WS241 messagerie] Chargement :",err);const status=$("wsMsgStatus");if(status)status.textContent="Messagerie indisponible : "+(err.message||"Erreur de chargement.");const list=$("wsMsgList");if(list)list.innerHTML='<div class="empty">Impossible de charger les conversations. Réessayez dans quelques instants.</div>'}})();
 try{return await refreshPromise}finally{refreshPromise=null}
}
function subscribeRealtime(){
 if(!uid()||!client?.channel)return;if(liveChannel&&liveUid===uid())return;if(liveChannel){client.removeChannel(liveChannel);liveChannel=null}liveUid=uid();
 const changed=()=>{if(liveRefreshTimer)clearTimeout(liveRefreshTimer);liveRefreshTimer=setTimeout(()=>{if(!document.hidden&&uid())void refreshAll()},250)};
 liveChannel=client.channel("ws241-messaging-"+uid())
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"platform_messages"},changed)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"school_messages"},changed)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"platform_conversation_members",filter:"user_id=eq."+uid()},changed)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"school_conversation_members",filter:"user_id=eq."+uid()},changed)
  .subscribe(status=>{if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("[WS241] Realtime messagerie :",status)});
}
function openMessaging(){
 if(opening)return;opening=true;try{
  if(!uid()||!ensureUI())return;const host=$("messagingHubPanel");document.querySelectorAll("[data-nav-page]").forEach(el=>{if(el!==host)el.classList.add("hidden")});host.classList.remove("hidden","ws-page-hidden");host.style.setProperty("display","flex","important");host.style.setProperty("visibility","visible","important");host.style.setProperty("opacity","1","important");host.style.setProperty("position","relative","important");host.style.setProperty("z-index","1","important");
  const view=isWM()?"webmasterView":"memberView";["webmasterView","memberView"].forEach(id=>$(id)?.classList.toggle("hidden",id!==view));$("studentWorkspace")?.classList.add("hidden");document.body.classList.add("dashboard-fixed");document.body.classList.toggle("webmaster-dashboard",isWM());document.body.classList.toggle("member-dashboard",!isWM());
  subscribeRealtime();if(!booted){booted=true;refreshTimer=setInterval(()=>{if(!document.hidden&&uid()&&!busy)void refreshAll()},30000)}void refreshAll();
 }finally{opening=false}
}
function bind(){
 document.addEventListener("click",e=>{if(e.target.closest("#globalMessagingShortcut")){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();openMessaging();return}if(e.target.closest('[data-nav-target="messaging-hub"],[data-page="messaging-hub"],[data-nav-page-link="messaging-hub"]'))setTimeout(openMessaging,0);if(e.target.closest("#messagingRefresh"))refreshAll()},true);
 ["schoolMessagingPanel","platformMessagingPanel"].forEach(id=>{const panel=$(id);if(panel)new MutationObserver(()=>{if(!panel.classList.contains("hidden")&&uid())openMessaging()}).observe(panel,{attributes:true,attributeFilter:["class"]})});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden&&booted){subscribeRealtime();refreshAll()}});
}
function start(){if(!ensureUI())return;bind();if(uid()&&["schoolMessagingPanel","platformMessagingPanel"].some(id=>$(id)&&!$(id).classList.contains("hidden")))openMessaging()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
window.__ws241OpenMessaging=openMessaging;
})();
