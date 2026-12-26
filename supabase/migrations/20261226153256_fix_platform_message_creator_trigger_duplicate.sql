-- Platform creator is already added by the platform_conversations_add_creator trigger.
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
