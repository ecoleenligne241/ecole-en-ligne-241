-- Keep each user's cover image independent from their avatar and from school branding.
alter table public.profiles
  add column if not exists personal_cover_url text;
