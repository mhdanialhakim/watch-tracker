"use server";

// Server Actions for categories: 1) getUser()  2) Zod  3) query. RLS limits every statement to
// the current user's rows. Raw database errors are logged, never returned.

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { toFriendlyDbError } from "@/lib/db-errors";
import { createClient } from "@/lib/supabase/server";
import {
  categoryIdSchema,
  categoryNameSchema,
  moveAndDeleteSchema,
  type CategoryFormState,
  type DeleteCategoryResult,
} from "@/lib/validation/category";

const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

/** Category names appear on /categories, dashboard cards and the entry form dropdowns. */
function refreshCategoryViews() {
  refresh(); // the page the user is on (/categories)
  revalidatePath("/dashboard");
  revalidatePath("/entries/new");
  revalidatePath("/entries/[id]/edit", "page"); // every entry's edit page
}

/** Shared by create and rename: validate the name, or return the form error state. */
function parseName(formData: FormData) {
  const raw = formData.get("name");
  const value = typeof raw === "string" ? raw : "";
  const parsed = categoryNameSchema.safeParse(value);
  return parsed.success
    ? { ok: true as const, name: parsed.data, value }
    : { ok: false as const, state: { error: parsed.error.issues[0]?.message, value } };
}

// ---- Create ----------------------------------------------------------------------------------------

export async function createCategory(
  _prev: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  const { supabase, user } = await requireUser();

  const form = parseName(formData);
  if (!form.ok) return form.state;

  const { error } = await supabase.from("categories").insert({ name: form.name, user_id: user.id });
  if (error?.code === UNIQUE_VIOLATION) {
    // "anime" vs "Anime": the case-insensitive unique index said no. Nothing was saved.
    return { duplicateName: form.name, value: form.value };
  }
  if (error)
    return { error: toFriendlyDbError(error, "createCategory").message, value: form.value };

  refreshCategoryViews();
  return {}; // success: empty state clears the input
}

// ---- Rename ----------------------------------------------------------------------------------------

/** Used as `renameCategory.bind(null, id)`; the id comes from the client, so it's validated. */
export async function renameCategory(
  id: string,
  _prev: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState & { ok?: boolean }> {
  const { supabase } = await requireUser();

  if (!categoryIdSchema.safeParse(id).success) return { error: "Category not found." };
  const form = parseName(formData);
  if (!form.ok) return form.state;

  const { data, error } = await supabase
    .from("categories")
    .update({ name: form.name })
    .eq("id", id)
    .select("id");
  if (error?.code === UNIQUE_VIOLATION) return { duplicateName: form.name, value: form.value };
  if (error)
    return { error: toFriendlyDbError(error, "renameCategory").message, value: form.value };
  if (data.length === 0) return { error: "Category not found. It may have been deleted." };

  refreshCategoryViews();
  return { ok: true };
}

// ---- Delete ----------------------------------------------------------------------------------------

export async function deleteCategory(id: string): Promise<DeleteCategoryResult> {
  const { supabase } = await requireUser();

  if (!categoryIdSchema.safeParse(id).success) {
    return { ok: false, error: "Category not found." };
  }

  // Just try it and let the DATABASE decide. The entry count on the page could be stale
  // (another tab may have added an entry); the foreign key (ON DELETE NO ACTION) can't be.
  const { data, error } = await supabase.from("categories").delete().eq("id", id).select("id");
  if (error?.code === FOREIGN_KEY_VIOLATION) return { ok: false, blocked: true };
  if (error) return { ok: false, error: toFriendlyDbError(error, "deleteCategory").message };
  if (data.length === 0)
    return { ok: false, error: "Category not found. It may already be deleted." };

  refreshCategoryViews();
  return { ok: true };
}

// ---- Move entries, then delete (one atomic database function) -------------------------------------

export async function moveEntriesAndDeleteCategory(input: {
  categoryId: string;
  targetCategoryId: string;
}): Promise<{ ok: true; moved: number } | { ok: false; error: string }> {
  const { supabase } = await requireUser();

  const parsed = moveAndDeleteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request." };
  }

  // Runs both statements in ONE transaction inside Postgres (see the migration): either the
  // entries are moved AND the category deleted, or nothing changes at all.
  const { data: moved, error } = await supabase.rpc("move_entries_and_delete_category", {
    p_category_id: parsed.data.categoryId,
    p_target_category_id: parsed.data.targetCategoryId,
  });

  if (error) {
    console.error("[db] moveEntriesAndDeleteCategory:", error);
    switch (error.code) {
      case "P0002": // raised by the function: not found / not yours
        return { ok: false, error: "That category no longer exists. Refresh and try again." };
      case "22023": // raised by the function: same source and target
        return { ok: false, error: "Choose a different category." };
      case FOREIGN_KEY_VIOLATION: // an entry was added mid-way; everything was rolled back
        return { ok: false, error: "An entry was just added to this category. Please try again." };
      default:
        return {
          ok: false,
          error: toFriendlyDbError(error, "moveEntriesAndDeleteCategory").message,
        };
    }
  }

  refreshCategoryViews();
  return { ok: true, moved };
}
