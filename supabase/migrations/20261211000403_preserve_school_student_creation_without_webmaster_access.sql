drop policy if exists students_insert_by_school_admin on public.students;
create policy students_insert_by_school_admin on public.students for insert to authenticated
with check (
  exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid())
      and p.school_id is not null
      and p.role in ('school_founder','school_director','school_staff')
  )
);
