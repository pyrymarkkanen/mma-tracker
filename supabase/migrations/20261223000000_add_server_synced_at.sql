-- Add server-managed synced_at watermark for reliable offline multi-device delta sync.
-- Clients filter delta pulls on synced_at (server clock) instead of updated_at (client offline mutation clock),
-- so delayed offline pushes from another device are never missed by subsequent delta pulls.

alter table public.topics
  add column if not exists synced_at timestamptz not null default now();

alter table public.techniques
  add column if not exists synced_at timestamptz not null default now();

alter table public.training_sessions
  add column if not exists synced_at timestamptz not null default now();

create or replace function public.set_server_synced_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.synced_at := now();
  return new;
end;
$$;

drop trigger if exists topics_set_server_synced_at on public.topics;
create trigger topics_set_server_synced_at
  before insert or update on public.topics
  for each row
  execute function public.set_server_synced_at();

drop trigger if exists techniques_set_server_synced_at on public.techniques;
create trigger techniques_set_server_synced_at
  before insert or update on public.techniques
  for each row
  execute function public.set_server_synced_at();

drop trigger if exists training_sessions_set_server_synced_at on public.training_sessions;
create trigger training_sessions_set_server_synced_at
  before insert or update on public.training_sessions
  for each row
  execute function public.set_server_synced_at();

create index if not exists topics_user_synced_idx
  on public.topics (user_id, synced_at desc);

create index if not exists techniques_user_synced_idx
  on public.techniques (user_id, synced_at desc);

create index if not exists training_sessions_user_synced_idx
  on public.training_sessions (user_id, synced_at desc);
