-- Active agents may contact every other active agent, the Webmaster,
-- registered school secretaries, and any accepted friend.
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
     select 1 from public.profiles target join public.commercial_agents other_agent on other_agent.auth_user_id=target.user_id
     where target.user_id=p_target_user_id and target.role='commercial_agent' and other_agent.account_status='active'
    )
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
