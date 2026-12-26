import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const MB = 1048576;

async function collectStorageUsage(admin: any, schools: any[]) {
  const { data: buckets, error } = await admin.storage.listBuckets();
  if (error) throw new Error("Liste des espaces de stockage indisponible : " + error.message);
  const usage: Record<string, { bytes: number; files: number }> = {};
  const bucketUsage: Record<string, { bytes: number; files: number }> = {};
  const schoolBucketUsage: Record<string, Record<string, { bytes: number; files: number }>> = {};
  const schoolIds = new Set((schools || []).map((school: any) => school.id));
  const ownerSchoolIds = new Map<string, string>();
  const profiles: any[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error: profileError } = await admin.from("profiles").select("user_id,school_id").not("school_id", "is", null).range(offset, offset + 999);
    if (profileError) throw new Error("Attribution des profils impossible : " + profileError.message);
    profiles.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const enrollments: any[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error: enrollmentError } = await admin.from("student_enrollments").select("student_id,school_id,enrolled_at").eq("status", "active").order("enrolled_at", { ascending: false }).range(offset, offset + 999);
    if (enrollmentError) throw new Error("Attribution des élèves impossible : " + enrollmentError.message);
    enrollments.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  profiles.forEach((profile: any) => { if (profile.user_id && schoolIds.has(profile.school_id)) ownerSchoolIds.set(profile.user_id, profile.school_id); });
  enrollments.forEach((enrollment: any) => { if (enrollment.student_id && schoolIds.has(enrollment.school_id) && !ownerSchoolIds.has(enrollment.student_id)) ownerSchoolIds.set(enrollment.student_id, enrollment.school_id); });
  let globalUsageBytes = 0;
  let globalFileCount = 0;

  async function scanPath(bucket: string, path: string, depth = 0, schoolId: string | null = null): Promise<void> {
    if (depth > 8) return;
    let offset = 0;
    while (true) {
      const { data: items, error: listError } = await admin.storage.from(bucket).list(path, { limit: 1000, offset });
      if (listError) throw listError;
      for (const item of (items || [])) {
        const childPath = path ? path + "/" + item.name : item.name;
        if (item.id == null && item.metadata == null) {
          const childSchoolId = schoolId || (schoolIds.has(item.name) ? item.name : ownerSchoolIds.get(item.name) || null);
          await scanPath(bucket, childPath, depth + 1, childSchoolId);
        } else {
          const size = Number(item.metadata?.size || 0);
          globalUsageBytes += size;
          globalFileCount += 1;
          if (!bucketUsage[bucket]) bucketUsage[bucket] = { bytes: 0, files: 0 };
          bucketUsage[bucket].bytes += size;
          bucketUsage[bucket].files += 1;
          if (schoolId && schoolIds.has(schoolId)) {
            if (!usage[schoolId]) usage[schoolId] = { bytes: 0, files: 0 };
            usage[schoolId].bytes += size;
            usage[schoolId].files += 1;
            if (!schoolBucketUsage[schoolId]) schoolBucketUsage[schoolId] = {};
            if (!schoolBucketUsage[schoolId][bucket]) schoolBucketUsage[schoolId][bucket] = { bytes: 0, files: 0 };
            schoolBucketUsage[schoolId][bucket].bytes += size;
            schoolBucketUsage[schoolId][bucket].files += 1;
          }
        }
      }
      if (!items || items.length < 1000) break;
      offset += 1000;
    }
  }
  for (const bucket of (buckets || [])) await scanPath(bucket.name, "");
  return { usage, bucketUsage, schoolBucketUsage, globalUsageBytes, globalFileCount };
}

function minimumQuotaMb(bytes: number) {
  return Math.max(1, Math.ceil(Math.max(0, Number(bytes) || 0) / MB));
}

