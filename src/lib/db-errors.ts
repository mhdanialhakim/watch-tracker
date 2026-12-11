import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

import { LIMIT_MESSAGES } from "@/lib/limits";

// Turns Postgres errors into messages that are safe to show users.
// Raw errors can reveal table/column/constraint names, so they only go to the server log.

export type FriendlyDbError = {
  message: string;
  /** Form field to attach the message to, when we know it. */
  field?: string;
};

/** Named constraints from our migrations -> what to tell the user. */
const CONSTRAINT_MESSAGES: Record<string, FriendlyDbError> = {
  watch_entries_episode_progress: {
    field: "current_episode",
    message: "Current episode can't be more than total episodes.",
  },
  watch_entries_date_order: {
    field: "finish_date",
    message: "Finish date can't be before the start date.",
  },
  watch_entries_category_fk: {
    field: "category_id",
    message: "Choose one of your own categories.",
  },
  watch_entries_title_check: { field: "title", message: "Title must be 1–200 characters." },
  watch_entries_rating_check: { field: "rating", message: "Rating must be between 1 and 10." },
  watch_entries_cover_image_url_check: {
    field: "cover_image_url",
    message: "Cover image must be an http(s) URL.",
  },
  watch_entries_notes_check: { field: "notes", message: "Notes must be at most 2000 characters." },
  watch_entries_tags_check: { field: "tags", message: "At most 20 tags." },
  categories_name_check: { field: "name", message: "Category names must be 1–50 characters." },
  categories_user_id_name_ci_key: {
    field: "name",
    message: "You already have a category with that name.",
  },
};

const GENERIC: FriendlyDbError = { message: "Something went wrong. Please try again." };

export function toFriendlyDbError(error: PostgrestError, context: string): FriendlyDbError {
  // Full details for us, in the server log (never sent to the browser).
  console.error(`[db] ${context}:`, error);

  const constraint = /constraint "([^"]+)"/.exec(error.message)?.[1];
  if (constraint && CONSTRAINT_MESSAGES[constraint]) return CONSTRAINT_MESSAGES[constraint];

  switch (error.code) {
    case "WTL01": // our own code: entry limit reached (raised by the watch_entries_limit trigger)
      return { message: LIMIT_MESSAGES.entries };
    case "WTL02": // our own code: category limit reached (categories_limit trigger)
      return { field: "name", message: LIMIT_MESSAGES.categories };
    case "23514": // check_violation (a constraint without a specific message above)
      return { message: "One of the values is out of the allowed range." };
    case "23503": // foreign_key_violation
      return { message: "That refers to something that doesn't exist or isn't yours." };
    case "23505": // unique_violation
      return { message: "That already exists." };
    case "42501": // insufficient_privilege, e.g. blocked by a row-level security policy
      return { message: "You don't have permission to do that." };
    case "22P02": // invalid_text_representation, e.g. a malformed id
      return { message: "Invalid input." };
    default:
      return GENERIC;
  }
}
