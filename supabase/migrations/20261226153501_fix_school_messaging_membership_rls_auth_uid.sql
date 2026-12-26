create or replace function private.is_school_conversation_member(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path=''
as $function$
 select exists(select 1 from public.school_conversation_members m where m.conversation_id=p_conversation_id and m.user_id=(select auth.uid()));
$function$;
