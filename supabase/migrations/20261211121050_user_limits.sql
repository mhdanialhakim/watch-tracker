-- =============================================================================
-- Per-user limits, enforced in the database (the app's checks are only for friendly messages).
--   entries: 2000   categories: 50   uploaded cover files: 300
-- Keep these numbers in sync with src/lib/limits.ts (used for the messages).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Entries and categories: BEFORE INSERT triggers that count the user's own rows.
--
-- security invoker: the trigger runs as the person inserting, so RLS also filters the count.
--   You can always see all of your own rows, so that's enough; security definer would bypass
--   RLS and add privilege for nothing. We still filter by new.user_id explicitly, so the count
--   is right even when RLS doesn't apply (SQL Editor as postgres, the signup seed trigger).
-- Order: BEFORE triggers run before the RLS `with check`. An insert with someone else's
--   user_id counts 0 of their rows here, and is then rejected by RLS anyway.
-- pg_advisory_xact_lock: makes one user's concurrent inserts wait their turn (until the
--   transaction ends), so two parallel inserts can't both see 1999 and end at 2001.
--   Other users never wait: the lock key is the user id.
-- errcode 'WTL01' / 'WTL02': our own error codes, so the app can recognize the error and show a
--   friendly message without parsing English text.
-- -----------------------------------------------------------------------------
create function public.enforce_entry_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('entries:' || new.user_id::text, 0));

  if (select count(*) from public.watch_entries where user_id = new.user_id) >= 2000 then
    raise exception 'entry_limit_reached' using errcode = 'WTL01';
  end if;

  return new;
end;
$$;

create trigger watch_entries_limit
  before insert on public.watch_entries
  for each row execute function public.enforce_entry_limit();


create function public.enforce_category_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('categories:' || new.user_id::text, 0));

  if (select count(*) from public.categories where user_id = new.user_id) >= 50 then
    raise exception 'category_limit_reached' using errcode = 'WTL02';
  end if;

  return new;
end;
$$;

create trigger categories_limit
  before insert on public.categories
  for each row execute function public.enforce_category_limit();

-- Trigger functions can't be called directly (they return `trigger`), but tidy up the default
-- "anyone may execute" grant anyway.
revoke execute on function public.enforce_entry_limit() from public, anon, authenticated;
revoke execute on function public.enforce_category_limit() from public, anon, authenticated;


-- -----------------------------------------------------------------------------
-- 2. Cover files: counted in the storage INSERT policy.
--
-- Why a policy and not a trigger: storage.objects belongs to Supabase's storage service, and
--   policies are the supported way to customize it (triggers on it may not be allowed and are
--   discouraged). Trade-off: a policy can't lock, so a burst of parallel uploads could overshoot
--   by a few files, which is acceptable for a storage cap. And the failure is a generic RLS error,
--   so the app calls my_cover_count() afterwards to tell the user WHY.
-- -----------------------------------------------------------------------------

-- How many files the caller has in the covers bucket. security invoker: the storage SELECT policy
-- already limits the caller to their own folder; the explicit folder filter says so too.
create function public.my_cover_count()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::integer
  from storage.objects
  where bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text;
$$;

revoke execute on function public.my_cover_count() from public, anon;
grant execute on function public.my_cover_count() to authenticated;

-- Replace the upload policy: same folder rule as before, plus the file count.
drop policy "Users can upload into their own covers folder" on storage.objects;

create policy "Users can upload into their own covers folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.my_cover_count()) < 300
  );
