-- Primo passo: schema Supabase.
-- Una sola tabella generica: ogni "record" dell'app (corso, argomento, round, prova...)
-- è una riga con collection + id + data (jsonb). Semplice da sincronizzare tra iPhone e iPad.

create table if not exists public.records (
  user_id    uuid    not null default auth.uid() references auth.users(id) on delete cascade,
  collection text    not null,
  id         text    not null,
  data       jsonb   not null default '{}'::jsonb,
  updated_at bigint  not null,              -- ms, orologio del dispositivo (vince l'ultima modifica)
  deleted    boolean not null default false,
  synced_at  timestamptz not null default now(), -- orologio del server: cursore per il pull
  primary key (user_id, collection, id)
);

create index if not exists records_sync_idx on public.records (user_id, synced_at);

create or replace function public.touch_synced_at() returns trigger
language plpgsql as $$
begin
  new.synced_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists records_touch on public.records;
create trigger records_touch before insert or update on public.records
for each row execute function public.touch_synced_at();

alter table public.records enable row level security;

drop policy if exists "solo i miei record" on public.records;
create policy "solo i miei record" on public.records
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- File caricati (PDF, immagini): bucket privato, una cartella per utente.
insert into storage.buckets (id, name, public)
values ('files', 'files', false)
on conflict (id) do nothing;

drop policy if exists "file: leggo i miei" on storage.objects;
create policy "file: leggo i miei" on storage.objects for select
  using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "file: carico i miei" on storage.objects;
create policy "file: carico i miei" on storage.objects for insert
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "file: cancello i miei" on storage.objects;
create policy "file: cancello i miei" on storage.objects for delete
  using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
