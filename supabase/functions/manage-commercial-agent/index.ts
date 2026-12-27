import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const INITIAL_PASSWORD = Deno.env.get("WS241_INITIAL_PASSWORD")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const CONTRACT_VERSION = "WS241-AGENT-2026-01";
const makeDefaultPassword = () => INITIAL_PASSWORD;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return reply({ error: "Configuration serveur incomplète." }, 500);
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Connexion requise." }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Session invalide." }, 401);
    const { data: actor } = await admin.from("profiles")
      .select("user_id,role,school_id,first_name,last_name,display_name")
      .eq("user_id", authData.user.id).maybeSingle();
    if (!actor) return reply({ error: "Profil Web School 241 introuvable." }, 403);
    const body = await req.json();
    const isWebmaster = actor.role === "webmaster_admin" && actor.school_id === null;
    let isSecretary = false;
    if (actor.role === "school_staff" && actor.school_id) {
      const { data: secretaryAssignments } = await admin.from("staff_assignments")
        .select("position_title,position_code").eq("school_id", actor.school_id)
        .eq("user_id", actor.user_id).eq("is_active", true).is("service_schedule_id", null);
      isSecretary = (secretaryAssignments || []).some((row: any) =>
        /secr[ée]tariat|secr[ée]taire/i.test(String(row.position_title || "")) ||
        String(row.position_code || "").toLowerCase() === "secretariat"
      );
    }
    const canCreateAgents = isWebmaster || (!!actor.school_id && ["school_founder","school_director"].includes(actor.role)) || isSecretary;
    const requireWebmaster = () => isWebmaster ? null : "Action réservée au Webmaster global.";
    const agentResult = (payload: Record<string, unknown>, status = 200) =>
      reply({ ...payload, ...(status === 200 ? {} : { http_status: status }) }, 200);

    if (body.action === "request-agent") {
      if (actor.role !== "commercial_agent" || actor.school_id !== null) return reply({error:"Cette demande est réservée aux agents de terrain."},403);
      const first=String(body.first_name||"").trim().slice(0,80),last=String(body.last_name||"").trim().slice(0,80);
      const phone=String(body.phone||"").trim().slice(0,40),phoneDigits=phone.replace(/\D/g,"");
      const identityType=String(body.identity_type||"").trim();
      const identityNumber=String(body.identity_number||"").trim().replace(/\s+/g,"").toUpperCase();
      if(!first||!last||phoneDigits.length<8||phoneDigits.length>15)return reply({error:"Nom, prénom et numéro de téléphone valides obligatoires."},400);
      if(!["nip","national_id"].includes(identityType)||identityNumber.length<5||identityNumber.length>80)return reply({error:"Le NIP ou la référence de la pièce d’identité est obligatoire."},400);
      const identityHash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(identityType+":"+identityNumber)))).map(x=>x.toString(16).padStart(2,"0")).join("");
      const {data:agent,error:agentError}=await admin.from("commercial_agents").select("id,first_name,last_name").eq("auth_user_id",actor.user_id).maybeSingle();
      if(agentError||!agent)return reply({error:"Fiche agent introuvable."},404);
      const {error:requestError}=await admin.from("commercial_agent_recruitment_requests").insert({requested_by:actor.user_id,requesting_agent_id:agent.id,first_name:first,last_name:last,phone,identity_type:identityType,identity_hash:identityHash,status:"pending"});
      if(requestError)return reply({error:requestError.code==="23505"?"Une demande existe déjà avec ce numéro de téléphone ou ce justificatif.":"Enregistrement de la demande impossible : "+requestError.message},requestError.code==="23505"?409:500);
      const {data:webmasters,error:webmasterError}=await admin.from("profiles").select("user_id").eq("role","webmaster_admin").is("school_id",null);
      if(webmasterError||!webmasters?.length)return reply({success:true,message:"Demande enregistrée. La notification Webmaster sera vérifiée."});
      const notificationRows=webmasters.map((p:any)=>({user_id:p.user_id,notification_type:"agent_recruitment_request",title:"Nouvelle proposition de recrutement",message:"Proposition de "+first+" "+last+" · Téléphone : "+phone+" · Justificatif : "+(identityType==="nip"?"NIP fourni":"Pièce d’identité fournie")+". Demande transmise par "+[agent.first_name,agent.last_name].filter(Boolean).join(" ")+". Vérifiez les informations avant toute création de compte."}));
      const {error:notifyError}=await admin.from("notifications").insert(notificationRows);
      if(notifyError)return reply({success:true,message:"Demande enregistrée. Le Webmaster pourra la consulter dans le suivi des notifications."});
      return reply({success:true,message:"Demande transmise au Webmaster. Aucun compte n’a été créé : sa validation reste obligatoire."});
    }

    if (body.action === "create-agent") {
      if (!canCreateAgents) return agentResult({ success:false, code:"FORBIDDEN", error:"La création d’un agent est réservée aux administrateurs Web School 241 et aux responsables d’établissement autorisés." }, 403);
      const first = String(body.first_name || "").trim().slice(0,80);
      const last = String(body.last_name || "").trim().slice(0,80);
      const phone = String(body.phone || "").trim().slice(0,40);
      const normalizedPhone = phone.replace(/\D/g, "");
      const defaultPassword = INITIAL_PASSWORD;
      const contactEmail = String(body.email || "").trim().toLowerCase().slice(0,160);
      const zone = String(body.zone || "").trim().slice(0,120);
      const photo = String(body.photo_url || "").trim().slice(0,1000);
      const notes = String(body.notes || "").trim().slice(0,1000);
      if (!first || !last) return agentResult({ success:false, code:"INVALID_NAME", error:"Le prénom et le nom de l’agent sont obligatoires." }, 400);
      if (normalizedPhone.length < 8 || normalizedPhone.length > 15) return agentResult({ success:false, code:"INVALID_PHONE", error:"Saisissez un numéro de téléphone valide avec son indicatif si nécessaire." }, 400);
      if (defaultPassword.length < 8 || defaultPassword.length > 72) return agentResult({ success:false, code:"INVALID_PASSWORD", error:"Le mot de passe provisoire doit contenir entre 8 et 72 caractères." }, 400);
      const { data: existingPhone, error: phoneLookupError } = await admin.from("profiles").select("user_id").eq("phone_normalized", normalizedPhone).limit(1);
      if (phoneLookupError) console.error("[manage-commercial-agent:create-agent] phone lookup", phoneLookupError.code, phoneLookupError.message); return agentResult({ success:false, code:"PHONE_LOOKUP_FAILED", error:"Vérification du téléphone impossible. Réessayez ; si le problème persiste, contactez le Webmaster." }, 500);
      if (existingPhone?.length) return agentResult({ success:false, code:"PHONE_ALREADY_USED", error:"Ce numéro de téléphone est déjà associé à un compte de la plateforme." }, 409);
      if (contactEmail && !/^\S+@\S+\.\S+$/.test(contactEmail)) return agentResult({ success:false, code:"INVALID_EMAIL", error:"Adresse e-mail de contact invalide." }, 400);
      const { data: agent, error: insertError } = await admin.from("commercial_agents").insert({
        first_name:first,last_name:last,phone:phone||null,email:contactEmail||null,
        zone:zone||null,photo_url:photo||null,notes:notes||null,
        status:"active",account_status:"pending_contract",contract_status:"pending",
        contract_version:CONTRACT_VERSION,created_by:actor.user_id
      }).select("id,agent_code").single();
      if (insertError || !agent) { console.error("[manage-commercial-agent:create-agent] agent insert", insertError?.code, insertError?.message); return agentResult({ success:false, code:"AGENT_RECORD_CREATE_FAILED", error:"La fiche agent n’a pas pu être créée. Vérifiez les informations et réessayez." }, 500); }
      const loginIdentifier = String(agent.agent_code).toLowerCase() + "@agents.webschool241.com";
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: loginIdentifier, password: defaultPassword, email_confirm: true,
        user_metadata: { display_name:first+" "+last, account_type:"commercial_agent", agent_code:agent.agent_code }
      });
      if (createError || !created?.user?.id) {
        await admin.from("commercial_agents").delete().eq("id",agent.id);
        console.error("[manage-commercial-agent:create-agent] auth create", createError?.code, createError?.message); return agentResult({ success:false, code:"AUTH_ACCOUNT_CREATE_FAILED", error:"Le compte de connexion n’a pas pu être créé. Aucun dossier incomplet n’a été conservé." }, 500);
      }
      const uid = created.user.id;
      const { error: profileError } = await admin.from("profiles").insert({
        user_id:uid,display_name:first+" "+last,first_name:first,last_name:last,
        phone:phone,phone_normalized:normalizedPhone,role:"commercial_agent",school_id:null,must_change_password:true
      });
      if (profileError) {
        await admin.auth.admin.deleteUser(uid);
        await admin.from("commercial_agents").delete().eq("id",agent.id);
        console.error("[manage-commercial-agent:create-agent] profile insert", profileError.code, profileError.message); return agentResult({ success:false, code:"PROFILE_CREATE_FAILED", error:"Le profil de connexion n’a pas pu être créé. Le système a annulé les éléments déjà préparés." }, 500);
      }
      const { error: linkError } = await admin.from("commercial_agents")
        .update({ auth_user_id:uid,login_identifier:loginIdentifier }).eq("id",agent.id);
      if (linkError) {
        await admin.auth.admin.deleteUser(uid);
        await admin.from("commercial_agents").delete().eq("id",agent.id);
        console.error("[manage-commercial-agent:create-agent] agent link", linkError.code, linkError.message); return agentResult({ success:false, code:"ACCOUNT_LINK_FAILED", error:"La liaison du compte agent a échoué. Le système a annulé les éléments déjà préparés." }, 500);
      }
      return agentResult({ success:true, agent_id:agent.id, agent_code:agent.agent_code, login_identifier:loginIdentifier, must_change_password:true, message:"Compte agent créé. Le mot de passe initial est attribué automatiquement et devra être remplacé à la première connexion." });
    }

    if (body.action === "update-agent-profile") {
      if (actor.role !== "commercial_agent" || actor.school_id !== null) return reply({error:"Modification réservée au compte agent connecté."},403);
      const {data:agent,error:agentError}=await admin.from("commercial_agents").select("id,first_name,last_name,phone,photo_url,auth_user_id,account_status").eq("auth_user_id",actor.user_id).maybeSingle();
      if(agentError||!agent)return reply({error:"Fiche agent introuvable."},404);
      if(agent.account_status==="terminated")return reply({error:"Ce compte agent est clôturé."},403);
      const updates:Record<string,unknown>={}, profileUpdates:Record<string,unknown>={updated_at:new Date().toISOString()};
      if(Object.prototype.hasOwnProperty.call(body,"first_name")||Object.prototype.hasOwnProperty.call(body,"last_name")){
        const first=String(body.first_name??actor.first_name??"").trim().slice(0,80),last=String(body.last_name??actor.last_name??"").trim().slice(0,80);
        if(!first||!last)return reply({error:"Le prénom et le nom sont obligatoires."},400);
        updates.first_name=first;updates.last_name=last;profileUpdates.first_name=first;profileUpdates.last_name=last;profileUpdates.display_name=first+" "+last;
      }
      if(Object.prototype.hasOwnProperty.call(body,"phone")){
        const phone=String(body.phone||"").trim().slice(0,40),normalized=phone.replace(/\D/g,"");
        if(normalized.length<8||normalized.length>15)return reply({error:"Saisissez un numéro de téléphone valide avec son indicatif."},400);
        const {data:duplicate,error:duplicateError}=await admin.from("profiles").select("user_id").eq("phone_normalized",normalized).neq("user_id",actor.user_id).limit(1);
        if(duplicateError)return reply({error:"Vérification du numéro impossible : "+duplicateError.message},500);
        if(duplicate?.length)return reply({error:"Ce numéro est déjà associé à un autre compte."},409);
        updates.phone=phone;profileUpdates.phone=phone;
      }
      if(Object.prototype.hasOwnProperty.call(body,"avatar_url")){
        const avatar=String(body.avatar_url||"").trim().slice(0,1200);
        if(avatar&&!avatar.startsWith("https://"))return reply({error:"Adresse de photo invalide."},400);
        updates.photo_url=avatar||null;profileUpdates.avatar_url=avatar||null;
      }
      if(Object.keys(updates).length){
        const {error:updateError}=await admin.from("commercial_agents").update(updates).eq("id",agent.id);
        if(updateError)return reply({error:"Mise à jour de la fiche agent impossible : "+updateError.message},500);
        const {error:profileError}=await admin.from("profiles").update(profileUpdates).eq("user_id",actor.user_id);
        if(profileError){
          await admin.from("commercial_agents").update({first_name:agent.first_name,last_name:agent.last_name,phone:agent.phone,photo_url:agent.photo_url}).eq("id",agent.id);
          return reply({error:"Mise à jour du profil impossible : "+profileError.message},500);
        }
      }
      return reply({success:true,message:"Informations de l’agent mises à jour."});
    }

    if (body.action === "agent-dashboard" || body.action === "register-school-origin" || body.action === "support-request") {
      if (actor.role !== "commercial_agent" || actor.school_id !== null) return reply({error:"Espace réservé aux agents commerciaux."},403);
      const {data:agent,error:agentError}=await admin.from("commercial_agents").select("id,first_name,last_name,account_status,contract_status").eq("auth_user_id",actor.user_id).maybeSingle();
      if(agentError||!agent)return reply({error:"Fiche agent introuvable."},404);
      if(body.action==="agent-dashboard"){
        const [{data:schools,error:schoolsError},{data:origins,error:originsError}]=await Promise.all([
          admin.from("schools").select("id,name,school_code,city,country,latitude,longitude").is("deleted_at",null).order("name").limit(1500),
          admin.from("commercial_agent_school_origins").select("school_id,origin_status,commission_status,created_at,schools(name,school_code)").eq("agent_id",agent.id).order("created_at",{ascending:false})
        ]);
        if(schoolsError)return reply({error:"Chargement de la carte impossible : "+schoolsError.message},500);
        if(originsError)return reply({error:"Registre des apports indisponible : "+originsError.message},500);
        const mapped=(origins||[]).map((x:any)=>({...x,school_name:x.schools?.name||x.schools?.school_code||"Établissement"}));
        return reply({success:true,schools:schools||[],origins:mapped});
      }
      if(body.action==="register-school-origin"){
        if(agent.account_status!=="active"||agent.contract_status!=="accepted")return reply({error:"Votre compte doit être activé et votre contrat accepté avant de déclarer un apport."},403);
        const schoolId=String(body.school_id||"").trim();
        if(!schoolId)return reply({error:"Choisissez un établissement."},400);
        const {data:school,error:schoolError}=await admin.from("schools").select("id,name").eq("id",schoolId).is("deleted_at",null).maybeSingle();
        if(schoolError||!school)return reply({error:"Établissement introuvable."},404);
        const {data:existing,error:existingError}=await admin.from("commercial_agent_school_origins").select("id,agent_id,origin_status").eq("school_id",schoolId).maybeSingle();
        if(existingError)return reply({error:"Vérification du registre des apports impossible : "+existingError.message},500);
        if(existing){
          if(existing.agent_id===agent.id)return reply({error:"Cet établissement est déjà enregistré dans votre propre dossier. Aucune pénalité n’a été appliquée."},409);
          const {data:originAgent,error:originAgentError}=await admin.from("commercial_agents").select("first_name,last_name,agent_code").eq("id",existing.agent_id).maybeSingle();
          if(originAgentError)return reply({error:"Impossible d’identifier l’agent ayant déclaré cet établissement : "+originAgentError.message},500);
          const {error:penaltyError}=await admin.from("commercial_agent_origin_penalties").insert({
            agent_id:agent.id,school_id:schoolId,attempted_by:actor.user_id,penalty_amount_cfa:500,
            reason:"duplicate_school_origin_attempt"
          });
          if(penaltyError)return reply({error:"L’établissement est déjà attribué à un autre agent, mais l’enregistrement de la pénalité a échoué : "+penaltyError.message},500);
          const originAgentName=[originAgent?.first_name,originAgent?.last_name].filter(Boolean).join(" ")||originAgent?.agent_code||"un autre agent";
          return reply({
            error:"Attention : cet établissement a déjà été renseigné par l’agent "+originAgentName+". Toute tentative de déclaration en doublon est considérée comme une tentative de fraude et entraîne une pénalité de 500 FCFA par clic. Une pénalité de 500 FCFA vient d’être enregistrée.",
            duplicate:true,penalty_amount_cfa:500,origin_agent_name:originAgentName
          },409);
        }
        const {error:insertError}=await admin.from("commercial_agent_school_origins").insert({school_id:schoolId,agent_id:agent.id,origin_status:"pending",commission_amount_cfa:10000,registered_by:actor.user_id});
        if(insertError)return reply({error:"Déclaration impossible : "+insertError.message},500);
        return reply({success:true,message:"Apport déclaré pour "+school.name+". Il attend la confirmation du Webmaster."});
      }
      if(body.action==="support-request"){
        const message=String(body.message||"").trim().slice(0,3000);
        if(message.length<8)return reply({error:"Décrivez votre difficulté en au moins 8 caractères."},400);
        const {data:webmasters,error:webmasterError}=await admin.from("profiles").select("user_id").eq("role","webmaster_admin").is("school_id",null);
        if(webmasterError||!webmasters?.length)return reply({error:"Le destinataire Webmaster est introuvable."},500);
        const rows=webmasters.map((p:any)=>({user_id:p.user_id,notification_type:"agent_support_request",title:"Demande d’assistance d’un agent",message:message+" — Agent : "+[agent.first_name,agent.last_name].filter(Boolean).join(" ")}));
        const {error:notifyError}=await admin.from("notifications").insert(rows);
        if(notifyError)return reply({error:"Transmission impossible : "+notifyError.message},500);
        return reply({success:true,message:"Votre demande a été transmise au Webmaster."});
      }
    }

    if (body.action === "agent-session" || body.action === "accept-contract" || body.action === "decline-contract") {
      if (actor.role !== "commercial_agent" || actor.school_id !== null) return reply({ error: "Espace réservé aux agents commerciaux." }, 403);
      const { data: agent, error } = await admin.from("commercial_agents").select("*").eq("auth_user_id",actor.user_id).maybeSingle();
      if (error || !agent) return reply({ error: "Fiche agent introuvable. Contactez le Webmaster." }, 404);

      if (body.action === "agent-session") {
        // Le Webmaster est automatiquement ami de chaque agent, sans demande ni action manuelle.
        const {data:webmasters}=await admin.from("profiles").select("user_id").eq("role","webmaster_admin").is("school_id",null);
        for (const webmaster of (webmasters||[])) {
          const {data:existingFriendship}=await admin.from("ws241_friendships").select("id").or("and(requester_id.eq."+actor.user_id+",addressee_id.eq."+webmaster.user_id+"),and(requester_id.eq."+webmaster.user_id+",addressee_id.eq."+actor.user_id+")").maybeSingle();
          if(!existingFriendship){
            const {error:friendshipError}=await admin.from("ws241_friendships").insert({requester_id:actor.user_id,addressee_id:webmaster.user_id,status:"accepted",responded_at:new Date().toISOString()});
            if(friendshipError)console.warn("Amitié automatique avec le Webmaster non créée :",friendshipError.message);
          }else if(existingFriendship.status!=="accepted"){
            await admin.from("ws241_friendships").update({status:"accepted",responded_at:new Date().toISOString()}).eq("id",existingFriendship.id);
          }
        }
        const { data: assignments } = await admin.from("school_agent_assignments")
          .select("school_id,assignment_reason,assigned_at").eq("agent_id",agent.id).is("ended_at",null);
        const schoolIds = [...new Set((assignments || []).map((x:any)=>x.school_id))];
        const { data: schools } = schoolIds.length
          ? await admin.from("schools").select("id,name,city,country").in("id",schoolIds)
          : { data: [] as any[] };
        const {data:webmasterProfile}=await admin.from("profiles").select("cover_url").eq("role","webmaster_admin").is("school_id",null).limit(1).maybeSingle();
        return reply({success:true,agent,platform_cover_url:webmasterProfile?.cover_url||null,assignments:(assignments||[]).map((x:any)=>({...x,school:(schools||[]).find((s:any)=>s.id===x.school_id)||null}))});
      }

      if (body.action === "accept-contract") {
        const signature = String(body.signature_name || "").trim().replace(/\s+/g," ");
        const legalName = [agent.first_name,agent.last_name].filter(Boolean).join(" ").replace(/\s+/g," ");
        if (agent.account_status !== "pending_contract" || agent.contract_status !== "pending")
          return reply({ error:"Ce contrat n’est plus en attente de signature." },409);
        if (signature.length < 4 || signature.toLocaleLowerCase("fr") !== legalName.toLocaleLowerCase("fr"))
          return reply({ error:"Saisissez votre prénom et votre nom exactement comme sur votre fiche agent pour signer." },400);
        const { data: matricule, error:updateError } = await admin.rpc("accept_commercial_agent_contract", {
          p_agent_id: agent.id,
          p_signature_name: signature,
          p_contract_version: CONTRACT_VERSION
        });
        if (updateError || !matricule) return reply({ error:"Signature non enregistrée : "+(updateError?.message || "matricule non attribué") },500);
        await admin.from("profiles").update({must_change_password:true}).eq("user_id",actor.user_id);
        return reply({ success:true,matricule,message:"Contrat signé et accepté. Votre matricule est "+matricule+". Créez maintenant votre mot de passe personnel." });
      }

      const { error:updateError } = await admin.from("commercial_agents").update({
        contract_status:"declined",account_status:"paused",contract_rejected_at:new Date().toISOString()
      }).eq("id",agent.id);
      if (updateError) return reply({ error:"Refus du contrat non enregistré : "+updateError.message },500);
      return reply({ success:true,message:"Vous avez refusé le contrat. Votre compte est maintenant en pause. Le Webmaster pourra vous proposer une nouvelle tentative." });
    }

    if (body.action === "resend-contract") {
      if (requireWebmaster()) return reply({ error: requireWebmaster() },403);
      const agentId=String(body.agent_id||"");
      const { data: agent,error }=await admin.from("commercial_agents").select("id,auth_user_id,login_identifier,account_status").eq("id",agentId).maybeSingle();
      if(error||!agent||!agent.auth_user_id||agent.account_status==="terminated")return reply({error:"Compte agent introuvable ou supprimé."},404);
      const defaultPassword=makeDefaultPassword();
      const {error:passwordError}=await admin.auth.admin.updateUserById(agent.auth_user_id,{password:defaultPassword});
      if(passwordError)return reply({error:"Réinitialisation du mot de passe impossible : "+passwordError.message},500);
      const {error:updateError}=await admin.from("commercial_agents").update({
        account_status:"pending_contract",contract_status:"pending",contract_signature_name:null,
        contract_signed_at:null,contract_rejected_at:null,contract_version:CONTRACT_VERSION,status:"active",terminated_at:null
      }).eq("id",agent.id);
      if(updateError)return reply({error:"Nouvelle tentative non enregistrée : "+updateError.message},500);
      await admin.from("profiles").update({must_change_password:true}).eq("user_id",agent.auth_user_id);
      return reply({success:true,login_identifier:agent.login_identifier,default_password:defaultPassword,message:"Nouvelle tentative préparée. Remettez ces identifiants à l’agent."});
    }

    if (body.action === "assign-agent") {
      const authError=requireWebmaster();
      if (authError) return reply({ error:authError },403);
      const agentId=String(body.agent_id||"").trim();
      const schoolId=String(body.school_id||"").trim();
      const reason=String(body.assignment_reason||"").trim().slice(0,500);
      if(!agentId||!schoolId)return reply({error:"Agent et établissement obligatoires."},400);
      if(reason.length<4)return reply({error:"Précisez la mission ou le motif de l’affectation."},400);
      const {data:agent,error:agentError}=await admin.from("commercial_agents")
        .select("id,account_status,contract_status,first_name,last_name").eq("id",agentId).maybeSingle();
      if(agentError)return reply({error:"Lecture du dossier agent impossible : "+agentError.message},500);
      if(!agent)return reply({error:"Agent introuvable."},404);
      if(agent.account_status!=="active"||agent.contract_status!=="accepted")
        return reply({error:"L’agent doit avoir un compte actif et un contrat accepté avant toute affectation."},409);
      const {data:school,error:schoolError}=await admin.from("schools")
        .select("id,name,status,deleted_at").eq("id",schoolId).maybeSingle();
      if(schoolError)return reply({error:"Vérification de l’établissement impossible : "+schoolError.message},500);
      if(!school||school.deleted_at||school.status!=="active")return reply({error:"Établissement introuvable ou supprimé."},404);
      const {data:existing,error:existingError}=await admin.from("school_agent_assignments")
        .select("id").eq("agent_id",agentId).eq("school_id",schoolId).is("ended_at",null).limit(1);
      if(existingError)return reply({error:"Vérification des affectations existantes impossible : "+existingError.message},500);
      if(existing?.length)return reply({error:"Cet agent est déjà affecté à cet établissement. Clôturez d’abord l’affectation actuelle si elle doit être renouvelée."},409);
      const {data:assignment,error:insertError}=await admin.from("school_agent_assignments").insert({
        agent_id:agentId,school_id:schoolId,assignment_reason:reason,assigned_by:actor.user_id
      }).select("id,school_id,agent_id,assignment_reason,assigned_at").single();
      if(insertError)return reply({error:"Enregistrement de l’affectation impossible : "+insertError.message},500);
      return reply({success:true,assignment,message:"Affectation enregistrée pour "+school.name+". L’agent peut intervenir sur plusieurs établissements ; chaque mission reste historisée."});
    }

    if (body.action === "delete-account") {
      const authError=requireWebmaster();
      if (authError) return reply({ error:authError },403);
      const agentId=String(body.agent_id||"").trim();
      if (!agentId) return reply({error:"Identifiant de l’agent manquant."},400);
      const {data:agent,error:agentError}=await admin.from("commercial_agents").select("id,auth_user_id,account_status").eq("id",agentId).maybeSingle();
      if(agentError)return reply({error:"Lecture du dossier impossible : "+agentError.message},500);
      if(!agent)return reply({error:"Agent introuvable."},404);
      if(agent.account_status==="terminated")return reply({error:"Cet agent a déjà été retiré."},409);
      const removedAt=new Date().toISOString();
      const {error:assignmentError}=await admin.from("school_agent_assignments")
        .update({ended_at:removedAt,ended_by:actor.user_id}).eq("agent_id",agent.id).is("ended_at",null);
      if(assignmentError)return reply({error:"Clôture des affectations impossible : "+assignmentError.message},500);
      const {data:updatedAgent,error:updateError}=await admin.from("commercial_agents")
        .update({status:"terminated",account_status:"terminated",terminated_at:removedAt,auth_user_id:null})
        .eq("id",agent.id).neq("account_status","terminated").select("id").maybeSingle();
      if(updateError)return reply({error:"Clôture du dossier impossible : "+updateError.message},500);
      if(!updatedAgent)return reply({error:"Le dossier a déjà été retiré ou a changé. Actualisez la liste."},409);
      if(agent.auth_user_id){
        const {error:deleteError}=await admin.auth.admin.deleteUser(agent.auth_user_id);
        if(deleteError)return reply({success:false,warning:true,message:"L’agent est retiré et son accès applicatif est bloqué. Le nettoyage du compte d’authentification doit être vérifié : "+deleteError.message},200);
      }
      return reply({success:true,message:"Agent retiré. Ses affectations sont clôturées, son dossier historique et son matricule sont conservés."});
    }

    return reply({ error:"Action inconnue." },400);
  } catch (err) {
    console.error("[manage-commercial-agent] unexpected failure", err);
    return reply({ success:false, code:"UNEXPECTED_ERROR", error:"Une erreur technique a interrompu cette opération. Aucun compte ne doit être considéré comme créé. Actualisez puis réessayez." },200);
  }
});
