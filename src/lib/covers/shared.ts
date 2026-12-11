import { supabaseUrl } from "@/lib/supabase/env";

// Cover image rules, shared by the browser (pre-checks, resizing, display) and the server
// (real checks). Must match the bucket settings in supabase/migrations/*_cover_storage.sql.

export const COVER_BUCKET = "covers";
export const COVER_MAX_BYTES = 2 * 1024 * 1024; // 2 MB, same as the bucket's file_size_limit
export const COVER_MAX_WIDTH = 800; // client-side resize target

export const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type CoverType = (typeof COVER_TYPES)[number];

export const COVER_EXTENSIONS: Record<CoverType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function isCoverType(type: string): type is CoverType {
  return (COVER_TYPES as readonly string[]).includes(type);
}

/**
 * Identify an image by its first bytes ("magic numbers"), ignoring the file name and the
 * MIME type the client claims, both of which are trivially faked.
 */
export function sniffImageType(bytes: Uint8Array): CoverType | null {
  const startsWith = (sig: number[], offset = 0) =>
    sig.every((byte, i) => bytes[offset + i] === byte);

  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  // WebP: "RIFF" <4-byte size> "WEBP"
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp";
  }
  return null;
}

/** Public URLs of files in our bucket start with this. */
const PUBLIC_PREFIX = `${supabaseUrl}/storage/v1/object/public/${COVER_BUCKET}/`;

/** True if this URL points into OUR covers bucket (so next/image may optimize it). */
export function isOurCoverUrl(url: string | null | undefined): url is string {
  return typeof url === "string" && url.startsWith(PUBLIC_PREFIX);
}

/**
 * Storage path ("{user}/{entry}/{file}") for a URL in our bucket, or null for anything else
 * (e.g. a pasted link to another site, which we must never try to delete).
 */
export function coverPathFromUrl(url: string | null | undefined): string | null {
  if (!isOurCoverUrl(url)) return null;
  try {
    const path = decodeURIComponent(url.slice(PUBLIC_PREFIX.length).split("?")[0] ?? "");
    // Reject anything odd: empty segments or "..". Real paths are exactly 3 segments.
    const segments = path.split("/");
    if (segments.length !== 3 || segments.some((s) => s === "" || s === "." || s === "..")) {
      return null;
    }
    return path;
  } catch {
    return null; // malformed %-encoding
  }
}
