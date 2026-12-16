-- Secure institutional and school messaging to the authorized administrative roles.
-- Webmaster: founders, directors and active secretariat staff only.
-- School messaging: founder, director and active school staff only; no parents or teachers.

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
      and (coalesce(sa.position_title,'')||' '||coalesce(sa.position_code,'')) ~* '(secr[eé]tair|secr[eé]tariat)'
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
       and (coalesce(sa.position_title,'')||' '||coalesce(sa.position_code,'')) ~* '(secr[eé]tair|secr[eé]tariat)'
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

create or replace function private.is_school_admin_messaging_user(p_user_id uuid,p_school_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
 select exists (
  select 1 from public.profiles p
  where p.user_id=p_user_id and p.school_id=p_school_id and (
   p.role in ('school_founder','school_director')
   or (p.role='school_staff' and exists (
    select 1 from public.staff_assignments sa
    where sa.user_id=p.user_id and sa.school_id=p_school_id
      and sa.is_active is true and sa.ended_at is null
   ))
  )
 );
$function$;

create or replace function private.get_school_message_directory(p_school_id uuid)
returns table(user_id uuid,school_id uuid,display_name text,role text,avatar_url text,service_title text,class_levels text[])
language sql stable security definer set search_path = ''
as $function$
 select p.user_id,p_school_id,
  coalesce(nullif(trim(p.display_name),''),nullif(trim(concat_ws(' ',p.first_name,p.last_name)),''),'Membre'),
  p.role,p.avatar_url,
  coalesce(sa.service_title,case p.role when 'school_founder' then 'Fondatrice / Fondateur' when 'school_director' then 'Direction' else 'Personnel administratif' end),
  coalesce(ta.class_levels,array[]::text[])
 from public.profiles p
 left join lateral (
  select string_agg(distinct coalesce(nullif(trim(a.position_title),''),nullif(trim(a.position_code),'')),', ' order by coalesce(nullif(trim(a.position_title),''),nullif(trim(a.position_code),''))) service_title
  from public.staff_assignments a where a.user_id=p.user_id and a.school_id=p_school_id and a.is_active=true and a.ended_at is null
 ) sa on true
 left join lateral (
  select array_agg(distinct coalesce(nullif(trim(c.grade_level),''),nullif(trim(c.name),'')) order by coalesce(nullif(trim(c.grade_level),''),nullif(trim(c.name),''))) class_levels
  from public.classroom_teachers ct join public.classrooms c on c.id=ct.classroom_id and c.school_id=p_school_id
  where ct.teacher_user_id=p.user_id and ct.school_id=p_school_id
 ) ta on true
 where private.is_school_member(p_school_id)
   and private.is_school_admin_messaging_user((select auth.uid()),p_school_id)
   and private.is_school_admin_messaging_user(p.user_id,p_school_id);
$function$;

drop policy if exists school_conversations_create_school_member on public.school_conversations;
create policy school_conversations_create_school_member
on public.school_conversations for insert to authenticated
with check (
 created_by = (select auth.uid())
 and private.is_school_member(school_id)
 and private.is_school_admin_messaging_user((select auth.uid()),school_id)
);

drop policy if exists school_conversation_members_add_same_school on public.school_conversation_members;
create policy school_conversation_members_add_same_school
on public.school_conversation_members for insert to authenticated
with check (
 private.is_school_member(school_id)
 and private.is_school_conversation_creator(conversation_id)
 and private.school_conversation_belongs_to_school(conversation_id,school_id)
 and private.is_user_in_school(user_id,school_id)
 and private.is_school_admin_messaging_user((select auth.uid()),school_id)
 and private.is_school_admin_messaging_user(user_id,school_id)
);

drop policy if exists school_messages_send_members on public.school_messages;
create policy school_messages_send_members
on public.school_messages for insert to authenticated
with check (
 sender_id = (select auth.uid())
 and private.is_school_conversation_member(conversation_id)
 and private.is_school_admin_messaging_user((select auth.uid()),school_id)
 and exists (select 1 from public.school_conversations c where c.id=school_messages.conversation_id and c.school_id=school_messages.school_id)
 and (
  shared_post_id is null
  or exists (select 1 from public.blog_posts bp where bp.id=school_messages.shared_post_id and bp.school_id=school_messages.school_id)
 )
);
