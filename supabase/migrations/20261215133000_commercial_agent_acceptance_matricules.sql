CREATE SEQUENCE IF NOT EXISTS public.commercial_agent_matricule_seq START WITH 1 INCREMENT BY 1;

ALTER TABLE public.commercial_agents
  ADD COLUMN IF NOT EXISTS matricule text;

WITH ordered AS (
  SELECT id, row_number() OVER (ORDER BY contract_signed_at NULLS LAST, created_at, id) AS n
  FROM public.commercial_agents
  WHERE contract_status = 'accepted' AND contract_signed_at IS NOT NULL AND matricule IS NULL
)
UPDATE public.commercial_agents a
SET matricule = 'EEL-AG' || lpad(ordered.n::text, 2, '0')
FROM ordered
WHERE a.id = ordered.id;

CREATE UNIQUE INDEX IF NOT EXISTS commercial_agents_matricule_unique
  ON public.commercial_agents (matricule)
  WHERE matricule IS NOT NULL;

DO $$
DECLARE max_n bigint;
BEGIN
  SELECT max(substring(matricule from 7)::bigint)
  INTO max_n
  FROM public.commercial_agents
  WHERE matricule ~ '^EEL-AG[0-9]+$';
  IF max_n IS NULL THEN
    PERFORM setval('public.commercial_agent_matricule_seq', 1, false);
  ELSE
    PERFORM setval('public.commercial_agent_matricule_seq', max_n, true);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.accept_commercial_agent_contract(
  p_agent_id uuid,
  p_signature_name text,
  p_contract_version text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE assigned_matricule text;
BEGIN
  UPDATE public.commercial_agents
  SET matricule = COALESCE(
        matricule,
        'EEL-AG' || lpad(nextval('public.commercial_agent_matricule_seq')::text, 2, '0')
      ),
      contract_status = 'accepted',
      account_status = 'active',
      contract_signature_name = p_signature_name,
      contract_signed_at = now(),
      contract_version = p_contract_version
  WHERE id = p_agent_id
    AND account_status = 'pending_contract'
    AND contract_status = 'pending'
  RETURNING matricule INTO assigned_matricule;

  IF assigned_matricule IS NULL THEN
    RAISE EXCEPTION 'Ce contrat n’est plus en attente de signature.';
  END IF;

  RETURN assigned_matricule;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_commercial_agent_contract(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_commercial_agent_contract(uuid, text, text) TO service_role;
