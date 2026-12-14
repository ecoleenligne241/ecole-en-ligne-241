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
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) return reply({ error: "Configuration serveur incomplète." }, 500);
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Connexion requise." }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Session invalide." }, 401);
    const { data: actor } = await admin.from("profiles").select("user_id,role,school_id").eq("user_id", authData.user.id).maybeSingle();
    if (!actor || actor.role !== "webmaster_admin" || actor.school_id !== null) return reply({ error: "Action réservée au Webmaster global." }, 403);
    const body = await req.json();

    if (body.action === "storage-usage") {
      const { data: schools, error: schoolsError } = await admin.from("schools").select("id,name,status,storage_quota_mb").is("deleted_at", null);
      if (schoolsError) return reply({ error: "Liste des établissements indisponible : " + schoolsError.message }, 500);
      const { data: buckets, error: bucketsError } = await admin.storage.listBuckets();
      if (bucketsError) return reply({ error: "Liste des espaces de stockage indisponible : " + bucketsError.message }, 500);
      const { data: settings, error: settingsError } = await admin.from("platform_storage_settings").select("global_quota_bytes,plan_label").eq("id", true).single();
      if (settingsError || !settings) return reply({ error: "Configuration de la capacité globale indisponible." }, 500);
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
      const currentMb = (allSchools || []).reduce((sum: number, item: any) => sum + Math.max(0, Number(item.storage_quota_mb) || 0), 0);
      const proposedMb = currentMb - Number(school.storage_quota_mb || 0) + quotaMb;
      if (proposedMb * 1048576 > Number(settings.global_quota_bytes)) {
        const availableForSchool = Math.max(0, Math.floor(Number(settings.global_quota_bytes) / 1048576 - (currentMb - Number(school.storage_quota_mb || 0))));
        return reply({ error: "Capacité globale insuffisante. Cet établissement peut recevoir au maximum " + availableForSchool + " Mo avec la répartition actuelle.", max_quota_mb: availableForSchool }, 409);
      }
      const previousMb = Number(school.storage_quota_mb || 0);
      const { error: updateError } = await admin.from("schools").update({ storage_quota_mb: quotaMb }).eq("id", schoolId);
      if (updateError) return reply({ error: "Allocation non enregistrée : " + updateError.message }, updateError.message.includes("Capacité globale") ? 409 : 400);
      const { error: auditError } = await admin.from("platform_storage_allocation_events").insert({
        school_id: schoolId, previous_quota_mb: previousMb, new_quota_mb: quotaMb, changed_by: actor.user_id
      });
      if (auditError) return reply({ error: "Allocation enregistrée, mais historique non écrit : " + auditError.message }, 500);
      return reply({
        success: true,
        school_name: school.name,
        previous_quota_mb: previousMb,
        storage_quota_mb: quotaMb,
        allocated_quota_bytes: proposedMb * 1048576,
        remaining_allocation_bytes: Math.max(0, Number(settings.global_quota_bytes) - proposedMb * 1048576)
      });
    }

    return reply({ error: "Action de stockage inconnue." }, 400);
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Erreur inattendue." }, 500);
  }
});
