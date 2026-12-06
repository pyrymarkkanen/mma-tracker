-- Extend techniques (video_url, position_tag, related_technique_ids) and training_sessions (sparring_rounds, round_duration_minutes)

alter table public.techniques
  add column if not exists video_url text not null default '',
  add column if not exists position_tag text not null default '',
  add column if not exists related_technique_ids text[] not null default '{}';

alter table public.training_sessions
  add column if not exists sparring_rounds smallint null
    check (sparring_rounds is null or (sparring_rounds >= 1 and sparring_rounds <= 100)),
  add column if not exists round_duration_minutes numeric(4, 1) null
    check (round_duration_minutes is null or (round_duration_minutes > 0 and round_duration_minutes <= 60));
