-- =============================================================================
-- Initial schema: categories + watch_entries, with RLS.
-- Never edit this file after it has been pushed; add a new migration instead.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Status enum
-- A fixed list of allowed values. Postgres rejects anything else.
-- -----------------------------------------------------------------------------
create type public.watch_status as enum (
  'watching',
  'completed',
  'plan_to_watch',
  'on_hold',
  'dropped',
  'rewatching'
);


-- -----------------------------------------------------------------------------
-- 2. categories
-- -----------------------------------------------------------------------------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  -- default auth.uid(): inserts from the app can omit user_id; RLS still checks it.
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 50),
  created_at timestamptz not null default now(),

  -- One user can't have two categories with the same name.
  -- (This index starts with user_id, so it also serves "categories where user_id = X".)
  constraint categories_user_id_name_key unique (user_id, name),
  -- Needed as the target of the composite foreign key in watch_entries (section 3).
  constraint categories_id_user_id_key unique (id, user_id)
);


-- -----------------------------------------------------------------------------
-- 3. watch_entries
-- -----------------------------------------------------------------------------
create table public.watch_entries (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id     uuid not null,

  title           text not null check (char_length(btrim(title)) between 1 and 200),
  season          integer check (season >= 1),
  current_episode integer not null default 0 check (current_episode >= 0),
  total_episodes  integer check (total_episodes >= 1),
  status          public.watch_status not null default 'plan_to_watch',
  rating          smallint check (rating between 1 and 10),
  start_date      date,
  finish_date     date,
  platform        text check (char_length(platform) <= 100),
  -- Only http(s) URLs: blocks values like "javascript:..." that could run code if ever rendered as a link.
  cover_image_url text check (char_length(cover_image_url) <= 2048 and cover_image_url ~* '^https?://'),
  notes           text check (char_length(notes) <= 2000),
  tags            text[] not null default '{}' check (cardinality(tags) <= 20),
  is_favorite     boolean not null default false,
  rewatch_count   integer not null default 0 check (rewatch_count >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  -- Can't be on episode 13 of a 12-episode show (only checked when the total is known).
  constraint watch_entries_episode_progress
    check (total_episodes is null or current_episode <= total_episodes),
  -- Can't finish before you started (only checked when both dates are set).
  constraint watch_entries_date_order
    check (start_date is null or finish_date is null or finish_date >= start_date),
  -- Composite foreign key: the (category_id, user_id) pair must exist in categories,
  -- so an entry can only point at a category owned by the SAME user.
  -- NO ACTION: deleting a category that still has entries fails (deleting the whole
  -- user still works, because both tables cascade from auth.users in one statement).
  constraint watch_entries_category_fk
    foreign key (category_id, user_id) references public.categories (id, user_id)
    on delete no action
);


-- -----------------------------------------------------------------------------
-- 4. Indexes
-- (user_id, updated_at desc) powers "my entries, most recently updated first" and also
-- any "where user_id = X" query, so a separate user_id-only index would be redundant.
-- The category index makes the foreign key check and "entries in category X" fast.
-- -----------------------------------------------------------------------------
create index watch_entries_user_id_updated_at_idx on public.watch_entries (user_id, updated_at desc);
create index watch_entries_category_id_user_id_idx on public.watch_entries (category_id, user_id);


-- -----------------------------------------------------------------------------
-- 5. updated_at trigger
-- Before every UPDATE, overwrite updated_at with the current time, so the app never
-- has to remember (and can't fake) it.
-- -----------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger watch_entries_set_updated_at
  before update on public.watch_entries
  for each row execute function public.set_updated_at();


-- -----------------------------------------------------------------------------
-- 6. Seed default categories for every new user
-- Runs right after a row is inserted into auth.users (i.e. on signup).
-- security definer: runs with the function owner's rights, because at signup time there is
--   no logged-in user yet, so RLS would block the insert otherwise.
-- set search_path = '': with elevated rights, never let the caller's search_path decide which
--   "categories" table gets used; every name below is fully qualified (public.categories).
-- If this function errors, the signup itself fails, so keep it simple.
-- -----------------------------------------------------------------------------
create function public.seed_default_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, name)
  values
    (new.id, 'Anime'),
    (new.id, 'Movie'),
    (new.id, 'TV Show'),
    (new.id, 'Drama');
  return new;
end;
$$;

-- Only the trigger should run it, never an API caller.
revoke execute on function public.seed_default_categories() from public, anon, authenticated;

create trigger on_auth_user_created_seed_categories
  after insert on auth.users
  for each row execute function public.seed_default_categories();


-- -----------------------------------------------------------------------------
-- 7. Table privileges
-- Postgres checks GRANTs first and RLS second. Logged-out visitors (anon) get nothing;
-- logged-in users (authenticated) may use the four commands, filtered by RLS below.
-- -----------------------------------------------------------------------------
revoke all on public.categories, public.watch_entries from anon;
grant select, insert, update, delete on public.categories, public.watch_entries to authenticated;


-- -----------------------------------------------------------------------------
-- 8. Row Level Security
-- Once enabled, every row is hidden unless a policy allows it.
-- using (...)      = which EXISTING rows you may see/change/delete
-- with check (...) = what NEW or UPDATED rows must look like
-- (select auth.uid()) is wrapped in a subquery so Postgres evaluates it once per query
-- instead of once per row (Supabase's performance recommendation).
-- -----------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.watch_entries enable row level security;

-- categories
create policy "Users can view their own categories"
  on public.categories for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own categories"
  on public.categories for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own categories"
  on public.categories for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own categories"
  on public.categories for delete to authenticated
  using ((select auth.uid()) = user_id);

-- watch_entries
-- "category_id must belong to the same user" needs no extra check here: with check forces
-- user_id = you, and the composite foreign key forces (category_id, user_id) to be one of
-- YOUR categories. Together they make it impossible to use someone else's category.
create policy "Users can view their own entries"
  on public.watch_entries for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own entries"
  on public.watch_entries for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own entries"
  on public.watch_entries for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own entries"
  on public.watch_entries for delete to authenticated
  using ((select auth.uid()) = user_id);
