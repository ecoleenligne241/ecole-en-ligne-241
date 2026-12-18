-- Le fil global ne doit afficher que les offres des établissements actifs.
drop policy if exists "Published service promotions are visible to all members" on public.school_service_promotions;
create policy "Published service promotions are visible to all members"
on public.school_service_promotions for select to authenticated
using (
  (
    status='published'
    and (starts_at is null or starts_at<=now())
    and (ends_at is null or ends_at>=now())
    and exists (select 1 from public.schools s where s.id=school_service_promotions.school_id and s.status='active' and s.deleted_at is null)
  )
  or (select private.can_manage_school_service_promotions(school_id))
);
