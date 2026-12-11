alter table public.staff_assignments alter column position_identifier drop not null;

create or replace function private.assign_school_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_at is null then
    new.created_at := now();
  end if;
  new.school_code := 'EEL-' ||
    to_char(new.created_at at time zone 'Africa/Libreville', 'YYYYMMDD') ||
    '-1' || private.school_letters(nextval('public.school_code_seq'));
  return new;
end;
$$;
revoke all on function private.assign_school_code() from public, anon, authenticated;
