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
    const match = (req.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i);
    if (!match) return reply({ error: "Connexion Webmaster requise." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply({ error: "Configuration serveur incomplète." }, 500);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await admin.auth.getUser(match[1]);
    if (authError || !authData.user) return reply({ error: "Session invalide. Reconnecte-toi." }, 401);

    const actorId = authData.user.id;
    const { data: actor, error: actorError } = await admin.from("profiles")
      .select("user_id,role,school_id").eq("user_id", actorId).maybeSingle();
    if (actorError || !actor || actor.role !== "webmaster_admin" || actor.school_id !== null) {
      return reply({ error: "Action réservée au Webmaster global." }, 403);
    }

    const body = await req.json();
    const schoolId = String(body.school_id || "");
    const suppliedCode = String(body.confirm_school_code || "").trim().toUpperCase();
    if (!schoolId || !suppliedCode || body.confirmation_phrase !== "SUPPRIMER DEFINITIVEMENT") {
      return reply({ error: "Confirmation incomplète. Aucune donnée n'a été supprimée." }, 400);
    }

    const { data: school, error: schoolError } = await admin.from("schools")
      .select("id,name,school_code").eq("id", schoolId).is("deleted_at", null).maybeSingle();
    if (schoolError || !school) return reply({ error: "Établissement introuvable ou déjà supprimé." }, 404);
    if (!school.school_code || suppliedCode !== String(school.school_code).toUpperCase()) {
      return reply({ error: "Le code de l'établissement ne correspond pas. Suppression annulée." }, 400);
    }

    const { data: buckets, error: bucketsError } = await admin.storage.listBuckets();
    if (bucketsError) return reply({ error: "Vérification du stockage impossible : " + bucketsError.message }, 500);

    async function collectSchoolFiles(bucketName: string, folder: string, depth = 0): Promise<string[]> {
      if (depth > 10) throw new Error("Arborescence de stockage trop profonde dans " + bucketName + ".");
      const found: string[] = [];
      let offset = 0;
      while (true) {
        const { data: items, error } = await admin.storage.from(bucketName).list(folder, {
          limit: 1000, offset, sortBy: { column: "name", order: "asc" },
        });
        if (error) throw new Error("Lecture du stockage " + bucketName + " impossible : " + error.message);
        for (const item of items || []) {
          const path = folder + "/" + item.name;
          if (item.id == null && item.metadata == null) found.push(...await collectSchoolFiles(bucketName, path, depth + 1));
          else found.push(path);
        }
        if (!items || items.length < 1000) break;
        offset += 1000;
      }
      return found;
    }

    let removedFiles = 0;
    try {
      for (const bucket of buckets || []) {
        const files = await collectSchoolFiles(bucket.name, schoolId);
        for (let i = 0; i < files.length; i += 100) {
          const batch = files.slice(i, i + 100);
          const { error } = await admin.storage.from(bucket.name).remove(batch);
          if (error) throw new Error("Suppression dans " + bucket.name + " impossible : " + error.message);
          removedFiles += batch.length;
        }
      }
    } catch (storageError) {
      return reply({
        error: storageError instanceof Error ? storageError.message : String(storageError),
        removed_files_before_error: removedFiles,
        message: "Les données de l'établissement sont conservées. Relance la suppression pour terminer le nettoyage des fichiers.",
      }, 500);
    }

    const { data: deletion, error: deletionError } = await admin.rpc("webmaster_delete_school_permanently", {
      p_school_id: schoolId, p_actor_id: actorId,
    });
    if (deletionError || !deletion?.success) {
      return reply({
        error: "Les fichiers associés ont été nettoyés, mais la suppression des données n'a pas abouti : " +
          (deletionError?.message || "réponse serveur invalide"),
        removed_files: removedFiles,
        message: "L'établissement est encore présent dans la base. Tu peux relancer la même opération.",
      }, 500);
    }

    return reply({
      success: true, school_name: school.name, school_code: school.school_code,
      removed_files: removedFiles, deleted_student_records: deletion.deleted_student_records || 0,
      preserved_auth_accounts: true,
      message: "Établissement et données associées supprimés définitivement du serveur. Les identités de connexion sont conservées pour éviter de supprimer un compte éventuellement partagé.",
    });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Erreur inattendue." }, 500);
  }
});