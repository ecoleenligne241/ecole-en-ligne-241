import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Connexion Webmaster requise." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceKey) return json({ error: "Configuration serveur incomplète : clé de service absente." }, 500);

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Session invalide ou expirée." }, 401);

    const { data: actor, error: actorError } = await admin.from("profiles")
      .select("role,school_id").eq("user_id", authData.user.id).single();
    if (actorError || actor.role !== "webmaster_admin" || actor.school_id !== null) {
      return json({ error: "Seul le Webmaster global peut créer le premier compte d'un établissement." }, 403);
    }

    const body = await req.json();
    const schoolId = String(body.school_id || "");
    const name = String(body.responsible_name || "").trim();
    const email = String(body.responsible_email || "").trim().toLowerCase();
    const role = body.responsible_role === "school_founder" ? "school_founder" : "school_director";
    if (!schoolId || !name || !/^\S+@\S+\.\S+$/.test(email)) {
      return json({ error: "Établissement, nom du responsable et adresse e-mail valide obligatoires." }, 400);
    }

    const { data: school, error: schoolError } = await admin.from("schools")
      .select("id,name,responsible_email").eq("id", schoolId).single();
    if (schoolError || !school) return json({ error: "Établissement introuvable." }, 404);
    if (school.responsible_email && school.responsible_email.toLowerCase() !== email) {
      return json({ error: "L’adresse e-mail ne correspond pas à celle enregistrée dans la fiche de l’établissement." }, 400);
    }

    const redirectTo = "https://raw.githack.com/ecoleenligne241/ecole-en-ligne-241/main/index.html?activate=1";
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: "invite",
      email,
      options: { redirectTo, data: { display_name: name, school_name: school.name } },
    });
    if (linkError || !linkData?.user?.id || !linkData.properties?.action_link) {
      return json({ error: linkError?.message || "Le lien d’activation n’a pas pu être créé." }, 400);
    }

    const parts = name.split(/\s+/);
    const { error: profileError } = await admin.from("profiles").upsert({
      user_id: linkData.user.id,
      display_name: name,
      first_name: parts[0] || name,
      last_name: parts.slice(1).join(" ") || null,
      role,
      school_id: schoolId,
    }, { onConflict: "user_id" });
    if (profileError) return json({ error: "Compte d’invitation créé, mais profil non enregistré : " + profileError.message }, 500);

    return json({ action_link: linkData.properties.action_link, email, school_name: school.name, responsible_name: name });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Erreur inattendue." }, 500);
  }
});
