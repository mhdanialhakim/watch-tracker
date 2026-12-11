import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DeleteEntryButton } from "@/components/entries/delete-entry-button";
import { EntryForm } from "@/components/entries/entry-form";
import { PageSkeleton } from "@/components/page-skeleton";
import { updateEntry } from "@/lib/entries/actions";
import { getCategoryOptions, requirePageUser } from "@/lib/entries/queries";
import { entryIdSchema, type EntryFormValues } from "@/lib/validation/entry";
import type { Database } from "@/types/database";

export const metadata: Metadata = { title: "Edit entry · Watch Tracker" };

// `params` is a Promise. With Cache Components we pass it into the Suspense boundary and await it
// there, so the static heading renders immediately.
export default function EditEntryPage({ params }: PageProps<"/entries/[id]/edit">) {
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Edit entry</h1>
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <EditEntry params={params} />
      </Suspense>
    </div>
  );
}

async function EditEntry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // A malformed id can't match any row; don't even ask the database.
  if (!entryIdSchema.safeParse(id).success) notFound();

  const { supabase } = await requirePageUser();
  const [{ data: entry, error }, categories] = await Promise.all([
    supabase.from("watch_entries").select("*").eq("id", id).maybeSingle(),
    getCategoryOptions(supabase),
  ]);

  if (error) {
    console.error("[db] EditEntry:", error);
    throw new Error("Could not load this entry.");
  }
  // No row: it doesn't exist OR belongs to someone else (RLS hides it). Same 404 either way,
  // so nobody can probe which ids exist.
  if (!entry) notFound();

  return (
    <>
      <EntryForm
        action={updateEntry.bind(null, entry.id)}
        categories={categories}
        initialValues={toFormValues(entry)}
        submitLabel="Save changes"
        pendingLabel="Saving…"
        detailsOpen
      />
      <div className="flex flex-col items-start gap-2 border-t pt-6">
        <h2 className="text-sm font-medium">Danger zone</h2>
        <DeleteEntryButton id={entry.id} title={entry.title} />
      </div>
    </>
  );
}

/** Database row -> the string values the form inputs hold. */
function toFormValues(
  entry: Database["public"]["Tables"]["watch_entries"]["Row"],
): EntryFormValues {
  const str = (value: number | string | null) => (value === null ? "" : String(value));
  return {
    title: entry.title,
    category_id: entry.category_id,
    status: entry.status,
    season: str(entry.season),
    current_episode: str(entry.current_episode),
    total_episodes: str(entry.total_episodes),
    rating: str(entry.rating),
    start_date: str(entry.start_date),
    finish_date: str(entry.finish_date),
    platform: str(entry.platform),
    cover_image_url: str(entry.cover_image_url),
    notes: str(entry.notes),
    tags: entry.tags.join(", "),
    is_favorite: entry.is_favorite ? "on" : "",
    rewatch_count: str(entry.rewatch_count),
  };
}
