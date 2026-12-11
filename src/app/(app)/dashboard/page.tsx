import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";

import { EntryCard, type EntryCardData } from "@/components/entries/entry-card";
import { buttonVariants } from "@/components/ui/button";
import { ENTRY_CARD_COLUMNS, requirePageUser } from "@/lib/entries/queries";
import { STATUS_LABELS, WATCH_STATUSES, type WatchStatus } from "@/lib/entries/status";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard · Watch Tracker" };

// Static shell (the heading) + everything per-user inside <Suspense>. `searchParams` is a Promise
// that only exists at request time, so it's awaited inside the boundary too (Cache Components rule).
export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// ?status=... is user-controlled: anything that isn't a real status is ignored, not passed to SQL.
const statusFilterSchema = z.enum(WATCH_STATUSES).optional().catch(undefined);

async function DashboardContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const statusFilter = statusFilterSchema.parse((await searchParams).status);
  const { supabase } = await requirePageUser(); // defense in depth, on top of the proxy

  let allQuery = supabase
    .from("watch_entries")
    .select(ENTRY_CARD_COLUMNS)
    .order("updated_at", { ascending: false });
  if (statusFilter) allQuery = allQuery.eq("status", statusFilter);

  // Two independent queries, run in parallel. No user_id filter: RLS returns only your rows.
  const [continueResult, allResult] = await Promise.all([
    supabase
      .from("watch_entries")
      .select(ENTRY_CARD_COLUMNS)
      .eq("status", "watching")
      .order("updated_at", { ascending: false })
      .limit(6),
    allQuery,
  ]);

  if (continueResult.error || allResult.error) {
    console.error("[db] DashboardContent:", continueResult.error ?? allResult.error);
    throw new Error("Could not load your entries."); // -> (app)/error.tsx
  }

  const continueWatching: EntryCardData[] = continueResult.data;
  const entries: EntryCardData[] = allResult.data;

  // Empty state: no entries at all (and no filter applied).
  if (!statusFilter && entries.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed bg-card p-12 text-center">
        <h2 className="text-lg font-medium">Nothing tracked yet</h2>
        <p className="max-w-sm text-muted-foreground">
          Add the anime, movie or show you&apos;re watching right now. You only need a title.
        </p>
        <Link href="/entries/new" className={buttonVariants({ variant: "highlight", size: "lg" })}>
          Add your first entry
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      {continueWatching.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="continue-heading">
          <h2 id="continue-heading" className="text-lg font-medium">
            Continue watching
          </h2>
          <ul className="flex flex-col gap-2">
            {continueWatching.map((entry) => (
              <EntryCard key={entry.id} entry={entry} />
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="all-heading">
        <h2 id="all-heading" className="text-lg font-medium">
          All entries
        </h2>
        <StatusFilter active={statusFilter} />
        {entries.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            No entries with status &ldquo;{statusFilter && STATUS_LABELS[statusFilter]}&rdquo;.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {entries.map((entry) => (
              <EntryCard key={entry.id} entry={entry} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Plain links, so the filter lives in the URL: shareable, bookmarkable, back button works. */
function StatusFilter({ active }: { active?: WatchStatus }) {
  const options: { label: string; href: string; isActive: boolean }[] = [
    { label: "All", href: "/dashboard", isActive: !active },
    ...WATCH_STATUSES.map((status) => ({
      label: STATUS_LABELS[status],
      href: `/dashboard?status=${status}`,
      isActive: active === status,
    })),
  ];

  return (
    <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
      {options.map((option) => (
        <Link
          key={option.href}
          href={option.href}
          aria-current={option.isActive ? "page" : undefined}
          className={cn(
            buttonVariants({ variant: option.isActive ? "default" : "outline", size: "sm" }),
          )}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-3" aria-busy="true" aria-label="Loading">
      <div className="h-6 w-48 rounded bg-muted" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 rounded-xl border bg-card" />
      ))}
    </div>
  );
}
