create or replace function private.webmaster_platform_totals(p_academic_year text)
returns table(establishment_count bigint, classroom_count bigint, student_count bigint)
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if not private.is_webmaster_admin() then
    raise exception 'Accès réservé au Webmaster.' using errcode = '42501';
  end if;
  return query
  select
    (select count(*) from public.schools s where s.deleted_at is null),
    (select count(*) from public.classrooms c join public.schools s on s.id=c.school_id where s.deleted_at is null),
    (select count(distinct e.student_id) from public.student_enrollments e join public.schools s on s.id=e.school_id where s.deleted_at is null and e.status='active' and e.academic_year=p_academic_year);
end;
$$;
revoke all on function private.webmaster_platform_totals(text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.webmaster_platform_totals(text) to authenticated;

create or replace function public.webmaster_platform_totals(p_academic_year text)
returns table(establishment_count bigint, classroom_count bigint, student_count bigint)
language sql
security invoker
set search_path = pg_catalog, public, private
as $$ select * from private.webmaster_platform_totals(p_academic_year); $$;
revoke all on function public.webmaster_platform_totals(text) from public, anon;
grant execute on function public.webmaster_platform_totals(text) to authenticated;
