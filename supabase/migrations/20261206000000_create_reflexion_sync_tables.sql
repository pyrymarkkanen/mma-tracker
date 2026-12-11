-- Normalized sync tables for Reflexion with composite PK (user_id, id)
-- Composite PK is required because default seed items share deterministic IDs (e.g. 'topic-boxing', 'tech-jab') across users.

create table if not exists public.topics (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  color text not null default '#3b82f6',
  category text not null default 'mma' check (category in ('mma', 'other')),
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null,
  primary key (user_id, id)
);

create table if not exists public.techniques (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  topic_id text not null,
  proficiency text not null default 'learning' check (proficiency in ('learning', 'drilling', 'sparring_ready', 'go_to')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null,
  primary key (user_id, id)
);

create table if not exists public.training_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  date date not null,
  duration_minutes integer not null check (duration_minutes > 0),
  rpe smallint not null check (rpe >= 1 and rpe <= 10),
  session_types text[] not null default '{}',
  topic_ids text[] not null default '{}',
  technique_ids text[] not null default '{}',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null,
  primary key (user_id, id)
);

-- Indexes for per-user sync & query performance
create index if not exists topics_user_updated_idx on public.topics (user_id, updated_at desc);
create index if not exists techniques_user_topic_idx on public.techniques (user_id, topic_id);
create index if not exists techniques_user_updated_idx on public.techniques (user_id, updated_at desc);
create index if not exists training_sessions_user_date_idx on public.training_sessions (user_id, date desc);
create index if not exists training_sessions_user_updated_idx on public.training_sessions (user_id, updated_at desc);

-- Explicit Data API grants (authenticated only; revoke anon)
revoke all on public.topics, public.techniques, public.training_sessions from anon;
grant select, insert, update, delete on public.topics, public.techniques, public.training_sessions to authenticated;

-- Enable Row Level Security
alter table public.topics enable row level security;
alter table public.techniques enable row level security;
alter table public.training_sessions enable row level security;

-- RLS Policies: topics
create policy "topics_select_own" on public.topics
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "topics_insert_own" on public.topics
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "topics_update_own" on public.topics
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "topics_delete_own" on public.topics
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- RLS Policies: techniques
create policy "techniques_select_own" on public.techniques
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "techniques_insert_own" on public.techniques
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "techniques_update_own" on public.techniques
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "techniques_delete_own" on public.techniques
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- RLS Policies: training_sessions
create policy "training_sessions_select_own" on public.training_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "training_sessions_insert_own" on public.training_sessions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "training_sessions_update_own" on public.training_sessions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "training_sessions_delete_own" on public.training_sessions
  for delete to authenticated
  using ((select auth.uid()) = user_id);
