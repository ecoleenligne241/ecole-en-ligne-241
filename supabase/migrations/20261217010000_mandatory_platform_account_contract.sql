-- Contrat d’utilisation obligatoire après le remplacement du mot de passe initial.
alter table public.profiles
  add column if not exists must_sign_platform_contract boolean not null default false,
  add column if not exists platform_contract_signature_name text,
  add column if not exists platform_contract_phone text,
  add column if not exists platform_contract_city text,
  add column if not exists platform_contract_version text,
  add column if not exists platform_contract_signed_at timestamptz;

create index if not exists profiles_pending_platform_contract_idx
  on public.profiles(user_id) where must_sign_platform_contract = true;

-- Aucun compte existant n'est supprimé ni forcé à signer rétroactivement.
