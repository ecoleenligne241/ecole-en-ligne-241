alter table public.profiles
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists gender text,
  add column if not exists civility text,
  add column if not exists avatar_url text;

alter table public.profiles
  drop constraint if exists profiles_gender_check,
  add constraint profiles_gender_check
    check (gender is null or gender in ('female','male','other','undisclosed')),
  drop constraint if exists profiles_civility_check,
  add constraint profiles_civility_check
    check (civility is null or civility in ('monsieur','madame','mademoiselle','neutre'));

alter table public.schools
  add column if not exists neighborhood text,
  add column if not exists city text,
  add column if not exists country text not null default 'Gabon',
  add column if not exists logo_url text,
  add column if not exists responsible_name text,
  add column if not exists responsible_phone text,
  add column if not exists responsible_email text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('school-logos', 'school-logos', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
set public = true, file_size_limit = 5242880,
    allowed_mime_types = array['image/png','image/jpeg','image/webp'];

drop policy if exists "School logos are publicly readable" on storage.objects;
create policy "School logos are publicly readable"
on storage.objects for select to anon, authenticated
using (bucket_id = 'school-logos');

drop policy if exists "Only webmaster can upload school logos" on storage.objects;
create policy "Only webmaster can upload school logos"
on storage.objects for insert to authenticated
with check (bucket_id = 'school-logos' and exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid()) and p.role = 'webmaster_admin' and p.school_id is null
));

drop policy if exists "Only webmaster can update school logos" on storage.objects;
create policy "Only webmaster can update school logos"
on storage.objects for update to authenticated
using (bucket_id = 'school-logos' and exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid()) and p.role = 'webmaster_admin' and p.school_id is null
))
with check (bucket_id = 'school-logos' and exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid()) and p.role = 'webmaster_admin' and p.school_id is null
));

drop policy if exists "Only webmaster can delete school logos" on storage.objects;
create policy "Only webmaster can delete school logos"
on storage.objects for delete to authenticated
using (bucket_id = 'school-logos' and exists (
  select 1 from public.profiles p
  where p.user_id = (select auth.uid()) and p.role = 'webmaster_admin' and p.school_id is null
));

drop policy if exists "Users can update their own profile details" on public.profiles;
create policy "Users can update their own profile details"
on public.profiles for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);