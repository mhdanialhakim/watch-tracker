import "server-only";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

// Read helpers for Server Components. No `.eq("user_id", ...)` anywhere: RLS already limits every
// query to the current user's rows. Never wrap these in "use cache": the data is per-user.

/** Verified user + a Supabase client, or redirect to /login. Use at the top of every page. */
export async function requirePageUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

export type CategoryOption = { id: string; name: string };

export async function getCategoryOptions(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<CategoryOption[]> {
  const { data, error } = await supabase.from("categories").select("id, name").order("name");
  if (error) {
    console.error("[db] getCategoryOptions:", error);
    throw new Error("Could not load categories."); // caught by (app)/error.tsx
  }
  return data;
}

/** Columns a dashboard card needs, plus the category name via the composite foreign key. */
export const ENTRY_CARD_COLUMNS =
  "id, title, status, season, current_episode, total_episodes, is_favorite, tags, cover_image_url, updated_at, category:categories(name)" as const;
