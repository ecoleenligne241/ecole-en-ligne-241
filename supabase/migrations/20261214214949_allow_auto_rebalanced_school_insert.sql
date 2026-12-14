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
begin
  if tg_op = 'INSERT' then
    return new;
  end if;
  if new.storage_quota_mb is not distinct from old.storage_quota_mb then
    return new;
  end if;
  if coalesce(request_role, '') <> 'service_role'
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
