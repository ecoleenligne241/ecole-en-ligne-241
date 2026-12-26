alter table public.notifications add column if not exists dismissed_at timestamptz;
create index if not exists notifications_pending_user_created_idx on public.notifications(user_id,created_at desc) where dismissed_at is null;
create or replace function public.ws241_consume_notification(p_notification_id uuid)
returns jsonb language plpgsql security definer set search_path=public,private,pg_temp
as $function$
declare v_uid uuid:=auth.uid(); v_notification public.notifications%rowtype; v_route text:='home'; v_target_user_id uuid:=null;
begin
 if v_uid is null then raise exception 'Authentification requise.' using errcode='42501'; end if;
 if p_notification_id is null then raise exception 'Notification invalide.' using errcode='22023'; end if;
 select * into v_notification from public.notifications where id=p_notification_id and user_id=v_uid and dismissed_at is null for update;
 if not found then raise exception 'Cette notification a déjà été traitée ou n’existe plus.' using errcode='P0002'; end if;
 if v_notification.notification_type='friend_request' then
  v_route:='friends';
  select f.requester_id into v_target_user_id from public.ws241_friendships f where f.id=v_notification.reference_id and f.addressee_id=v_uid and f.status='pending';
 elsif v_notification.notification_type='friend_accepted' then v_route:='friends';
 elsif v_notification.notification_type like 'blog_%' then v_route:='blog';
 elsif v_notification.notification_type like '%support%' or v_notification.notification_type='password_reset_request' then v_route:='support';
 elsif v_notification.notification_type like 'attendance%' then v_route:='attendance';
 elsif v_notification.notification_type='staff_role_change' then v_route:='personnel';
 elsif v_notification.notification_type like 'live_%' then v_route:='live';
 elsif v_notification.notification_type like 'billing_%' then v_route:='billing';
 end if;
 update public.notifications set read_at=coalesce(read_at,now()),dismissed_at=now() where id=v_notification.id and user_id=v_uid;
 return jsonb_build_object('notification_type',v_notification.notification_type,'reference_id',v_notification.reference_id,'school_id',v_notification.school_id,'route',v_route,'target_user_id',v_target_user_id);
end;
$function$;
revoke all on function public.ws241_consume_notification(uuid) from public,anon;
grant execute on function public.ws241_consume_notification(uuid) to authenticated;
