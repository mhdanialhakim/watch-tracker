-- =============================================================================
-- Category management:
--   1. Category names are unique per user, ignoring case and surrounding spaces.
--   2. An atomic "move all entries to another category, then delete this one" function.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Case-insensitive unique names
-- The old constraint treated "Anime" and "anime" as different names.
-- A unique INDEX on an expression can enforce lower(btrim(name)) per user; a plain
-- UNIQUE constraint can only list columns, not expressions.
-- If this fails with "could not create unique index", a user already has two names
-- that differ only by case/spaces: rename one in the Table Editor and push again.
-- -----------------------------------------------------------------------------
alter table public.categories drop constraint categories_user_id_name_key;

create unique index categories_user_id_name_ci_key
  on public.categories (user_id, lower(btrim(name)));


-- -----------------------------------------------------------------------------
-- 2. move_entries_and_delete_category(source, target)
-- Moves every entry from one category to another, then deletes the source category.
--
-- Atomic: a function call runs inside a single transaction, so either BOTH statements
-- happen or NEITHER does (any error rolls everything back). No half-finished state.
--
-- security invoker (the default, written out on purpose): runs with the CALLER's rights,
-- so RLS applies to every statement inside. A user can only move/delete their own rows;
-- for anyone else's ids the statements simply match 0 rows. No security definer for user data.
--
-- The composite foreign key (category_id, user_id) also guarantees the target category
-- belongs to the same user as the entries.
-- -----------------------------------------------------------------------------
create function public.move_entries_and_delete_category(
  p_category_id uuid,
  p_target_category_id uuid
)
returns integer -- how many entries were moved
language plpgsql
security invoker
set search_path = ''
as $$
declare
  moved_count integer;
begin
  if p_category_id = p_target_category_id then
    raise exception 'Source and target category must be different'
      using errcode = '22023'; -- invalid_parameter_value
  end if;

  -- The target must be one of the caller's categories (RLS hides everyone else's).
  if not exists (select 1 from public.categories where id = p_target_category_id) then
    raise exception 'Target category not found'
      using errcode = 'P0002'; -- no_data_found
  end if;

  update public.watch_entries
     set category_id = p_target_category_id
   where category_id = p_category_id;
  get diagnostics moved_count = row_count;

  delete from public.categories where id = p_category_id;
  if not found then
    -- Not the caller's category (or already gone): undo the move by raising.
    raise exception 'Category not found'
      using errcode = 'P0002';
  end if;

  -- If another tab added an entry to this category in the meantime, the delete above fails
  -- with a foreign key error, and the whole function (including the move) rolls back.
  return moved_count;
end;
$$;

-- Only logged-in users may call it (through the API as supabase.rpc(...)).
revoke execute on function public.move_entries_and_delete_category(uuid, uuid) from public, anon;
grant execute on function public.move_entries_and_delete_category(uuid, uuid) to authenticated;
