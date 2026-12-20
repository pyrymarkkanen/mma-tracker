-- Add extended user_preferences columns (default session values and custom focus note)

alter table public.user_preferences
  add column if not exists default_duration_minutes integer null,
  add column if not exists default_rpe smallint null,
  add column if not exists custom_focus_note text null,
  add column if not exists custom_focus_updated_at timestamptz null,
  add column if not exists dismissed_focus_session_id text null;
