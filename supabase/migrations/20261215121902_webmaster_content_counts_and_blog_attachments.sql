-- Global publication counters and support for document/link posts.
alter table public.blog_posts
  add column if not exists document_path text,
  add column if not exists link_url text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname='blog_posts_link_url_http_check' and conrelid='public.blog_posts'::regclass) then
    alter table public.blog_posts add constraint blog_posts_link_url_http_check
      check (link_url is null or (length(link_url) <= 2048 and link_url ~* '^https?://'));
  end if;
end $$;

create or replace function private.webmaster_published_content_totals()
returns table(photo_count bigint, document_count bigint, link_count bigint)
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
    coalesce(live.photo_count,0)+coalesce(archived.photo_count,0),
    coalesce(live.document_count,0)+coalesce(archived.document_count,0),
    coalesce(live.link_count,0)+coalesce(archived.link_count,0)
  from (
    select
      count(*) filter (where b.image_path is not null) as photo_count,
      count(*) filter (where b.document_path is not null) as document_count,
      count(*) filter (where b.link_url is not null) as link_count
    from public.blog_posts b
    join public.schools s on s.id=b.school_id
    where s.deleted_at is null
  ) live
  cross join (
    select
      count(*) filter (where p.post->'post'->>'image_path' is not null) as photo_count,
      count(*) filter (where p.post->'post'->>'document_path' is not null) as document_count,
      count(*) filter (where p.post->'post'->>'link_url' is not null) as link_count
    from public.school_blog_archives a
    join public.schools s on s.id=a.school_id
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(a.archive_data->'posts')='array'
        then a.archive_data->'posts' else '[]'::jsonb end
    ) as p(post)
    where s.deleted_at is null
  ) archived;
end;
$$;
revoke all on function private.webmaster_published_content_totals() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.webmaster_published_content_totals() to authenticated;

create or replace function public.webmaster_published_content_totals()
returns table(photo_count bigint, document_count bigint, link_count bigint)
language sql
security invoker
set search_path = pg_catalog, public, private
as $$ select * from private.webmaster_published_content_totals(); $$;
revoke all on function public.webmaster_published_content_totals() from public, anon;
grant execute on function public.webmaster_published_content_totals() to authenticated;
