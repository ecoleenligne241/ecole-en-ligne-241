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
  v_has_parent boolean;
begin
  select c.created_by,p.role into v_creator,v_role
  from public.school_conversations c
  join public.profiles p on p.user_id=c.created_by
  where c.id=new.conversation_id;

  if v_creator is null then
    raise exception 'Conversation d’établissement introuvable.' using errcode='23503';
  end if;

  select count(*),coalesce(bool_or(p.role='parent'),false)
    into v_count,v_has_parent
  from public.school_conversation_members m
  left join public.profiles p on p.user_id=m.user_id
  where m.conversation_id=new.conversation_id;

  if v_count>2 and (
    v_role not in ('school_founder','school_director')
    or v_has_parent
  ) then
    raise exception 'Les échanges impliquant un parent restent individuels.' using errcode='42501';
  end if;
  return null;
end;
$function$;