-- Run this once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Holds each person's long-lived Google Calendar key, so they connect only once.
-- Only the server (the google-token function) can read it: the app in the browser cannot.

create table if not exists public.google_tokens (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null,
  updated_at    timestamptz not null default now()
);

-- Row level security with no policies means signed-in and anonymous users get nothing.
alter table public.google_tokens enable row level security;
revoke all on public.google_tokens from anon, authenticated;
grant select, insert, update, delete on public.google_tokens to service_role;
