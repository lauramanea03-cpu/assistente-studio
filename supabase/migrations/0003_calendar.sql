-- Per il calendario «Primo passo» (Edge Function "calendar"): la funzione legge con il ruolo service_role
-- le date d'esame di chi ha il link segreto. Nei progetti recenti anche service_role va autorizzato a mano.
grant usage on schema public to service_role;
grant select on table public.records to service_role;
