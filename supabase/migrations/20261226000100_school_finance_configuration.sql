-- Web School 241: configuration financière propre à chaque établissement.
alter table public.schools
  add column if not exists finance_accounting_enabled boolean not null default false,
  add column if not exists finance_treasury_enabled boolean not null default false,
  add column if not exists finance_roles_merged boolean not null default false;

alter table public.schools
  drop constraint if exists schools_finance_roles_merged_check;

alter table public.schools
  add constraint schools_finance_roles_merged_check
  check (
    not finance_roles_merged
    or (finance_accounting_enabled and finance_treasury_enabled)
  );
