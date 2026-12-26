-- Atomic school messaging with explicit authorization and subscription checks.
create or replace function public.create_platform_message_conversation(p_subject text,p_body text,p_recipients uuid[])
returns uuid language plpgsql security invoker set search_path=''
as $function$
declare v_id uuid; v_recipients uuid[];
begin
 if (select auth.uid()) is null then raise exception 'Connexion requise.' using errcode='42501'; end if;
 if length(trim(coalesce(p_subject,'')))=0 or length(trim(coalesce(p_subject,'')))>120 or length(trim(coalesce(p_body,'')))=0 or length(trim(coalesce(p_body,'')))>5000 then raise exception 'Objet ou message invalide.' using errcode='22023'; end if;
 select coalesce(array_agg(distinct x),array[]::uuid[]) into v_recipients from unnest(coalesce(p_recipients,array[]::uuid[])) x where x is not null and x<>(select auth.uid());
 if cardinality(v_recipients)=0 then raise exception 'Choisissez au moins un destinataire.' using errcode='22023'; end if;
 if cardinality(v_recipients)>1 and not (select private.is_webmaster_admin()) then raise exception 'Cet échange doit rester individuel.' using errcode='42501'; end if;
 if exists(select 1 from unnest(v_recipients) x where not private.can_platform_message_user(x)) then raise exception 'Un destinataire n’est pas autorisé.' using errcode='42501'; end if;
 insert into public.platform_conversations(created_by,subject) values((select auth.uid()),trim(p_subject)) returning id into v_id;
 insert into public.platform_conversation_members(conversation_id,user_id) select v_id,x from unnest(v_recipients) x;
 insert into public.platform_messages(conversation_id,sender_id,body) values(v_id,(select auth.uid()),trim(p_body));
 return v_id;
end;
$function$;

create or replace function public.create_school_message_conversation(p_school_id uuid,p_subject text,p_body text,p_recipients uuid[])
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid; v_recipients uuid[]; v_role text;
begin
 if (select auth.uid()) is null then raise exception 'Connexion requise.' using errcode='42501'; end if;
 if p_school_id is null or length(trim(coalesce(p_subject,'')))=0 or length(trim(coalesce(p_subject,'')))>120 or length(trim(coalesce(p_body,'')))=0 or length(trim(coalesce(p_body,'')))>5000 then raise exception 'Objet, message ou établissement invalide.' using errcode='22023'; end if;
 if not private.is_school_message_user((select auth.uid()),p_school_id) then raise exception 'Ce compte ne peut pas ouvrir une conversation dans cet établissement.' using errcode='42501'; end if;
 if not private.school_subscription_write_allowed(p_school_id) then raise exception 'Abonnement non régularisé : les nouveaux échanges sont temporairement verrouillés.' using errcode='42501'; end if;
 select coalesce(array_agg(distinct x),array[]::uuid[]) into v_recipients from unnest(coalesce(p_recipients,array[]::uuid[])) x where x is not null and x<>(select auth.uid());
 if cardinality(v_recipients)=0 then raise exception 'Choisissez au moins un destinataire.' using errcode='22023'; end if;
 select p.role into v_role from public.profiles p where p.user_id=(select auth.uid());
 if v_role not in ('school_founder','school_director') and cardinality(v_recipients)>1 then raise exception 'Cet échange doit rester individuel.' using errcode='42501'; end if;
 if exists(select 1 from unnest(v_recipients) x where not private.can_school_message_user((select auth.uid()),x,p_school_id)) then raise exception 'Un destinataire n’est pas autorisé pour cet établissement.' using errcode='42501'; end if;
 insert into public.school_conversations(school_id,conversation_type,subject,created_by) values(p_school_id,case when cardinality(v_recipients)>1 then 'group' else 'direct' end,trim(p_subject),(select auth.uid())) returning id into v_id;
 insert into public.school_conversation_members(conversation_id,school_id,user_id) select v_id,p_school_id,(select auth.uid()) union select v_id,p_school_id,x from unnest(v_recipients) x;
 insert into public.school_messages(conversation_id,school_id,sender_id,body) values(v_id,p_school_id,(select auth.uid()),trim(p_body));
 return v_id;
end;
$function$;
revoke all on function public.create_platform_message_conversation(text,text,uuid[]) from public,anon;
revoke all on function public.create_school_message_conversation(uuid,text,text,uuid[]) from public,anon;
grant execute on function public.create_platform_message_conversation(text,text,uuid[]) to authenticated;
grant execute on function public.create_school_message_conversation(uuid,text,text,uuid[]) to authenticated;
