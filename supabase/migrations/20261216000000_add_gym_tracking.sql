-- Add gym / strength tracking support to training_sessions and user_preferences

alter table public.training_sessions
  add column if not exists gym_workout jsonb null;

alter table public.user_preferences
  add column if not exists gym_routines jsonb not null default '[]'::jsonb,
  add column if not exists custom_gym_exercises jsonb not null default '[]'::jsonb,
  add column if not exists gym_exercise_notes jsonb not null default '{}'::jsonb,
  add column if not exists pinned_gym_exercise_ids text[] not null default '{}';
