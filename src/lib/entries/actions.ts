"use server";

// Server Actions for watch entries. Every action:
//   1. checks auth with getUser()   2. validates input with Zod   3. runs the query
// RLS is the real security boundary: even with a forged id, a query only ever touches the
// current user's rows. Raw database errors are logged on the server and never returned.
//
// Refreshing after a mutation (Next.js 16 + Cache Components):
// entry data is per-user and never cached with "use cache", so the server always reads fresh
// data. What can go stale is the browser's router cache (prefetched pages, back/forward pages).
//   - revalidatePath(path): marks that route stale and clears prefetched copies on the client.
//   - refresh(): re-renders the page the user is currently on, without navigating.

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  readCoverFile,
  removeCoverPath,
  removeEntryCovers,
  uploadCover,
  type ValidCover,
} from "@/lib/covers/server";
import { coverPathFromUrl } from "@/lib/covers/shared";
import { toFriendlyDbError } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import {
  ENTRY_FIELDS,
  entryIdSchema,
  entrySchema,
  incrementEpisodeSchema,
  type EntryFormState,
  type EntryFormValues,
} from "@/lib/validation/entry";

type ActionResult = { ok: true } | { ok: false; error: string };

/** Auth check shared by every action. Redirects to /login if the session is gone. */
async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

/** Read only our known fields from FormData (ignores Next.js's internal $ACTION_ keys). */
function readEntryForm(formData: FormData): EntryFormValues {
  const values: EntryFormValues = {};
  for (const field of ENTRY_FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string") values[field] = value;
  }
  return values;
}

