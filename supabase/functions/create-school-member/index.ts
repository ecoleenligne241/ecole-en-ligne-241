import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const roleTitles: Record<string,string> = {
  school_director: "Directeur d’établissement",
  school_staff: "Personnel administratif",
  teacher: "Enseignant",
};
const managedRoles = ["school_director","school_staff","teacher"];
const positionCodeFor = (role: string, title: string) => {
  if (role === "school_director") return "DIR";
  if (role === "teacher") return "ENS";
  const normalized = String(title || "Personnel").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z]/g, "");
  return (normalized.slice(0, 5).padEnd(2, "X")).slice(0, 5);
};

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
    const action = String(body.action || "");
    const canManageStudentRecords = isFounder || isDirector || isSecretary;
    if (!canManageStaff && !(isSecretary && ["create-student","set-student-status","list-students"].includes(action))) {
      return reply({ error: "Cette fonction est réservée au Webmaster, à la fondatrice ou au directeur de l’établissement." }, 403);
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
        .eq("is_active", true);
      const { error } = await admin.from("staff_assignments").insert({
        school_id: schoolId, user_id: uid, position_code: positionCodeFor(role, role === "school_staff" && customTitle ? customTitle : roleTitles[role]),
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

    if (action === "list-staff") {
      const { data: profiles, error } = await admin.from("profiles")
        .select("user_id,role,first_name,last_name,display_name,phone,gender,civility,avatar_url,created_at")
        .eq("school_id", schoolId).in("role", managedRoles).order("role").order("last_name");
      if (error) return reply({ error: "Liste du personnel indisponible : " + error.message }, 500);
      const staff = await Promise.all((profiles || []).map(async (p) => {
        const [{ data: authUser }, { data: assignments }, { data: roleRows }] = await Promise.all([
          admin.auth.admin.getUserById(p.user_id),
          admin.from("classroom_teachers").select("classroom_id,classrooms(name)").eq("teacher_user_id", p.user_id).eq("school_id", schoolId),
          admin.from("staff_assignments").select("assigned_at,position_title").eq("school_id", schoolId).eq("user_id", p.user_id).is("service_schedule_id", null).eq("is_active", true).order("assigned_at", {ascending:false}).limit(1)
        ]);
        return { ...p, email: authUser?.user?.email || "", effective_date: roleRows?.[0]?.assigned_at || null, position_title: roleRows?.[0]?.position_title || roleTitles[p.role] || "", classrooms: (assignments || []).map((a: any) => ({ id: a.classroom_id, name: a.classrooms?.name || "" })) };
      }));
      return reply({ success: true, staff, can_manage_director: isFounder, manager_role: actor.role, manager_is_secretary: isSecretary });
    }

    if (action === "create-staff") {
      const role = String(body.role || "");
      const first = String(body.first_name || "").trim();
      const last = String(body.last_name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const phone = String(body.phone || "").trim();
      const password = String(body.password || "");
      const effectiveDate = String(body.effective_date || new Date().toISOString().slice(0,10));
      const classId = String(body.classroom_id || "");
      const requestedTitle = String(body.position_title || "").trim();
      const positionTitle = role === "school_staff" ? requestedTitle : roleTitles[role];
      if (role === "school_staff" && (!requestedTitle || requestedTitle.length > 80)) return reply({ error: "Précisez un intitulé de poste (80 caractères maximum) pour « Autre » ou le personnel administratif." }, 400);
      if (!validRoleForActor(role)) return reply({ error: "Vous ne pouvez pas attribuer ce poste." }, 403);
      if (!first || !last || !/^\S+@\S+\.\S+$/.test(email) || password.length < 12) return reply({ error: "Prénom, nom, e-mail valide et mot de passe de 12 caractères minimum obligatoires." }, 400);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) return reply({ error: "Date de prise de poste invalide." }, 400);
      if (role === "teacher" && !classId) return reply({ error: "Choisissez une classe pour cet enseignant." }, 400);
      const { room, error: classError } = await validateClass(classId);
      if (classError) return reply({ error: classError }, 404);
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { display_name: first + " " + last }
      });
      if (createError || !created.user) return reply({ error: createError?.message || "Création du compte impossible." }, 400);
      const uid = created.user.id;
      const { error: profileError } = await admin.from("profiles").insert({
        user_id: uid, school_id: schoolId, role, first_name: first, last_name: last,
        display_name: first + " " + last, phone: phone || null, must_change_password: true
      });
      if (profileError) { await admin.auth.admin.deleteUser(uid); return reply({ error: "Profil non enregistré : " + profileError.message }, 500); }
      try {
        await recordRole(uid, role, effectiveDate, positionTitle);
        if (role === "teacher") await syncClass(uid, role, classId);
      } catch (err) {
        await admin.from("profiles").delete().eq("user_id", uid);
        await admin.auth.admin.deleteUser(uid);
        return reply({ error: err instanceof Error ? err.message : "Affectation impossible." }, 500);
      }
      await notify(uid, "Votre poste dans l’établissement", "Vous avez été nommé(e) au poste de " + positionTitle + (room ? " et affecté(e) à la classe " + room.name : "") + ". Votre mot de passe devra être changé à la première connexion.");
      return reply({ success: true, message: "Compte créé : " + first + " " + last + " — " + positionTitle + ".", email });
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
          .eq("school_id", schoolId).eq("user_id", uid).is("service_schedule_id", null).eq("is_active", true);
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
      const { data: activeAssignment } = await admin.from("staff_assignments").select("position_title").eq("school_id", schoolId).eq("user_id", uid).is("service_schedule_id", null).eq("is_active", true).order("assigned_at", {ascending:false}).limit(1).maybeSingle();
      const currentPositionTitle = activeAssignment?.position_title || roleTitles[target.role] || "";
      const positionTitle = role === "school_staff" ? (requestedTitle || currentPositionTitle || roleTitles[role]) : roleTitles[role];
      if (role === "school_staff" && positionTitle.length > 80) return reply({ error: "Intitulé de poste trop long." }, 400);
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

    if (action === "list-students") {
      if (!canManageStudentRecords) return reply({ error: "Accès refusé." }, 403);
      const { data: enrollments, error } = await admin.from("student_enrollments")
        .select("id,student_id,classroom_id,academic_year,status,enrolled_at,students(first_name,last_name,student_number,birth_date,gender),classrooms(name)")
        .eq("school_id", schoolId).eq("academic_year", academicYear())
        .in("status", ["active","suspended"]).order("enrolled_at", { ascending: false });
      if (error) return reply({ error: "Liste des élèves indisponible : " + error.message }, 500);
      const rows = await Promise.all((enrollments || []).map(async (e: any) => {
        const { data: guardian } = await admin.from("student_guardians")
          .select("relationship,parent_user_id").eq("student_id", e.student_id).eq("school_id", schoolId).eq("is_active", true).limit(1).maybeSingle();
        let parent: any = null;
        if (guardian?.parent_user_id) {
          const { data } = await admin.from("profiles").select("first_name,last_name,phone").eq("user_id", guardian.parent_user_id).maybeSingle();
          parent = data;
        }
        return { ...e, parent, relationship: guardian?.relationship || "parent" };
      }));
      return reply({ success: true, students: rows, manager_role: actor.role, manager_is_secretary: isSecretary });
    }

    if (action === "assign-staff") {
      if (!isFounder && !isDirector) return reply({ error: "Affectation réservée à la fondatrice ou au directeur." }, 403);
      const uid = String(body.user_id || "");
      const classId = String(body.classroom_id || "");
      if (!uid || !classId) return reply({ error: "Sélectionnez un membre et une classe." }, 400);
      const { data: target } = await admin.from("profiles").select("user_id,role,school_id").eq("user_id", uid).eq("school_id", schoolId).maybeSingle();
      if (!target || !["school_staff","teacher"].includes(target.role)) return reply({ error: "Membre introuvable ou non affectable à une classe." }, 404);
      const { room, error: classError } = await validateClass(classId);
      if (classError || !room) return reply({ error: classError || "Classe introuvable." }, 404);
      await syncClass(uid, "teacher", classId);
      return reply({ success: true, message: "Affectation à la classe " + room.name + " enregistrée." });
    }

    if (action === "remove-student") {
      if (!isFounder && !isDirector) return reply({ error: "Seule la fondatrice ou le directeur peut retirer un élève." }, 403);
      const enrollmentId = String(body.enrollment_id || "");
      if (!enrollmentId) return reply({ error: "Inscription non précisée." }, 400);
      const { data: enrollment, error } = await admin.from("student_enrollments").select("id,status")
        .eq("id", enrollmentId).eq("school_id", schoolId).maybeSingle();
      if (error || !enrollment) return reply({ error: "Inscription introuvable dans votre établissement." }, 404);
      if (["withdrawn","transferred","completed"].includes(enrollment.status)) return reply({ error: "Cette inscription est déjà clôturée." }, 409);
      const { error: updateError } = await admin.from("student_enrollments").update({ status: "withdrawn" })
        .eq("id", enrollmentId).eq("school_id", schoolId);
      if (updateError) return reply({ error: "Retrait de l’élève impossible : " + updateError.message }, 500);
      return reply({ success: true, message: "Élève retiré de l’établissement. Son dossier et son historique sont conservés." });
    }

    if (action === "create-classroom") {
      if (!isFounder && !isDirector) return reply({ error: "Seule la fondatrice ou le directeur peut créer une classe." }, 403);
      const name = String(body.name || "").trim();
      const gradeLevel = String(body.grade_level || "").trim();
      const capacity = Math.max(1, Math.min(200, Number(body.capacity || 30)));
      if (!name || name.length > 100) return reply({ error: "Le nom de la classe est obligatoire (100 caractères maximum)." }, 400);
      const { data: existing } = await admin.from("classrooms").select("id").eq("school_id", schoolId).ilike("name", name).maybeSingle();
      if (existing) return reply({ error: "Une classe portant ce nom existe déjà dans votre établissement." }, 409);
      const { data: classroom, error } = await admin.from("classrooms").insert({
        school_id: schoolId, name, grade_level: gradeLevel || null, capacity,
        individual_seat_count: capacity, is_demo: false
      }).select("id,name,grade_level,capacity").single();
      if (error || !classroom) return reply({ error: "Création de la classe impossible : " + (error?.message || "erreur inconnue") }, 500);
      return reply({ success: true, classroom, message: "Classe « " + name + " » créée." });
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

    if (action === "create-student") {
      if (!canManageStudentRecords) return reply({ error: "Vous ne pouvez pas inscrire un élève dans cet établissement." }, 403);
      const classId = String(body.classroom_id || "");
      if (!classId) return reply({ error: "Choisissez une classe." }, 400);
      const { data: room, error: roomError } = await admin.from("classrooms").select("id,name,capacity,school_id").eq("id", classId).eq("school_id", schoolId).single();
      if (roomError || !room) return reply({ error: "Classe introuvable dans votre établissement." }, 404);
      const first = String(body.first_name || "").trim();
      const last = String(body.last_name || "").trim();
      const birth = body.birth_date ? String(body.birth_date) : null;
      const gender = ["male","female","other","undisclosed"].includes(String(body.gender || "")) ? String(body.gender) : null;
      const parentFirst = String(body.parent_first_name || "").trim();
      const parentLast = String(body.parent_last_name || "").trim();
      const parentPhone = String(body.parent_phone || "").trim();
      const parentDigits = parentPhone.replace(/\\D/g, "");
      const parentEmail = String(body.parent_email || "").trim().toLowerCase();
      const relationship = String(body.parent_relationship || "parent").trim().slice(0, 40) || "parent";
      if (!first || !last) return reply({ error: "Prénom et nom de l’élève obligatoires." }, 400);
      if (!parentFirst || !parentLast || parentDigits.length < 8 || parentDigits.length > 15) {
        return reply({ error: "Renseignez le prénom, le nom et un numéro de téléphone valide du parent. Son compte Parent.E sera créé automatiquement." }, 400);
      }
      if (parentEmail && !/^\\S+@\\S+\\.\\S+$/.test(parentEmail)) return reply({ error: "Adresse e-mail du parent invalide." }, 400);
      const { count, error: countError } = await admin.from("student_enrollments").select("id", { count: "exact", head: true }).eq("classroom_id", classId).eq("school_id", schoolId).eq("academic_year", academicYear()).eq("status", "active");
      if (countError) return reply({ error: "Vérification des places impossible : " + countError.message }, 500);
      if (Number(count || 0) >= Number(room.capacity || 0)) return reply({ error: "Cette classe est complète. Choisissez une autre classe." }, 409);

      let parentUserId: string | null = null;
      let parentPassword: string | null = null;
      let createdParent = false;
      const { data: existingParent, error: parentLookupError } = await admin.from("profiles")
        .select("user_id,role,phone_normalized").eq("phone_normalized", parentDigits).maybeSingle();
      if (parentLookupError) return reply({ error: "Vérification du compte parent impossible : " + parentLookupError.message }, 500);
      if (existingParent) {
        if (existingParent.role !== "parent") return reply({ error: "Ce numéro est déjà associé à un compte qui n’est pas un compte Parent.E. Vérifiez les coordonnées." }, 409);
        parentUserId = existingParent.user_id;
      } else {
        const generatedEmail = parentEmail || ("parent-" + parentDigits + "@parents.webschool241.local");
        const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
        parentPassword = Array.from(crypto.getRandomValues(new Uint8Array(18))).map(x => alphabet[x % alphabet.length]).join("");
        const { data: created, error: authCreateError } = await admin.auth.admin.createUser({
          email: generatedEmail, password: parentPassword, email_confirm: true,
          user_metadata: { display_name: parentFirst + " " + parentLast }
        });
        if (authCreateError || !created.user) return reply({ error: "Création du compte Parent.E impossible : " + (authCreateError?.message || "erreur inconnue") }, 400);
        parentUserId = created.user.id;
        createdParent = true;
        const { error: profileError } = await admin.from("profiles").insert({
          user_id: parentUserId, role: "parent", school_id: null,
          first_name: parentFirst, last_name: parentLast, display_name: parentFirst + " " + parentLast,
          phone: parentPhone, phone_normalized: parentDigits, must_change_password: true
        });
        if (profileError) {
          await admin.auth.admin.deleteUser(parentUserId);
          return reply({ error: "Profil Parent.E non enregistré : " + profileError.message }, 500);
        }
      }

      const { data: student, error: studentError } = await admin.from("students")
        .insert({ first_name: first, last_name: last, birth_date: birth, gender })
        .select("id,student_number").single();
      if (studentError || !student) {
        if (createdParent && parentUserId) { await admin.from("profiles").delete().eq("user_id", parentUserId); await admin.auth.admin.deleteUser(parentUserId); }
        return reply({ error: "Inscription de l’élève impossible : " + (studentError?.message || "erreur inconnue") }, 500);
      }
      const { error: enrollmentError } = await admin.from("student_enrollments").insert({
        student_id: student.id, school_id: schoolId, classroom_id: classId,
        academic_year: academicYear(), status: "active"
      });
      if (enrollmentError) {
        await admin.from("students").delete().eq("id", student.id);
        if (createdParent && parentUserId) { await admin.from("profiles").delete().eq("user_id", parentUserId); await admin.auth.admin.deleteUser(parentUserId); }
        return reply({ error: "Affectation en classe impossible : " + enrollmentError.message }, 500);
      }
      const { error: guardianError } = await admin.from("student_guardians").insert({
        student_id: student.id, school_id: schoolId, parent_user_id: parentUserId,
        relationship, created_by: actor.user_id, is_active: true
      });
      if (guardianError) {
        await admin.from("student_enrollments").delete().eq("student_id", student.id).eq("school_id", schoolId);
        await admin.from("students").delete().eq("id", student.id);
        if (createdParent && parentUserId) { await admin.from("profiles").delete().eq("user_id", parentUserId); await admin.auth.admin.deleteUser(parentUserId); }
        return reply({ error: "Lien Parent.E–élève impossible : " + guardianError.message }, 500);
      }
      return reply({
        success: true, student_number: student.student_number,
        parent_account_created: createdParent,
        parent_login_identifier: parentPhone,
        parent_temporary_password: parentPassword,
        message: "Élève inscrit dans la classe " + room.name + ". " + (createdParent ? "Compte Parent.E créé automatiquement." : "Parent.E déjà existant : enfant rattaché à son compte.")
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
  const start = now.getMonth() >= 8 ? year : year - 1;
  return start + "-" + (start + 1);
}
