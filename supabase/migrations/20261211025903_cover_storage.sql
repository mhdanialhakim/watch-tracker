-- =============================================================================
-- Cover images: a Storage bucket + Row Level Security policies on its files.
-- File layout: covers/{user_id}/{entry_id}/{random-uuid}.{jpg|png|webp}
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. The bucket
-- public = true: files are served at a stable public URL WITHOUT checking RLS, so anyone who
--   knows a file's exact URL can view it. Fine for poster art; paths contain random UUIDs, and
--   the SELECT policy below stops anyone listing other users' folders.
-- file_size_limit / allowed_mime_types: enforced by the Storage server itself on every upload,
--   so they hold even if our app code had a bug. (Our Server Action also checks size and the
--   file's real bytes, because the MIME type a client declares can be faked.)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'covers',
  'covers',
  true,
  2097152, -- 2 MB in bytes
  array['image/jpeg', 'image/png', 'image/webp']
);


-- -----------------------------------------------------------------------------
-- 2. Policies on storage.objects (one row per stored file; `name` is its path)
-- Every policy: only logged-in users, only this bucket, and the FIRST folder of the path must
-- be the caller's own user id. storage.foldername('u1/e1/x.png') returns {u1,e1}; [1] is 'u1'.
-- auth.uid() is a uuid and the folder is text, hence ::text. (select ...) = evaluated once.
-- -----------------------------------------------------------------------------

-- SELECT: needed to list files and, per Supabase's permission rules, also by remove() and
-- overwrites. Scoped to your own folder, so nobody can list (discover) other users' files.
-- (Viewing via the public URL doesn't use this policy at all; that's what "public" means.)
create policy "Users can read files in their own covers folder"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- INSERT: upload. `with check` validates the NEW row: you can only create files in your folder.
create policy "Users can upload into their own covers folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- UPDATE: overwrite or move/rename. Needs BOTH clauses:
--   using      -> the file as it is NOW must be in your folder (you can only touch your files)
--   with check -> the file as it will be AFTER must still be in your folder.
-- A move changes `name`. Without `with check`, you could rename your own file to
-- "<someone-else's-id>/..." and plant it in their folder: `using` would pass (it was yours before).
create policy "Users can update files in their own covers folder"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- DELETE: remove old covers (replaced, removed, or entry deleted). Own folder only.
create policy "Users can delete files in their own covers folder"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- No policies on storage.buckets: users can't create, change or delete buckets.
-- No policies for anon: logged-out visitors can't upload, list or delete anything.
