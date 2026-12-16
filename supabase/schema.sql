-- Run this once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- One row per user holds their whole uni-organizer data. Row Level Security means
-- a signed-in user can only ever read or change their own row.

create table if not exists public.user_data (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  -- Bumped on every save. The app only saves when the rev it last saw still
  -- matches, so two devices cannot silently overwrite each other.
  rev        integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;

create policy "Users read their own data"
  on public.user_data for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users create their own data"
  on public.user_data for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update their own data"
  on public.user_data for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete their own data"
  on public.user_data for delete to authenticated
  using ((select auth.uid()) = user_id);
