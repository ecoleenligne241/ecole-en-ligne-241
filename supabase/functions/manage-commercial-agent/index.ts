import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const CONTRACT_VERSION = "WS241-AGENT-2026-01";

function makeDefaultPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#";
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => alphabet[b % alphabet.length]).join("");
}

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
    const requireWebmaster = () => isWebmaster ? null : "Action réservée au Webmaster global.";

    if (body.action === "create-agent") {
      if (requireWebmaster()) return reply({ error: requireWebmaster() }, 403);
      const first = String(body.first_name || "").trim().slice(0,80);
      const last = String(body.last_name || "").trim().slice(0,80);
      const phone = String(body.phone || "").trim().slice(0,40);
      const contactEmail = String(body.email || "").trim().toLowerCase().slice(0,160);
      const zone = String(body.zone || "").trim().slice(0,120);
      const photo = String(body.photo_url || "").trim().slice(0,1000);
      const notes = String(body.notes || "").trim().slice(0,1000);
      if (!first || !last) return reply({ error: "Le prénom et le nom de l’agent sont obligatoires." }, 400);
      if (contactEmail && !/^\S+@\S+\.\S+$/.test(contactEmail)) return reply({ error: "Adresse e-mail de contact invalide." }, 400);
      const { data: agent, error: insertError } = await admin.from("commercial_agents").insert({
        first_name:first,last_name:last,phone:phone||null,email:contactEmail||null,
        zone:zone||null,photo_url:photo||null,notes:notes||null,
        status:"active",account_status:"pending_contract",contract_status:"pending",
        contract_version:CONTRACT_VERSION,created_by:actor.user_id
      }).select("id,agent_code").single();
      if (insertError || !agent) return reply({ error: "Création de la fiche agent impossible : " + (insertError?.message || "erreur inconnue") }, 500);
      const loginIdentifier = String(agent.agent_code).toLowerCase() + "@agents.webschool241.com";
      const defaultPassword = makeDefaultPassword();
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: loginIdentifier, password: defaultPassword, email_confirm: true,
        user_metadata: { display_name:first+" "+last, account_type:"commercial_agent", agent_code:agent.agent_code }
      });
      if (createError || !created?.user?.id) {
        await admin.from("commercial_agents").delete().eq("id",agent.id);
        return reply({ error: "Création du compte de connexion impossible : " + (createError?.message || "erreur inconnue") }, 500);
      }
      const uid = created.user.id;
      const { error: profileError } = await admin.from("profiles").insert({
        user_id:uid,display_name:first+" "+last,first_name:first,last_name:last,
        phone:phone||null,role:"commercial_agent",school_id:null,must_change_password:true
      });
      if (profileError) {
        await admin.auth.admin.deleteUser(uid);
        await admin.from("commercial_agents").delete().eq("id",agent.id);
        return reply({ error: "Création du profil de connexion impossible : " + profileError.message }, 500);
      }
      const { error: linkError } = await admin.from("commercial_agents")
        .update({ auth_user_id:uid,login_identifier:loginIdentifier }).eq("id",agent.id);
      if (linkError) {
        await admin.auth.admin.deleteUser(uid);
        await admin.from("commercial_agents").delete().eq("id",agent.id);
        return reply({ error: "Liaison du compte agent impossible : " + linkError.message }, 500);
      }
      return reply({ success:true, agent_id:agent.id, agent_code:agent.agent_code, login_identifier:loginIdentifier, default_password:defaultPassword, message:"Compte agent créé. Communiquez ces identifiants à l’agent de manière confidentielle." });
    }

    if (body.action === "agent-session" || body.action === "accept-contract" || body.action === "decline-contract") {
      if (actor.role !== "commercial_agent" || actor.school_id !== null) return reply({ error: "Espace réservé aux agents commerciaux." }, 403);
      const { data: agent, error } = await admin.from("commercial_agents").select("*").eq("auth_user_id",actor.user_id).maybeSingle();
      if (error || !agent) return reply({ error: "Fiche agent introuvable. Contactez le Webmaster." }, 404);

      if (body.action === "agent-session") {
        const { data: assignments } = await admin.from("school_agent_assignments")
          .select("school_id,assignment_reason,assigned_at").eq("agent_id",agent.id).is("ended_at",null);
        const schoolIds = [...new Set((assignments || []).map((x:any)=>x.school_id))];
        const { data: schools } = schoolIds.length
          ? await admin.from("schools").select("id,name,city,country").in("id",schoolIds)
          : { data: [] as any[] };
        return reply({ success:true, agent, assignments:(assignments||[]).map((x:any)=>({...x,school:(schools||[]).find((s:any)=>s.id===x.school_id)||null})) });
      }

      if (body.action === "accept-contract") {
        const signature = String(body.signature_name || "").trim().replace(/\s+/g," ");
        const legalName = [agent.first_name,agent.last_name].filter(Boolean).join(" ").replace(/\s+/g," ");
        if (agent.account_status !== "pending_contract" || agent.contract_status !== "pending")
          return reply({ error:"Ce contrat n’est plus en attente de signature." },409);
        if (signature.length < 4 || signature.toLocaleLowerCase("fr") !== legalName.toLocaleLowerCase("fr"))
          return reply({ error:"Saisissez votre prénom et votre nom exactement comme sur votre fiche agent pour signer." },400);
        const { error:updateError } = await admin.from("commercial_agents").update({
          contract_status:"accepted",account_status:"active",contract_signature_name:signature,
          contract_signed_at:new Date().toISOString(),contract_version:CONTRACT_VERSION
        }).eq("id",agent.id);
        if (updateError) return reply({ error:"Signature non enregistrée : "+updateError.message },500);
        await admin.from("profiles").update({must_change_password:true}).eq("user_id",actor.user_id);
        return reply({ success:true,message:"Contrat signé et accepté. Créez maintenant votre mot de passe personnel." });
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

    if (body.action === "delete-account") {
      if (requireWebmaster()) return reply({ error: requireWebmaster() },403);
      const agentId=String(body.agent_id||"");
      const {data:agent,error}=await admin.from("commercial_agents").select("id,auth_user_id").eq("id",agentId).maybeSingle();
      if(error||!agent)return reply({error:"Agent introuvable."},404);
      await admin.from("school_agent_assignments").update({ended_at:new Date().toISOString(),ended_by:actor.user_id}).eq("agent_id",agent.id).is("ended_at",null);
      await admin.from("commercial_agents").update({status:"terminated",account_status:"terminated",terminated_at:new Date().toISOString(),auth_user_id:null}).eq("id",agent.id);
      if(agent.auth_user_id){
        const {error:deleteError}=await admin.auth.admin.deleteUser(agent.auth_user_id);
        if(deleteError)return reply({error:"Fiche clôturée, mais suppression du compte de connexion impossible : "+deleteError.message},500);
      }
      return reply({success:true,message:"Compte de connexion supprimé. L’historique administratif de l’agent est conservé."});
    }

    return reply({ error:"Action inconnue." },400);
  } catch (err) {
    return reply({ error: err instanceof Error ? err.message : "Erreur serveur." },500);
  }
});
