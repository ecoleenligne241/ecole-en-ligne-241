-- Ne jamais exposer les identifiants internes ni la signature privée d'un agent aux écoles.
revoke select, insert, update, delete on public.commercial_agents from authenticated;
grant select (
  id,first_name,last_name,phone,email,photo_url,zone,notes,status,created_at,
  terminated_at,agent_code,account_status,contract_status
) on public.commercial_agents to authenticated;
