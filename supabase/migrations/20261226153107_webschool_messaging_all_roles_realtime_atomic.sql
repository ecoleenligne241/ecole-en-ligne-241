-- Web School 241 — CODE 01: repair messaging for all account roles.
create or replace function private.is_platform_message_user(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
 select exists (
  select 1 from public.profiles p where p.user_id=p_user_id and (
   p.role in ('webmaster_admin','school_founder','school_director')
   or (p.role='school_staff' and exists (
    select 1 from public.staff_assignments sa
    where sa.user_id=p.user_id and sa.school_id=p.school_id
      and sa.is_active is true and sa.ended_at is null
      and (coalesce(sa.position_title,'')||' '||coalesce(sa.position_code,'')) ~* '(secr[eé]tair|secr[eé]tariat|auditeur|audit)'
   ))
   or (p.role='commercial_agent' and exists (
    select 1 from public.commercial_agents ca
    where ca.auth_user_id=p.user_id and ca.account_status='active'
   ))
  )
 );
$function$;

create or replace function private.can_platform_message_user(p_target_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
 select case
  when (select private.is_webmaster_admin()) then
   p_target_user_id<>(select auth.uid()) and exists (
    select 1 from public.profiles p where p.user_id=p_target_user_id and (
     p.role in ('school_founder','school_director')
     or (p.role='school_staff' and exists (
      select 1 from public.staff_assignments sa
      where sa.user_id=p.user_id and sa.school_id=p.school_id
       and sa.is_active is true and sa.ended_at is null
       and (coalesce(sa.position_title,'')||' '||coalesce(sa.position_code,'')) ~* '(secr[eé]tair|secr[eé]tariat|auditeur|audit)'
     ))
     or (p.role='commercial_agent' and exists (
      select 1 from public.commercial_agents ca
      where ca.auth_user_id=p.user_id and ca.account_status='active'
     ))
    )
   )
  when exists (
   select 1 from public.profiles actor
   join public.commercial_agents ca on ca.auth_user_id=actor.user_id
   where actor.user_id=(select auth.uid()) and actor.role='commercial_agent' and ca.account_status='active'
  ) then
   p_target_user_id<>(select auth.uid()) and (
    exists (
     select 1 from public.profiles target
     where target.user_id=p_target_user_id and target.role='webmaster_admin' and target.school_id is null
    )
    or exists (
     select 1
     from public.profiles target
     join public.commercial_agents other_agent on other_agent.auth_user_id=target.user_id
     join public.commercial_agents my_agent on my_agent.auth_user_id=(select auth.uid())
     join public.ws241_friendships f on f.status='accepted' and (
      (f.requester_id=(select auth.uid()) and f.addressee_id=p_target_user_id)
      or (f.addressee_id=(select auth.uid()) and f.requester_id=p_target_user_id)
     )
     where target.user_id=p_target_user_id and target.role='commercial_agent'
      and other_agent.account_status='active' and my_agent.account_status='active'
    )
    or exists (
     select 1
     from public.profiles target
     join public.staff_assignments sa on sa.user_id=target.user_id and sa.school_id=target.school_id
      and sa.is_active is true and sa.ended_at is null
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
language sql stable security definer set search_path = ''
as $function$
 with eligible as (
  select p.user_id,
   coalesce(nullif(trim(p.display_name),''),nullif(trim(concat_ws(' ',p.first_name,p.last_name)),''),'Membre') display_name,
   p.role,p.school_id,s.name school_name,
   coalesce(string_agg(distinct sa.position_title,', '),'') service_title,
   case when p.role='school_founder' then 'Fondatrice / Fondateur'
    when p.role='school_director' then 'Directeur / Directrice'
    when p.role='commercial_agent' then 'Agent commercial'
    when p.role='school_staff' and (coalesce(string_agg(distinct sa.position_title,' '),'')||' '||coalesce(string_agg(distinct sa.position_code,' '),'')) ~* 'auditeur|audit' then 'Auditeur'
    when p.role='school_staff' then 'Secrétariat'
    when p.role='webmaster_admin' then 'Webmaster' else 'Administration' end recipient_group
  from public.profiles p left join public.schools s on s.id=p.school_id
  left join public.staff_assignments sa on sa.user_id=p.user_id and sa.school_id=p.school_id and sa.is_active is true and sa.ended_at is null
  group by p.user_id,p.display_name,p.first_name,p.last_name,p.role,p.school_id,s.name
 )
 select e.user_id,e.display_name,e.role,e.school_id,e.school_name,e.service_title,e.recipient_group
 from eligible e
 where private.is_platform_message_user((select auth.uid()))
  and private.can_platform_message_user(e.user_id)
 order by e.school_name nulls first,e.recipient_group,e.display_name;
$function$;

-- One transaction per new thread: no orphaned conversations if a later insert fails.
create or replace function public.create_platform_message_conversation(p_subject text,p_body text,p_recipients uuid[])
returns uuid language plpgsql security invoker set search_path = ''
as $function$
declare v_id uuid; v_recipients uuid[];
begin
 if (select auth.uid()) is null then raise exception 'Connexion requise.' using errcode='42501'; end if;
 if length(trim(coalesce(p_subject,'')))=0 or length(trim(coalesce(p_subject,'')))>120
  or length(trim(coalesce(p_body,'')))=0 or length(trim(coalesce(p_body,'')))>5000 then
  raise exception 'Objet ou message invalide.' using errcode='22023';
 end if;
 select coalesce(array_agg(distinct x),array[]::uuid[]) into v_recipients
 from unnest(coalesce(p_recipients,array[]::uuid[])) x
 where x is not null and x<>(select auth.uid());
 if cardinality(v_recipients)=0 then raise exception 'Choisissez au moins un destinataire.' using errcode='22023'; end if;
 if cardinality(v_recipients)>1 and not (select private.is_webmaster_admin()) then
  raise exception 'Cet échange doit rester individuel.' using errcode='42501';
 end if;
 if exists(select 1 from unnest(v_recipients) x where not private.can_platform_message_user(x)) then
  raise exception 'Un destinataire n’est pas autorisé.' using errcode='42501';
 end if;
 insert into public.platform_conversations(created_by,subject) values((select auth.uid()),trim(p_subject)) returning id into v_id;
 insert into public.platform_conversation_members(conversation_id,user_id)
  select v_id,(select auth.uid()) union select v_id,x from unnest(v_recipients) x;
 insert into public.platform_messages(conversation_id,sender_id,body) values(v_id,(select auth.uid()),trim(p_body));
 return v_id;
end;
$function$;

create or replace function public.create_school_message_conversation(p_school_id uuid,p_subject text,p_body text,p_recipients uuid[])
returns uuid language plpgsql security invoker set search_path = ''
as $function$
declare v_id uuid; v_recipients uuid[]; v_role text;
begin
 if (select auth.uid()) is null then raise exception 'Connexion requise.' using errcode='42501'; end if;
 if p_school_id is null or length(trim(coalesce(p_subject,'')))=0 or length(trim(coalesce(p_subject,'')))>120
  or length(trim(coalesce(p_body,'')))=0 or length(trim(coalesce(p_body,'')))>5000 then
  raise exception 'Objet, message ou établissement invalide.' using errcode='22023';
 end if;
 select coalesce(array_agg(distinct x),array[]::uuid[]) into v_recipients
 from unnest(coalesce(p_recipients,array[]::uuid[])) x
 where x is not null and x<>(select auth.uid());
 if cardinality(v_recipients)=0 then raise exception 'Choisissez au moins un destinataire.' using errcode='22023'; end if;
 select p.role into v_role from public.profiles p where p.user_id=(select auth.uid());
 if v_role not in ('school_founder','school_director') and cardinality(v_recipients)>1 then
  raise exception 'Cet échange doit rester individuel.' using errcode='42501';
 end if;
 if exists(select 1 from unnest(v_recipients) x where not private.can_school_message_user((select auth.uid()),x,p_school_id)) then
  raise exception 'Un destinataire n’est pas autorisé pour cet établissement.' using errcode='42501';
 end if;
 insert into public.school_conversations(school_id,conversation_type,subject,created_by)
  values(p_school_id,case when cardinality(v_recipients)>1 then 'group' else 'direct' end,trim(p_subject),(select auth.uid())) returning id into v_id;
 insert into public.school_conversation_members(conversation_id,school_id,user_id)
  select v_id,p_school_id,(select auth.uid()) union select v_id,p_school_id,x from unnest(v_recipients) x;
 insert into public.school_messages(conversation_id,school_id,sender_id,body)
  values(v_id,p_school_id,(select auth.uid()),trim(p_body));
 return v_id;
end;
$function$;

revoke all on function public.create_platform_message_conversation(text,text,uuid[]) from public,anon;
revoke all on function public.create_school_message_conversation(uuid,text,text,uuid[]) from public,anon;
grant execute on function public.create_platform_message_conversation(text,text,uuid[]) to authenticated;
grant execute on function public.create_school_message_conversation(uuid,text,text,uuid[]) to authenticated;

do $publication$
begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='platform_conversation_members') then
  execute 'alter publication supabase_realtime add table public.platform_conversation_members';
 end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='school_conversation_members') then
  execute 'alter publication supabase_realtime add table public.school_conversation_members';
 end if;
end;
$publication$;
