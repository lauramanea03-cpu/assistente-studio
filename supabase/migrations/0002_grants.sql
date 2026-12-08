-- Nei progetti Supabase recenti le tabelle create via SQL non sono più esposte da sole all'API:
-- senza questi permessi la sync risponde "permission denied for table records" (42501).
-- Solo agli utenti loggati (authenticated), non ad anon: la RLS limita comunque ognuno ai propri record.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.records to authenticated;
