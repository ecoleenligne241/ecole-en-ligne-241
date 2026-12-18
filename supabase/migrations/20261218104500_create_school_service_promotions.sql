-- Services et promotions gérés par la haute administration de chaque établissement.
create table if not exists public.school_service_promotions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  offer_type text not null check (offer_type in ('service','promotion')),
  title text not null check (length(btrim(title)) between 2 and 160),
  description text not null check (length(btrim(description)) between 2 and 5000),
  responsible_user_id uuid references auth.users(id) on delete set null,
  responsible_name text not null check (length(btrim(responsible_name)) between 2 and 160),
  conditions text check (conditions is null or length(conditions) <= 3000),
  starts_at timestamptz,
  ends_at timestamptz,
  image_path text,
  status text not null default 'published' check (status in ('published','draft','archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_service_promotions_valid_period check (ends_at is null or starts_at is null or ends_at > starts_at),
  constraint school_service_promotions_promotion_dates check (offer_type <> 'promotion' or (starts_at is not null and ends_at is not null and ends_at > starts_at))
);
create index if not exists school_service_promotions_public_feed_idx on public.school_service_promotions(status, starts_at, ends_at, created_at desc);
create index if not exists school_service_promotions_school_idx on public.school_service_promotions(school_id, status, created_at desc);

create or replace function private.can_manage_school_service_promotions(p_school_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.school_id = p_school_id
      and (
        p.role in ('school_founder','school_director')
        or (p.role = 'school_staff' and exists (
          select 1 from public.staff_assignments sa
          where sa.user_id=p.user_id and sa.school_id=p_school_id
            and sa.is_active is true and sa.ended_at is null and sa.service_schedule_id is null
            and (
              coalesce(sa.position_title,'') ~* 'secr[ée]taire|secr[ée]tariat'
              or coalesce(sa.position_code,'') ~* 'secr[ée]taire|secr[ée]tariat|secretary'
            )
        ))
      )
  );
$function$;
revoke all on function private.can_manage_school_service_promotions(uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.can_manage_school_service_promotions(uuid) to authenticated;

alter table public.school_service_promotions enable row level security;
grant select, insert, update, delete on public.school_service_promotions to authenticated;

drop policy if exists "Published service promotions are visible to all members" on public.school_service_promotions;
create policy "Published service promotions are visible to all members" on public.school_service_promotions
for select to authenticated using (
  (status='published' and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>=now())
   and exists (select 1 from public.schools s where s.id=school_service_promotions.school_id and s.status='active' and s.deleted_at is null))
  or (select private.can_manage_school_service_promotions(school_id))
);
drop policy if exists "School leadership and secretary can publish service promotions" on public.school_service_promotions;
create policy "School leadership and secretary can publish service promotions" on public.school_service_promotions
for insert to authenticated with check ((select private.can_manage_school_service_promotions(school_id)) and created_by=(select auth.uid()));
drop policy if exists "School leadership and secretary can update service promotions" on public.school_service_promotions;
create policy "School leadership and secretary can update service promotions" on public.school_service_promotions
for update to authenticated using ((select private.can_manage_school_service_promotions(school_id)))
with check ((select private.can_manage_school_service_promotions(school_id)));
drop policy if exists "School leadership and secretary can delete service promotions" on public.school_service_promotions;
create policy "School leadership and secretary can delete service promotions" on public.school_service_promotions
for delete to authenticated using ((select private.can_manage_school_service_promotions(school_id)));

drop policy if exists "Published service promotion images are visible globally" on storage.objects;
create policy "Published service promotion images are visible globally" on storage.objects
for select to authenticated using (
  bucket_id='school-blog' and exists (
    select 1 from public.school_service_promotions o
    where o.image_path=objects.name and o.status='published'
      and (o.starts_at is null or o.starts_at<=now()) and (o.ends_at is null or o.ends_at>=now())
  )
);
