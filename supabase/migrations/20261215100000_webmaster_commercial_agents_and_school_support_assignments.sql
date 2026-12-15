-- Agents commerciaux et affectations d'assistance de Web School 241.
-- Les affectations d'assistance sont distinctes de l'origine commerciale et ne créent aucun droit à commission.

create table if not exists public.commercial_agents (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  phone text,
  email text,
  photo_url text,
  zone text,
  notes text,
  status text not null default 'active' check (status in ('active','terminated')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  terminated_at timestamptz
);

create index if not exists commercial_agents_status_name_idx
  on public.commercial_agents(status, last_name, first_name);

create table if not exists public.school_agent_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  agent_id uuid not null references public.commercial_agents(id) on delete restrict,
  assignment_reason text not null default 'Assistance à l’utilisation de Web School 241',
  assigned_by uuid not null default auth.uid() references auth.users(id),
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references auth.users(id),
  check (ended_at is null or ended_at >= assigned_at)
);

create unique index if not exists school_agent_one_active_assignment_idx
  on public.school_agent_assignments(school_id) where ended_at is null;
create index if not exists school_agent_assignments_agent_idx
  on public.school_agent_assignments(agent_id, ended_at);

alter table public.commercial_agents enable row level security;
alter table public.school_agent_assignments enable row level security;

drop policy if exists commercial_agents_webmaster_manage on public.commercial_agents;
create policy commercial_agents_webmaster_manage
on public.commercial_agents for all to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.role = 'webmaster_admin' and p.school_id is null
))
with check (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.role = 'webmaster_admin' and p.school_id is null
));

drop policy if exists commercial_agents_assigned_school_read on public.commercial_agents;
create policy commercial_agents_assigned_school_read
on public.commercial_agents for select to authenticated
using (exists (
  select 1
  from public.school_agent_assignments a
  join public.profiles p on p.school_id = a.school_id
  where a.agent_id = commercial_agents.id
    and a.ended_at is null
    and p.user_id = (select auth.uid())
    and p.role in ('school_founder','school_director','school_staff')
));

drop policy if exists school_agent_assignments_webmaster_manage on public.school_agent_assignments;
create policy school_agent_assignments_webmaster_manage
on public.school_agent_assignments for all to authenticated
using (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.role = 'webmaster_admin' and p.school_id is null
))
with check (exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.role = 'webmaster_admin' and p.school_id is null
));

drop policy if exists school_agent_assignments_school_admin_read on public.school_agent_assignments;
create policy school_agent_assignments_school_admin_read
on public.school_agent_assignments for select to authenticated
using (ended_at is null and exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid())
    and p.school_id = school_agent_assignments.school_id
    and p.role in ('school_founder','school_director','school_staff')
));

grant select, insert, update, delete on public.commercial_agents to authenticated;
grant select, insert, update, delete on public.school_agent_assignments to authenticated;
