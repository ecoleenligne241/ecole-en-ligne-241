-- Web School 241: teacher workspaces are limited to assigned classes,
-- enrolled pupils in those classes, and the parents linked to those pupils.
-- School leadership keeps its existing school-wide access; Webmaster remains global.

create or replace function private.ws241_current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.user_id = (select auth.uid())
  limit 1
$$;

revoke all on function private.ws241_current_user_role() from public, anon;
grant execute on function private.ws241_current_user_role() to authenticated;

-- Teachers may read guardian links only for pupils enrolled in a class
-- explicitly assigned to that teacher.
drop policy if exists student_guardians_read_assigned_teacher on public.student_guardians;
create policy student_guardians_read_assigned_teacher
on public.student_guardians
for select
to authenticated
using (
  is_active is true
  and exists (
    select 1
    from public.student_enrollments e
    join public.classroom_teachers ct
      on ct.classroom_id = e.classroom_id
     and ct.school_id = e.school_id
    where e.student_id = student_guardians.student_id
      and e.school_id = student_guardians.school_id
      and e.status in ('active', 'suspended')
      and ct.teacher_user_id = (select auth.uid())
  )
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
    and (select private.ws241_current_user_role()) <> 'teacher'
  )
  or (
    (select private.ws241_current_user_role()) = 'teacher'
    and role = 'parent'
    and exists (
      select 1
      from public.student_guardians g
      join public.student_enrollments e
        on e.student_id = g.student_id
       and e.school_id = g.school_id
      join public.classroom_teachers ct
        on ct.classroom_id = e.classroom_id
       and ct.school_id = e.school_id
      where g.parent_user_id = profiles.user_id
        and g.school_id = (select private.current_user_school_id())
        and g.is_active is true
        and e.status in ('active', 'suspended')
        and ct.teacher_user_id = (select auth.uid())
    )
  )
);

comment on policy student_guardians_read_assigned_teacher on public.student_guardians
is 'Teachers can read only parent links for pupils in their assigned classes.';
comment on policy profiles_read_role_scoped on public.profiles
is 'Teachers can read their own profile and linked parents of assigned pupils; school admins retain same-school profile access.';
