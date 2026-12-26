-- Demandes de recrutement des agents de terrain.
-- Les numéros d’identité ne sont jamais stockés en clair : seul leur empreinte SHA-256 est conservée.
create table if not exists public.commercial_agent_recruitment_requests (
 id uuid primary key default gen_random_uuid(),
 requested_by uuid not null references auth.users(id) on delete restrict,
 requesting_agent_id uuid not null references public.commercial_agents(id) on delete restrict,
 first_name text not null,
 last_name text not null,
 phone text not null,
 identity_type text not null check (identity_type in ('nip','national_id')),
 identity_hash text not null,
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.commercial_agent_recruitment_requests enable row level security;
revoke all on public.commercial_agent_recruitment_requests from anon, authenticated;
create unique index if not exists commercial_agent_recruitment_pending_phone_uidx
 on public.commercial_agent_recruitment_requests(regexp_replace(phone,'\\D','','g'))
 where status='pending';
create unique index if not exists commercial_agent_recruitment_pending_identity_uidx
 on public.commercial_agent_recruitment_requests(identity_hash)
 where status='pending';
