create or replace function private.is_platform_conversation_member_for_user(p_conversation_id uuid,p_user_id uuid)
returns boolean language sql stable security definer set search_path=''
as $function$ select p_user_id is not null and exists(select 1 from public.platform_conversation_members m where m.conversation_id=p_conversation_id and m.user_id=p_user_id); $function$;
create or replace function private.is_platform_conversation_creator_for_user(p_conversation_id uuid,p_user_id uuid)
returns boolean language sql stable security definer set search_path=''
as $function$ select p_user_id is not null and exists(select 1 from public.platform_conversations c where c.id=p_conversation_id and c.created_by=p_user_id); $function$;
create or replace function private.is_school_conversation_member_for_user(p_conversation_id uuid,p_user_id uuid)
returns boolean language sql stable security definer set search_path=''
as $function$ select p_user_id is not null and exists(select 1 from public.school_conversation_members m where m.conversation_id=p_conversation_id and m.user_id=p_user_id); $function$;
create or replace function private.is_school_conversation_creator_for_user(p_conversation_id uuid,p_user_id uuid)
returns boolean language sql stable security definer set search_path=''
as $function$ select p_user_id is not null and exists(select 1 from public.school_conversations c where c.id=p_conversation_id and c.created_by=p_user_id); $function$;
grant execute on function private.is_platform_conversation_member_for_user(uuid,uuid) to authenticated;
grant execute on function private.is_platform_conversation_creator_for_user(uuid,uuid) to authenticated;
grant execute on function private.is_school_conversation_member_for_user(uuid,uuid) to authenticated;
grant execute on function private.is_school_conversation_creator_for_user(uuid,uuid) to authenticated;

drop policy if exists platform_conversation_members_read on public.platform_conversation_members;
create policy platform_conversation_members_read on public.platform_conversation_members for select to authenticated using (user_id=(select auth.uid()) or private.is_platform_conversation_member_for_user(conversation_id,(select auth.uid())));
drop policy if exists platform_conversation_members_update_read_state on public.platform_conversation_members;
create policy platform_conversation_members_update_read_state on public.platform_conversation_members for update to authenticated using (user_id=(select auth.uid()) and private.is_platform_conversation_member_for_user(conversation_id,(select auth.uid()))) with check (user_id=(select auth.uid()) and private.is_platform_conversation_member_for_user(conversation_id,(select auth.uid())));
drop policy if exists platform_conversation_members_add_authorized on public.platform_conversation_members;
create policy platform_conversation_members_add_authorized on public.platform_conversation_members for insert to authenticated with check (private.is_platform_conversation_creator_for_user(conversation_id,(select auth.uid())) and (user_id=(select auth.uid()) or private.can_platform_message_user(user_id)));
drop policy if exists platform_conversations_read_members on public.platform_conversations;
create policy platform_conversations_read_members on public.platform_conversations for select to authenticated using (created_by=(select auth.uid()) or private.is_platform_conversation_member_for_user(id,(select auth.uid())));
drop policy if exists platform_messages_read_members on public.platform_messages;
create policy platform_messages_read_members on public.platform_messages for select to authenticated using (private.is_platform_conversation_member_for_user(conversation_id,(select auth.uid())));
drop policy if exists platform_messages_send_members on public.platform_messages;
create policy platform_messages_send_members on public.platform_messages for insert to authenticated with check (sender_id=(select auth.uid()) and private.is_platform_conversation_member_for_user(conversation_id,(select auth.uid())));

drop policy if exists school_conversation_members_add_same_school on public.school_conversation_members;
create policy school_conversation_members_add_same_school on public.school_conversation_members for insert to authenticated with check (
 private.is_school_message_user((select auth.uid()),school_id)
 and private.is_school_conversation_creator_for_user(conversation_id,(select auth.uid()))
 and private.school_conversation_belongs_to_school(conversation_id,school_id)
 and (user_id=(select auth.uid()) or private.can_school_message_user((select auth.uid()),user_id,school_id))
);
drop policy if exists school_conversation_members_read_members on public.school_conversation_members;
create policy school_conversation_members_read_members on public.school_conversation_members for select to authenticated using (user_id=(select auth.uid()) or private.is_school_conversation_member_for_user(conversation_id,(select auth.uid())));
drop policy if exists school_conversation_members_update_read_state on public.school_conversation_members;
create policy school_conversation_members_update_read_state on public.school_conversation_members for update to authenticated using (user_id=(select auth.uid()) and private.is_school_conversation_member_for_user(conversation_id,(select auth.uid()))) with check (user_id=(select auth.uid()) and private.is_school_conversation_member_for_user(conversation_id,(select auth.uid())));
drop policy if exists school_conversations_read_members on public.school_conversations;
create policy school_conversations_read_members on public.school_conversations for select to authenticated using (private.is_school_conversation_member_for_user(id,(select auth.uid())));
drop policy if exists school_conversations_update_creator on public.school_conversations;
create policy school_conversations_update_creator on public.school_conversations for update to authenticated using (created_by=(select auth.uid()) and private.is_school_conversation_member_for_user(id,(select auth.uid()))) with check (created_by=(select auth.uid()) and private.is_school_conversation_member_for_user(id,(select auth.uid())));
drop policy if exists school_messages_read_members on public.school_messages;
create policy school_messages_read_members on public.school_messages for select to authenticated using (private.is_school_conversation_member_for_user(conversation_id,(select auth.uid())));
drop policy if exists school_messages_send_members on public.school_messages;
create policy school_messages_send_members on public.school_messages for insert to authenticated with check (
 sender_id=(select auth.uid())
 and private.is_school_conversation_member_for_user(conversation_id,(select auth.uid()))
 and private.is_school_message_user((select auth.uid()),school_id)
 and exists(select 1 from public.school_conversations c where c.id=school_messages.conversation_id and c.school_id=school_messages.school_id)
 and (shared_post_id is null or exists(select 1 from public.blog_posts bp where bp.id=school_messages.shared_post_id and bp.school_id=school_messages.school_id))
);
