import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { BarList } from "@/components/stats/bar-list";
import { buttonVariants } from "@/components/ui/button";
import { requirePageUser } from "@/lib/entries/queries";
import { STATUS_LABELS } from "@/lib/entries/status";
import { dashboardHref } from "@/lib/validation/dashboard-filters";
import { watchStatsSchema } from "@/lib/validation/stats";

export const metadata: Metadata = { title: "Stats · Watch Tracker" };

// Protected by the deny-by-default proxy; StatsContent still checks the user itself.
export default function StatsPage() {
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold tracking-tight">Stats</h1>
      <Suspense fallback={<StatsSkeleton />}>
        <StatsContent />
      </Suspense>
    </div>
  );
}

async function StatsContent() {
  const { supabase } = await requirePageUser();

  const [statsResult, recentResult] = await Promise.all([
    // One round trip for every number; computed in Postgres, filtered by RLS.
    supabase.rpc("get_watch_stats"),
    // Recently completed: newest finish date first. Older entries completed without a date
    // still appear (at the end, "No date") so nothing silently disappears.
    supabase
      .from("watch_entries")
      .select("id, title, finish_date, category:categories(name)")
      .eq("status", "completed")
      .order("finish_date", { ascending: false, nullsFirst: false })
      .order("updated_at", { ascending: false })
      .limit(10),
  ]);

  if (statsResult.error || recentResult.error) {
    console.error("[db] StatsContent:", statsResult.error ?? recentResult.error);
    throw new Error("Could not load your stats."); // -> (app)/error.tsx
  }

  const parsed = watchStatsSchema.safeParse(statsResult.data);
  if (!parsed.success) {
    console.error("[stats] unexpected shape:", parsed.error);
    throw new Error("Could not load your stats.");
  }
  const stats = parsed.data;

  if (stats.total_entries === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed p-10 text-center">
        <p className="text-muted-foreground">Add entries to see your stats.</p>
        <Link href="/entries/new" className={buttonVariants({ variant: "highlight" })}>
          Add your first entry
        </Link>
      </div>
    );
  }

  const year = new Date().getUTCFullYear(); // same (UTC) year the SQL function uses

  return (
    <div className="flex flex-col gap-8">
      {/* ---- Headline numbers ---- */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile label="Entries" value={stats.total_entries} />
        <StatTile label="Episodes watched" value={stats.episodes_watched} />
        <StatTile label="Favorites" value={stats.favorites} />
        <StatTile label="Completed (all time)" value={stats.completed_total} />
        <StatTile label={`Completed in ${year}`} value={stats.completed_this_year} />
        <StatTile
          label="Average rating"
          value={stats.average_rating === null ? "—" : `${stats.average_rating} / 10`}
          hint={
            stats.rated_count === 0
              ? "No ratings yet"
              : `from ${stats.rated_count} rated ${stats.rated_count === 1 ? "entry" : "entries"}`
          }
        />
      </dl>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="Entries by status">
          <BarList
            unit="entries"
            items={stats.by_status.map((s) => ({
              key: s.status,
              label: STATUS_LABELS[s.status],
              count: s.count,
            }))}
          />
        </Section>

        <Section title="Entries by category">
          <BarList
            unit="entries"
            items={stats.by_category.map((c) => ({ key: c.id, label: c.name, count: c.count }))}
          />
        </Section>

        <Section title="Top tags">
          {stats.top_tags.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tags yet.</p>
          ) : (
            <BarList
              unit="entries"
              items={stats.top_tags.map((t) => ({
                key: t.tag,
                label: `#${t.tag}`,
                count: t.count,
              }))}
            />
          )}
        </Section>

        <Section title="Recently completed">
          {recentResult.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing completed yet.</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {recentResult.data.map((entry) => (
                <li key={entry.id} className="flex items-baseline gap-3 py-2 first:pt-0">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/entries/${entry.id}/edit`}
                      className="block truncate font-medium hover:underline"
                    >
                      {entry.title}
                    </Link>
                    <span className="text-xs text-muted-foreground">
                      {entry.category?.name ?? "Uncategorized"}
                    </span>
                  </div>
                  <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                    {entry.finish_date ? formatDate(entry.finish_date) : "No date"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {stats.completed_total > recentResult.data.length && (
            <Link
              href={dashboardHref({ status: "completed" })}
              className="mt-3 inline-block text-sm text-muted-foreground hover:underline"
            >
              See all {stats.completed_total} completed →
            </Link>
          )}
        </Section>
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-muted-foreground">{hint}</dd>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="mb-4 font-medium">{title}</h2>
      {children}
    </section>
  );
}

/** "2026-12-11" -> "11 Dec 2026". Parsed as a plain date (no time zone shift). */
function formatDate(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

function StatsSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-8" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-24 rounded-xl border bg-card" />
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-56 rounded-xl border bg-card" />
        ))}
      </div>
    </div>
  );
}
