-- Add optional per-stance proficiency, notes, and gameplan links to techniques

alter table public.techniques
  add column if not exists stance_aware boolean not null default false,
  add column if not exists stances jsonb null;
