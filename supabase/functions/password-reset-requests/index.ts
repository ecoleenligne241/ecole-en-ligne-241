import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const INITIAL_PASSWORD = Deno.env.get("WS241_INITIAL_PASSWORD")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const genericRequestMessage = "Si les informations correspondent à un compte de cet établissement, la demande a été transmise au Webmaster.";
const cleanName = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();
async function hashCode(code: string) {
  const bytes = new TextEncoder().encode(code);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function isGlobalWebmaster(profile: any) {
  return profile?.role === "webmaster_admin" && profile?.school_id === null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return reply({ error: "Service momentanément indisponible." }, 500);
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "request") {
      const schoolId = String(body.school_id || "");
      const name = String(body.name || "").trim().slice(0, 160);
      const phone = String(body.phone || "").trim();
      const normalized = phone.replace(/\D/g, "");
      if (!schoolId || name.length < 2 || normalized.length < 8) return reply({ error: "Renseigne ton établissement, ton nom complet et ton numéro personnel valide." }, 400);
      const { data: school } = await admin.from("schools").select("id,name,status").eq("id", schoolId).maybeSingle();
      if (!school || school.status !== "active") return reply({ error: "Établissement introuvable ou non actif." }, 404);
      const { data: profile } = await admin.from("profiles").select("user_id,display_name,first_name,last_name,role,school_id,phone_normalized")
        .eq("school_id", schoolId).eq("phone_normalized", normalized).maybeSingle();
      if (!profile || profile.role === "webmaster_admin" || cleanName(name) !== cleanName(profile.display_name || [profile.first_name, profile.last_name].filter(Boolean).join(" "))) {
        return reply({ success: true, message: genericRequestMessage });
      }
      const { data: recent } = await admin.from("support_requests").select("id")
        .eq("request_type", "password_reset").eq("school_id", schoolId)
        .eq("requester_phone", phone).gte("created_at", new Date(Date.now() - 30 * 60 * 1000).toISOString())
        .not("status", "eq", "cancelled").limit(1);
      if (recent?.length) return reply({ success: true, message: "Une demande récente existe déjà. Le Webmaster pourra la traiter." });
      const { data: authData } = await admin.auth.admin.getUserById(profile.user_id);
      const email = authData?.user?.email || "";
      const { data: request, error } = await admin.from("support_requests").insert({
        school_id: schoolId, requester_name: name,
        requester_email: email || "non-renseigne@webschool241.invalid",
        requester_phone: phone, description: "Demande de réinitialisation du mot de passe",
        request_type: "password_reset", requested_by: profile.user_id, fee_cfa: 0, tip_cfa: 0,
      }).select("id,created_at").single();
      if (error) return reply({ error: "Demande non enregistrée." }, 500);
      const { data: webmasters } = await admin.from("profiles").select("user_id").eq("role", "webmaster_admin").is("school_id", null);
      if (webmasters?.length) {
        await admin.from("notifications").insert(webmasters.map((w: any) => ({
          user_id: w.user_id, school_id: schoolId, notification_type: "password_reset_request",
          title: "Demande de réinitialisation de mot de passe",
          message: name + " demande un code de connexion temporaire pour " + school.name + ".",
          reference_id: request.id,
        })));
      }
      return reply({ success: true, message: genericRequestMessage, request_id: request.id });
    }

    const token = (req.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return reply({ error: "Connexion Webmaster requise." }, 401);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) return reply({ error: "Session invalide." }, 401);
    const { data: actor } = await admin.from("profiles").select("role,school_id").eq("user_id", auth.user.id).maybeSingle();

    if (action === "complete-password-change") {
      const { data: profile, error: lookupError } = await admin.from("profiles")
        .select("user_id,must_change_password").eq("user_id", auth.user.id).maybeSingle();
      if (lookupError || !profile) return reply({ error: "Profil utilisateur introuvable." }, 404);
      if (profile.must_change_password !== true) return reply({ success: true });
      const newPassword = String(body.new_password || "");
      if (newPassword.length < 12 || newPassword.length > 72) return reply({ error: "Le nouveau mot de passe doit contenir entre 12 et 72 caractères." }, 400);
      const { error: authPasswordError } = await admin.auth.admin.updateUserById(auth.user.id, { password: newPassword });
      if (authPasswordError) {
        console.error("[password-reset-requests] first-login password update", authPasswordError);
        return reply({ error: "Le nouveau mot de passe n'a pas pu être enregistré. Réessayez sans quitter cet écran." }, 400);
      }
      const { error: updateError } = await admin.from("profiles").update({ must_change_password: false }).eq("user_id", auth.user.id);
      if (updateError) {
        console.error("[password-reset-requests] first-login flag update", updateError);
        return reply({ error: "Mot de passe enregistré, mais l'activation du compte reste à finaliser. Réessayez." }, 500);
      }
      const { data: resetCode } = await admin.from("password_reset_codes")
        .select("id,request_id,school_id,created_by").eq("user_id", auth.user.id)
        .not("used_at", "is", null).is("completed_at", null)
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (resetCode) {
        const completedAt = new Date().toISOString();
        const { error: completionError } = await admin.from("password_reset_codes")
          .update({ completed_at: completedAt }).eq("id", resetCode.id).is("completed_at", null);
        if (!completionError) {
          const { error: auditError } = await admin.from("password_reset_audit").insert({
            request_id: resetCode.request_id, user_id: auth.user.id, school_id: resetCode.school_id,
            handled_by: resetCode.created_by, action: "password_reset_completed",
          });
          if (auditError) console.error("[password-reset-requests] Audit completion:", auditError);
        } else console.error("[password-reset-requests] Code completion:", completionError);
      }
      return reply({ success: true });
    }


    if (action === "generate-staff-temporary-code") {
      const targetUserId = String(body.target_user_id || "");
      if (!targetUserId) return reply({ error: "Sélectionne un membre du personnel." }, 400);
      if (!INITIAL_PASSWORD || INITIAL_PASSWORD.length < 12) {
        console.error("[password-reset-requests] WS241_INITIAL_PASSWORD missing or invalid");
        return reply({ error: "Le mot de passe initial n'est pas configuré côté serveur. Aucune modification effectuée." }, 503);
      }
      const isWebmaster = isGlobalWebmaster(actor);
      const schoolId = actor?.school_id || null;
      let isSecretary = false;
      if (actor?.role === "school_staff" && schoolId) {
        const { data: assignments } = await admin.from("staff_assignments")
          .select("position_title,position_code").eq("school_id", schoolId)
          .eq("user_id", auth.user.id).eq("is_active", true).is("service_schedule_id", null);
        isSecretary = (assignments || []).some((a: any) =>
          /secr[ée]tariat|secr[ée]taire/i.test(String(a.position_title || "")) ||
          String(a.position_code || "").toLowerCase() === "secretariat"
        );
      }
      const isFounder = actor?.role === "school_founder";
      const isDirector = actor?.role === "school_director";
      const allowedActor = isWebmaster || isFounder || isDirector || isSecretary;
      if (!allowedActor) return reply({ error: "Action réservée aux administrateurs autorisés de l'établissement ou au Webmaster." }, 403);

      const { data: target, error: targetError } = await admin.from("profiles")
        .select("user_id,display_name,first_name,last_name,role,school_id,phone,phone_normalized")
        .eq("user_id", targetUserId).maybeSingle();
      const resettableRoles = ["school_founder","school_director","school_staff","teacher"];
      if (targetError || !target || !resettableRoles.includes(target.role)) return reply({ error: "Ce compte n'est pas un compte administrateur ou collaborateur réinitialisable." }, 404);
      if (!isWebmaster && (!schoolId || target.school_id !== schoolId)) return reply({ error: "Vous ne pouvez gérer que les comptes de votre propre établissement." }, 403);
      if (target.user_id === auth.user.id) return reply({ error: "Vous ne pouvez pas réinitialiser votre propre compte depuis cette fiche." }, 403);
      if (target.role === "school_founder" && !isWebmaster) return reply({ error: "Seul le Webmaster peut réinitialiser le compte de la fondatrice." }, 403);
      if (target.role === "school_director" && !isWebmaster && !isFounder) return reply({ error: "Seule la fondatrice ou le Webmaster peut réinitialiser le compte du directeur." }, 403);
      if (target.role === "school_staff" || target.role === "teacher") {
        const { data: activeAssignment } = await admin.from("staff_assignments").select("id")
          .eq("school_id", target.school_id).eq("user_id", target.user_id).eq("is_active", true)
          .is("service_schedule_id", null).limit(1).maybeSingle();
        if (!activeAssignment) return reply({ error: "Aucune affectation active ne confirme ce collaborateur." }, 404);
      }

      const { data: account, error: accountError } = await admin.auth.admin.getUserById(target.user_id);
      if (accountError || !account?.user) return reply({ error: "Compte de connexion introuvable." }, 404);
      const now = new Date().toISOString();
      const { error: passwordError } = await admin.auth.admin.updateUserById(target.user_id, { password: INITIAL_PASSWORD });
      if (passwordError) {
        console.error("[password-reset-requests] reset password", passwordError);
        return reply({ error: "Le mot de passe n'a pas pu être réinitialisé. Aucun changement de profil effectué." }, 500);
      }
      const { error: profileError } = await admin.from("profiles")
        .update({ must_change_password: true, updated_at: now }).eq("user_id", target.user_id);
      if (profileError) {
        console.error("[password-reset-requests] reset profile flag", profileError);
        return reply({ error: "Le mot de passe a été réinitialisé, mais le verrouillage de première connexion n'a pas pu être activé. Contactez le Webmaster." }, 500);
      }
      const { error: revokeError } = await admin.auth.admin.signOut(target.user_id, "global");
      if (revokeError) {
        console.error("[password-reset-requests] revoke sessions", revokeError);
        return reply({ error: "Le mot de passe a été réinitialisé, mais les anciennes sessions n'ont pas pu être révoquées. Contactez le Webmaster." }, 500);
      }
      const { error: invalidateError } = await admin.from("password_reset_codes")
        .update({ invalidated_at: now }).eq("user_id", target.user_id)
        .is("used_at", null).is("invalidated_at", null);
      if (invalidateError) {
        console.error("[password-reset-requests] invalidate legacy codes", invalidateError);
        return reply({ error: "Le mot de passe a été réinitialisé, mais l'invalidation des anciens codes a échoué." }, 500);
      }
      const displayName = target.display_name || [target.first_name,target.last_name].filter(Boolean).join(" ") || "Collaborateur";
      const { data: request } = await admin.from("support_requests").insert({
        school_id: target.school_id, requester_name: displayName,
        requester_email: account.user.email || "non-renseigne@webschool241.invalid",
        requester_phone: target.phone || target.phone_normalized || null,
        description: "Mot de passe réinitialisé par un administrateur autorisé",
        request_type: "password_reset", requested_by: target.user_id, fee_cfa: 0, tip_cfa: 0,
        status: "accepted", handled_by: auth.user.id, handled_at: now,
        default_password_generated_at: now,
      }).select("id").maybeSingle();
      await admin.from("password_reset_audit").insert({
        request_id: request?.id || null, user_id: target.user_id, school_id: target.school_id,
        handled_by: auth.user.id, action: "default_password_reset",
      });
      await admin.from("notifications").insert({
        user_id: target.user_id, school_id: target.school_id, notification_type: "temporary_login_code_ready",
        title: "Mot de passe réinitialisé",
        message: "Un administrateur a réinitialisé votre mot de passe. Utilisez le mot de passe initial communiqué par l'administration une seule fois, puis choisissez votre mot de passe personnel.",
        reference_id: request?.id || null,
      });
      return reply({ success: true, person_name: displayName, expires_at: null, reset_required: true });
    }

    if (!isGlobalWebmaster(actor)) return reply({ error: "Action réservée au Webmaster global." }, 403);

    if (action === "directory") {
      const term = String(body.search || "").trim().toLowerCase().slice(0, 100);
      const { data, error } = await admin.from("profiles")
        .select("user_id,display_name,first_name,last_name,phone,phone_normalized,role,school_id,avatar_url,created_at,schools(name)")
        .order("display_name", { ascending: true }).limit(1000);
      if (error) return reply({ error: "Impossible de charger l'annuaire." }, 500);
      const ids = (data || []).map((p: any) => p.user_id);
      const { data: assignments } = ids.length
        ? await admin.from("staff_assignments").select("user_id,position_title,position_code")
            .in("user_id", ids).eq("is_active", true).is("ended_at", null)
        : { data: [] };
      const titles = new Map<string, string>();
      for (const assignment of assignments || []) {
        const title = String(assignment.position_title || assignment.position_code || "").trim();
        if (title) titles.set(assignment.user_id, [...(titles.has(assignment.user_id) ? [titles.get(assignment.user_id)] : []), title].filter(Boolean).join(" · "));
      }
      const rows = (data || []).map((p: any) => ({ ...p, position_title: titles.get(p.user_id) || "" }))
        .filter((p: any) => !term ||
          [p.display_name, p.first_name, p.last_name, p.phone, p.phone_normalized, p.role, p.position_title, p.schools?.name]
            .some((v: any) => String(v || "").toLowerCase().includes(term)));
      return reply({ success: true, users: rows.slice(0, 1000) });
    }

    if (action === "list") {
      const { data, error } = await admin.from("support_requests")
        .select("id,school_id,requester_name,requester_email,requester_phone,description,status,created_at,request_type,handled_at,default_password_generated_at,schools(name),password_reset_codes(expires_at,used_at,completed_at,invalidated_at,attempts,created_at)")
        .eq("request_type", "password_reset").order("created_at", { ascending: false }).limit(100);
      if (error) return reply({ error: "Impossible de charger les demandes." }, 500);
      return reply({ success: true, requests: data || [] });
    }

    if (action === "generate-temporary-code") {
      const requestId = String(body.request_id || "");
      if (!requestId) return reply({ error: "Demande introuvable." }, 400);
      const { data: request } = await admin.from("support_requests")
        .select("id,school_id,requester_name,requester_phone,request_type,schools(name)")
        .eq("id", requestId).eq("request_type", "password_reset").maybeSingle();
      if (!request) return reply({ error: "Demande introuvable." }, 404);
      const normalized = String(request.requester_phone || "").replace(/\D/g, "");
      const { data: profile } = await admin.from("profiles")
        .select("user_id,display_name,role,school_id,phone_normalized")
        .eq("school_id", request.school_id).eq("phone_normalized", normalized).maybeSingle();
      if (!profile || profile.role === "webmaster_admin") return reply({ error: "Compte associé à cette demande introuvable." }, 404);

      const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const random = new Uint8Array(10);
      crypto.getRandomValues(random);
      const code = [...random].map(byte => alphabet[byte % alphabet.length]).join("");
      const codeHash = await hashCode(code);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

      const { error: invalidateError } = await admin.from("password_reset_codes")
        .update({ invalidated_at: now.toISOString() })
        .eq("user_id", profile.user_id).is("used_at", null).is("invalidated_at", null);
      if (invalidateError) return reply({ error: "Impossible d'invalider l'ancien code." }, 500);

      const { error: insertError } = await admin.from("password_reset_codes").insert({
        request_id: requestId, user_id: profile.user_id, school_id: request.school_id,
        phone_normalized: normalized, code_hash: codeHash, created_by: auth.user.id,
        created_at: now.toISOString(), expires_at: expiresAt,
      });
      if (insertError) return reply({ error: "Le code temporaire n'a pas pu être enregistré." }, 500);

      const { error: requestError } = await admin.from("support_requests").update({
        status: "accepted", handled_by: auth.user.id, handled_at: now.toISOString(),
        default_password_generated_at: now.toISOString(),
      }).eq("id", requestId);
      if (requestError) return reply({ error: "Le code a été créé, mais la demande n'a pas pu être mise à jour." }, 500);

      await admin.from("password_reset_audit").insert({
        request_id: requestId, user_id: profile.user_id, school_id: request.school_id,
        handled_by: auth.user.id, action: "temporary_code_generated",
      });
      await admin.from("notifications").insert({
        user_id: profile.user_id, school_id: request.school_id, notification_type: "temporary_login_code_ready",
        title: "Code de connexion temporaire préparé",
        message: "Le Webmaster a préparé un code valable 24 heures. Demande-le à l'auditeur de ton établissement.",
        reference_id: requestId,
      });
      return reply({
        success: true, person_name: profile.display_name || request.requester_name,
        school_name: (request.schools as any)?.name || "Établissement",
        temporary_code: code, expires_at: expiresAt,
        message: (profile.display_name || request.requester_name) + " : code temporaire valable 24 heures",
      });
    }

    return reply({ error: "Action inconnue." }, 400);
  } catch (error) {
    console.error("[password-reset-requests]", error);
    return reply({ error: "Erreur inattendue. Réessaie plus tard." }, 500);
  }
});