-- Financial confidentiality: only founders and designated finance staff can read or manage school cash entries.
drop policy if exists school_cash_entries_read on public.school_cash_entries;
create policy school_cash_entries_read
on public.school_cash_entries
for select
to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.user_id = (select auth.uid())
      and p.school_id = school_cash_entries.school_id
      and (
        p.role = 'school_founder'
        or (
          p.role = 'school_staff'
          and exists (
            select 1
            from public.staff_assignments sa
            where sa.user_id = p.user_id
              and sa.school_id = p.school_id
              and sa.is_active is true
              and sa.ended_at is null
              and sa.service_schedule_id is null
              and coalesce(sa.position_title, '') ~* '(comptab|tr[eé]sor)'
          )
        )
      )
  )
);

drop policy if exists school_cash_entries_insert on public.school_cash_entries;
create policy school_cash_entries_insert
on public.school_cash_entries
for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1
    from public.profiles p
    where p.user_id = (select auth.uid())
      and p.school_id = school_cash_entries.school_id
      and (
        p.role = 'school_founder'
        or (
          p.role = 'school_staff'
          and exists (
            select 1
            from public.staff_assignments sa
            where sa.user_id = p.user_id
              and sa.school_id = p.school_id
              and sa.is_active is true
              and sa.ended_at is null
              and sa.service_schedule_id is null
              and coalesce(sa.position_title, '') ~* '(comptab|tr[eé]sor)'
          )
        )
      )
  )
);

drop policy if exists school_cash_entries_update on public.school_cash_entries;
create policy school_cash_entries_update
on public.school_cash_entries
for update
to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.user_id = (select auth.uid())
      and p.school_id = school_cash_entries.school_id
      and (
        p.role = 'school_founder'
        or (
          p.role = 'school_staff'
          and school_cash_entries.created_by = (select auth.uid())
          and exists (
            select 1
            from public.staff_assignments sa
            where sa.user_id = p.user_id
              and sa.school_id = p.school_id
              and sa.is_active is true
              and sa.ended_at is null
              and sa.service_schedule_id is null
              and coalesce(sa.position_title, '') ~* '(comptab|tr[eé]sor)'
          )
        )
      )
  )
)
with check (
  exists (
    select 1
    from public.profiles p
    where p.user_id = (select auth.uid())
      and p.school_id = school_cash_entries.school_id
      and (
        p.role = 'school_founder'
        or (
          p.role = 'school_staff'
          and school_cash_entries.created_by = (select auth.uid())
          and exists (
            select 1
            from public.staff_assignments sa
            where sa.user_id = p.user_id
              and sa.school_id = p.school_id
              and sa.is_active is true
              and sa.ended_at is null
              and sa.service_schedule_id is null
              and coalesce(sa.position_title, '') ~* '(comptab|tr[eé]sor)'
          )
        )
      )
  )
);
