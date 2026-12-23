-- Web School 241: teacher workspaces are limited to assigned classes,
-- enrolled pupils in those classes, and the parents linked to those pupils.
-- School leadership keeps its existing school-wide access; Webmaster remains global.

create or replace function private.ws241_teacher_can_view_parent_profile(p_parent_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles actor
    join public.student_guardians g
      on g.school_id = actor.school_id
     and g.parent_user_id = p_parent_user_id
     and g.is_active is true
    join public.student_enrollments e
      on e.student_id = g.student_id
     and e.school_id = g.school_id
    join public.classroom_teachers ct
      on ct.classroom_id = e.classroom_id
     and ct.school_id = e.school_id
    where actor.user_id = (select auth.uid())
      and actor.role = 'teacher'
      and e.status in ('active', 'suspended')
      and ct.teacher_user_id = (select auth.uid())
  )
$$;

revoke all on function private.ws241_teacher_can_view_parent_profile(uuid) from public, anon;
grant execute on function private.ws241_teacher_can_view_parent_profile(uuid) to authenticated;

create or replace function private.ws241_is_current_user_teacher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $ws241$
  select exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'teacher'
  )
$ws241$;

revoke all on function private.ws241_is_current_user_teacher() from public, anon;
grant execute on function private.ws241_is_current_user_teacher() to authenticated;

create or replace function private.ws241_teacher_has_student(p_student_id uuid, p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $ws241$
  select exists (
    select 1
    from public.profiles actor
    join public.student_enrollments e
      on e.school_id = actor.school_id
     and e.student_id = p_student_id
     and e.school_id = p_school_id
    join public.classroom_teachers ct
      on ct.classroom_id = e.classroom_id
     and ct.school_id = e.school_id
    where actor.user_id = (select auth.uid())
      and actor.role = 'teacher'
      and e.status in ('active', 'suspended')
      and ct.teacher_user_id = (select auth.uid())
  )
$ws241$;

revoke all on function private.ws241_teacher_has_student(uuid, uuid) from public, anon;
grant execute on function private.ws241_teacher_has_student(uuid, uuid) to authenticated;

-- Teachers may read guardian links only for pupils enrolled in a class
-- explicitly assigned to that teacher.
drop policy if exists student_guardians_read_assigned_teacher on public.student_guardians;
create policy student_guardians_read_assigned_teacher
on public.student_guardians
for select
to authenticated
using (
  is_active is true
  and (select private.ws241_teacher_has_student(student_guardians.student_id,student_guardians.school_id))
);

-- Replace the former same-school-wide profile read rule. A teacher can now
-- read only their own profile and the parent profiles linked to their assigned pupils.
-- Other same-school roles retain the previous same-school visibility.
drop policy if exists profiles_read_self_or_webmaster on public.profiles;
create policy profiles_read_role_scoped
on public.profiles
for select
to authenticated
using (
  user_id = (select auth.uid())
  or (select private.is_webmaster_admin())
  or (
    school_id = (select private.current_user_school_id())
    and not (select private.ws241_is_current_user_teacher())
  )
  or (
    role = 'parent'
    and (select private.ws241_teacher_can_view_parent_profile(user_id))
  )
);

comment on policy student_guardians_read_assigned_teacher on public.student_guardians
is 'Teachers can read only parent links for pupils in their assigned classes.';
comment on policy profiles_read_role_scoped on public.profiles
is 'Teachers can read their own profile and linked parents of assigned pupils; school admins retain same-school profile access.';
