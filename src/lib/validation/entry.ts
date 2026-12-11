import { z } from "zod";

import { WATCH_STATUSES } from "@/lib/entries/status";

// Mirrors the CHECK constraints in supabase/migrations/*_init_schema.sql.
// Zod gives friendly per-field messages before we touch the database; the SQL constraints stay the
// source of truth for every writer. If you change a limit here, change it in a migration too.
//
// Two rules exist ONLY here (hard to express as a SQL CHECK on array elements):
// each tag must be 1–30 characters, and tags are de-duplicated.

export const ENTRY_LIMITS = {
  title: 200,
  platform: 100,
  coverImageUrl: 2048,
  notes: 2000,
  tags: 20,
  tagLength: 30,
} as const;

// ---- Helpers that turn raw form strings into clean values --------------------------------------

/** "" or whitespace -> null; otherwise the trimmed string. */
const blankToNull = (value: unknown) => {
  if (typeof value !== "string") return value ?? null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
};

/** "" -> null, "12" -> 12, "abc" -> NaN (which z.number() rejects with our message). */
const toNumberOrNull = (value: unknown) => {
  const cleaned = blankToNull(value);
  return typeof cleaned === "string" ? Number(cleaned) : cleaned;
};

const wholeNumber = (label: string, min: number, max?: number) => {
  let schema = z
    .number({ error: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .min(min, `${label} must be at least ${min}.`);
  if (max !== undefined) schema = schema.max(max, `${label} must be at most ${max}.`);
  return schema;
};

const optionalWholeNumber = (label: string, min: number, max?: number) =>
  z.preprocess(toNumberOrNull, wholeNumber(label, min, max).nullable());

/** Empty -> 0 (for counters that are NOT NULL with default 0). */
const counter = (label: string) =>
  z.preprocess((v) => toNumberOrNull(v) ?? 0, wholeNumber(label, 0));

const optionalText = (label: string, max: number) =>
  z.preprocess(
    blankToNull,
    z.string().max(max, `${label} must be at most ${max} characters.`).nullable(),
  );

const optionalDate = (label: string) =>
  z.preprocess(blankToNull, z.iso.date(`${label} must be a valid date.`).nullable());

/** "anime, Isekai ,anime" -> ["anime", "Isekai"] (trimmed, blanks dropped, case-insensitive dedupe). */
const parseTags = (value: unknown) => {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return [];
  const seen = new Set<string>();
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => {
      const key = tag.toLowerCase();
      if (tag === "" || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

// ---- The entry schema ----------------------------------------------------------------------------

export const entrySchema = z
  .strictObject({
    title: z.preprocess(
      (v) => (typeof v === "string" ? v.trim() : v),
      z
        .string({ error: "Title is required." })
        .min(1, "Title is required.")
        .max(ENTRY_LIMITS.title, `Title must be at most ${ENTRY_LIMITS.title} characters.`),
    ),
    category_id: z.uuid("Choose a category."),
    status: z.enum(WATCH_STATUSES, "Choose a valid status."),
    season: optionalWholeNumber("Season", 1),
    current_episode: counter("Current episode"),
    total_episodes: optionalWholeNumber("Total episodes", 1),
    rating: optionalWholeNumber("Rating", 1, 10),
    start_date: optionalDate("Start date"),
    finish_date: optionalDate("Finish date"),
    platform: optionalText("Platform", ENTRY_LIMITS.platform),
    cover_image_url: z.preprocess(
      blankToNull,
      z
        // Same rule as the SQL regex '^https?://': no javascript:, data:, ftp: ...
        .url({ protocol: /^https?$/, error: "Cover image must be an http(s) URL." })
        .max(ENTRY_LIMITS.coverImageUrl, "Cover image URL is too long.")
        .nullable(),
    ),
    notes: optionalText("Notes", ENTRY_LIMITS.notes),
    tags: z.preprocess(
      parseTags,
      z
        .array(
          z
            .string()
            .max(
              ENTRY_LIMITS.tagLength,
              `Each tag must be at most ${ENTRY_LIMITS.tagLength} characters.`,
            ),
        )
        .max(ENTRY_LIMITS.tags, `At most ${ENTRY_LIMITS.tags} tags.`),
    ),
    // A checkbox sends "on" when ticked and nothing at all when not.
    is_favorite: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
    rewatch_count: counter("Rewatch count"),
  })
  // Cross-field rules (same as the SQL table constraints).
  .superRefine((entry, ctx) => {
    if (entry.total_episodes !== null && entry.current_episode > entry.total_episodes) {
      ctx.addIssue({
        code: "custom",
        path: ["current_episode"],
        message: `Current episode can't be more than total episodes (${entry.total_episodes}).`,
      });
    }
    if (entry.start_date && entry.finish_date && entry.finish_date < entry.start_date) {
      ctx.addIssue({
        code: "custom",
        path: ["finish_date"],
        message: "Finish date can't be before the start date.",
      });
    }
  });

export type EntryInput = z.output<typeof entrySchema>;
export type EntryField = keyof EntryInput;

/** The form field names, in order. Used to read FormData without picking up extra keys. */
export const ENTRY_FIELDS = [
  "title",
  "category_id",
  "status",
  "season",
  "current_episode",
  "total_episodes",
  "rating",
  "start_date",
  "finish_date",
  "platform",
  "cover_image_url",
  "notes",
  "tags",
  "is_favorite",
  "rewatch_count",
] as const satisfies readonly EntryField[];

/** Raw form values as strings, echoed back so the form keeps what the user typed after an error. */
export type EntryFormValues = Partial<Record<EntryField, string>>;

export type EntryFormState = {
  error?: string;
  /** Per-field errors. "cover_file" is the upload input (checked on the server, not by Zod). */
  fieldErrors?: Partial<Record<EntryField | "cover_file", string[]>>;
  values?: EntryFormValues;
};

// ---- +1 episode ------------------------------------------------------------------------------------

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export const incrementEpisodeSchema = z
  .strictObject({
    id: z.uuid(),
    /** The episode number the client saw. Used for compare-and-swap. */
    expectedEpisode: z.number().int().min(0),
    /** Also set status = completed and finish_date = today. */
    complete: z.boolean(),
    /** The user's LOCAL date (YYYY-MM-DD), so "today" matches their timezone. */
    today: z.iso.date(),
  })
  .refine(
    // Time zones span UTC-12..UTC+14, so a real local "today" is always within 2 days of the
    // server clock. This only blocks obviously fake dates; it's not meant to be exact.
    ({ today }) => Math.abs(Date.parse(today) - Date.now()) <= 2 * ONE_DAY_MS,
    { path: ["today"], message: "Date looks wrong." },
  );

export const entryIdSchema = z.uuid();
