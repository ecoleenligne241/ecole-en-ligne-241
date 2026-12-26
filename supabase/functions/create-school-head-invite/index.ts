import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceKey) return reply({ error: "Configuration serveur incomplète." }, 500);
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    let actor: any = null;
    if (token) {
      const { data: authData, error: authError } = await admin.auth.getUser(token);
      if (!authError && authData.user) {
        const { data } = await admin.from("profiles").select("user_id,role,school_id,display_name").eq("user_id", authData.user.id).maybeSingle();
        actor = data ? { ...data, email: authData.user.email } : null;
      }
    }
    const body = await req.json();

    if (body.action === "support-request") {
      const schoolId = String(body.school_id || "");
      const email = String(body.requester_email || actor?.email || "").trim().toLowerCase();
      const name = String(body.requester_name || actor?.display_name || "").trim();
      const phone = String(body.requester_phone || "").trim();
      const description = String(body.description || "Mot de passe oublié / demande de dépannage").trim().slice(0, 1000);
      if (!schoolId || !name || !/^\S+@\S+\.\S+$/.test(email)) return reply({ error: "Choisissez l'établissement et renseignez votre nom et une adresse e-mail valide." }, 400);
      if (actor && actor.school_id !== schoolId && actor.role !== "webmaster_admin") return reply({ error: "Votre compte n'appartient pas à cet établissement." }, 403);
      const { data: school, error: schoolError } = await admin.from("schools").select("id,name,status,responsible_email,email").eq("id", schoolId).single();
      if (schoolError || !school || school.status !== "active") return reply({ error: "Établissement introuvable ou non actif." }, 404);
      const allowedEmails = [school.responsible_email, school.email].filter(Boolean).map((v: string) => v.toLowerCase());
      if (!actor && allowedEmails.length && !allowedEmails.includes(email)) return reply({ error: "Utilise l’adresse e-mail du responsable enregistrée auprès de l’établissement." }, 403);
      const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { data: recent } = await admin.from("support_requests").select("id").eq("school_id", schoolId).ilike("requester_email", email).gte("created_at", since).not("status", "eq", "cancelled").limit(1);
      if (recent?.length) return reply({ error: "Une demande récente existe déjà pour cette adresse. Le Webmaster a été averti." }, 429);
      const { data: request, error: insertError } = await admin.from("support_requests").insert({
        school_id: schoolId, requester_name: name, requester_email: email,
        requester_phone: phone || null, description, requested_by: actor?.user_id || null, fee_cfa: 0, tip_cfa: Math.min(2000, Math.max(0, Number(body.tip_cfa) || 0)),
      }).select("id,created_at,fee_cfa").single();
      if (insertError) return reply({ error: "Demande non enregistrée : " + insertError.message }, 500);
      const { data: webmasters } = await admin.from("profiles").select("user_id").eq("role", "webmaster_admin").is("school_id", null);
      if (webmasters?.length) {
        await admin.from("notifications").insert(webmasters.map((w: any) => ({
          user_id: w.user_id, school_id: schoolId, notification_type: "support_request",
          title: "Nouvelle demande de dépannage",
          message: school.name + " demande une intervention. Dépannage inclus dans l’abonnement ; pourboire facultatif jusqu’à 2 000 FCFA.",
          reference_id: request.id,
        })));
      }
      return reply({ success: true, request_id: request.id, fee_cfa: 0, tip_cfa: request.tip_cfa || 0, school_name: school.name });
    }

    if (!actor || actor.role !== "webmaster_admin" || actor.school_id !== null) {
      return reply({ error: "Action réservée au Webmaster global connecté." }, 403);
    }


    if (body.action === "create-school") {
      const schoolInput = body.school && typeof body.school === "object" ? body.school : {};
      const name = String(schoolInput.name || "").trim().slice(0,160);
      const responsibleName = String(body.responsible_name || "").trim().slice(0,160);
      const responsibleEmail = String(body.responsible_email || "").trim().toLowerCase();
      const responsiblePhone = String(body.responsible_phone || "").trim().slice(0,40);
      const password = String(body.responsible_password || "");
      const role = body.responsible_role === "school_founder" ? "school_founder" : "school_director";
      if (!name || !responsibleName || !/^\S+@\S+\.\S+$/.test(responsibleEmail) || responsiblePhone.replace(/\D/g,"").length < 8 || password.length < 12) {
        return reply({ error: "Nom de l’établissement, responsable, téléphone valide, e-mail et mot de passe de 12 caractères minimum sont obligatoires." }, 400);
      }
      if (!["primary","secondary","combined","other"].includes(String(schoolInput.school_level || ""))) {
        return reply({ error: "Choisissez le type d’établissement." }, 400);
      }
      const latitude = Number(schoolInput.latitude), longitude = Number(schoolInput.longitude);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        return reply({ error: "Les coordonnées GPS précises de l’établissement sont obligatoires." }, 400);
      }
      const schoolPayload = {
        name, school_level: schoolInput.school_level,
        address: String(schoolInput.address || "").trim().slice(0,300) || null,
        neighborhood: String(schoolInput.neighborhood || "").trim().slice(0,120) || null,
        city: String(schoolInput.city || "").trim().slice(0,120) || null,
        country: String(schoolInput.country || "Gabon").trim().slice(0,80) || "Gabon",
        phone: String(schoolInput.phone || "").trim().slice(0,40) || null,
        email: String(schoolInput.email || "").trim().toLowerCase().slice(0,160) || null,
        motto: String(schoolInput.motto || "").trim().slice(0,300) || null,
        responsible_name: responsibleName, responsible_phone: responsiblePhone,
        responsible_email: responsibleEmail, created_by: actor.user_id,
        latitude, longitude, gps_captured_at: new Date().toISOString(),
        finance_accounting_enabled: schoolInput.finance_accounting_enabled === true,
        finance_treasury_enabled: schoolInput.finance_treasury_enabled === true,
        finance_roles_merged: schoolInput.finance_roles_merged === true,
        primary_color: schoolInput.primary_color || "#14764b",
        secondary_color: schoolInput.secondary_color || "#f3c623",
        tertiary_color: schoolInput.tertiary_color || "#1769a6",
        accent_color: schoolInput.accent_color || "#f3c623",
        title_color: schoolInput.title_color || "#18332a",
        subtitle_color: schoolInput.subtitle_color || "#66786e",
        background_color: schoolInput.background_color || "#f3f7f4",
        surface_color: schoolInput.surface_color || "#ffffff",
        text_color: schoolInput.text_color || "#18332a"
      };
      const { data: school, error: schoolError } = await admin.from("schools").insert(schoolPayload).select("id,name,school_code").single();
      if (schoolError || !school) return reply({ error: "Enregistrement de l’établissement impossible : " + (schoolError?.message || "aucun identifiant retourné") }, 400);
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: responsibleEmail, password, email_confirm: true,
        user_metadata: { display_name: responsibleName, school_name: name }
      });
      if (createError || !created?.user?.id) {
        await admin.from("schools").delete().eq("id", school.id);
        return reply({ error: "Compte du responsable non créé ; l’établissement n’a pas été conservé : " + (createError?.message || "création Auth impossible") }, 400);
      }
      const parts = responsibleName.split(/\s+/);
      const { error: profileError } = await admin.from("profiles").insert({
        user_id: created.user.id, display_name: responsibleName,
        first_name: parts[0] || responsibleName, last_name: parts.slice(1).join(" ") || null,
        phone: responsiblePhone, role, school_id: school.id, must_change_password: true
      });
      if (profileError) {
        await admin.auth.admin.deleteUser(created.user.id);
        await admin.from("schools").delete().eq("id", school.id);
        return reply({ error: "Profil du responsable non enregistré ; création annulée : " + profileError.message }, 500);
      }
      await admin.from("notifications").insert({
        user_id: created.user.id, school_id: school.id, notification_type: "staff_role_change",
        title: "Bienvenue dans votre établissement",
        message: "Votre compte responsable de " + name + " est créé. Connectez-vous avec le mot de passe initial remis par le Webmaster."
      });
      return reply({ success: true, school_id: school.id, school_code: school.school_code, school_name: school.name, email: responsibleEmail, responsible_name: responsibleName });
    }

    if (body.action === "create-director") {
      if (!actor || actor.role !== "webmaster_admin" || actor.school_id !== null) return reply({ error: "Action réservée au Webmaster global connecté." }, 403);
      const schoolId=String(body.school_id||""),first=String(body.first_name||"").trim(),last=String(body.last_name||"").trim(),email=String(body.email||"").trim().toLowerCase(),phone=String(body.phone||"").trim(),password=String(body.password||"");
      if(!schoolId||!first||!last||!/^\S+@\S+\\.\S+$/.test(email)||password.length<12)return reply({error:"Établissement, prénom, nom, e-mail valide et mot de passe de 12 caractères minimum obligatoires."},400);
      const {data:school,error:schoolError}=await admin.from("schools").select("id,name,status,deleted_at").eq("id",schoolId).is("deleted_at",null).single();
      if(schoolError||!school||school.status!=="active")return reply({error:"Établissement introuvable, supprimé ou inactif."},404);
      const {data:created,error:createError}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{display_name:first+" "+last,school_name:school.name}});
      if(createError||!created?.user?.id)return reply({error:createError?.message||"Création du compte directeur impossible."},400);
      const {error:profileError}=await admin.from("profiles").insert({user_id:created.user.id,display_name:first+" "+last,first_name:first,last_name:last,phone:phone||null,role:"school_director",school_id:schoolId,must_change_password:true});
      if(profileError){await admin.auth.admin.deleteUser(created.user.id);return reply({error:"Profil directeur non enregistré : "+profileError.message},500);}
      await admin.from("notifications").insert({user_id:created.user.id,school_id:schoolId,notification_type:"staff_role_change",title:"Nomination à la direction",message:"Vous avez été ajouté(e) comme directeur/directrice de "+school.name+". Changez votre mot de passe lors de votre première connexion."});
      return reply({success:true,message:"Compte directeur créé pour "+first+" "+last+" dans "+school.name+"."});
    }

    if (body.action === "storage-usage") {
      const { data: schools, error: schoolsError } = await admin.from("schools").select("id,name,status,storage_quota_mb").is("deleted_at", null);
      if (schoolsError) return reply({ error: "Liste des établissements indisponible : " + schoolsError.message }, 500);
      const { data: buckets, error: bucketsError } = await admin.storage.listBuckets();
      if (bucketsError) return reply({ error: "Liste des espaces de stockage indisponible : " + bucketsError.message }, 500);
      const { data: settings, error: settingsError } = await admin.from("platform_storage_settings").select("global_quota_bytes,plan_label").eq("id", true).single();
      if (settingsError || !settings) return reply({ error: "Configuration de la capacité globale indisponible : " + (settingsError?.message || "paramètre absent") }, 500);
      const usage: Record<string, { bytes: number; files: number }> = {};
      const schoolIds = new Set((schools || []).map((school: any) => school.id));
      let globalUsageBytes = 0;
      let globalFileCount = 0;
      async function scanPath(bucket: string, path: string, depth = 0, schoolId: string | null = null): Promise<void> {
        if (depth > 8) return;
        let offset = 0;
        while (true) {
          const { data: items, error } = await admin.storage.from(bucket).list(path, { limit: 1000, offset });
          if (error) throw error;
          for (const item of (items || [])) {
            const childPath = path ? path + "/" + item.name : item.name;
            if (item.id == null && item.metadata == null) {
              const childSchoolId = schoolId || (schoolIds.has(item.name) ? item.name : null);
              await scanPath(bucket, childPath, depth + 1, childSchoolId);
            } else {
              const size = Number(item.metadata?.size || 0);
              globalUsageBytes += size;
              globalFileCount += 1;
              if (schoolId && schoolIds.has(schoolId)) {
                if (!usage[schoolId]) usage[schoolId] = { bytes: 0, files: 0 };
                usage[schoolId].bytes += size;
                usage[schoolId].files += 1;
              }
            }
          }
          if (!items || items.length < 1000) break;
          offset += 1000;
        }
      }
      try {
        for (const bucket of (buckets || [])) await scanPath(bucket.name, "");
      } catch (storageError) {
        return reply({ error: "Lecture des fichiers impossible : " + (storageError instanceof Error ? storageError.message : String(storageError)) }, 500);
      }
      const globalQuotaBytes = Number(settings.global_quota_bytes);
      const allocatedQuotaBytes = (schools || []).reduce((sum: number, school: any) => sum + Math.max(0, Number(school.storage_quota_mb) || 0) * 1048576, 0);
      return reply({
        success: true,
        plan_label: settings.plan_label,
        global_quota_bytes: globalQuotaBytes,
        global_usage_bytes: globalUsageBytes,
        global_file_count: globalFileCount,
        allocated_quota_bytes: allocatedQuotaBytes,
        remaining_allocation_bytes: Math.max(0, globalQuotaBytes - allocatedQuotaBytes),
        school_count: schools?.length || 0,
        usage,
        attribution_rule: "Les fichiers placés dans un dossier racine portant l'identifiant UUID d'un établissement sont comptabilisés dans son espace ; tous les fichiers sont comptés dans la consommation globale."
      });
    }
    if (body.action === "set-storage-quota") {
      const schoolId = String(body.school_id || "");
      const quotaMb = Number(body.quota_mb);
      if (!schoolId || !Number.isSafeInteger(quotaMb) || quotaMb < 1) return reply({ error: "Choisissez un établissement et une capacité entière d'au moins 1 Mo." }, 400);
      const { data: school, error: schoolError } = await admin.from("schools").select("id,name,storage_quota_mb").eq("id", schoolId).is("deleted_at", null).single();
      if (schoolError || !school) return reply({ error: "Établissement introuvable." }, 404);
      const { data: settings, error: settingsError } = await admin.from("platform_storage_settings").select("global_quota_bytes").eq("id", true).single();
      if (settingsError || !settings) return reply({ error: "Capacité globale indisponible." }, 500);
      const { data: allSchools, error: allSchoolsError } = await admin.from("schools").select("id,storage_quota_mb").is("deleted_at", null);
      if (allSchoolsError) return reply({ error: "Allocations actuelles indisponibles." }, 500);
      const currentlyAllocatedMb = (allSchools || []).reduce((sum: number, item: any) => sum + Math.max(0, Number(item.storage_quota_mb) || 0), 0);
      const proposedAllocatedMb = currentlyAllocatedMb - Number(school.storage_quota_mb || 0) + quotaMb;
      if (proposedAllocatedMb * 1048576 > Number(settings.global_quota_bytes)) {
        const remainingMb = Math.max(0, Math.floor((Number(settings.global_quota_bytes) / 1048576) - (currentlyAllocatedMb - Number(school.storage_quota_mb || 0))));
        return reply({ error: "Capacité globale insuffisante. Il reste " + remainingMb + " Mo à attribuer à cet établissement.", remaining_allocation_mb: Math.max(0, Math.floor(Number(settings.global_quota_bytes) / 1048576 - currentlyAllocatedMb)) }, 409);
      }
      const previousQuotaMb = Number(school.storage_quota_mb || 0);
      const { error: updateError } = await admin.from("schools").update({ storage_quota_mb: quotaMb }).eq("id", schoolId);
      if (updateError) return reply({ error: "Allocation non enregistrée : " + updateError.message }, 400);
      const { error: auditError } = await admin.from("platform_storage_allocation_events").insert({
        school_id: schoolId, previous_quota_mb: previousQuotaMb, new_quota_mb: quotaMb, changed_by: actor.user_id
      });
      if (auditError) return reply({ error: "Allocation enregistrée, mais historique non écrit : " + auditError.message }, 500);
      return reply({
        success: true,
        school_name: school.name,
        previous_quota_mb: previousQuotaMb,
        storage_quota_mb: quotaMb,
        allocated_quota_bytes: proposedAllocatedMb * 1048576,
        remaining_allocation_bytes: Math.max(0, Number(settings.global_quota_bytes) - proposedAllocatedMb * 1048576)
      });
    }
    if (body.action === "reset-head-password") {
      const schoolId = String(body.school_id || ""), userId = String(body.user_id || "");
      const password = String(body.new_password || "");
      if (!schoolId || !userId || password.length < 12) return reply({ error: "Établissement, compte responsable et mot de passe de 12 caractères minimum obligatoires." }, 400);
      const { data: head } = await admin.from("profiles").select("user_id,role,school_id").eq("user_id", userId).eq("school_id", schoolId).in("role", ["school_founder", "school_director"]).maybeSingle();
      if (!head) return reply({ error: "Compte responsable introuvable pour cet établissement." }, 404);
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) return reply({ error: "Remplacement impossible : " + error.message }, 400);
      return reply({ success: true, message: "Le mot de passe du responsable a été remplacé." });
    }

    if (body.action === "support-status") {
      const requestId = String(body.request_id || "");
      const status = String(body.status || "");
      const allowed = ["accepted", "en_route", "arrived", "completed", "cancelled"];
      if (!requestId || !allowed.includes(status)) return reply({ error: "État de dépannage invalide." }, 400);
      const stamp = new Date().toISOString();
      const updates: Record<string, unknown> = { status };
      if (status === "accepted") updates.accepted_at = stamp;
      if (status === "en_route") updates.en_route_at = stamp;
      if (status === "arrived") updates.arrived_at = stamp;
      if (status === "completed") updates.completed_at = stamp;
      const { data: request, error } = await admin.from("support_requests").update(updates).eq("id", requestId).select("id,school_id,requester_name").single();
      if (error || !request) return reply({ error: "Demande introuvable ou mise à jour impossible." }, 404);
      const { data: heads } = await admin.from("profiles").select("user_id").eq("school_id", request.school_id).in("role", ["school_founder", "school_director"]);
      const messages: Record<string, string> = {
        accepted: "Votre demande de dépannage a été prise en charge.",
        en_route: "Le technicien est en route vers votre établissement.",
        arrived: "Le technicien est arrivé à votre établissement.",
        completed: "L'intervention de dépannage est terminée.",
        cancelled: "L'intervention de dépannage a été annulée.",
      };
      if (heads?.length) await admin.from("notifications").insert(heads.map((h: any) => ({
        user_id: h.user_id, school_id: request.school_id, notification_type: "support_" + status,
        title: "Suivi du dépannage", message: messages[status], reference_id: request.id,
      })));
      return reply({ success: true, status, message: messages[status] });
    }

    if (body.action === "update-head") {
      const schoolId = String(body.school_id || "");
      const userId = String(body.user_id || "");
      const name = String(body.responsible_name || "").trim();
      const email = String(body.responsible_email || "").trim().toLowerCase();
      const phone = String(body.responsible_phone || "").trim();
      const role = body.responsible_role === "school_founder" ? "school_founder" : "school_director";
      if (!schoolId || !userId || !name || !/^\S+@\S+\.\S+$/.test(email)) return reply({ error: "Informations du responsable incomplètes ou e-mail invalide." }, 400);
      const { data: school } = await admin.from("schools").select("id").eq("id", schoolId).single();
      if (!school) return reply({ error: "Établissement introuvable." }, 404);
      const { data: head } = await admin.from("profiles").select("user_id").eq("user_id", userId).eq("school_id", schoolId).in("role", ["school_founder", "school_director"]).maybeSingle();
      if (!head) return reply({ error: "Compte responsable introuvable pour cet établissement." }, 404);
      const parts = name.split(/\s+/);
      const { error: userUpdateError } = await admin.auth.admin.updateUserById(userId, { email, email_confirm: true });
      if (userUpdateError) return reply({ error: "E-mail du compte non modifié : " + userUpdateError.message }, 400);
      const { error: profileError } = await admin.from("profiles").update({ display_name: name, first_name: parts[0] || name, last_name: parts.slice(1).join(" ") || null, role }).eq("user_id", userId).eq("school_id", schoolId);
      if (profileError) return reply({ error: "Profil non modifié : " + profileError.message }, 500);
      const { error: schoolUpdateError } = await admin.from("schools").update({ responsible_name: name, responsible_email: email, responsible_phone: phone || null }).eq("id", schoolId);
      if (schoolUpdateError) return reply({ error: "Compte modifié, mais fiche école non actualisée : " + schoolUpdateError.message }, 500);
      return reply({ success: true, responsible_name: name, responsible_email: email });
    }

    const schoolId = String(body.school_id || "");
    const name = String(body.responsible_name || "").trim();
    const email = String(body.responsible_email || "").trim().toLowerCase();
    const password = String(body.responsible_password || "");
    const role = body.responsible_role === "school_founder" ? "school_founder" : "school_director";
    if (!schoolId || !name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 12) return reply({ error: "Établissement, nom, e-mail valide et mot de passe d'au moins 12 caractères obligatoires." }, 400);
    const { data: school, error: schoolError } = await admin.from("schools").select("id,name,responsible_email").eq("id", schoolId).single();
    if (schoolError || !school) return reply({ error: "Établissement introuvable." }, 404);
    if (school.responsible_email && school.responsible_email.toLowerCase() !== email) return reply({ error: "L’adresse e-mail ne correspond pas à celle enregistrée dans la fiche de l’établissement." }, 400);
    const { data: created, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: name, school_name: school.name } });
    if (createError || !created?.user?.id) return reply({ error: createError?.message || "Le compte du responsable n'a pas pu être créé." }, 400);
    const parts = name.split(/\s+/);
    const { error: profileError } = await admin.from("profiles").upsert({ user_id: created.user.id, display_name: name, first_name: parts[0] || name, last_name: parts.slice(1).join(" ") || null, role, school_id: schoolId }, { onConflict: "user_id" });
    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return reply({ error: "Profil non enregistré : " + profileError.message }, 500);
    }
    return reply({ success: true, email, school_name: school.name, responsible_name: name });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Erreur inattendue." }, 500);
  }
});