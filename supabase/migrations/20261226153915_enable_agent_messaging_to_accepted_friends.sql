-- Active agents may message every accepted friend, not only other agents.
-- Registered school secretaries and the Webmaster remain explicit contacts.
create or replace function private.can_platform_message_user(p_target_user_id uuid)
returns boolean language sql stable security definer set search_path=''
as $function$
 select case
  when (select private.is_webmaster_admin()) then
   p_target_user_id<>(select auth.uid()) and exists(
    select 1 from public.profiles p where p.user_id=p_target_user_id and (
     p.role in ('school_founder','school_director')
     or (p.role='school_staff' and exists(
      select 1 from public.staff_assignments sa where sa.user_id=p.user_id and sa.school_id=p.school_id
       and sa.is_active is true and sa.ended_at is null
       and (coalesce(sa.position_title,'')||' '||coalesce(sa.position_code,'')) ~* '(secr[eé]tair|secr[eé]tariat|auditeur|audit)'
     ))
     or (p.role='commercial_agent' and exists(
      select 1 from public.commercial_agents ca where ca.auth_user_id=p.user_id and ca.account_status='active'
     ))
    )
   )
  when exists(
   select 1 from public.profiles actor join public.commercial_agents ca on ca.auth_user_id=actor.user_id
   where actor.user_id=(select auth.uid()) and actor.role='commercial_agent' and ca.account_status='active'
  ) then
   p_target_user_id<>(select auth.uid()) and (
    exists(select 1 from public.profiles target where target.user_id=p_target_user_id and target.role='webmaster_admin' and target.school_id is null)
    or exists(
     select 1 from public.profiles target
     join public.ws241_friendships f on f.status='accepted' and (
      (f.requester_id=(select auth.uid()) and f.addressee_id=p_target_user_id)
      or (f.addressee_id=(select auth.uid()) and f.requester_id=p_target_user_id)
     )
     where target.user_id=p_target_user_id
      and (target.role<>'commercial_agent' or exists(
       select 1 from public.commercial_agents other_agent where other_agent.auth_user_id=target.user_id and other_agent.account_status='active'
      ))
    )
    or exists(
     select 1 from public.profiles target
     join public.staff_assignments sa on sa.user_id=target.user_id and sa.school_id=target.school_id and sa.is_active is true and sa.ended_at is null
     join public.commercial_agents ca on ca.auth_user_id=(select auth.uid())
     where target.user_id=p_target_user_id and target.role='school_staff'
      and (coalesce(sa.position_title,'')||' '||coalesce(sa.position_code,'')) ~* '(secr[eé]tair|secr[eé]tariat)'
      and (
       exists(select 1 from public.commercial_agent_school_origins o where o.agent_id=ca.id and o.school_id=target.school_id)
       or exists(select 1 from public.school_agent_assignments a where a.agent_id=ca.id and a.school_id=target.school_id and a.ended_at is null)
      )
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
language sql stable security definer set search_path=''
as $function$
 with eligible as (
  select p.user_id,
   coalesce(nullif(trim(p.display_name),''),nullif(trim(concat_ws(' ',p.first_name,p.last_name)),''),'Membre') display_name,
   p.role,p.school_id,s.name school_name,
   coalesce(string_agg(distinct sa.position_title,', '),'') service_title,
   case
    when p.role='school_founder' then 'Fondatrice / Fondateur'
    when p.role='school_director' then 'Directeur / Directrice'
    when p.role='commercial_agent' then 'Agent commercial'
    when p.role='school_staff' and (coalesce(string_agg(distinct sa.position_title,' '),'')||' '||coalesce(string_agg(distinct sa.position_code,' '),'')) ~* 'auditeur|audit' then 'Auditeur'
    when p.role='school_staff' and (coalesce(string_agg(distinct sa.position_title,' '),'')||' '||coalesce(string_agg(distinct sa.position_code,' '),'')) ~* 'secr[eé]tair|secr[eé]tariat' then 'Secrétariat'
    when p.role='webmaster_admin' then 'Webmaster'
    else 'Ami accepté'
   end recipient_group
  from public.profiles p left join public.schools s on s.id=p.school_id
  left join public.staff_assignments sa on sa.user_id=p.user_id and sa.school_id=p.school_id and sa.is_active is true and sa.ended_at is null
  group by p.user_id,p.display_name,p.first_name,p.last_name,p.role,p.school_id,s.name
 )
 select e.user_id,e.display_name,e.role,e.school_id,e.school_name,e.service_title,e.recipient_group
 from eligible e
 where private.is_platform_message_user((select auth.uid())) and private.can_platform_message_user(e.user_id)
 order by e.school_name nulls first,e.recipient_group,e.display_name;
$function$;
