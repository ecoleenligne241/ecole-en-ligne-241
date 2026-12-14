alter table public.platform_storage_settings
  add column if not exists allocation_mode text not null default 'least_active';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.platform_storage_settings'::regclass
      and conname = 'platform_storage_settings_allocation_mode_check'
  ) then
    alter table public.platform_storage_settings
      add constraint platform_storage_settings_allocation_mode_check
      check (allocation_mode in ('least_active','proportional'));
  end if;
end $$;

create or replace function private.rebalance_school_storage_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_total_mb bigint;
  v_ids uuid[];
  v_min_mb bigint[];
  v_alloc_mb bigint[];
  v_count integer;
  v_remaining bigint;
  v_pending integer;
  v_share bigint;
  v_remainder bigint;
  v_locked integer;
  i integer;
  v_old_mb integer;
  v_actor uuid;
begin
  if new.deleted_at is not null then
    return new;
  end if;
  perform 1 from public.platform_storage_settings where id = true for update;
  select floor(global_quota_bytes::numeric / 1048576)::bigint into v_total_mb
  from public.platform_storage_settings where id = true;

  select array_agg(x.id order by x.created_at, x.id),
         array_agg(x.minimum_mb order by x.created_at, x.id)
  into v_ids, v_min_mb
  from (
    select s.id, s.created_at,
      greatest(1, ceil(coalesce(sum(
        case when (o.metadata->>'size') ~ '^[0-9]+$'
             then (o.metadata->>'size')::numeric else 0 end
      ),0) / 1048576)::bigint) as minimum_mb
    from public.schools s
    left join storage.objects o on o.name like s.id::text || '/%'
    where s.deleted_at is null
    group by s.id, s.created_at
  ) x;

  v_count := coalesce(array_length(v_ids,1),0);
  if v_count = 0 then return new; end if;
  if (select sum(x) from unnest(v_min_mb) as x) > v_total_mb then
    raise exception 'La capacité globale ne permet pas de couvrir la consommation actuelle des établissements.'
      using errcode = 'check_violation';
  end if;

  v_alloc_mb := array_fill(0::bigint, array[v_count]);
  v_remaining := v_total_mb;
  v_pending := v_count;
  loop
    exit when v_pending <= 0;
    v_share := floor(v_remaining::numeric / v_pending)::bigint;
    v_locked := 0;
    for i in 1..v_count loop
      if v_alloc_mb[i] = 0 and v_min_mb[i] > v_share then
        v_alloc_mb[i] := v_min_mb[i];
        v_remaining := v_remaining - v_min_mb[i];
        v_pending := v_pending - 1;
        v_locked := v_locked + 1;
      end if;
    end loop;
    if v_locked = 0 then
      v_share := floor(v_remaining::numeric / v_pending)::bigint;
      v_remainder := v_remaining - (v_share * v_pending);
      for i in 1..v_count loop
        if v_alloc_mb[i] = 0 then
          v_alloc_mb[i] := v_share + case when v_remainder > 0 then 1 else 0 end;
          if v_remainder > 0 then v_remainder := v_remainder - 1; end if;
        end if;
      end loop;
      exit;
    end if;
  end loop;

  if exists (select 1 from unnest(v_alloc_mb) as a where a < 1 or a > 2147483647) then
    raise exception 'La répartition calculée est invalide pour le nombre d’établissements.'
      using errcode = 'check_violation';
  end if;
  v_actor := coalesce(new.created_by, auth.uid());

  for i in 1..v_count loop
    select storage_quota_mb into v_old_mb from public.schools where id = v_ids[i];
    if v_ids[i] <> new.id and v_old_mb > v_alloc_mb[i] then
      update public.schools set storage_quota_mb = v_alloc_mb[i]::integer where id = v_ids[i];
      if v_actor is not null then
        insert into public.platform_storage_allocation_events
          (school_id, previous_quota_mb, new_quota_mb, changed_by)
        values (v_ids[i], v_old_mb, v_alloc_mb[i]::integer, v_actor);
      end if;
    end if;
  end loop;

  for i in 1..v_count loop
    if v_ids[i] <> new.id then
      select storage_quota_mb into v_old_mb from public.schools where id = v_ids[i];
      if v_old_mb < v_alloc_mb[i] then
        update public.schools set storage_quota_mb = v_alloc_mb[i]::integer where id = v_ids[i];
        if v_actor is not null then
          insert into public.platform_storage_allocation_events
            (school_id, previous_quota_mb, new_quota_mb, changed_by)
          values (v_ids[i], v_old_mb, v_alloc_mb[i]::integer, v_actor);
        end if;
      end if;
    end if;
  end loop;

  select storage_quota_mb into v_old_mb from public.schools where id = new.id;
  if v_old_mb is distinct from v_alloc_mb[array_position(v_ids,new.id)]::integer then
    update public.schools
      set storage_quota_mb = v_alloc_mb[array_position(v_ids,new.id)]::integer
    where id = new.id;
    if v_actor is not null then
      insert into public.platform_storage_allocation_events
        (school_id, previous_quota_mb, new_quota_mb, changed_by)
      values (new.id, v_old_mb, v_alloc_mb[array_position(v_ids,new.id)]::integer, v_actor);
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists rebalance_school_storage_after_insert on public.schools;
create trigger rebalance_school_storage_after_insert
after insert on public.schools
for each row execute function private.rebalance_school_storage_after_insert();
