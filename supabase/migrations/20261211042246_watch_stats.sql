-- =============================================================================
-- Stats: one function that computes every number on /stats in a single round trip.
-- =============================================================================

-- security invoker -> runs as the CALLER, so RLS applies to every table it reads: it can only
--   ever see (and count) your own entries and categories. No security definer for user data.
-- set search_path = '' -> name resolution can't be hijacked by objects in other schemas, so every
--   name below is written in full (public.watch_entries, public.watch_status).
-- language sql + stable -> a single read-only query; Postgres may optimize it freely.
-- returns jsonb -> one object with all stats. The app validates its shape with Zod, because the
--   generated TypeScript types only know "some JSON".
create function public.get_watch_stats()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  -- `e` = the caller's entries (RLS already filtered them). Reused by every sub-select below.
  with e as (
    select status, category_id, current_episode, rating, finish_date, is_favorite, tags
    from public.watch_entries
  )
  select jsonb_build_object(
    'total_entries', (select count(*) from e),

    -- Plain sum of current_episode. Rewatches are deliberately NOT counted.
    'episodes_watched', (select coalesce(sum(current_episode), 0) from e),

    'favorites', (select count(*) from e where is_favorite),

    -- All-time completed, including older entries that have no finish_date.
    'completed_total', (select count(*) from e where status = 'completed'),

    -- "This year" needs a date, so undated completions only count in completed_total.
    -- current_date is the database's date (UTC).
    'completed_this_year', (
      select count(*) from e
      where status = 'completed'
        and extract(year from finish_date) = extract(year from current_date)
    ),

    -- avg() ignores NULL ratings, so unrated entries don't drag the average down.
    -- NULL (-> JSON null) when nothing is rated yet.
    'average_rating', (select round(avg(rating), 1) from e),
    'rated_count', (select count(rating) from e),

    -- Every status in enum order, including the ones with 0 entries.
    'by_status', (
      select jsonb_agg(
        jsonb_build_object(
          'status', s.status,
          'count', (select count(*) from e where e.status = s.status)
        )
        order by s.position
      )
      from unnest(enum_range(null::public.watch_status)) with ordinality as s(status, position)
    ),

    -- Every one of your categories (RLS hides others'), including empty ones. Biggest first.
    'by_category', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', c.id, 'name', c.name, 'count', c.n)
        order by c.n desc, c.name
      ), '[]'::jsonb)
      from (
        select cat.id, cat.name, (select count(*) from e where e.category_id = cat.id) as n
        from public.categories as cat
      ) as c
    ),

    -- unnest() turns each entry's tags array into rows, then we count per tag. Top 10.
    'top_tags', (
      select coalesce(jsonb_agg(
        jsonb_build_object('tag', t.tag, 'count', t.n)
        order by t.n desc, t.tag
      ), '[]'::jsonb)
      from (
        select tag, count(*) as n
        from e, unnest(e.tags) as tag
        group by tag
        order by n desc, tag
        limit 10
      ) as t
    )
  );
$$;

-- Only logged-in users may call it (via supabase.rpc). By default, Postgres lets PUBLIC
-- (everyone, including anon) execute new functions, so take that away first.
revoke execute on function public.get_watch_stats() from public, anon;
grant execute on function public.get_watch_stats() to authenticated;
