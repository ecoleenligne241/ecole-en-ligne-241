(() => {
  const client = window.__ws241Client;
  if (!client) return;
  const $ = (id) => document.getElementById(id);
  let profile = null, user = null, activeRoom = null, activeSession = null, livekitModule = null;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const roleLabel = {teacher:"Enseignant",parent:"Parent",school_founder:"Fondatrice",school_director:"Directeur",school_staff:"Secrétariat",webmaster_admin:"Webmaster"};
  async function loadIdentity(){
    const {data:{session}} = await client.auth.getSession();
    if(!session) throw new Error("Votre session a expiré. Reconnectez-vous.");
    user=session.user;
    const {data,error}=await client.from("profiles").select("user_id,role,school_id,first_name,last_name,display_name").eq("user_id",user.id).maybeSingle();
    if(error||!data) throw new Error("Profil utilisateur indisponible.");
    profile=data;
  }
  function mountButton(){
    const host=$("drawerMenu"); if(!host || $("ws241LivesButton")) return;
    const b=document.createElement("button"); b.id="ws241LivesButton"; b.type="button"; b.textContent="Lives des classes";
    b.style.cssText="display:block;width:100%;text-align:left;padding:12px 14px;border:0;border-radius:10px;background:transparent;color:inherit;font:inherit;cursor:pointer";
    b.addEventListener("click",openPanel); host.appendChild(b);
  }
  const observer=new MutationObserver(mountButton); observer.observe(document.documentElement,{childList:true,subtree:true}); mountButton();
  function panel(){
    let el=$("ws241LivesOverlay"); if(el) return el;
    el=document.createElement("div");el.id="ws241LivesOverlay";
    el.style.cssText="position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.68);display:flex;align-items:center;justify-content:center;padding:12px";
    el.innerHTML='<section style="background:#fff;color:#17221b;border-radius:16px;width:min(900px,100%);max-height:94vh;overflow:auto;padding:16px;box-shadow:0 20px 70px #0005"><header style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><small style="color:#14764b;font-weight:700">WEB SCHOOL 241</small><h2 style="margin:4px 0">Lives des classes</h2><p id="ws241LivesRole" style="margin:0;color:#65736a;font-size:13px"></p></div><button id="ws241LivesClose" type="button" style="border:0;background:#edf2ee;border-radius:9px;padding:9px 13px">Fermer ✕</button></header><div id="ws241LivesStart" style="margin-top:16px"></div><div id="ws241LivesStatus" role="status" style="margin:10px 0;color:#14764b"></div><div id="ws241LivesList"></div><section id="ws241LiveRoom" style="display:none;margin-top:16px"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><h3 id="ws241LiveTitle">Direct</h3><button id="ws241LiveLeave" type="button">Quitter le direct</button></div><div id="ws241LiveVideo" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px"></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button id="ws241LiveMic" type="button">Micro</button><button id="ws241LiveCamera" type="button">Caméra</button><button id="ws241LiveEnd" type="button" style="display:none;background:#b42318;color:white">Terminer le live</button></div></section></section>';
    document.body.appendChild(el);$("ws241LivesClose").onclick=closePanel;el.addEventListener("click",e=>{if(e.target===el)closePanel()});$("ws241LiveLeave").onclick=leaveRoom;
    $("ws241LiveMic").onclick=()=>toggleDevice("audio");$("ws241LiveCamera").onclick=()=>toggleDevice("video");$("ws241LiveEnd").onclick=endLive;
    return el;
  }
  function closePanel(){leaveRoom();$("ws241LivesOverlay")?.remove()}
  function status(t){const e=$("ws241LivesStatus");if(e)e.textContent=t||""}
  async function allowedSchools(){
    if(profile.role==="webmaster_admin"){
      const {data,error}=await client.from("schools").select("id,name").order("name");if(error)throw error;return data||[];
    }
    if(profile.school_id){const {data,error}=await client.from("schools").select("id,name").eq("id",profile.school_id).maybeSingle();if(error)throw error;return data?[data]:[]}
    const {data,error}=await client.from("student_guardians").select("school_id").eq("parent_user_id",user.id).eq("is_active",true);if(error)throw error;
    const ids=[...new Set((data||[]).map(x=>x.school_id).filter(Boolean))];if(!ids.length)return [];
    const {data:schools,error:se}=await client.from("schools").select("id,name").in("id",ids);if(se)throw se;return schools||[];
  }
  async function classesForSchool(schoolId){
    if(profile.role==="teacher"){
      const {data:as,error}=await client.from("classroom_teachers").select("classroom_id").eq("school_id",schoolId).eq("teacher_user_id",user.id);if(error)throw error;
      const ids=[...new Set((as||[]).map(x=>x.classroom_id))];if(!ids.length)return [];
      const {data,error:ce}=await client.from("classrooms").select("id,name").in("id",ids).order("name");if(ce)throw ce;return data||[];
    }
    if(profile.role==="parent"){
      const {data:gs,error}=await client.from("student_guardians").select("student_id").eq("school_id",schoolId).eq("parent_user_id",user.id).eq("is_active",true);if(error)throw error;
      const ids=[...new Set((gs||[]).map(x=>x.student_id))];if(!ids.length)return [];
      const {data:en,error:ee}=await client.from("student_enrollments").select("classroom_id").eq("school_id",schoolId).eq("status","active").in("student_id",ids);if(ee)throw ee;
      const cids=[...new Set((en||[]).map(x=>x.classroom_id))];if(!cids.length)return [];
      const {data,error:ce}=await client.from("classrooms").select("id,name").in("id",cids).order("name");if(ce)throw ce;return data||[];
    }
    const {data,error}=await client.from("classrooms").select("id,name").eq("school_id",schoolId).order("name");if(error)throw error;return data||[];
  }
  async function refreshLives(schoolId){
    const list=$("ws241LivesList");list.innerHTML='<p>Chargement des directs…</p>';
    let q=client.from("live_sessions").select("id,school_id,classroom_id,teacher_user_id,title,room_name,status,started_at,schools(name),classrooms(name)").eq("status","live").order("started_at",{ascending:false});
    if(schoolId)q=q.eq("school_id",schoolId);
    const {data,error}=await q.limit(100);if(error)throw error;
    if(!data?.length){list.innerHTML='<p style="color:#65736a">Aucun direct en cours pour vos classes ou votre établissement.</p>';return}
    list.innerHTML=data.map(s=>'<article style="padding:12px;border:1px solid #dce5de;border-radius:12px;margin:8px 0"><b>'+esc(s.title)+'</b><p style="margin:4px 0;color:#65736a">'+esc(s.schools?.name||"Établissement")+' · '+esc(s.classrooms?.name||"Classe")+'</p><button type="button" data-join="'+esc(s.id)+'" style="padding:9px 14px;background:#14764b;color:white;border:0;border-radius:8px">Rejoindre le direct</button></article>').join("");
    list.querySelectorAll("[data-join]").forEach(b=>b.onclick=()=>joinLive(data.find(s=>s.id===b.dataset.join)));
  }
  async function openPanel(){
    panel();status("Vérification de vos autorisations…");
    try{
      await loadIdentity();$("ws241LivesRole").textContent=(roleLabel[profile.role]||profile.role)+" · accès sécurisé";
      const schools=await allowedSchools();
      const canTeach=profile.role==="teacher";
      const canAdmin=["school_founder","school_director","school_staff"].includes(profile.role);
      const isWm=profile.role==="webmaster_admin";
      const canView=canTeach||canAdmin||isWm||profile.role==="parent";
      if(!canView)throw new Error("Votre rôle ne dispose pas de l’accès aux lives.");
      const start=$("ws241LivesStart");
      start.innerHTML=(isWm?'<div class="field"><label>Établissement à superviser</label><select id="ws241LiveSchool"><option value="">Tous les établissements</option>'+schools.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join("")+'</select></div>':"")+
       (canTeach?'<div style="padding:12px;background:#f3f7f4;border-radius:12px"><h3 style="margin:0 0 8px">Démarrer un live</h3><div class="field"><label for="ws241LiveClass">Ma classe</label><select id="ws241LiveClass"></select></div><div class="field"><label for="ws241LiveName">Titre du direct</label><input id="ws241LiveName" maxlength="140" placeholder="Ex. Cours de mathématiques" /></div><button id="ws241LiveStart" type="button" style="padding:10px 15px;background:#14764b;color:#fff;border:0;border-radius:8px">Démarrer le direct</button></div>':"");
      if(isWm){$("ws241LiveSchool").onchange=()=>refreshLives($("ws241LiveSchool").value||null)}
      if(canTeach){
        const classes=await classesForSchool(profile.school_id);$("ws241LiveClass").innerHTML=classes.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join("")||'<option value="">Aucune classe affectée</option>';
        $("ws241LiveStart").onclick=startLive;
      }
      const schoolFilter=isWm?($("ws241LiveSchool").value||null):(profile.school_id||null);
      await refreshLives(schoolFilter);status("");
    }catch(e){status(e.message||"Erreur de chargement.");$("ws241LivesList").innerHTML=""}
  }
  async function requestToken(classroomId,schoolId){
    const {data,error}=await client.functions.invoke("livekit-token",{body:{classroom_id:classroomId,school_id:schoolId||undefined}});
    if(error)throw new Error("Accès LiveKit refusé : "+(error.message||"erreur serveur"));
    if(data?.error||!data?.token)throw new Error(data?.error||"Jeton LiveKit indisponible.");
    return data;
  }
  async function startLive(){
    const classroomId=$("ws241LiveClass").value,title=$("ws241LiveName").value.trim();
    if(!classroomId||title.length<3){status("Choisissez une classe et saisissez un titre d’au moins 3 caractères.");return}
    const b=$("ws241LiveStart");b.disabled=true;
    try{
      const {data:room,error:re}=await client.from("classrooms").select("name").eq("id",classroomId).eq("school_id",profile.school_id).single();if(re)throw re;
      const roomName="ws241-"+profile.school_id+"-"+classroomId;
      const {data:created,error}=await client.from("live_sessions").insert({school_id:profile.school_id,classroom_id:classroomId,teacher_user_id:user.id,title,room_name:roomName}).select("id").single();
      if(error)throw error;
      activeSession=created;
      const token=await requestToken(classroomId,profile.school_id);
      await connectRoom(token,title,true);status("");
    }catch(e){status(e.message||"Démarrage impossible.");if(activeSession?.id)await client.from("live_sessions").update({status:"ended",ended_at:new Date().toISOString()}).eq("id",activeSession.id);activeSession=null}
    finally{b.disabled=false}
  }
  async function joinLive(s){
    try{status("Connexion au direct…");activeSession=s;const t=await requestToken(s.classroom_id,s.school_id);await connectRoom(t,s.title,s.teacher_user_id===user.id);status("")}
    catch(e){status(e.message||"Connexion impossible.");activeSession=null}
  }
  async function connectRoom(t,title,isTeacher){
    livekitModule ||= await import("https://esm.sh/livekit-client@2.15.6");
    const {Room,RoomEvent,Track}=livekitModule;
    const room=new Room({adaptiveStream:true,dynacast:true});activeRoom=room;
    const video=$("ws241LiveVideo");video.replaceChildren();$("ws241LiveRoom").style.display="block";$("ws241LiveTitle").textContent=title;
    $("ws241LiveEnd").style.display=isTeacher?"inline-block":"none";
    room.on(RoomEvent.TrackSubscribed,(track,publication,participant)=>{const el=track.attach();el.style.cssText="width:100%;max-height:360px;object-fit:contain;background:#101010;border-radius:10px";el.dataset.participant=participant.identity;video.appendChild(el)});
    room.on(RoomEvent.TrackUnsubscribed,track=>track.detach().forEach(el=>el.remove()));
    room.on(RoomEvent.ParticipantDisconnected,p=>video.querySelectorAll('[data-participant="'+CSS.escape(p.identity)+'"]').forEach(el=>el.remove()));
    await room.connect(t.server_url,t.token);
    if(isTeacher){await room.localParticipant.setMicrophoneEnabled(true);await room.localParticipant.setCameraEnabled(true);room.localParticipant.videoTrackPublications.forEach(p=>{if(p.track){const el=p.track.attach();el.style.cssText="width:100%;max-height:360px;object-fit:contain;background:#101010;border-radius:10px";video.appendChild(el)}})}
  }
  async function toggleDevice(kind){if(!activeRoom)return;try{if(kind==="audio")await activeRoom.localParticipant.setMicrophoneEnabled(!activeRoom.localParticipant.isMicrophoneEnabled);else await activeRoom.localParticipant.setCameraEnabled(!activeRoom.localParticipant.isCameraEnabled)}catch(e){status("Périphérique indisponible : "+e.message)}}
  async function leaveRoom(){if(activeRoom){await activeRoom.disconnect();activeRoom=null}$("ws241LiveRoom")&&($("ws241LiveRoom").style.display="none");$("ws241LiveVideo")?.replaceChildren()}
  async function endLive(){if(activeSession?.id){const {error}=await client.from("live_sessions").update({status:"ended",ended_at:new Date().toISOString()}).eq("id",activeSession.id);if(error){status("Impossible de clôturer le direct : "+error.message);return}}await leaveRoom();activeSession=null;status("Le direct est terminé.");refreshLives(profile?.school_id||null)}
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&activeRoom)leaveRoom()});
})();