function distributeProportionally(donors: any[], amountMb: number) {
  const totalFree = donors.reduce((sum, d) => sum + d.freeMb, 0);
  if (amountMb > totalFree) throw new Error("Capacité inutilisée insuffisante chez les autres établissements pour cette augmentation.");
  let remaining = amountMb;
  const shares = donors.map(d => {
    const exact = totalFree ? amountMb * d.freeMb / totalFree : 0;
    const cut = Math.min(d.freeMb, Math.floor(exact));
    remaining -= cut;
    return { ...d, cut, fraction: exact - Math.floor(exact) };
  });
  shares.sort((a, b) => b.fraction - a.fraction || b.freeMb - a.freeMb);
  while (remaining > 0) {
    let progressed = false;
    for (const donor of shares) {
      if (remaining <= 0) break;
      if (donor.cut < donor.freeMb) {
        donor.cut += 1;
        remaining -= 1;
        progressed = true;
      }
    }
    if (!progressed) throw new Error("Répartition proportionnelle impossible sans réduire un établissement sous sa consommation.");
  }
  return new Map(shares.map(d => [d.id, d.cut]));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) return reply({ error: "Configuration serveur incomplète." }, 500);
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const authorization = (req.headers.get("Authorization") || "").trim();
    // Accepte l'en-tête Bearer standard et évite de transmettre le préfixe au contrôle Auth.
    const token = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!token) return reply({ error: "Connexion requise." }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Session invalide." }, 401);
    const { data: actor } = await admin.from("profiles").select("user_id,role,school_id").eq("user_id", authData.user.id).maybeSingle();
    if (!actor) return reply({ error: "Profil introuvable." }, 403);
    const body = await req.json();

    // Seul le directeur reçoit les chiffres de stockage de son établissement.
    // Aucun quota global, aucune consommation des autres écoles et aucun paramètre de plateforme n'est renvoyé.
    if (body.action === "school-storage-usage") {
      let isSchoolDirector = actor.role === "school_director";
      if (actor.role === "school_founder") {
        const { data: assignments, error: assignmentError } = await admin.from("staff_assignments")
          .select("position_code,position_title").eq("school_id", actor.school_id)
          .eq("user_id", actor.user_id).eq("is_active", true).is("service_schedule_id", null);
        if (assignmentError) return reply({ error: "Vérification du poste de direction impossible." }, 500);
        isSchoolDirector = (assignments || []).some((item: any) =>
          item.position_code === "school_director" || /directeur/i.test(String(item.position_title || ""))
        );
      }
      if (!isSchoolDirector || !actor.school_id) {
        return reply({ error: "Action réservée au directeur de son établissement." }, 403);
      }
      const { data: school, error: schoolError } = await admin.from("schools")
        .select("id,name,storage_quota_mb").eq("id", actor.school_id).is("deleted_at", null).maybeSingle();
      if (schoolError || !school) return reply({ error: "Établissement introuvable." }, 404);
      let scanned;
      try { scanned = await collectStorageUsage(admin, [school]); }
      catch (storageError) { return reply({ error: "Mesure du stockage impossible : " + (storageError instanceof Error ? storageError.message : String(storageError)) }, 500); }
      const quotaBytes = Math.max(0, Number(school.storage_quota_mb) || 0) * MB;
      const usedBytes = Number(scanned.usage[school.id]?.bytes || 0);
      return reply({
        success: true,
        school_name: school.name,
        quota_bytes: quotaBytes,
        used_bytes: usedBytes,
        remaining_bytes: Math.max(0, quotaBytes - usedBytes),
        file_count: Number(scanned.usage[school.id]?.files || 0),
        bucket_usage: scanned.schoolBucketUsage[school.id] || {}
      });
    }

    if (actor.role !== "webmaster_admin" || actor.school_id !== null) {
      return reply({ error: "Action réservée au Webmaster global." }, 403);
    }

    if (body.action === "storage-usage") {
      const { data: schools, error: schoolsError } = await admin.from("schools")
        .select("id,name,status,storage_quota_mb,created_at").is("deleted_at", null);
      if (schoolsError) return reply({ error: "Liste des établissements indisponible : " + schoolsError.message }, 500);
      const { data: settings, error: settingsError } = await admin.from("platform_storage_settings")
        .select("global_quota_bytes,plan_label,allocation_mode").eq("id", true).single();
      if (settingsError || !settings) return reply({ error: "Configuration de la capacité globale indisponible." }, 500);
      let scanned;
      try { scanned = await collectStorageUsage(admin, schools || []); }
      catch (storageError) { return reply({ error: "Lecture des fichiers impossible : " + (storageError instanceof Error ? storageError.message : String(storageError)) }, 500); }
      // La mesure SQL et le relevé des fichiers sont indépendants :
      // une RPC SQL indisponible ne doit jamais masquer les fichiers déjà présents dans Storage.
      const { data: databaseUsage, error: databaseUsageError } = await admin.rpc("webmaster_database_usage_bytes");
      const planKey = String(settings.plan_label || "").toLowerCase();
      // Quotas officiels des offres Supabase ; aucun quota de secours n'est inventé.
      const databaseQuotaBytes = planKey.includes("free") ? 500 * MB
        : (planKey.includes("pro") || planKey.includes("team")) ? 8 * 1024 * MB : 0;
      // La capacité fichiers réellement allouée à la plateforme est la valeur
      // enregistrée dans platform_storage_settings, pas une estimation du nom du forfait.
      const globalQuotaBytes = Math.max(0, Number(settings.global_quota_bytes) || 0);
      const databaseUsageBytes = Math.max(0, Number(databaseUsage) || 0);
      const allocatedQuotaBytes = (schools || []).reduce((sum: number, school: any) => sum + Math.max(0, Number(school.storage_quota_mb) || 0) * MB, 0);
      return reply({
        success: true,
        plan_label: settings.plan_label,
        database_quota_bytes: databaseUsageError ? null : databaseQuotaBytes,
        database_usage_bytes: databaseUsageError ? null : databaseUsageBytes,
        database_usage_error: databaseUsageError ? "Mesure de la base de données indisponible : " + databaseUsageError.message : null,
        allocation_mode: settings.allocation_mode || "least_active",
        global_quota_bytes: globalQuotaBytes,
        global_usage_bytes: scanned.globalUsageBytes,
        global_file_count: scanned.globalFileCount,
        allocated_quota_bytes: allocatedQuotaBytes,
        remaining_allocation_bytes: Math.max(0, globalQuotaBytes - allocatedQuotaBytes),
        school_count: schools?.length || 0,
        usage: scanned.usage,
        bucket_usage: scanned.bucketUsage,
        school_allocations: (schools || []).map((school: any) => ({ id: school.id, name: school.name, storage_quota_mb: Number(school.storage_quota_mb || 0) })),
        attribution_rule: "Les fichiers sont attribués à un établissement lorsque leur dossier racine porte son identifiant, celui d’un profil qui lui est rattaché ou celui d’un élève actuellement inscrit ; tous les fichiers sont comptés dans la consommation globale."
      });
    }

    if (body.action === "set-allocation-mode") {
      const mode = String(body.mode || "");
      if (!["least_active", "proportional"].includes(mode)) return reply({ error: "Choisissez un mode de réallocation valide." }, 400);
      const { error } = await admin.from("platform_storage_settings")
        .update({ allocation_mode: mode, updated_by: actor.user_id, updated_at: new Date().toISOString() }).eq("id", true);
      if (error) return reply({ error: "Mode de réallocation non enregistré : " + error.message }, 400);
      return reply({ success: true, allocation_mode: mode });
    }

    if (body.action === "set-storage-quota") {
      const schoolId = String(body.school_id || "");
      const quotaMb = Number(body.quota_mb);
      if (!schoolId || !Number.isSafeInteger(quotaMb) || quotaMb < 1) return reply({ error: "Choisissez un établissement et une capacité entière d'au moins 1 Mo." }, 400);

      const { data: schools, error: schoolsError } = await admin.from("schools")
        .select("id,name,storage_quota_mb,created_at").is("deleted_at", null);
      if (schoolsError || !schools) return reply({ error: "Allocations actuelles indisponibles." }, 500);
      const target = schools.find((s: any) => s.id === schoolId);
      if (!target) return reply({ error: "Établissement introuvable." }, 404);
      const { data: settings, error: settingsError } = await admin.from("platform_storage_settings")
        .select("global_quota_bytes,allocation_mode").eq("id", true).single();
      if (settingsError || !settings) return reply({ error: "Capacité globale indisponible." }, 500);

      let scanned;
      try { scanned = await collectStorageUsage(admin, schools); }
      catch (storageError) { return reply({ error: "Impossible de mesurer les consommations : " + (storageError instanceof Error ? storageError.message : String(storageError)) }, 500); }

      const currentMb = schools.reduce((sum: number, s: any) => sum + Number(s.storage_quota_mb || 0), 0);
      const totalMb = Math.floor(Number(settings.global_quota_bytes) / MB);
      const targetUsage = Number(scanned.usage[schoolId]?.bytes || 0);
      const targetMinimumMb = minimumQuotaMb(targetUsage);
      if (quotaMb < targetMinimumMb) return reply({ error: "Cette capacité serait inférieure à la consommation actuelle de l'établissement (" + targetMinimumMb + " Mo minimum)." }, 409);

      const quotas = new Map<string, number>(schools.map((s: any) => [s.id, Number(s.storage_quota_mb || 0)]));
      const previousTargetMb = Number(target.storage_quota_mb || 0);
      const increaseMb = Math.max(0, quotaMb - previousTargetMb);
      const donors = schools.filter((s: any) => s.id !== schoolId).map((s: any) => {
        const usedBytes = Number(scanned.usage[s.id]?.bytes || 0);
        const minimumMb = minimumQuotaMb(usedBytes);
        const current = Number(s.storage_quota_mb || 0);
        return { id: s.id, name: s.name, currentMb: current, minimumMb, freeMb: Math.max(0, current - minimumMb), usedBytes };
      });
      const totalFreeMb = donors.reduce((sum: number, d: any) => sum + d.freeMb, 0);
      if (increaseMb > totalFreeMb) {
        return reply({ error: "Augmentation impossible : les autres établissements ne disposent que de " + totalFreeMb + " Mo réellement inutilisés, sans réduire leur capacité sous leur consommation.", available_donor_mb: totalFreeMb }, 409);
      }

      if (increaseMb > 0) {
        const mode = settings.allocation_mode || "least_active";
        if (mode === "proportional") {
          const cuts = distributeProportionally(donors, increaseMb);
          for (const donor of donors) quotas.set(donor.id, donor.currentMb - (cuts.get(donor.id) || 0));
        } else {
          donors.sort((a: any, b: any) => b.freeMb - a.freeMb || a.usedBytes - b.usedBytes || a.name.localeCompare(b.name, "fr"));
          let remaining = increaseMb;
          for (const donor of donors) {
            if (remaining <= 0) break;
            const cut = Math.min(remaining, donor.freeMb);
            quotas.set(donor.id, donor.currentMb - cut);
            remaining -= cut;
          }
          if (remaining > 0) return reply({ error: "Réallocation impossible sans réduire un établissement sous sa consommation." }, 409);
        }
      }
      quotas.set(schoolId, quotaMb);
      const allocationPayload = schools.map((s: any) => ({
        school_id: s.id,
        quota_mb: quotas.get(s.id),
        minimum_mb: minimumQuotaMb(Number(scanned.usage[s.id]?.bytes || 0))
      }));
      const { data: applied, error: applyError } = await admin.rpc("apply_school_storage_allocations", {
        p_allocations: allocationPayload,
        p_actor: actor.user_id,
        p_mode: settings.allocation_mode || "least_active"
      });
      if (applyError || applied?.error) return reply({ error: "Réallocation non enregistrée : " + (applyError?.message || applied?.error) }, 409);
      return reply({
        success: true,
        school_name: target.name,
        previous_quota_mb: previousTargetMb,
        storage_quota_mb: quotaMb,
        allocation_mode: settings.allocation_mode || "least_active",
        allocated_quota_bytes: applied?.allocated_quota_bytes ?? currentMb * MB,
        remaining_allocation_bytes: applied?.remaining_allocation_bytes ?? 0,
        reallocations: allocationPayload
          .filter((a: any) => Number(a.quota_mb) !== Number(schools.find((s: any) => s.id === a.school_id)?.storage_quota_mb))
          .map((a: any) => ({
            school_id: a.school_id,
            school_name: schools.find((s: any) => s.id === a.school_id)?.name || "Établissement",
            previous_quota_mb: Number(schools.find((s: any) => s.id === a.school_id)?.storage_quota_mb || 0),
            new_quota_mb: Number(a.quota_mb)
          }))
      });
    }

    return reply({ error: "Action de stockage inconnue." }, 400);
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Erreur inattendue." }, 500);
  }
});
