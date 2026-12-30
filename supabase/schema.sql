-- Run once in Supabase > SQL Editor.
create table if not exists rooms   (code text primary key, state jsonb not null, created_at timestamptz default now());
create table if not exists players (room text not null references rooms(code) on delete cascade, id text not null, data jsonb not null, primary key (room, id));
create table if not exists events  (id bigint generated always as identity primary key, room text not null references rooms(code) on delete cascade, data jsonb not null, created_at timestamptz default now());
create index if not exists events_room on events(room, id desc);

-- Casual game: anyone with the anon key + a room code can read/write that room.
alter table rooms enable row level security;
alter table players enable row level security;
alter table events enable row level security;
create policy "rooms open"   on rooms   for all to anon using (true) with check (true);
create policy "players open" on players for all to anon using (true) with check (true);
create policy "events open"  on events  for all to anon using (true) with check (true);

-- Live updates
alter publication supabase_realtime add table rooms, players, events;

-- Photo storage (public bucket, 5 MB cap per file)
insert into storage.buckets (id, name, public, file_size_limit) values ('photos', 'photos', true, 5242880) on conflict (id) do nothing;
create policy "photos read"   on storage.objects for select to anon using (bucket_id = 'photos');
create policy "photos upload" on storage.objects for insert to anon with check (bucket_id = 'photos');
create policy "photos update" on storage.objects for update to anon using (bucket_id = 'photos');

-- Optional cleanup: delete rooms older than 3 days (run manually or via pg_cron)
-- delete from rooms where created_at < now() - interval '3 days';
