
-- Autoriser uniquement la procédure RPC sécurisée de réallocation à franchir
-- le trigger, après sa propre vérification du profil Webmaster.
create or replace function private.enforce_school_storage_allocation()
returns trigger
language plpgsql
security definer
set search_path to 'public','private','pg_temp'
as $function$
declare
  global_bytes bigint;
  already_allocated_mb bigint;
  request_role text := current_setting('request.jwt.claim.role', true);
  allocation_rpc_authorized text := current_setting('app.ws241_storage_allocation_rpc', true);
begin
  if tg_op = 'INSERT' then
    return new;
  end if;
  if new.storage_quota_mb is not distinct from old.storage_quota_mb then
    return new;
  end if;
  if coalesce(request_role, '') <> 'service_role'
     and coalesce(allocation_rpc_authorized, '') <> 'on'
     and not private.is_webmaster_admin() then
    raise exception 'Seul le Webmaster peut modifier le quota de stockage d’un établissement.'
      using errcode = 'insufficient_privilege';
  end if;
  perform 1 from public.platform_storage_settings where id = true for update;
  select global_quota_bytes into global_bytes
  from public.platform_storage_settings where id = true;
  select coalesce(sum(storage_quota_mb), 0)::bigint into already_allocated_mb
  from public.schools
  where deleted_at is null and id <> new.id;
  if (already_allocated_mb + new.storage_quota_mb)::numeric * 1048576 > global_bytes then
    raise exception 'Allocation impossible : la capacité globale restante est insuffisante.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$function$;

create or replace function public.apply_school_storage_allocations(
  p_allocations jsonb,
  p_actor uuid,
  p_mode text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_global_bytes bigint;
  v_school_count integer;
  v_payload_count integer;
  v_sum_mb bigint;
  r record;
begin
  if p_mode is null or p_mode not in ('least_active','proportional') then
    raise exception 'Mode de réallocation invalide.' using errcode='22023';
  end if;
  if p_allocations is null or jsonb_typeof(p_allocations) <> 'array' then
    raise exception 'Répartition invalide.' using errcode='22023';
  end if;
  if not exists (
    select 1 from public.profiles
    where user_id=p_actor and role='webmaster_admin' and school_id is null
  ) then
    raise exception 'Action réservée au Webmaster global.' using errcode='42501';
  end if;
  perform set_config('app.ws241_storage_allocation_rpc', 'on', true);
  perform 1 from public.platform_storage_settings where id=true for update;
  select global_quota_bytes into v_global_bytes
  from public.platform_storage_settings where id=true;
  perform 1 from public.schools where deleted_at is null order by id for update;
  select count(*) into v_school_count from public.schools where deleted_at is null;
  select count(*) into v_payload_count from jsonb_array_elements(p_allocations);
  if v_payload_count <> v_school_count then
    raise exception 'La liste des allocations ne correspond pas aux établissements actifs.' using errcode='22023';
  end if;
  if exists (
    select 1
    from (
      select (value->>'school_id')::uuid as school_id,
             (value->>'quota_mb')::integer as quota_mb,
             (value->>'minimum_mb')::integer as minimum_mb
      from jsonb_array_elements(p_allocations)
    ) a
    left join public.schools s on s.id=a.school_id and s.deleted_at is null
    where s.id is null or a.quota_mb < 1 or a.minimum_mb < 1 or a.quota_mb < a.minimum_mb
  ) then
    raise exception 'Une allocation serait inférieure à la consommation réelle d’un établissement.' using errcode='check_violation';
  end if;
  if exists (
    select 1 from (
      select (value->>'school_id')::uuid as school_id
      from jsonb_array_elements(p_allocations)
    ) a group by school_id having count(*) <> 1
  ) then
    raise exception 'Un établissement apparaît plusieurs fois dans la répartition.' using errcode='22023';
  end if;
  select coalesce(sum((value->>'quota_mb')::bigint),0)
  into v_sum_mb from jsonb_array_elements(p_allocations);
  if v_sum_mb * 1048576 > v_global_bytes then
    raise exception 'La somme des allocations dépasse la capacité globale.' using errcode='check_violation';
  end if;
  for r in
    select s.id, s.storage_quota_mb as old_mb, a.quota_mb as new_mb
    from public.schools s
    join (select (value->>'school_id')::uuid as school_id,
                 (value->>'quota_mb')::integer as quota_mb
          from jsonb_array_elements(p_allocations)) a on a.school_id=s.id
    where s.deleted_at is null and a.quota_mb < s.storage_quota_mb
    order by a.quota_mb asc, s.id
  loop
    update public.schools set storage_quota_mb=r.new_mb where id=r.id;
    insert into public.platform_storage_allocation_events
      (school_id,previous_quota_mb,new_quota_mb,changed_by)
    values (r.id,r.old_mb,r.new_mb,p_actor);
  end loop;
  for r in
    select s.id, s.storage_quota_mb as old_mb, a.quota_mb as new_mb
    from public.schools s
    join (select (value->>'school_id')::uuid as school_id,
                 (value->>'quota_mb')::integer as quota_mb
          from jsonb_array_elements(p_allocations)) a on a.school_id=s.id
    where s.deleted_at is null and a.quota_mb > s.storage_quota_mb
    order by a.quota_mb desc, s.id
  loop
    update public.schools set storage_quota_mb=r.new_mb where id=r.id;
    insert into public.platform_storage_allocation_events
      (school_id,previous_quota_mb,new_quota_mb,changed_by)
    values (r.id,r.old_mb,r.new_mb,p_actor);
  end loop;
  update public.platform_storage_settings
  set allocation_mode=p_mode, updated_by=p_actor, updated_at=now()
  where id=true;
  return jsonb_build_object('success',true,
    'allocated_quota_bytes',v_sum_mb*1048576,
    'remaining_allocation_bytes',greatest(0,v_global_bytes-v_sum_mb*1048576),
    'allocation_mode',p_mode);
end;
$function$;
revoke all on function public.apply_school_storage_allocations(jsonb,uuid,text) from public, anon, authenticated;
grant execute on function public.apply_school_storage_allocations(jsonb,uuid,text) to service_role;
