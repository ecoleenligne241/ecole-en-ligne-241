alter table public.schools
  add column if not exists deleted_at timestamptz,
  add column if not exists storage_quota_mb integer not null default 1000,
  add column if not exists storage_warning_percent integer not null default 80;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='schools_storage_quota_positive') then
    alter table public.schools add constraint schools_storage_quota_positive check (storage_quota_mb > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='schools_storage_warning_range') then
    alter table public.schools add constraint schools_storage_warning_range check (storage_warning_percent between 1 and 100);
  end if;
end $$;
create index if not exists schools_not_deleted_created_idx
  on public.schools (created_at desc) where deleted_at is null;
