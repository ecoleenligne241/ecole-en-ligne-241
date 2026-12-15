-- Comptes agents commerciaux : contrat obligatoire, activation et gestion sécurisée.
create sequence if not exists public.commercial_agent_code_seq start 1;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role = any (array['webmaster_admin','school_founder','school_director','school_staff','teacher','parent','commercial_agent']::text[]));

alter table public.commercial_agents
  add column if not exists agent_code text unique,
  add column if not exists auth_user_id uuid unique references auth.users(id) on delete set null,
  add column if not exists login_identifier text unique,
  add column if not exists account_status text not null default 'pending_contract'
    check (account_status in ('pending_contract','paused','active','terminated')),
  add column if not exists contract_status text not null default 'pending'
    check (contract_status in ('pending','accepted','declined')),
  add column if not exists contract_version text,
  add column if not exists contract_signature_name text,
  add column if not exists contract_signed_at timestamptz,
  add column if not exists contract_rejected_at timestamptz;

update public.commercial_agents
set agent_code = 'AGT-' || to_char(created_at at time zone 'Africa/Libreville','YYYY') || '-' ||
  lpad(nextval('public.commercial_agent_code_seq')::text,4,'0')
where agent_code is null;

alter table public.commercial_agents
  alter column agent_code set default ('AGT-' || to_char(now() at time zone 'Africa/Libreville','YYYY') || '-' ||
    lpad(nextval('public.commercial_agent_code_seq')::text,4,'0'));

create index if not exists commercial_agents_auth_user_idx on public.commercial_agents(auth_user_id);

drop policy if exists commercial_agents_agent_self_read on public.commercial_agents;
create policy commercial_agents_agent_self_read
on public.commercial_agents for select to authenticated
using (auth_user_id = (select auth.uid()));

drop policy if exists school_agent_assignments_agent_self_read on public.school_agent_assignments;
create policy school_agent_assignments_agent_self_read
on public.school_agent_assignments for select to authenticated
using (ended_at is null and exists (
  select 1 from public.commercial_agents a
  where a.id = school_agent_assignments.agent_id
    and a.auth_user_id = (select auth.uid())
    and a.account_status = 'active'
));

create or replace function public.webmaster_assign_support_agent(
  p_school_id uuid, p_agent_id uuid,
  p_reason text default 'Assistance à l’utilisation de Web School 241'
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare v_assignment_id uuid;
begin
  if not exists (
    select 1 from public.profiles p
    where p.user_id = auth.uid() and p.role = 'webmaster_admin' and p.school_id is null
  ) then raise exception 'Accès réservé au Webmaster.'; end if;
  if not exists (select 1 from public.schools s where s.id = p_school_id) then
    raise exception 'Établissement introuvable.';
  end if;
  if not exists (
    select 1 from public.commercial_agents a
    where a.id = p_agent_id and a.status = 'active' and a.account_status = 'active'
  ) then raise exception 'Cet agent ne possède pas un compte actif et un contrat accepté.'; end if;
  update public.school_agent_assignments
    set ended_at = now(), ended_by = auth.uid()
    where school_id = p_school_id and ended_at is null;
  insert into public.school_agent_assignments(school_id,agent_id,assignment_reason,assigned_by)
    values(p_school_id,p_agent_id,coalesce(nullif(trim(p_reason),''),'Assistance à l’utilisation de Web School 241'),auth.uid())
    returning id into v_assignment_id;
  return v_assignment_id;
end;
$$;
