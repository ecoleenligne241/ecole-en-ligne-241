-- Étendre la messagerie officielle aux responsables et à l'administration de leur propre établissement.
-- À appliquer uniquement sur une base de test avant toute promotion en production.

create or replace function private.is_platform_message_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
 select exists(
  select 1
  from public.profiles p
  where p.user_id=p_user_id
    and (
      p.role in (
        'webmaster_admin','school_founder','school_director',
        'platform_treasury','school_treasury','treasury',
        'platform_high_admin','platform_high_administration','platform_admin','high_administration',
        'school_accounting','accounting'
      )
      or (
        p.role='school_staff'
        and exists(
          select 1 from public.staff_assignments sa
          where sa.user_id=p.user_id
            and sa.school_id=p.school_id
            and sa.is_active is true
            and sa.ended_at is null
        )
      )
    )
 );
$function$;

create or replace function private.can_platform_message_user(p_target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
 select case
  when (select private.is_webmaster_admin()) then
   p_target_user_id <> (select auth.uid())
   and (select private.is_platform_message_user(p_target_user_id))
   and not exists(
     select 1 from public.profiles p
     where p.user_id=p_target_user_id and p.role='webmaster_admin'
   )
  else
   exists(
     select 1
     from public.profiles actor
     join public.profiles target on target.user_id=p_target_user_id
     where actor.user_id=(select auth.uid())
       and actor.role in ('school_founder','school_director')
       and target.user_id<>actor.user_id
       and (
         (target.role='webmaster_admin' and target.school_id is null)
         or (
           target.school_id=actor.school_id
           and target.school_id is not null
           and (select private.is_platform_message_user(target.user_id))
         )
       )
   )
 end;
$function$;

create or replace function private.get_platform_message_directory()
returns table(
 user_id uuid, display_name text, role text, school_id uuid,
 school_name text, service_title text, recipient_group text
)
language sql
stable
security definer
set search_path to ''
as $function$
 with actor as (
  select p.user_id,p.role,p.school_id
  from public.profiles p
  where p.user_id=(select auth.uid())
 ),
 eligible as (
  select p.user_id,p.display_name,p.role,p.school_id,s.name as school_name,
   coalesce(string_agg(distinct nullif(trim(sa.position_title),''),', '),'') as service_title,
   case
    when p.role='school_founder' then 'Fondateur'
    when p.role='school_director' then 'Directeur'
    when p.role in ('platform_treasury','school_treasury','treasury')
      or coalesce(string_agg(distinct sa.position_title,' '),'') ~* 'tr[eé]sor' then 'Trésorerie'
    when p.role in ('platform_high_admin','platform_high_administration','platform_admin','high_administration')
      or coalesce(string_agg(distinct sa.position_title,' '),'') ~* '(haute administration|administration g[eé]n[eé]rale)' then 'Haute administration'
    when p.role in ('school_accounting','accounting')
      or coalesce(string_agg(distinct sa.position_title,' '),'') ~* 'comptab' then 'Comptabilité'
    when p.role='webmaster_admin' then 'Webmaster'
    else 'Administration'
   end as recipient_group
  from public.profiles p
  left join public.schools s on s.id=p.school_id
  left join public.staff_assignments sa
    on sa.user_id=p.user_id and sa.school_id=p.school_id
   and sa.is_active is true and sa.ended_at is null
  where private.is_platform_message_user(p.user_id)
  group by p.user_id,p.display_name,p.role,p.school_id,s.name
 )
 select e.user_id,e.display_name,e.role,e.school_id,e.school_name,e.service_title,e.recipient_group
 from eligible e cross join actor a
 where (
   a.role='webmaster_admin'
   and e.user_id<>a.user_id
   and e.role<>'webmaster_admin'
 )
 or (
   a.role in ('school_founder','school_director')
   and e.user_id<>a.user_id
   and (
     (e.role='webmaster_admin' and e.school_id is null)
     or (e.school_id=a.school_id and e.school_id is not null)
   )
 )
 order by e.school_name nulls first,e.recipient_group,e.display_name;
$function$;

grant execute on function private.is_platform_message_user(uuid) to authenticated;
grant execute on function private.can_platform_message_user(uuid) to authenticated;
grant execute on function private.get_platform_message_directory() to authenticated;
