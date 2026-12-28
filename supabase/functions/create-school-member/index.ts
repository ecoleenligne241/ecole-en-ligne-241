import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const INITIAL_PASSWORD = Deno.env.get("WS241_INITIAL_PASSWORD")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const fetchAllRows = async (buildQuery: (from: number, to: number) => any) => {
  const rows: any[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await buildQuery(offset, offset + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
};
const roleTitles: Record<string,string> = {
  school_director: "Directeur d’établissement",
  school_staff: "Personnel administratif",
  teacher: "Enseignant",
};
const allowedStaffTitles = ["Personnel administratif", "Secrétariat", "Coordination pédagogique", "Vie scolaire", "Cantine", "Comptabilité", "Trésorerie"];
const managedRoles = ["school_director","school_staff","teacher"];
const rolePositionCodes: Record<string,string> = { school_director: "DIR", school_staff: "ADM", teacher: "ENS" };
const managedPositionCodes = Object.values(rolePositionCodes);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!key) return reply({ error: "Configuration serveur incomplète." }, 500);
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Connexion requise." }, 401);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) return reply({ error: "Session invalide." }, 401);
    const { data: actor } = await admin.from("profiles").select("user_id,role,school_id").eq("user_id", auth.user.id).maybeSingle();
    if (!actor) return reply({ error: "Profil Web School 241 introuvable." }, 403);
    const body = await req.json();
    const isWebmaster = actor.role === "webmaster_admin";
    let schoolId = actor.school_id;
    if (isWebmaster) {
      schoolId = String(body.school_id || "");
      if (!schoolId) return reply({ error: "Sélectionnez un établissement à administrer." }, 400);
      const { data: selectedSchool, error: schoolError } = await admin.from("schools").select("id").eq("id", schoolId).maybeSingle();
      if (schoolError || !selectedSchool) return reply({ error: "Établissement introuvable." }, 404);
    } else if (!schoolId) {
      return reply({ error: "Accès réservé au personnel autorisé de l’établissement." }, 403);
    }
    const isFounder = actor.role === "school_founder";
    const isDirector = actor.role === "school_director";
    let isSecretary = false;
    if (actor.role === "school_staff") {
      const { data: secretaryAssignments } = await admin.from("staff_assignments")
        .select("position_title,position_code").eq("school_id", schoolId)
        .eq("user_id", actor.user_id).eq("is_active", true).is("service_schedule_id", null);
      isSecretary = (secretaryAssignments || []).some((a: any) =>
        /secr[ée]tariat|secr[ée]taire/i.test(String(a.position_title || "")) ||
        String(a.position_code || "").toLowerCase() === "secretariat"
      );
    }
    const canManageStaff = isWebmaster || isFounder || isDirector;
    const canCreateSubordinateAccounts = isWebmaster || isFounder || isDirector || isSecretary;
    const action = String(body.action || "");
    const canManageStudentRecords = isFounder || isDirector || isSecretary;
    const canViewSchoolDashboard = isFounder || isDirector || isSecretary || actor.role === "teacher";
    if (!canManageStaff && !(canCreateSubordinateAccounts && action === "create-staff") && !(isSecretary && ["create-student","search-parents","set-student-status","school-dashboard-summary","list-staff"].includes(action)) && !(actor.role === "teacher" && action === "school-dashboard-summary")) {
      return reply({ error: "Cette fonction est réservée aux responsables autorisés de l’établissement." }, 403);
    }

    const getTarget = async (id: string) => {
      const { data, error } = await admin.from("profiles")
        .select("user_id,role,school_id,first_name,last_name,display_name,phone,gender,civility")
        .eq("user_id", id).eq("school_id", schoolId).maybeSingle();
      if (error || !data) return { data: null, error: "Membre introuvable dans votre établissement." };
      if (data.role === "school_founder" || data.user_id === actor.user_id) return { data: null, error: "La fondatrice et votre propre compte ne peuvent pas être retirés par cette action." };
      if (!isFounder && !isWebmaster && data.role === "school_director") return { data: null, error: "Seule la fondatrice ou le Webmaster peut gérer le directeur." };
      return { data, error: null };
    };
    const validRoleForActor = (role: string) => managedRoles.includes(role) && (isWebmaster || isFounder || role !== "school_director");
    const validateClass = async (classId: string) => {
      if (!classId) return { room: null, error: null };
      const { data, error } = await admin.from("classrooms").select("id,name,school_id")
        .eq("id", classId).eq("school_id", schoolId).maybeSingle();
      return { room: data, error: error || !data ? "Classe introuvable dans votre établissement." : null };
    };
    const syncClass = async (uid: string, role: string, classId: string | null) => {
      await admin.from("classroom_teachers").delete().eq("school_id", schoolId).eq("teacher_user_id", uid);
      if (role === "teacher" && classId) {
        const { error } = await admin.from("classroom_teachers").insert({
          school_id: schoolId, classroom_id: classId, teacher_user_id: uid
        });
        if (error) throw new Error("Affectation à la classe impossible : " + error.message);
      }
    };
    const recordRole = async (uid: string, role: string, effectiveDate: string, customTitle?: string) => {
      await admin.from("staff_assignments").update({ is_active: false, ended_at: new Date(effectiveDate + "T00:00:00Z").toISOString() })
        .eq("school_id", schoolId).eq("user_id", uid).is("service_schedule_id", null)
        .in("position_code", managedPositionCodes).eq("is_active", true);
      const { error } = await admin.from("staff_assignments").insert({
        school_id: schoolId, user_id: uid, position_code: rolePositionCodes[role],
        position_title: role === "school_staff" && customTitle ? customTitle : roleTitles[role], assigned_at: new Date(effectiveDate + "T00:00:00Z").toISOString(),
        is_active: true, created_by: actor.user_id
      });
      if (error) throw new Error("Historique du poste impossible à enregistrer : " + error.message);
    };
    const notify = async (uid: string, title: string, message: string) => {
      await admin.from("notifications").insert({
        user_id: uid, school_id: schoolId, notification_type: "staff_role_change",
        title, message
      });
    };

    if (action === "school-dashboard-summary") {
      if (!canViewSchoolDashboard || !schoolId) return reply({ error: "Accès réservé à l’administration et aux enseignants autorisés." }, 403);
      const year = academicYear();
      const isTeacher = actor.role === "teacher";
      if (isTeacher) {
        const { data: assignments, error: assignmentError } = await admin.from("classroom_teachers")
          .select("classroom_id").eq("school_id", schoolId).eq("teacher_user_id", actor.user_id);
        if (assignmentError) return reply({ error: "Affectations de classe indisponibles : " + assignmentError.message }, 500);
        const classIds = [...new Set((assignments || []).map((x: any) => x.classroom_id).filter(Boolean))];
        if (!classIds.length) return reply({ success: true, role: "teacher", academic_year: year, classes: [], message: "Aucune classe ne vous est actuellement affectée." });
        let rooms: any[] = [], rows: any[] = [];
        try {
          [rooms, rows] = await Promise.all([
            fetchAllRows((from, to) => admin.from("classrooms").select("id,name,grade_level,capacity,individual_seat_count,bench_table_count,seats_per_bench,seating_configured").eq("school_id", schoolId).in("id", classIds).order("name").range(from, to)),
            fetchAllRows((from, to) => admin.from("student_enrollments").select("classroom_id,students(gender)").eq("school_id", schoolId).eq("academic_year", year).eq("status", "active").in("classroom_id", classIds).range(from, to))
          ]);
        } catch (queryError) {
          return reply({ error: "Données de votre classe indisponibles : " + (queryError instanceof Error ? queryError.message : String(queryError)) }, 500);
        }
        const classes = (rooms || []).map((room: any) => {
          const pupils = rows.filter((row: any) => row.classroom_id === room.id);
          const girls = pupils.filter((row: any) => row.students?.gender === "female").length;
          const boys = pupils.filter((row: any) => row.students?.gender === "male").length;
          const configured = !!room.seating_configured || Number(room.capacity || 0) > 0;
          const capacity = room.seating_configured
            ? Math.max(0, Number(room.individual_seat_count || 0)) + Math.max(0, Number(room.bench_table_count || 0)) * Math.max(0, Number(room.seats_per_bench || 0))
            : Math.max(0, Number(room.capacity || 0));
          return { id: room.id, name: room.name, grade_level: room.grade_level, capacity: configured ? capacity : null, capacity_configured: configured && capacity > 0, student_count: pupils.length, girls_count: girls, boys_count: boys, places_remaining: configured && capacity > 0 ? Math.max(0, capacity - pupils.length) : null, individual_seat_count: Number(room.individual_seat_count || 0), bench_table_count: Number(room.bench_table_count || 0), seats_per_bench: Number(room.seats_per_bench || 0) };
        });
        return reply({ success: true, role: "teacher", academic_year: year, classes });
      }
      let roomRows: any[] = [], pupilRows: any[] = [], inventory: any[] = [], staffCount: number | null = 0;
      try {
        const [rooms, enrollments, staffResult, stock] = await Promise.all([
          fetchAllRows((from, to) => admin.from("classrooms").select("id,capacity,individual_seat_count,bench_table_count,seats_per_bench,seating_configured").eq("school_id", schoolId).range(from, to)),
          fetchAllRows((from, to) => admin.from("student_enrollments").select("classroom_id,students(gender)").eq("school_id", schoolId).eq("academic_year", year).eq("status", "active").range(from, to)),
          admin.from("profiles").select("user_id", { count: "exact", head: true }).eq("school_id", schoolId).in("role", ["school_founder","school_director","school_staff","teacher"]),
          fetchAllRows((from, to) => admin.from("school_inventory_items").select("item_name,unit,quantity_purchased,quantity_sold").eq("school_id", schoolId).range(from, to))
        ]);
        if (staffResult.error) throw staffResult.error;
        roomRows = rooms; pupilRows = enrollments; inventory = stock; staffCount = staffResult.count || 0;
      } catch (queryError) {
        return reply({ error: "Indicateurs administratifs indisponibles : " + (queryError instanceof Error ? queryError.message : String(queryError)) }, 500);
      }
      const girls = pupilRows.filter((row: any) => row.students?.gender === "female").length;
      const boys = pupilRows.filter((row: any) => row.students?.gender === "male").length;
      const roomStats = roomRows.map((room: any) => {
        const configured = !!room.seating_configured || Number(room.capacity || 0) > 0;
        const capacity = configured ? (room.seating_configured
          ? Math.max(0, Number(room.individual_seat_count || 0)) + Math.max(0, Number(room.bench_table_count || 0)) * Math.max(0, Number(room.seats_per_bench || 0))
          : Math.max(0, Number(room.capacity || 0))) : null;
        const enrolled = pupilRows.filter((row: any) => row.classroom_id === room.id).length;
        return { capacity: capacity && capacity > 0 ? capacity : null, enrolled, benches: Math.max(0, Number(room.bench_table_count || 0)), individualSeats: Math.max(0, Number(room.individual_seat_count || 0)) };
      });
      const knownRooms = roomStats.filter((room: any) => room.capacity !== null);
      const stock = (inventory || []).map((item: any) => ({ name: String(item.item_name || "Ressource"), unit: String(item.unit || "unité"), quantity: Math.max(0, Number(item.quantity_purchased || 0) - Number(item.quantity_sold || 0)) }));
      const resources = stock.filter((item: any) => !/biscuit/i.test(item.name) && item.quantity > 0).sort((a: any,b: any) => a.name.localeCompare(b.name, "fr"));
      return reply({
        success: true, role: actor.role, academic_year: year,
        classroom_count: roomRows.length, student_count: pupilRows.length,
        girls_count: girls, boys_count: boys, staff_count: Number(staffCount || 0),
        resource_count: resources.length, resources,
        configured_classroom_count: knownRooms.length,
        unconfigured_classroom_count: Math.max(0, roomRows.length - knownRooms.length),
        total_capacity: knownRooms.reduce((sum: number, room: any) => sum + room.capacity, 0),
        total_bench_tables: roomStats.reduce((sum: number, room: any) => sum + room.benches, 0),
        total_individual_seats: roomStats.reduce((sum: number, room: any) => sum + room.individualSeats, 0),
        available_places: knownRooms.reduce((sum: number, room: any) => sum + Math.max(0, room.capacity - room.enrolled), 0)
      });
    }

    if (action === "list-staff") {
      const { data: profiles, error } = await admin.from("profiles")
        .select("user_id,role,first_name,last_name,display_name,phone,gender,civility,avatar_url,created_at")
        .eq("school_id", schoolId).in("role", managedRoles).order("role").order("last_name");
      if (error) return reply({ error: "Liste du personnel indisponible : " + error.message }, 500);
      const staff = await Promise.all((profiles || []).map(async (p) => {
        const [{ data: authUser }, { data: assignments }, { data: roleRows }] = await Promise.all([
          admin.auth.admin.getUserById(p.user_id),
          admin.from("classroom_teachers").select("classroom_id,classrooms(name)").eq("teacher_user_id", p.user_id).eq("school_id", schoolId),
          admin.from("staff_assignments").select("assigned_at,position_title").eq("school_id", schoolId).eq("user_id", p.user_id).is("service_schedule_id", null).in("position_code", managedPositionCodes).eq("is_active", true).order("assigned_at", {ascending:false}).limit(1)
        ]);
        return { ...p, email: String(authUser?.user?.user_metadata?.contact_email || (authUser?.user?.email?.endsWith("@accounts.webschool241.invalid") ? "" : authUser?.user?.email) || ""), effective_date: roleRows?.[0]?.assigned_at || null, position_title: roleRows?.[0]?.position_title || roleTitles[p.role] || "", classrooms: (assignments || []).map((a: any) => ({ id: a.classroom_id, name: a.classrooms?.name || "" })) };
      }));
      return reply({ success: true, staff, can_manage_director: isFounder, manager_role: actor.role, manager_is_secretary: isSecretary });
    }

    if (action === "create-staff") {
      const role = String(body.role || "");
      const first = String(body.first_name || "").trim();
      const last = String(body.last_name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const phone = String(body.phone || "").trim();
      const normalizedPhone = phone.replace(/\D/g, "");
      const password = INITIAL_PASSWORD;
      const effectiveDate = String(body.effective_date || new Date().toISOString().slice(0,10));
      const classId = String(body.classroom_id || "");
      const requestedTitle = String(body.position_title || "").trim();
      const positionTitle = role === "school_staff" && allowedStaffTitles.includes(requestedTitle) ? requestedTitle : roleTitles[role];
      if (role === "school_staff" && requestedTitle && !allowedStaffTitles.includes(requestedTitle)) return reply({ error: "Fonction administrative non autorisée." }, 400);
      if (!validRoleForActor(role)) return reply({ error: "Vous ne pouvez pas attribuer ce poste." }, 403);
      if (!first || !last) return reply({ error: "Prénom et nom obligatoires." }, 400);
      if (normalizedPhone.length < 8) return reply({ error: "Le numéro de téléphone avec indicatif est obligatoire pour créer l’identifiant de connexion." }, 400);
      if (email && !/^\S+@\S+\.\S+$/.test(email)) return reply({ error: "Adresse e-mail de contact invalide." }, 400);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) return reply({ error: "Date de prise de poste invalide." }, 400);
      if (role === "teacher" && !classId) return reply({ error: "Choisissez une classe pour cet enseignant." }, 400);
      const { room, error: classError } = await validateClass(classId);
      if (classError) return reply({ error: classError }, 404);

      // Le téléphone est l'identifiant de connexion de tous les utilisateurs hors Webmaster.
      // L'e-mail reste une coordonnée facultative et ne sert jamais de clé Auth.
      const { data: phoneOwner, error: phoneLookupError } = await admin.from("profiles")
        .select("user_id,role,school_id,first_name,last_name,display_name,phone,must_change_password")
        .eq("phone_normalized", normalizedPhone).maybeSingle();
      if (phoneLookupError) return reply({ error: "Vérification du téléphone impossible : " + phoneLookupError.message }, 500);

      let uid = "";
      let reusedExistingAccount = false;
      let previousProfile: any = null;
      let createdNewAuthUser = false;

      if (phoneOwner) {
        // Rattacher un compte Webmaster déjà préparé mais resté sans établissement,
        // au lieu d'essayer de recréer son e-mail (déjà unique dans Auth).
        if (!isWebmaster || phoneOwner.school_id !== null || !managedRoles.includes(phoneOwner.role)) {
          return reply({ error: "Ce numéro possède déjà un compte Web School 241. Ouvre sa fiche pour gérer ce compte au lieu d'en créer un second." }, 409);
        }
        const { data: existingAuth, error: existingAuthError } = await admin.auth.admin.getUserById(phoneOwner.user_id);
        if (existingAuthError || !existingAuth?.user) return reply({ error: "Le compte existant associé à ce téléphone doit être vérifié avant son rattachement." }, 409);
        const existingEmail = String(existingAuth.user.email || "").toLowerCase();
        const existingContactEmail = String(existingAuth.user.user_metadata?.contact_email || "").toLowerCase();
        if (email && email !== existingEmail && email !== existingContactEmail) {
          return reply({ error: "Le téléphone correspond déjà à un compte dont l'adresse e-mail est différente. Vérifie la fiche existante avant de continuer." }, 409);
        }
        uid = phoneOwner.user_id;
        previousProfile = phoneOwner;
        reusedExistingAccount = true;
        const { error: profileUpdateError } = await admin.from("profiles").update({
          school_id: schoolId, role, first_name: first, last_name: last,
          display_name: first + " " + last, phone, must_change_password: true,
          updated_at: new Date().toISOString()
        }).eq("user_id", uid).is("school_id", null);
        if (profileUpdateError) return reply({ error: "Rattachement du compte existant impossible : " + profileUpdateError.message }, 500);
        if (email && email !== existingEmail) {
          const { error: metadataError } = await admin.auth.admin.updateUserById(uid, {
            user_metadata: { ...existingAuth.user.user_metadata, display_name: first + " " + last, contact_email: email }
          });
          if (metadataError) {
            await admin.from("profiles").update({ school_id: null, role: previousProfile.role, first_name: previousProfile.first_name, last_name: previousProfile.last_name, display_name: previousProfile.display_name, phone: previousProfile.phone, must_change_password: previousProfile.must_change_password }).eq("user_id", uid);
            return reply({ error: "Coordonnée e-mail non enregistrée : " + metadataError.message }, 500);
          }
        }
      } else {
        // Adresse technique privée et unique : l'utilisateur se connecte avec son téléphone.
        const loginEmail = "staff-" + crypto.randomUUID() + "@accounts.webschool241.invalid";
        const { data: created, error: createError } = await admin.auth.admin.createUser({
          email: loginEmail, password, email_confirm: true,
          user_metadata: { display_name: first + " " + last, ...(email ? { contact_email: email } : {}) }
        });
        if (createError || !created.user) return reply({ error: createError?.message || "Création du compte impossible." }, 400);
        uid = created.user.id;
        createdNewAuthUser = true;
        const { error: profileError } = await admin.from("profiles").insert({
          user_id: uid, school_id: schoolId, role, first_name: first, last_name: last,
          display_name: first + " " + last, phone, must_change_password: true
        });
        if (profileError) { await admin.auth.admin.deleteUser(uid); return reply({ error: "Profil non enregistré : " + profileError.message }, 500); }
      }

      try {
        await recordRole(uid, role, effectiveDate, positionTitle);
        if (role === "teacher") await syncClass(uid, role, classId);
      } catch (err) {
        if (createdNewAuthUser) {
          await admin.from("profiles").delete().eq("user_id", uid);
          await admin.auth.admin.deleteUser(uid);
        } else if (reusedExistingAccount && previousProfile) {
          await admin.from("profiles").update({
            school_id: previousProfile.school_id, role: previousProfile.role,
            first_name: previousProfile.first_name, last_name: previousProfile.last_name,
            display_name: previousProfile.display_name, phone: previousProfile.phone,
            must_change_password: previousProfile.must_change_password
          }).eq("user_id", uid);
        }
        return reply({ error: err instanceof Error ? err.message : "Affectation impossible." }, 500);
      }
      await notify(uid, "Votre poste dans l’établissement", "Vous avez été nommé(e) au poste de " + positionTitle + (room ? " et affecté(e) à la classe " + room.name : "") + ". Votre mot de passe devra être changé à la première connexion.");
      return reply({
        success: true,
        message: (reusedExistingAccount ? "Compte existant rattaché : " : "Compte créé : ") + first + " " + last + " — " + positionTitle + ".",
        login_identifier: phone, contact_email: email || null, reused_existing_account: reusedExistingAccount
      });
    }

    if (action === "update-staff" || action === "remove-staff" || action === "delete-staff") {
      const uid = String(body.user_id || "");
      if (!uid) return reply({ error: "Membre non précisé." }, 400);
      const { data: target, error: targetError } = await getTarget(uid);
      if (targetError || !target) return reply({ error: targetError }, 403);
      if (action === "remove-staff" || action === "delete-staff") {
        // Revoke all access to this school while preserving audit/history rows.
        const { error } = await admin.from("profiles").update({
          school_id: null, updated_at: new Date().toISOString()
        }).eq("user_id", uid).eq("school_id", schoolId);
        if (error) return reply({ error: "Retrait du poste impossible : " + error.message }, 500);
        await syncClass(uid, "former_staff", null);
        await admin.from("staff_assignments").update({ is_active: false, ended_at: new Date().toISOString() })
          .eq("school_id", schoolId).eq("user_id", uid).is("service_schedule_id", null).in("position_code", managedPositionCodes).eq("is_active", true);
        await notify(uid, "Fin de votre fonction", "Vos droits d’accès à cet établissement ont été retirés. Contactez la direction si vous pensez qu’il s’agit d’une erreur.");
        return reply({
          success: true,
          message: action === "delete-staff"
            ? "Fiche retirée du répertoire. L’identité de connexion et les historiques scolaires sont conservés."
            : "Tous les droits dans cet établissement ont été retirés. Le compte et les historiques sont conservés."
        });
      }
      const role = String(body.role || target.role);
      const first = String(body.first_name || target.first_name || "").trim();
      const last = String(body.last_name || target.last_name || "").trim();
      const phone = String(body.phone || "").trim();
      const effectiveDate = String(body.effective_date || new Date().toISOString().slice(0,10));
      const classId = String(body.classroom_id || "");
      const requestedTitle = String(body.position_title || "").trim();
      const { data: activeAssignment } = await admin.from("staff_assignments").select("position_title").eq("school_id", schoolId).eq("user_id", uid).is("service_schedule_id", null).in("position_code", managedPositionCodes).eq("is_active", true).order("assigned_at", {ascending:false}).limit(1).maybeSingle();
      const currentPositionTitle = activeAssignment?.position_title || roleTitles[target.role] || "";
      const positionTitle = role === "school_staff" && allowedStaffTitles.includes(requestedTitle) ? requestedTitle : (role === "school_staff" ? (currentPositionTitle || roleTitles[role]) : roleTitles[role]);
      if (role === "school_staff" && requestedTitle && !allowedStaffTitles.includes(requestedTitle)) return reply({ error: "Fonction administrative non autorisée." }, 400);
      if (!validRoleForActor(role)) return reply({ error: "Vous ne pouvez pas attribuer ce poste." }, 403);
      if (!first || !last || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) return reply({ error: "Nom et date de prise de poste obligatoires." }, 400);
      if (role === "teacher" && !classId) return reply({ error: "Choisissez une classe pour cet enseignant." }, 400);
      const { room, error: classError } = await validateClass(classId);
      if (classError) return reply({ error: classError }, 404);
      const { error } = await admin.from("profiles").update({
        role, first_name: first, last_name: last, display_name: first + " " + last,
        phone: phone || null, updated_at: new Date().toISOString()
      }).eq("user_id", uid).eq("school_id", schoolId);
      if (error) return reply({ error: "Modification impossible : " + error.message }, 500);
      try {
        if (role !== target.role || positionTitle !== currentPositionTitle) await recordRole(uid, role, effectiveDate, positionTitle);
        await syncClass(uid, role, role === "teacher" ? classId : null);
      } catch (err) {
        return reply({ error: err instanceof Error ? err.message : "Mise à jour partielle." }, 500);
      }
      await notify(uid, "Modification de votre fonction", "Votre poste est maintenant : " + positionTitle + (room && role === "teacher" ? " — classe " + room.name : "") + ".");
      return reply({ success: true, message: "Informations et responsabilités mises à jour." });
    }

    if (action === "set-student-status") {
      if (!canManageStudentRecords) return reply({ error: "Vous ne pouvez pas modifier le statut de cet élève." }, 403);
      const enrollmentId = String(body.enrollment_id || "");
      const nextStatus = String(body.status || "");
      if (!enrollmentId || !["active","suspended"].includes(nextStatus)) return reply({ error: "Inscription ou statut invalide." }, 400);
      if (isSecretary && nextStatus !== "suspended") return reply({ error: "La réactivation est réservée au fondateur ou au directeur." }, 403);
      const { data: enrollment, error: enrollmentError } = await admin.from("student_enrollments")
        .select("id,student_id,status").eq("id", enrollmentId).eq("school_id", schoolId).maybeSingle();
      if (enrollmentError || !enrollment) return reply({ error: "Inscription introuvable dans votre établissement." }, 404);
      if (!["active","suspended"].includes(enrollment.status)) return reply({ error: "Cette inscription n’est plus modifiable." }, 409);
      if (enrollment.status === nextStatus) return reply({ success: true, status: nextStatus, message: nextStatus === "suspended" ? "Élève déjà suspendu." : "Élève déjà actif." });
      const { error: updateError } = await admin.from("student_enrollments").update({ status: nextStatus })
        .eq("id", enrollmentId).eq("school_id", schoolId);
      if (updateError) return reply({ error: "Mise à jour du statut impossible : " + updateError.message }, 500);
      return reply({ success: true, status: nextStatus, message: nextStatus === "suspended" ? "Inscription de l’élève suspendue." : "Inscription de l’élève réactivée." });
    }

    if (action === "search-parents") {
      if (!canManageStudentRecords) return reply({ error: "Recherche réservée aux responsables autorisés." }, 403);
      const query = String(body.query || "").replace(/[,%()]/g, " ").trim();
      if (query.length < 2) return reply({ success: true, parents: [] });
      const pattern = "%" + query.replace(/[%_]/g, "") + "%";
      const { data: parents, error } = await admin.from("profiles")
        .select("user_id,first_name,last_name,display_name,phone")
        .eq("role", "parent")
        .or("first_name.ilike." + pattern + ",last_name.ilike." + pattern + ",display_name.ilike." + pattern)
        .order("last_name").order("first_name").limit(20);
      if (error) return reply({ error: "Recherche des parents impossible : " + error.message }, 500);
      return reply({ success: true, parents: (parents || []).map((p: any) => ({
        user_id: p.user_id, first_name: p.first_name, last_name: p.last_name,
        display_name: p.display_name,
        phone_masked: p.phone ? "••••" + String(p.phone).replace(/\D/g, "").slice(-4) : "non renseigné"
      })) });
    }

    if (action === "create-student") {
      if (!canManageStudentRecords) return reply({ error: "Vous ne pouvez pas inscrire un élève dans cet établissement." }, 403);
      const classId = String(body.classroom_id || "");
      const first = String(body.first_name || "").trim();
      const last = String(body.last_name || "").trim();
      const birth = body.birth_date ? String(body.birth_date) : null;
      const gender = ["male","female","other","undisclosed"].includes(String(body.gender || "")) ? String(body.gender) : null;
      const parentMode = String(body.parent_mode || "new");
      const relationship = ["parent","mother","father","guardian"].includes(String(body.parent_relationship || "")) ? String(body.parent_relationship) : "parent";
      if (!classId) return reply({ error: "Choisissez une classe." }, 400);
      if (!first || !last) return reply({ error: "Prénom et nom de l’élève obligatoires." }, 400);
      if (birth && !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return reply({ error: "Date de naissance invalide." }, 400);
      if (!["new","existing"].includes(parentMode)) return reply({ error: "Choisissez un parent ancien ou nouveau." }, 400);

      let parentUserId = String(body.parent_user_id || "");
      let createdParent: any = null;
      let parentLoginIdentifier = "";
      let temporaryPassword = "";
      if (parentMode === "existing") {
        if (!parentUserId) return reply({ error: "Sélectionnez un compte parent existant." }, 400);
        const { data: parent, error: parentError } = await admin.from("profiles")
          .select("user_id,role").eq("user_id", parentUserId).eq("role", "parent").maybeSingle();
        if (parentError || !parent) return reply({ error: "Compte parent introuvable. Relancez la recherche." }, 404);
      } else {
        const parentFirst = String(body.parent_first_name || "").trim();
        const parentLast = String(body.parent_last_name || "").trim();
        const parentPhone = String(body.parent_phone || "").trim();
        const parentEmail = String(body.parent_email || "").trim().toLowerCase();
        const normalizedPhone = parentPhone.replace(/\D/g, "");
        if (!parentFirst || !parentLast || normalizedPhone.length < 8) return reply({ error: "Prénom, nom et téléphone valide du nouveau parent obligatoires." }, 400);
        const { data: phoneOwner } = await admin.from("profiles").select("user_id,role").eq("phone_normalized", normalizedPhone).maybeSingle();
        if (phoneOwner) return reply({ error: "Ce numéro possède déjà un compte. Choisissez « Ancien parent » et recherchez son nom." }, 409);
        if (parentEmail && !/^\S+@\S+\\.\S+$/.test(parentEmail)) return reply({ error: "Adresse e-mail du parent invalide." }, 400);
        const email = parentEmail || ("parent." + normalizedPhone + "@accounts.webschool241.invalid");
        temporaryPassword = INITIAL_PASSWORD;
        const { data: created, error: createError } = await admin.auth.admin.createUser({
          email, password: temporaryPassword, email_confirm: true,
          user_metadata: { display_name: parentFirst + " " + parentLast }
        });
        if (createError || !created.user) return reply({ error: "Création du compte parent impossible : " + (createError?.message || "erreur inconnue") }, 409);
        createdParent = created.user;
        parentUserId = created.user.id;
        const { error: profileError } = await admin.from("profiles").insert({
          user_id: parentUserId, role: "parent", school_id: null,
          first_name: parentFirst, last_name: parentLast,
          display_name: parentFirst + " " + parentLast, phone: parentPhone,
          phone_normalized: normalizedPhone, must_change_password: true
        });
        if (profileError) {
          await admin.auth.admin.deleteUser(parentUserId);
          return reply({ error: "Compte parent créé mais profil non enregistré : " + profileError.message }, 500);
        }
        parentLoginIdentifier = parentPhone;
      }

      const cleanupNewParent = async () => {
        if (createdParent?.id) {
          await admin.from("profiles").delete().eq("user_id", createdParent.id);
          await admin.auth.admin.deleteUser(createdParent.id);
        }
      };
      const { data: enrolled, error: enrollmentError } = await admin.rpc("ws241_create_student_enrollment", {
        p_school_id: schoolId, p_classroom_id: classId, p_academic_year: academicYear(),
        p_first_name: first, p_last_name: last, p_birth_date: birth, p_gender: gender
      });
      if (enrollmentError || !enrolled?.length) {
        await cleanupNewParent();
        return reply({ error: enrollmentError?.message || "Inscription impossible." }, 409);
      }
      const student = enrolled[0];
      const { error: guardianError } = await admin.from("student_guardians").insert({
        student_id: student.student_id, parent_user_id: parentUserId,
        school_id: schoolId, relationship, is_active: true, created_by: actor.user_id
      });
      if (guardianError) {
        await admin.from("student_enrollments").delete().eq("student_id", student.student_id).eq("school_id", schoolId);
        await admin.from("students").delete().eq("id", student.student_id);
        await cleanupNewParent();
        return reply({ error: "L’élève n’a pas été rattaché au parent : " + guardianError.message }, 500);
      }
      return reply({
        success: true, student_number: student.student_number,
        message: "Élève inscrit dans la classe " + student.classroom_name + " et rattaché au compte parent.",
        enrolled_count: student.enrolled_count, capacity: student.capacity,
        parent_account_created: parentMode === "new",
        parent_login_identifier: parentLoginIdentifier,
        parent_temporary_password: temporaryPassword || null
      });
    }

    return reply({ error: "Action inconnue." }, 400);
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Erreur inattendue." }, 500);
  }
});

function academicYear() {
  const now = new Date();
  const year = now.getFullYear();
  const start = now.getMonth() >= 9 ? year : year - 1;
  return start + "-" + (start + 1);
}
