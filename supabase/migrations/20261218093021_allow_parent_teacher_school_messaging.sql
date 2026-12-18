-- CODE 01: secure school messaging for parents and teachers.
-- Parents may message only school leadership and teachers assigned to their
-- currently enrolled children. Teachers may message leadership and the
-- guardians of students in their assigned classes. Leadership may contact
-- any eligible member of its own school. Conversations remain school-scoped.

create or replace function private.is_school_message_user(p_user_id uuid,p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
 select p_user_id is not null
    and p_school_id is not null
    and exists (
      select 1
      from public.profiles p
      where p.user_id=p_user_id
        and (
          (p.role in ('school_founder','school_director') and p.school_id=p_school_id)
          or (
            p.role='school_staff'
            and p.school_id=p_school_id
            and exists (
              select 1 from public.staff_assignments sa
              where sa.user_id=p.user_id and sa.school_id=p_school_id
                and sa.is_active is true and sa.ended_at is null
            )
          )
          or (
            p.role='teacher'
            and p.school_id=p_school_id
            and exists (
              select 1 from public.classroom_teachers ct
              join public.student_enrollments e
                on e.classroom_id=ct.classroom_id
               and e.school_id=ct.school_id
               and e.status='active'
              where ct.teacher_user_id=p.user_id and ct.school_id=p_school_id
            )
          )
          or (
            p.role='parent'
            and exists (
              select 1 from public.student_guardians g
              join public.student_enrollments e
                on e.student_id=g.student_id and e.school_id=g.school_id
               and e.status='active'
              where g.parent_user_id=p.user_id and g.school_id=p_school_id
                and g.is_active is true
            )
          )
        )
    );
$function$;

create or replace function private.can_school_message_user(
  p_actor_user_id uuid,p_target_user_id uuid,p_school_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
 select p_actor_user_id is not null
    and p_target_user_id is not null
    and p_actor_user_id<>p_target_user_id
    and private.is_school_message_user(p_actor_user_id,p_school_id)
    and private.is_school_message_user(p_target_user_id,p_school_id)
    and exists (
      select 1
      from public.profiles actor
      join public.profiles target on target.user_id=p_target_user_id
      where actor.user_id=p_actor_user_id
        and (
          actor.role in ('school_founder','school_director')
          or target.role in ('school_founder','school_director')
          or (
            actor.role in ('school_staff','teacher')
            and target.role in ('school_staff','teacher')
            and (
              exists (
                select 1 from public.staff_assignments a
                join public.staff_assignments b
                  on b.school_id=a.school_id
                where a.user_id=actor.user_id and b.user_id=target.user_id
                  and a.school_id=p_school_id and b.school_id=p_school_id
                  and a.is_active is true and a.ended_at is null
                  and b.is_active is true and b.ended_at is null
              )
              or exists (
                select 1 from public.classroom_teachers a
                join public.classroom_teachers b
                  on b.classroom_id=a.classroom_id and b.school_id=a.school_id
                where a.teacher_user_id=actor.user_id
                  and b.teacher_user_id=target.user_id
                  and a.school_id=p_school_id
              )
            )
          )
          or (
            actor.role='parent'
            and exists (
              select 1
              from public.student_guardians g
              join public.student_enrollments e
                on e.student_id=g.student_id and e.school_id=g.school_id
               and e.status='active'
              join public.classroom_teachers ct
                on ct.classroom_id=e.classroom_id and ct.school_id=e.school_id
              where g.parent_user_id=actor.user_id and g.school_id=p_school_id
                and g.is_active is true and ct.teacher_user_id=target.user_id
            )
          )
          or (
            target.role='parent'
            and exists (
              select 1
              from public.student_guardians g
              join public.student_enrollments e
                on e.student_id=g.student_id and e.school_id=g.school_id
               and e.status='active'
              join public.classroom_teachers ct
                on ct.classroom_id=e.classroom_id and ct.school_id=e.school_id
              where g.parent_user_id=target.user_id and g.school_id=p_school_id
                and g.is_active is true and ct.teacher_user_id=actor.user_id
            )
          )
        )
    );
$function$;

create or replace function private.get_school_message_directory(p_school_id uuid)
returns table(
  user_id uuid,school_id uuid,display_name text,role text,avatar_url text,
  service_title text,class_levels text[]
)
language sql
stable
security definer
set search_path = ''
as $function$
 select p.user_id,p_school_id,
  coalesce(nullif(trim(p.display_name),''),nullif(trim(concat_ws(' ',p.first_name,p.last_name)),''),'Membre'),
  p.role,p.avatar_url,
  coalesce(sa.service_title,
    case p.role
      when 'school_founder' then 'Fondatrice / Fondateur'
      when 'school_director' then 'Direction'
      when 'teacher' then 'Enseignant'
      when 'parent' then 'Parent d’élève'
      else 'Personnel administratif'
    end),
  coalesce(ta.class_levels,array[]::text[])
 from public.profiles p
 left join lateral (
  select string_agg(distinct coalesce(nullif(trim(a.position_title),''),nullif(trim(a.position_code),'')),', ' order by coalesce(nullif(trim(a.position_title),''),nullif(trim(a.position_code),''))) service_title
  from public.staff_assignments a
  where a.user_id=p.user_id and a.school_id=p_school_id
    and a.is_active=true and a.ended_at is null
 ) sa on true
 left join lateral (
  select array_agg(distinct coalesce(nullif(trim(c.grade_level),''),nullif(trim(c.name),'')) order by coalesce(nullif(trim(c.grade_level),''),nullif(trim(c.name),''))) class_levels
  from public.classroom_teachers ct
  join public.classrooms c on c.id=ct.classroom_id and c.school_id=p_school_id
  where ct.teacher_user_id=p.user_id and ct.school_id=p_school_id
 ) ta on true
 where private.can_school_message_user((select auth.uid()),p.user_id,p_school_id)
 order by p.role,p.display_name;
$function$;

drop policy if exists school_conversations_create_school_member on public.school_conversations;
create policy school_conversations_create_school_member
on public.school_conversations
for insert to authenticated
with check (
  created_by=(select auth.uid())
  and private.is_school_message_user((select auth.uid()),school_id)
);

drop policy if exists school_conversation_members_add_same_school on public.school_conversation_members;
create policy school_conversation_members_add_same_school
on public.school_conversation_members
for insert to authenticated
with check (
  private.is_school_message_user((select auth.uid()),school_id)
  and private.is_school_conversation_creator(conversation_id)
  and private.school_conversation_belongs_to_school(conversation_id,school_id)
  and (
    user_id=(select auth.uid())
    or private.can_school_message_user((select auth.uid()),user_id,school_id)
  )
);

drop policy if exists school_messages_send_members on public.school_messages;
create policy school_messages_send_members
on public.school_messages
for insert to authenticated
with check (
  sender_id=(select auth.uid())
  and private.is_school_conversation_member(conversation_id)
  and private.is_school_message_user((select auth.uid()),school_id)
  and exists (
    select 1 from public.school_conversations c
    where c.id=school_messages.conversation_id
      and c.school_id=school_messages.school_id
  )
  and (
    shared_post_id is null
    or exists (
      select 1 from public.blog_posts bp
      where bp.id=school_messages.shared_post_id
        and bp.school_id=school_messages.school_id
    )
  )
);

create or replace function private.enforce_school_message_direct_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator uuid;
  v_role text;
  v_count integer;
begin
  select c.created_by,p.role into v_creator,v_role
  from public.school_conversations c
  join public.profiles p on p.user_id=c.created_by
  where c.id=new.conversation_id;

  if v_creator is null then
    raise exception 'Conversation d’établissement introuvable.' using errcode='23503';
  end if;

  if v_role not in ('school_founder','school_director') then
    select count(*) into v_count
    from public.school_conversation_members m
    where m.conversation_id=new.conversation_id;

    if v_count>2 then
      raise exception 'Les échanges des parents et enseignants sont individuels.' using errcode='42501';
    end if;
  end if;
  return null;
end;
$function$;

drop trigger if exists school_message_direct_only on public.school_conversation_members;
create constraint trigger school_message_direct_only
after insert on public.school_conversation_members
deferrable initially deferred
for each row execute function private.enforce_school_message_direct_only();

revoke all on function private.is_school_message_user(uuid,uuid) from public,anon;
revoke all on function private.can_school_message_user(uuid,uuid,uuid) from public,anon;
revoke all on function private.enforce_school_message_direct_only() from public,anon,authenticated;
grant execute on function private.is_school_message_user(uuid,uuid) to authenticated,service_role;
grant execute on function private.can_school_message_user(uuid,uuid,uuid) to authenticated,service_role;
grant execute on function private.enforce_school_message_direct_only() to service_role;
