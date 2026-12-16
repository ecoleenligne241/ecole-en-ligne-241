alter table public.password_reset_audit
  drop constraint if exists password_reset_audit_action_check;
alter table public.password_reset_audit
  add constraint password_reset_audit_action_check
  check (action = any (array[
    'default_password_generated'::text,
    'password_reset_completed'::text,
    'temporary_code_generated'::text,
    'temporary_code_used'::text
  ]));