/** Validate a submitted form, or build the error state to send back. */
function parseEntryForm(formData: FormData) {
  const values = readEntryForm(formData);
  const parsed = entrySchema.safeParse(values);
  if (!parsed.success) {
    const state: EntryFormState = {
      error: "Please fix the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    };
    return { ok: false as const, state };
  }
  return { ok: true as const, data: parsed.data, values };
}

function dbErrorState(
  error: Parameters<typeof toFriendlyDbError>[0],
  context: string,
  values: EntryFormValues,
): EntryFormState {
  const friendly = toFriendlyDbError(error, context);
  return {
    error: friendly.message,
    fieldErrors: friendly.field ? { [friendly.field]: [friendly.message] } : undefined,
    values,
  };
}

/** Validate the optional uploaded cover (size + real file bytes), or build the error state. */
async function parseCover(formData: FormData, values: EntryFormValues) {
  const result = await readCoverFile(formData.get("cover_file"));
  if (result.ok) return { ok: true as const, cover: result.cover };
  const state: EntryFormState = {
    error: "Please fix the highlighted fields.",
    fieldErrors: { cover_file: [result.error] },
    values,
  };
  return { ok: false as const, state };
}

const UPLOAD_FAILED = "Couldn't upload the cover image. Try again, or paste an image URL instead.";

// ---- Create ----------------------------------------------------------------------------------------

export async function createEntry(
  _prev: EntryFormState,
  formData: FormData,
): Promise<EntryFormState> {
  const { supabase, user } = await requireUser();

  const form = parseEntryForm(formData);
  if (!form.ok) return form.state;
  const coverResult = await parseCover(formData, form.values);
  if (!coverResult.ok) return coverResult.state;

  // We pick the id ourselves so the cover can be stored under covers/{user}/{this id}/ BEFORE
  // the row exists. (The id is generated on the server, never taken from the client.)
  const entryId = crypto.randomUUID();
  const data = { ...form.data, id: entryId, user_id: user.id };

  let uploadedPath: string | null = null;
  if (coverResult.cover) {
    const upload = await uploadCover(supabase, user.id, entryId, coverResult.cover);
    if (!upload.ok) return { error: UPLOAD_FAILED, values: form.values };
    uploadedPath = upload.path;
    data.cover_image_url = upload.publicUrl; // an uploaded file wins over a pasted URL
  }

  const { error } = await supabase.from("watch_entries").insert(data);
  if (error) {
    if (uploadedPath) await removeCoverPath(supabase, uploadedPath); // don't leave an orphan
    return dbErrorState(error, "createEntry", form.values);
  }

  revalidatePath("/dashboard");
  redirect("/dashboard");
}

// ---- Update ----------------------------------------------------------------------------------------

/** Used as `updateEntry.bind(null, id)`. The bound id comes from the client, so it's validated. */
export async function updateEntry(
  id: string,
  _prev: EntryFormState,
  formData: FormData,
): Promise<EntryFormState> {
  const { supabase, user } = await requireUser();

  if (!entryIdSchema.safeParse(id).success) return { error: "Entry not found." };
  const form = parseEntryForm(formData);
  if (!form.ok) return form.state;
  const coverResult = await parseCover(formData, form.values);
  if (!coverResult.ok) return coverResult.state;

  const changes = { ...form.data };
  let uploadedPath: string | null = null;
  const cover: ValidCover | null = coverResult.cover;
  if (cover) {
    const upload = await uploadCover(supabase, user.id, id, cover);
    if (!upload.ok) return { error: UPLOAD_FAILED, values: form.values };
    uploadedPath = upload.path;
    changes.cover_image_url = upload.publicUrl;
  }
  // No file: cover_image_url is whatever the URL field held. "Remove image" empties it, and
  // Zod turns "" into null, so the cover is cleared and its old file deleted below.

  const { data, error } = await supabase
    .from("watch_entries")
    .update(changes)
    .eq("id", id)
    .select("id"); // returns the updated rows, so we can tell "0 rows" apart from success
  if (error || data.length === 0) {
    if (uploadedPath) await removeCoverPath(supabase, uploadedPath); // undo the upload
    if (error) return dbErrorState(error, "updateEntry", form.values);
    // 0 rows: deleted in the meantime, or not yours (RLS hides it). Same message either way.
    return { error: "Entry not found. It may have been deleted." };
  }

  // The row now points at the right cover, so it's safe to delete the old file(s).
  // Keeps the current cover if it's one of ours; removes everything else in this entry's folder.
  await removeEntryCovers(
    supabase,
    user.id,
    id,
    coverPathFromUrl(changes.cover_image_url) ?? undefined,
  );

  revalidatePath("/dashboard");
  revalidatePath(`/entries/${id}/edit`);
  redirect("/dashboard");
}

// ---- Delete ----------------------------------------------------------------------------------------

export async function deleteEntry(id: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser();

  if (!entryIdSchema.safeParse(id).success) return { ok: false, error: "Entry not found." };

  const { data, error } = await supabase.from("watch_entries").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: toFriendlyDbError(error, "deleteEntry").message };
  if (data.length === 0) return { ok: false, error: "Entry not found. It may already be deleted." };

  // Row is gone; now remove its cover file(s). Best effort (failure only leaves an unused file).
  await removeEntryCovers(supabase, user.id, id);

  revalidatePath("/dashboard");
  revalidatePath(`/entries/${id}/edit`);
  redirect("/dashboard");
}

// ---- +1 episode (compare-and-swap) -----------------------------------------------------------------

export async function incrementEpisode(input: {
  id: string;
  expectedEpisode: number;
  complete: boolean;
  today: string;
}): Promise<ActionResult> {
  const { supabase } = await requireUser();

  const parsed = incrementEpisodeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const { id, expectedEpisode, complete, today } = parsed.data;
  const next = expectedEpisode + 1;

  // Compare-and-swap: "set it to `next`, but ONLY if it's still `expectedEpisode`".
  // A double-click or a second tab finds no matching row instead of skipping an episode.
  let query = supabase
    .from("watch_entries")
    .update(
      complete
        ? { current_episode: next, status: "completed", finish_date: today }
        : {
            current_episode: next,
          },
    )
    .eq("id", id)
    .eq("current_episode", expectedEpisode);
  // Only mark completed if this really is the last episode.
  if (complete) query = query.eq("total_episodes", next);

  const { data, error } = await query.select("id");
  if (error) return { ok: false, error: toFriendlyDbError(error, "incrementEpisode").message };

  if (data.length === 0) {
    // Someone (another tab, a double-click) changed it first, or it no longer exists.
    refresh();
    return { ok: false, error: "This entry was changed elsewhere. Showing the latest." };
  }

  refresh(); // re-render the current page (e.g. the dashboard) with the new number
  revalidatePath(`/entries/${id}/edit`); // and drop any prefetched copy of the edit page
  return { ok: true };
}
