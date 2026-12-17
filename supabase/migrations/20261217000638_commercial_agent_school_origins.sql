-- Registre des apports commerciaux des agents.
-- Les affectations d'assistance restent indépendantes et ne créent aucun droit à commission.

create table if not exists public.commercial_agent_school_origins (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  agent_id uuid not null references public.commercial_agents(id) on delete restrict,
  registered_by uuid not null references auth.users(id),
  origin_status text not null default 'pending' check (origin_status in ('pending','confirmed','rejected')),
  commission_status text not null default 'pending' check (commission_status in ('pending','paid','cancelled')),
  commission_amount_cfa integer not null default 10000 check (commission_amount_cfa = 10000),
  confirmed_by uuid references auth.users(id),
  confirmed_at timestamptz,
  paid_by uuid references auth.users(id),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id)
);

create index if not exists commercial_agent_origins_agent_idx
  on public.commercial_agent_school_origins(agent_id, origin_status, created_at desc);

alter table public.commercial_agent_school_origins enable row level security;

drop policy if exists commercial_agent_origins_agent_read on public.commercial_agent_school_origins;
create policy commercial_agent_origins_agent_read
on public.commercial_agent_school_origins for select to authenticated
using (exists (
  select 1 from public.commercial_agents a
  where a.id = commercial_agent_school_origins.agent_id
    and a.auth_user_id = (select auth.uid())
));

drop policy if exists commercial_agent_origins_webmaster_manage on public.commercial_agent_school_origins;
create policy commercial_agent_origins_webmaster_manage
on public.commercial_agent_school_origins for all to authenticated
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

grant select on public.commercial_agent_school_origins to authenticated;
grant select, insert, update, delete on public.commercial_agent_school_origins to service_role;

create or replace function public.webmaster_confirm_agent_school_origin(
  p_origin_id uuid,
  p_status text
) returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.user_id = auth.uid() and p.role = 'webmaster_admin' and p.school_id is null
  ) then
    raise exception 'Action réservée au Webmaster.';
  end if;
  if p_status not in ('confirmed','rejected') then
    raise exception 'Statut invalide.';
  end if;
  update public.commercial_agent_school_origins
     set origin_status = p_status,
         confirmed_by = case when p_status = 'confirmed' then auth.uid() else null end,
         confirmed_at = case when p_status = 'confirmed' then now() else null end,
         updated_at = now()
   where id = p_origin_id and origin_status = 'pending';
  if not found then raise exception 'Déclaration introuvable ou déjà traitée.'; end if;
end;
$$;

revoke all on function public.webmaster_confirm_agent_school_origin(uuid,text) from public;
grant execute on function public.webmaster_confirm_agent_school_origin(uuid,text) to authenticated;
