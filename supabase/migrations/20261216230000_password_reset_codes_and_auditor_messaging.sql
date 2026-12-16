-- One-time password reset codes: hashed at rest, single-use, 7-minute validity.
create table if not exists public.password_reset_codes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.support_requests(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  phone_normalized text not null,
  code_hash text not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  claimed_at timestamptz,
  used_at timestamptz,
  invalidated_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 5),
  constraint password_reset_codes_expiry_after_creation check (expires_at > created_at)
);
create index if not exists password_reset_codes_phone_active_idx
  on public.password_reset_codes(phone_normalized, created_at desc)
  where used_at is null and invalidated_at is null;
create index if not exists password_reset_codes_request_idx
  on public.password_reset_codes(request_id, created_at desc);
alter table public.password_reset_codes enable row level security;
revoke all on public.password_reset_codes from public, anon, authenticated;
grant select, insert, update, delete on public.password_reset_codes to service_role;

-- The auditor can receive official messages from the Webmaster, but cannot generate reset codes.
create or replace function private.is_platform_message_user(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
 select exists (
  select 1 from public.profiles p
  where p.user_id=p_user_id and (
   p.role in ('webmaster_admin','school_founder','school_director')
   or (p.role='school_staff' and exists (
    select 1 from public.staff_assignments sa
    where sa.user_id=p.user_id and sa.school_id=p.school_id
      and sa.is_active is true and sa.ended_at is null
      and (
        (coalesce(sa.position_title,'')||' '||coalesce(sa.position_code,'')) ~* '(secr[eé]tair|secr[eé]tariat)'
        or (coalesce(sa.position_title,'')||' '||coalesce(sa.position_code,'')) ~* 'auditeur|audit'
      )
   ))
  )
 );
$function$;

create or replace function private.can_platform_message_user(p_target_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
 select case when (select private.is_webmaster_admin()) then
  p_target_user_id<>(select auth.uid()) and exists (
   select 1 from public.profiles p where p.user_id=p_target_user_id and (
    p.role in ('school_founder','school_director')
    or (p.role='school_staff' and exists (
     select 1 from public.staff_assignments sa
     where sa.user_id=p.user_id and sa.school_id=p.school_id
       and sa.is_active is true and sa.ended_at is null
       and (
        (coalesce(sa.position_title,'')||' '||coalesce(sa.position_code,'')) ~* '(secr[eé]tair|secr[eé]tariat)'
        or (coalesce(sa.position_title,'')||' '||coalesce(sa.position_code,'')) ~* 'auditeur|audit'
       )
    ))
   )
  )
 else
  (select private.is_platform_message_user((select auth.uid())))
  and exists(select 1 from public.profiles p where p.user_id=p_target_user_id and p.role='webmaster_admin' and p.school_id is null)
  and p_target_user_id<>(select auth.uid())
 end;
$function$;

create or replace function private.get_platform_message_directory()
returns table(user_id uuid,display_name text,role text,school_id uuid,school_name text,service_title text,recipient_group text)
language sql stable security definer set search_path = ''
as $function$
 with actor as (select p.user_id,p.role,p.school_id from public.profiles p where p.user_id=(select auth.uid())),
 eligible as (
  select p.user_id,p.display_name,p.role,p.school_id,s.name school_name,
   coalesce(string_agg(distinct sa.position_title,', '),'') service_title,
   case when p.role='school_founder' then 'Fondatrice / Fondateur'
        when p.role='school_director' then 'Directeur / Directrice'
        when p.role='school_staff' and (coalesce(string_agg(distinct sa.position_title,' '),'')||' '||coalesce(string_agg(distinct sa.position_code,' '),'')) ~* 'auditeur|audit' then 'Auditeur'
        when p.role='school_staff' and (coalesce(string_agg(distinct sa.position_title,' '),'')||' '||coalesce(string_agg(distinct sa.position_code,' '),'')) ~* '(secr[eé]tair|secr[eé]tariat)' then 'Secrétariat'
        when p.role='webmaster_admin' then 'Webmaster' else 'Administration' end recipient_group
  from public.profiles p left join public.schools s on s.id=p.school_id
  left join public.staff_assignments sa on sa.user_id=p.user_id and sa.school_id=p.school_id and sa.is_active is true and sa.ended_at is null
  group by p.user_id,p.display_name,p.role,p.school_id,s.name
 )
 select e.user_id,e.display_name,e.role,e.school_id,e.school_name,e.service_title,e.recipient_group
 from eligible e,actor a
 where private.is_platform_message_user(a.user_id) and private.can_platform_message_user(e.user_id)
 order by e.school_name nulls first,e.recipient_group,e.display_name;
$function$;
