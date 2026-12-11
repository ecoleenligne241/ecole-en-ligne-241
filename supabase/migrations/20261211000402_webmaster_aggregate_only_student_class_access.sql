-- Webmaster receives platform-wide counts only, never individual student or classroom rows.
create or replace function public.webmaster_platform_totals(p_academic_year text)
returns table(establishment_count bigint, classroom_count bigint, student_count bigint)
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if not private.is_webmaster_admin() then
    raise exception 'Accès réservé au Webmaster.' using errcode = '42501';
  end if;
  return query
  select
    (select count(*) from public.schools s where s.deleted_at is null),
    (select count(*) from public.classrooms c join public.schools s on s.id = c.school_id where s.deleted_at is null),
    (select count(distinct e.student_id)
       from public.student_enrollments e
       join public.schools s on s.id = e.school_id
      where s.deleted_at is null and e.status = 'active' and e.academic_year = p_academic_year);
end;
$$;
revoke all on function public.webmaster_platform_totals(text) from public;
grant execute on function public.webmaster_platform_totals(text) to authenticated;

drop policy if exists classrooms_manage_by_school_admin on public.classrooms;
create policy classrooms_manage_by_school_admin on public.classrooms for all to authenticated
using (exists (select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=classrooms.school_id and p.role in ('school_founder','school_director','school_staff')))
with check (exists (select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=classrooms.school_id and p.role in ('school_founder','school_director','school_staff')));

drop policy if exists classrooms_read_by_school_role on public.classrooms;
create policy classrooms_read_by_school_role on public.classrooms for select to authenticated
using (
 exists (select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=classrooms.school_id and p.role in ('school_founder','school_director','school_staff'))
 or exists (select 1 from public.classroom_teachers ct where ct.classroom_id=classrooms.id and ct.teacher_user_id=(select auth.uid()))
);

drop policy if exists enrollments_insert_by_school_admin on public.student_enrollments;
create policy enrollments_insert_by_school_admin on public.student_enrollments for insert to authenticated
with check (exists (select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=student_enrollments.school_id and p.role in ('school_founder','school_director','school_staff')));

drop policy if exists enrollments_read_by_school_or_assigned_teacher on public.student_enrollments;
create policy enrollments_read_by_school_or_assigned_teacher on public.student_enrollments for select to authenticated
using (
 exists (select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=student_enrollments.school_id and p.role in ('school_founder','school_director','school_staff'))
 or exists (select 1 from public.classroom_teachers ct where ct.classroom_id=student_enrollments.classroom_id and ct.teacher_user_id=(select auth.uid()))
 or exists (select 1 from public.student_guardians g where g.student_id=student_enrollments.student_id and g.parent_user_id=(select auth.uid()) and g.school_id=student_enrollments.school_id and g.is_active=true)
);

drop policy if exists enrollments_update_by_school_admin on public.student_enrollments;
create policy enrollments_update_by_school_admin on public.student_enrollments for update to authenticated
using (exists (select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=student_enrollments.school_id and p.role in ('school_founder','school_director','school_staff')))
with check (exists (select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.school_id=student_enrollments.school_id and p.role in ('school_founder','school_director','school_staff')));

drop policy if exists students_read_by_enrollment_scope on public.students;
create policy students_read_by_enrollment_scope on public.students for select to authenticated
using (
 exists (select 1 from public.student_enrollments e join public.profiles p on p.school_id=e.school_id where e.student_id=students.id and p.user_id=(select auth.uid()) and p.role in ('school_founder','school_director','school_staff'))
 or exists (select 1 from public.student_enrollments e join public.classroom_teachers ct on ct.classroom_id=e.classroom_id where e.student_id=students.id and ct.teacher_user_id=(select auth.uid()))
 or exists (select 1 from public.student_guardians g where g.student_id=students.id and g.parent_user_id=(select auth.uid()) and g.is_active=true)
);

drop policy if exists students_update_by_school_admin on public.students;
create policy students_update_by_school_admin on public.students for update to authenticated
using (exists (select 1 from public.student_enrollments e join public.profiles p on p.school_id=e.school_id where e.student_id=students.id and p.user_id=(select auth.uid()) and p.role in ('school_founder','school_director','school_staff')))
with check (exists (select 1 from public.student_enrollments e join public.profiles p on p.school_id=e.school_id where e.student_id=students.id and p.user_id=(select auth.uid()) and p.role in ('school_founder','school_director','school_staff')));
