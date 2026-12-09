-- Add next_focus to training_sessions and create user_preferences table with RLS

alter table public.training_sessions
  add column if not exists next_focus text not null default '';

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  weekly_goal_mode text not null default 'sessions' check (weekly_goal_mode in ('sessions', 'minutes')),
  weekly_goal_sessions smallint not null default 3 check (weekly_goal_sessions >= 1 and weekly_goal_sessions <= 21),
  weekly_goal_minutes integer not null default 180 check (weekly_goal_minutes >= 15 and weekly_goal_minutes <= 2400),
  focus_technique_ids text[] not null default '{}',
  templates jsonb not null default '[]'::jsonb,
  custom_timer_presets jsonb not null default '[]'::jsonb,
  dismissed_proficiency_nudges jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Explicit Data API grants (authenticated only; revoke anon)
revoke all on public.user_preferences from anon;
grant select, insert, update, delete on public.user_preferences to authenticated;

-- Enable Row Level Security
alter table public.user_preferences enable row level security;

create policy "user_preferences_select_own" on public.user_preferences
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "user_preferences_insert_own" on public.user_preferences
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "user_preferences_update_own" on public.user_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "user_preferences_delete_own" on public.user_preferences
  for delete to authenticated
  using ((select auth.uid()) = user_id);
