import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
async function hashCode(code: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}
const badLogin = () => reply({ error: "Téléphone ou mot de passe/code incorrect." }, 401);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
    const body = await req.json();
    const matricule = String(body.agent_matricule || "").trim().toUpperCase();
    const rawIdentifier = String(body.phone || "").trim().toUpperCase();
    const agentIdentifier = /^(?:EEL-AG[0-9]+|AGT-[0-9]{4}-[0-9]{4})$/.test(rawIdentifier) ? rawIdentifier : matricule;
    const schoolLoginCode = /^G[1-9]-[0-9]{3}[A-Z]$/.test(rawIdentifier) ? rawIdentifier : "";
    const normalizeGabonPhone = (value: unknown) => {
      let digits = String(value || "").replace(/\D/g, "");
      if (digits.startsWith("00241")) digits = digits.slice(2);
      if (digits.length === 8) digits = "241" + digits;
      return /^241[0-9]{8}$/.test(digits) ? digits : "";
    };
    const normalized = normalizeGabonPhone(body.phone);
    const secret = String(body.password || "");
    const temporaryCode = String(body.temporary_code || "").trim().toUpperCase();
    const isAgentLogin = /^(?:EEL-AG[0-9]+|AGT-[0-9]{4}-[0-9]{4})$/.test(agentIdentifier);
    if ((!isAgentLogin && !schoolLoginCode && !normalized) || (schoolLoginCode && temporaryCode) || (!secret && !temporaryCode) || secret.length > 256 || temporaryCode.length > 32) {
      return badLogin();
    }
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    if (!url || !serviceKey || !anonKey) return reply({ error: "Service de connexion momentanément indisponible." }, 500);
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    let userId: string | null = null;

    if (temporaryCode) {
      if (isAgentLogin) return badLogin();
      let { data: profile, error: lookupError } = await admin.from("profiles")
        .select("user_id,phone_normalized,must_change_password,school_id").eq("phone_normalized", normalized).maybeSingle();
      if (!profile && !lookupError) {
        const localNumber = normalized.slice(3);
        for (const candidate of ["+" + normalized, normalized, localNumber]) {
          const fallback = await admin.from("profiles")
            .select("user_id,phone_normalized,must_change_password,school_id")
            .eq("phone", candidate).maybeSingle();
          if (fallback.error) { lookupError = fallback.error; break; }
          if (fallback.data) { profile = fallback.data; break; }
        }
      }
      if (lookupError || !profile?.user_id) return badLogin();
      const { data: rows, error: codeLookupError } = await admin.from("password_reset_codes")
        .select("id,user_id,request_id,school_id,created_by,code_hash,expires_at,claimed_at,used_at,invalidated_at,attempts")
        .eq("user_id", profile.user_id).is("used_at", null).is("invalidated_at", null)
        .order("created_at", { ascending: false }).limit(1);
      if (codeLookupError || !rows?.length) return badLogin();
      const row = rows[0];
      if (new Date(row.expires_at).getTime() <= Date.now() || row.attempts >= 5 || row.claimed_at) return badLogin();
      const submittedHash = await hashCode(temporaryCode);
      if (submittedHash !== row.code_hash) {
        const nextAttempts = Number(row.attempts || 0) + 1;
        await admin.from("password_reset_codes").update({
          attempts: nextAttempts,
          ...(nextAttempts >= 5 ? { invalidated_at: new Date().toISOString() } : {}),
        }).eq("id", row.id).is("used_at", null).is("invalidated_at", null);
        return badLogin();
      }
      const claimAt = new Date().toISOString();
      const { data: claimed, error: claimError } = await admin.from("password_reset_codes")
        .update({ claimed_at: claimAt }).eq("id", row.id).is("claimed_at", null)
        .is("used_at", null).is("invalidated_at", null).gt("expires_at", claimAt).lt("attempts", 5)
        .select("id").maybeSingle();
      if (claimError || !claimed) return badLogin();
      userId = profile.user_id;

      const { data: account, error: accountError } = await admin.auth.admin.getUserById(userId);
      const email = account?.user?.email;
      if (accountError || !email) {
        await admin.from("password_reset_codes").update({ claimed_at: null }).eq("id", row.id);
        return badLogin();
      }
      const { data: generated, error: generatedError } = await admin.auth.admin.generateLink({ type: "recovery", email });
      const otp = (generated as any)?.properties?.email_otp;
      if (generatedError || !otp) {
        await admin.from("password_reset_codes").update({ claimed_at: null }).eq("id", row.id);
        return reply({ error: "La connexion temporaire est momentanément indisponible. Réessaie." }, 503);
      }
      const publicClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: verified, error: verifyError } = await publicClient.auth.verifyOtp({ email, token: otp, type: "recovery" });
      if (verifyError || !verified.session) {
        await admin.from("password_reset_codes").update({ claimed_at: null }).eq("id", row.id);
        return reply({ error: "Le code n'a pas pu être validé. Contacte le Webmaster." }, 503);
      }
      const usedAt = new Date().toISOString();
      const { error: profileUpdateError } = await admin.from("profiles")
        .update({ must_change_password: true }).eq("user_id", userId);
      if (profileUpdateError) {
        await admin.from("password_reset_codes").update({ claimed_at: null }).eq("id", row.id).eq("claimed_at", claimAt);
        return reply({ error: "Le changement obligatoire du mot de passe n'a pas pu être activé." }, 503);
      }
      const { error: usedError } = await admin.from("password_reset_codes")
        .update({ used_at: usedAt }).eq("id", row.id).eq("claimed_at", claimAt);
      if (usedError) return reply({ error: "La validation du code n'a pas pu être finalisée. Contacte le Webmaster." }, 503);
      await admin.from("password_reset_audit").insert({
        request_id: row.request_id, user_id: userId, school_id: row.school_id,
        handled_by: row.created_by, action: "temporary_code_used",
      });
      return reply({
        access_token: verified.session.access_token, refresh_token: verified.session.refresh_token,
        token_type: verified.session.token_type, expires_in: verified.session.expires_in,
        user: verified.user,
      });
    }

    if (isAgentLogin) {
      const agentLookup = admin.from("commercial_agents").select("auth_user_id,contract_status,account_status");
      const { data: agent, error: agentError } = await (agentIdentifier.startsWith("AGT-")
        ? agentLookup.eq("agent_code", agentIdentifier)
        : agentLookup.eq("matricule", agentIdentifier)).maybeSingle();
      // Un agent dont le contrat est en attente doit pouvoir se connecter pour le lire et choisir.
      // Un compte refusé (paused) ou retiré reste bloqué.
      if (agentError || !agent?.auth_user_id ||
          !["pending_contract", "active"].includes(agent.account_status) ||
          !["pending", "accepted"].includes(agent.contract_status)) return badLogin();
      userId = agent.auth_user_id;
    } else if (schoolLoginCode) {
      const { data: school, error: schoolError } = await admin.from("schools")
        .select("id").eq("school_login_code", schoolLoginCode).is("deleted_at", null).maybeSingle();
      if (schoolError || !school?.id) return badLogin();
      let { data: responsible, error: responsibleError } = await admin.from("profiles")
        .select("user_id").eq("school_id", school.id).eq("role", "school_founder").maybeSingle();
      if (!responsible?.user_id && !responsibleError) {
        const fallback = await admin.from("profiles").select("user_id")
          .eq("school_id", school.id).eq("role", "school_director").maybeSingle();
        responsible = fallback.data; responsibleError = fallback.error;
      }
      if (responsibleError || !responsible?.user_id) return badLogin();
      userId = responsible.user_id;
    } else {
      let { data: profile, error: lookupError } = await admin.from("profiles")
        .select("user_id,must_change_password").eq("phone_normalized", normalized).maybeSingle();
      if (!profile && !lookupError) {
        const localNumber = normalized.slice(3);
        for (const candidate of ["+" + normalized, normalized, localNumber]) {
          const fallback = await admin.from("profiles").select("user_id,must_change_password")
            .eq("phone", candidate).maybeSingle();
          if (fallback.error) { lookupError = fallback.error; break; }
          if (fallback.data) { profile = fallback.data; break; }
        }
      }
      if (lookupError || !profile?.user_id) {
        console.warn("[login-with-phone] phone_lookup_failed", { lookup_error: !!lookupError, normalized_length: normalized.length });
        return badLogin();
      }
      userId = profile.user_id;
    }
    const { data: account, error: accountError } = await admin.auth.admin.getUserById(userId!);
    const email = account?.user?.email;
    if (accountError || !email) return badLogin();

    // Uniform first-login recovery: a newly provisioned account must accept the
    // published initial password even if an older function version used a stale secret.
    const { data: firstLoginProfile, error: firstLoginProfileError } = await admin.from("profiles")
      .select("must_change_password").eq("user_id", userId!).maybeSingle();
    const INITIAL_PASSWORD = "123456789012345";
    if (firstLoginProfileError) return reply({ error: "Vérification du compte impossible. Réessaie." }, 503);
    if (firstLoginProfile?.must_change_password === true && secret === INITIAL_PASSWORD) {
      const { error: passwordSyncError } = await admin.auth.admin.updateUserById(userId!, { password: INITIAL_PASSWORD });
      if (passwordSyncError) {
        console.error("[login-with-phone] initial_password_sync_failed", { code: passwordSyncError.code || "unknown" });
        return reply({ error: "Activation du mot de passe initial impossible. Contacte le Webmaster." }, 503);
      }
    }

    const publicClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    let { data, error } = await publicClient.auth.signInWithPassword({ email, password: secret });

    // For every provisioned first-login account, repair Auth's password and retry once.
    // This handles accounts created by older deployments whose Auth password drifted
    // from the platform's single official initial password.
    if ((error || !data.session) && firstLoginProfile?.must_change_password === true && secret === INITIAL_PASSWORD) {
      const { error: retrySyncError } = await admin.auth.admin.updateUserById(userId!, { password: INITIAL_PASSWORD });
      if (!retrySyncError) {
        ({ data, error } = await publicClient.auth.signInWithPassword({ email, password: INITIAL_PASSWORD }));
      } else {
        console.error("[login-with-phone] retry_initial_password_sync_failed", { code: retrySyncError.code || "unknown" });
      }
    }
    if (error || !data.session) {
      console.warn("[login-with-phone] password_rejected", {
        auth_error: error?.code || error?.name || "unknown",
        first_login: firstLoginProfile?.must_change_password === true,
      });
      return badLogin();
    }
    return reply({
      access_token: data.session.access_token, refresh_token: data.session.refresh_token,
      token_type: data.session.token_type, expires_in: data.session.expires_in, user: data.user,
    });
  } catch (error) {
    console.error("[login-with-phone]", error);
    return badLogin();
  }
});