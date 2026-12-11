create or replace function private.delete_school_permanently(
  p_school_id uuid,
  p_actor_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_school public.schools%rowtype;
  v_student_ids uuid[] := array[]::uuid[];
  v_students_deleted integer := 0;
begin
  if p_school_id is null or p_actor_id is null then
    raise exception 'Identifiants de suppression manquants.';
  end if;
  if not exists (
    select 1 from public.profiles
    where user_id = p_actor_id and role = 'webmaster_admin' and school_id is null
  ) then
    raise exception 'Suppression réservée au Webmaster global.';
  end if;
  select * into v_school from public.schools where id = p_school_id for update;
  if not found then raise exception 'Établissement introuvable ou déjà supprimé.'; end if;

  select coalesce(array_agg(distinct student_id), array[]::uuid[])
    into v_student_ids
  from public.student_enrollments where school_id = p_school_id;

  delete from public.classroom_teachers where school_id = p_school_id;
  delete from public.student_enrollments where school_id = p_school_id;
  delete from public.canteen_orders where school_id = p_school_id;
  delete from public.canteen_menus where school_id = p_school_id;
  delete from public.staff_assignments where school_id = p_school_id;
  delete from public.platform_payments where school_id = p_school_id;

  update public.profiles set school_id = null, updated_at = now()
   where school_id = p_school_id and role <> 'webmaster_admin';

  delete from public.classrooms where school_id = p_school_id;
  delete from public.schools where id = p_school_id;

  if cardinality(v_student_ids) > 0 then
    delete from public.students st
    where st.id = any(v_student_ids)
      and not exists (select 1 from public.student_enrollments se where se.student_id = st.id)
      and not exists (select 1 from public.attendance_records ar where ar.student_id = st.id)
      and not exists (select 1 from public.attendance_history ah where ah.student_id = st.id)
      and not exists (select 1 from public.canteen_orders co where co.student_id = st.id)
      and not exists (select 1 from public.student_appreciations sa where sa.student_id = st.id)
      and not exists (select 1 from public.student_grades sg where sg.student_id = st.id)
      and not exists (select 1 from public.student_guardians sg where sg.student_id = st.id);
    get diagnostics v_students_deleted = row_count;
  end if;

  return jsonb_build_object(
    'success', true, 'school_id', p_school_id, 'school_name', v_school.name,
    'school_code', v_school.school_code, 'deleted_student_records', v_students_deleted,
    'preserved_auth_accounts', true
  );
end;
$function$;

revoke all on function private.delete_school_permanently(uuid, uuid) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.delete_school_permanently(uuid, uuid) to service_role;

create or replace function public.webmaster_delete_school_permanently(
  p_school_id uuid,
  p_actor_id uuid
) returns jsonb
language sql
security invoker
set search_path = pg_catalog, public, private
as $wrapper$
  select private.delete_school_permanently(p_school_id, p_actor_id);
$wrapper$;

revoke all on function public.webmaster_delete_school_permanently(uuid, uuid) from public, anon, authenticated;
grant execute on function public.webmaster_delete_school_permanently(uuid, uuid) to service_role;
