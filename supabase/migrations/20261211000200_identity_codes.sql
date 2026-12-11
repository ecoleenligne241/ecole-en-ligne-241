-- Identifiants uniques et permanents des établissements et des affectations du personnel.
-- Date affichée : fuseau Africa/Libreville.
create sequence if not exists public.school_code_seq as bigint start with 1 increment by 1;
create schema if not exists private;

create or replace function private.school_letters(p_number bigint)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  n bigint := p_number - 1;
  result text := '';
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
begin
  if p_number < 1 or p_number > 17576 then
    raise exception 'La capacité des identifiants établissements (17 576) est atteinte.';
  end if;
  for i in 1..3 loop
    result := substr(alphabet, (n % 26)::integer + 1, 1) || result;
    n := n / 26;
  end loop;
  return result;
end;
$$;

alter table public.schools
  add column if not exists school_code text;

create or replace function private.assign_school_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.created_at is null then
    new.created_at := now();
  end if;
  new.school_code := 'EEL-' ||
    to_char(new.created_at at time zone 'Africa/Libreville', 'YYYYMMDD') ||
    '-1' || private.school_letters(nextval('public.school_code_seq'));
  return new;
end;
$$;

drop trigger if exists schools_assign_school_code on public.schools;
create trigger schools_assign_school_code
before insert on public.schools
for each row execute function private.assign_school_code();

create unique index if not exists schools_school_code_uidx
  on public.schools (school_code)
  where school_code is not null;

create table if not exists private.staff_identifier_counters (
  assignment_date date not null,
  position_code text not null,
  last_value integer not null,
  primary key (assignment_date, position_code),
  check (last_value > 0)
);

revoke all on table private.staff_identifier_counters from public, anon, authenticated;
revoke all on sequence public.school_code_seq from public, anon, authenticated;

create or replace function private.can_manage_school(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.is_webmaster_admin()
    or exists (
      select 1
      from public.profiles p
      where p.user_id = auth.uid()
        and p.school_id = p_school_id
        and p.role in ('school_founder', 'school_director')
    );
$$;
revoke all on function private.can_manage_school(uuid) from public, anon;
grant execute on function private.can_manage_school(uuid) to authenticated;

create table if not exists public.staff_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  position_code text not null
    check (position_code ~ '^[A-Z]{2,5}(-A)?$'),
  position_title text not null,
  position_identifier text not null unique,
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= assigned_at)
);

create index if not exists staff_assignments_school_active_idx
  on public.staff_assignments (school_id, is_active);
create index if not exists staff_assignments_user_idx
  on public.staff_assignments (user_id);

create or replace function private.assign_staff_identifier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  local_date date;
  next_number integer;
begin
  local_date := (new.assigned_at at time zone 'Africa/Libreville')::date;
  insert into private.staff_identifier_counters as counters
    (assignment_date, position_code, last_value)
  values (local_date, new.position_code, 1)
  on conflict (assignment_date, position_code)
  do update set last_value = counters.last_value + 1
  returning last_value into next_number;

  new.position_identifier :=
    'EEL-' || to_char(local_date, 'YYYYMMDD') || '-' ||
    new.position_code || lpad(next_number::text, 4, '0');
  return new;
end;
$$;

revoke all on function private.assign_staff_identifier() from public, anon, authenticated;
drop trigger if exists staff_assignments_identifier on public.staff_assignments;
create trigger staff_assignments_identifier
before insert on public.staff_assignments
for each row execute function private.assign_staff_identifier();

alter table public.staff_assignments enable row level security;
drop policy if exists staff_assignments_read_self_or_manager on public.staff_assignments;
create policy staff_assignments_read_self_or_manager
on public.staff_assignments for select to authenticated
using (user_id = (select auth.uid()) or (select private.can_manage_school(school_id)));
drop policy if exists staff_assignments_insert_manager on public.staff_assignments;
create policy staff_assignments_insert_manager
on public.staff_assignments for insert to authenticated
with check (
  (select private.can_manage_school(school_id))
  and (created_by = (select auth.uid()) or created_by is null)
);
drop policy if exists staff_assignments_update_manager on public.staff_assignments;
create policy staff_assignments_update_manager
on public.staff_assignments for update to authenticated
using ((select private.can_manage_school(school_id)))
with check ((select private.can_manage_school(school_id)));

grant select, insert, update on public.staff_assignments to authenticated;
