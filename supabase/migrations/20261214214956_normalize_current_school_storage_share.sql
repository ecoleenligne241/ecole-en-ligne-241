select set_config('request.jwt.claim.role','service_role',true);
update public.schools
set storage_quota_mb = (
  select floor(global_quota_bytes::numeric / 1048576)::integer
  from public.platform_storage_settings where id=true
)
where deleted_at is null
  and (select count(*) from public.schools where deleted_at is null)=1
  and storage_quota_mb < (
    select floor(global_quota_bytes::numeric / 1048576)::integer
    from public.platform_storage_settings where id=true
  );
