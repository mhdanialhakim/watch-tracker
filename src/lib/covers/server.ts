import "server-only";

import { COVER_LIMIT, LIMIT_MESSAGES } from "@/lib/limits";
import type { createClient } from "@/lib/supabase/server";

import {
  COVER_BUCKET,
  COVER_EXTENSIONS,
  COVER_MAX_BYTES,
  sniffImageType,
  type CoverType,
} from "./shared";

// Server-side cover handling. Uses the USER's Supabase client (their session), never the secret
// key, so the storage RLS policies apply: you can only write/delete under your own user-id folder.

type Supabase = Awaited<ReturnType<typeof createClient>>;

const UPLOAD_FAILED = "Couldn't upload the cover image. Try again, or paste an image URL instead.";

export type ValidCover = { bytes: Uint8Array; type: CoverType };

/**
 * Read the optional cover file from a form. An empty file input still sends a File with size 0,
 * which means "no file chosen".
 */
export async function readCoverFile(
  value: FormDataEntryValue | null,
): Promise<{ ok: true; cover: ValidCover | null } | { ok: false; error: string }> {
  if (!(value instanceof File) || value.size === 0) return { ok: true, cover: null };

  // 1. Size, before reading more than we need.
  if (value.size > COVER_MAX_BYTES) {
    return { ok: false, error: "Cover image must be 2 MB or smaller." };
  }

  // 2. Real type from the bytes. file.type / file.name come from the client and can lie.
  const bytes = new Uint8Array(await value.arrayBuffer());
  const type = sniffImageType(bytes);
  if (!type) return { ok: false, error: "Cover image must be a JPEG, PNG or WebP file." };

  return { ok: true, cover: { bytes, type } };
}

/**
 * Upload to covers/{userId}/{entryId}/{random}.{ext}. A fresh random name every time means a
 * replaced cover gets a new URL, so no browser/CDN ever shows a stale cached image.
 */
export async function uploadCover(
  supabase: Supabase,
  userId: string,
  entryId: string,
  cover: ValidCover,
): Promise<{ ok: true; path: string; publicUrl: string } | { ok: false; error: string }> {
  const path = `${userId}/${entryId}/${crypto.randomUUID()}.${COVER_EXTENSIONS[cover.type]}`;

  const { error } = await supabase.storage.from(COVER_BUCKET).upload(path, cover.bytes, {
    contentType: cover.type, // the SNIFFED type, not what the browser claimed
    cacheControl: "31536000", // 1 year: the name never changes content, so cache forever
    upsert: false, // never overwrite
  });
  if (error) {
    console.error("[storage] uploadCover:", error);
    // The storage INSERT policy also enforces the per-user file limit, but an RLS failure can't
    // say WHY it failed. Ask the database for the user's file count to pick the right message.
    const { data: count, error: countError } = await supabase.rpc("my_cover_count");
    if (!countError && count >= COVER_LIMIT) return { ok: false, error: LIMIT_MESSAGES.covers };
    return { ok: false, error: UPLOAD_FAILED };
  }

  const { data } = supabase.storage.from(COVER_BUCKET).getPublicUrl(path);
  return { ok: true, path, publicUrl: data.publicUrl };
}

/**
 * Delete every file in covers/{userId}/{entryId}/ except `keepPath`. Used after an entry is
 * deleted (keep nothing) or its cover replaced/removed (keep the new one, if any). Also sweeps up
 * any orphan left by an earlier failed cleanup.
 *
 * Best effort: always called AFTER the database change succeeded, so a failure here can only
 * leave an unused file behind, never an entry pointing at a missing image.
 */
export async function removeEntryCovers(
  supabase: Supabase,
  userId: string,
  entryId: string,
  keepPath?: string,
) {
  const folder = `${userId}/${entryId}`;
  const bucket = supabase.storage.from(COVER_BUCKET);

  const { data: files, error: listError } = await bucket.list(folder, { limit: 100 });
  if (listError) {
    console.error("[storage] removeEntryCovers list:", listError);
    return;
  }

  const toRemove = files.map((file) => `${folder}/${file.name}`).filter((p) => p !== keepPath);
  if (toRemove.length === 0) return;

  const { error } = await bucket.remove(toRemove);
  if (error) console.error("[storage] removeEntryCovers remove:", error);
}

/** Undo an upload whose database write then failed. Best effort. */
export async function removeCoverPath(supabase: Supabase, path: string) {
  const { error } = await supabase.storage.from(COVER_BUCKET).remove([path]);
  if (error) console.error("[storage] removeCoverPath:", error);
}
