import { z } from "zod";

// Mirrors SQL: check (char_length(btrim(name)) between 1 and 50), and the unique index on
// (user_id, lower(btrim(name))). Zod trims; the database decides uniqueness.
export const CATEGORY_NAME_MAX = 50;

export const categoryNameSchema = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : v),
  z
    .string({ error: "Enter a name." })
    .min(1, "Enter a name.")
    .max(CATEGORY_NAME_MAX, `Use at most ${CATEGORY_NAME_MAX} characters.`),
);

export const categoryIdSchema = z.uuid();

export const moveAndDeleteSchema = z
  .strictObject({ categoryId: z.uuid(), targetCategoryId: z.uuid("Choose a category.") })
  .refine((v) => v.categoryId !== v.targetCategoryId, {
    path: ["targetCategoryId"],
    message: "Choose a different category.",
  });

export type CategoryFormState = {
  /** Field error (e.g. empty name). */
  error?: string;
  /** Set when the name already exists (case-insensitive): the UI shows a warning popup. */
  duplicateName?: string;
  /** Echo of what was typed, so the input keeps it after a failed submit. */
  value?: string;
};

export type DeleteCategoryResult =
  | { ok: true }
  | { ok: false; blocked: true } // the database refused: entries still use this category
  | { ok: false; blocked?: false; error: string };
