-- Defense-in-depth CHECK constraints to bound payload sizes and validate formats on direct Data API writes.
-- Added as NOT VALID so existing rows do not block migration while all new inserts/updates are enforced.

alter table public.topics
  drop constraint if exists topics_id_len,
  drop constraint if exists topics_name_len,
  drop constraint if exists topics_color_hex;

alter table public.topics
  add constraint topics_id_len check (char_length(id) between 1 and 128) not valid,
  add constraint topics_name_len check (char_length(name) between 1 and 120) not valid,
  add constraint topics_color_hex check (color ~ '^#[0-9a-fA-F]{6}$') not valid;

alter table public.techniques
  drop constraint if exists techniques_id_len,
  drop constraint if exists techniques_name_len,
  drop constraint if exists techniques_notes_len,
  drop constraint if exists techniques_video_url_safe,
  drop constraint if exists techniques_position_tag_len,
  drop constraint if exists techniques_related_ids_limit,
  drop constraint if exists techniques_stances_size;

alter table public.techniques
  add constraint techniques_id_len check (char_length(id) between 1 and 128) not valid,
  add constraint techniques_name_len check (char_length(name) between 1 and 120) not valid,
  add constraint techniques_notes_len check (char_length(notes) <= 10000) not valid,
  add constraint techniques_video_url_safe
    check (video_url = '' or (char_length(video_url) <= 2048 and video_url ~* '^https?://')) not valid,
  add constraint techniques_position_tag_len check (char_length(position_tag) <= 80) not valid,
  add constraint techniques_related_ids_limit check (cardinality(related_technique_ids) <= 100) not valid,
  add constraint techniques_stances_size
    check (stances is null or octet_length(stances::text) <= 32768) not valid;

alter table public.training_sessions
  drop constraint if exists training_sessions_id_len,
  drop constraint if exists training_sessions_duration_max,
  drop constraint if exists training_sessions_notes_len,
  drop constraint if exists training_sessions_next_focus_len,
  drop constraint if exists training_sessions_arrays_limit,
  drop constraint if exists training_sessions_gym_workout_size;

alter table public.training_sessions
  add constraint training_sessions_id_len check (char_length(id) between 1 and 128) not valid,
  add constraint training_sessions_duration_max check (duration_minutes <= 1440) not valid,
  add constraint training_sessions_notes_len check (char_length(notes) <= 10000) not valid,
  add constraint training_sessions_next_focus_len check (char_length(next_focus) <= 280) not valid,
  add constraint training_sessions_arrays_limit
    check (
      cardinality(session_types) <= 10
      and cardinality(topic_ids) <= 100
      and cardinality(technique_ids) <= 200
    ) not valid,
  add constraint training_sessions_gym_workout_size
    check (gym_workout is null or octet_length(gym_workout::text) <= 65536) not valid;

alter table public.user_preferences
  drop constraint if exists user_preferences_default_duration_range,
  drop constraint if exists user_preferences_default_rpe_range,
  drop constraint if exists user_preferences_custom_focus_len,
  drop constraint if exists user_preferences_jsonb_size,
  drop constraint if exists user_preferences_arrays_limit;

alter table public.user_preferences
  add constraint user_preferences_default_duration_range
    check (default_duration_minutes is null or (default_duration_minutes >= 5 and default_duration_minutes <= 480)) not valid,
  add constraint user_preferences_default_rpe_range
    check (default_rpe is null or (default_rpe >= 1 and default_rpe <= 10)) not valid,
  add constraint user_preferences_custom_focus_len
    check (custom_focus_note is null or char_length(custom_focus_note) <= 280) not valid,
  add constraint user_preferences_jsonb_size
    check (
      octet_length(templates::text) <= 65536
      and octet_length(custom_timer_presets::text) <= 32768
      and octet_length(dismissed_proficiency_nudges::text) <= 32768
      and octet_length(gym_routines::text) <= 131072
      and octet_length(custom_gym_exercises::text) <= 65536
      and octet_length(gym_exercise_notes::text) <= 131072
    ) not valid,
  add constraint user_preferences_arrays_limit
    check (
      cardinality(focus_technique_ids) <= 20
      and cardinality(pinned_gym_exercise_ids) <= 20
    ) not valid;
