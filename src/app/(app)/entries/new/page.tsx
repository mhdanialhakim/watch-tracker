import type { Metadata } from "next";
import { Suspense } from "react";

import { EntryForm } from "@/components/entries/entry-form";
import { PageSkeleton } from "@/components/page-skeleton";
import { createEntry } from "@/lib/entries/actions";
import { getCategoryOptions, requirePageUser } from "@/lib/entries/queries";

export const metadata: Metadata = { title: "Add entry · Watch Tracker" };

export default function NewEntryPage() {
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Add entry</h1>
      <Suspense fallback={<PageSkeleton rows={2} />}>
        <NewEntryForm />
      </Suspense>
    </div>
  );
}

async function NewEntryForm() {
  const { supabase } = await requirePageUser();
  const categories = await getCategoryOptions(supabase);

  if (categories.length === 0) {
    // Empty state: every user gets 4 categories at signup, so this is rare.
    return (
      <p className="text-muted-foreground">You need at least one category before adding entries.</p>
    );
  }

  return (
    <EntryForm
      action={createEntry}
      categories={categories}
      submitLabel="Add entry"
      pendingLabel="Adding…"
    />
  );
}
