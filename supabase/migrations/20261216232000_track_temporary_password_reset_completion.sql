alter table public.password_reset_codes
  add column if not exists completed_at timestamptz;