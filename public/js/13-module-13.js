
(function(){
 function badge(){
  var b=document.getElementById("globalMessagingShortcut");if(!b)return null;
  var n=document.getElementById("messageUnreadCount");
  if(!n){n=document.createElement("span");n.id="messageUnreadCount";n.setAttribute("aria-label","Messages non lus");b.appendChild(n)}
  return n;
 }
 async function update(){
  try{
   var n=badge();if(!n||typeof currentUser==="undefined"||typeof client==="undefined")return;
   var uid=currentUser&&currentUser.id;if(!uid)return;
   var total=0;
   var pm=await client.from("platform_conversation_members").select("conversation_id,last_read_at").eq("user_id",uid);
   if(!pm.error&&(pm.data||[]).length){
    var ids=pm.data.map(function(x){return x.conversation_id});
    var msgs=await client.from("platform_messages").select("conversation_id,sender_id,created_at").in("conversation_id",ids);
    if(!msgs.error)(msgs.data||[]).forEach(function(m){
     var member=pm.data.find(function(x){return x.conversation_id===m.conversation_id&&(!x.last_read_at||new Date(m.created_at)>new Date(x.last_read_at))});
     if(member&&m.sender_id!==uid)total++;
    });
   }
   var role=typeof currentProfile!=="undefined"&&currentProfile&&currentProfile.role;
   var schoolId=role==="webmaster_admin"?null:(typeof currentProfile!=="undefined"&&currentProfile&&currentProfile.school_id);
   if(schoolId){
    var sm=await client.from("school_conversation_members").select("conversation_id,last_read_at").eq("user_id",uid).eq("school_id",schoolId);
    if(!sm.error&&(sm.data||[]).length){
     var sids=sm.data.map(function(x){return x.conversation_id});
     var sms=await client.from("school_messages").select("conversation_id,sender_id,created_at").in("conversation_id",sids);
     if(!sms.error)(sms.data||[]).forEach(function(m){
      var member=sm.data.find(function(x){return x.conversation_id===m.conversation_id&&(!x.last_read_at||new Date(m.created_at)>new Date(x.last_read_at))});
      if(member&&m.sender_id!==uid)total++;
     });
    }
   }
   n.textContent=total>99?"99+":String(total);n.classList.toggle("has-unread",total>0);
   var button=document.getElementById("globalMessagingShortcut");
   if(button){button.setAttribute("aria-label",total?("Messagerie, "+total+" message(s) non lu(s)"):"Ouvrir la messagerie");button.title=total?("Messagerie · "+total+" non lu(s)"):"Messagerie"}
  }catch(e){/* Le badge reste discret si la messagerie n'est pas accessible. */}
 }
 function start(){
  badge();update();
  if(window.__wsMessageBadgeTimer)clearInterval(window.__wsMessageBadgeTimer);
  window.__wsMessageBadgeTimer=setInterval(update,30000);
  document.addEventListener("visibilitychange",function(){if(!document.hidden)update()});
  document.addEventListener("click",function(e){
   if(e.target.closest("#globalMessagingShortcut"))setTimeout(update,1800);
  },true);
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
