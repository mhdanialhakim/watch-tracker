"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { CategoryOption } from "@/lib/entries/queries";
import { STATUS_LABELS, WATCH_STATUSES } from "@/lib/entries/status";
import { cn } from "@/lib/utils";
import {
  dashboardHref,
  hasActiveFilters,
  SORT_LABELS,
  SORT_OPTIONS,
  type DashboardFilters as Filters,
  type SortOption,
} from "@/lib/validation/dashboard-filters";

const SEARCH_DEBOUNCE_MS = 300;

type DashboardFiltersProps = {
  /** Current filters, already validated on the server from the URL (single source of truth). */
  filters: Filters;
  categories: CategoryOption[];
  tags: string[];
  /** The results list (server-rendered), dimmed while new results load. */
  children: React.ReactNode;
};

export function DashboardFilters({ filters, categories, tags, children }: DashboardFiltersProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  /** Change some filters -> new URL. push = one history entry, so Back undoes it. */
  function update(changes: Partial<Filters>) {
    startTransition(() => {
      router.push(dashboardHref({ ...filters, ...changes }), { scroll: false });
    });
  }

  // ---- Debounced search ----
  // `text` is what's in the box right now; the URL only changes after typing pauses.
  const urlQuery = filters.q ?? "";
  const [text, setText] = useState(urlQuery);
  // If the URL's q changes from OUTSIDE (Clear, Back button, a tag link), show it in the box.
  // ("Adjusting state when a prop changes" is done during render, not in an effect.)
  const [lastUrlQuery, setLastUrlQuery] = useState(urlQuery);
  if (urlQuery !== lastUrlQuery) {
    setLastUrlQuery(urlQuery);
    if (urlQuery !== text.trim()) setText(urlQuery);
  }

  useEffect(() => {
    const next = text.trim();
    if (next === urlQuery) return; // nothing to do
    const timer = setTimeout(() => update({ q: next || undefined }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer); // typed again before 300 ms: cancel and restart
    // `update` changes every render; re-running on it would restart the timer for no reason.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, urlQuery]);

  const active = hasActiveFilters(filters);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3" role="search">
        <Input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search titles…"
          aria-label="Search titles"
          maxLength={200}
        />
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect
            aria-label="Filter by status"
            value={filters.status ?? ""}
            onChange={(e) => update({ status: (e.target.value || undefined) as Filters["status"] })}
          >
            <NativeSelectOption value="">All statuses</NativeSelectOption>
            {WATCH_STATUSES.map((status) => (
              <NativeSelectOption key={status} value={status}>
                {STATUS_LABELS[status]}
              </NativeSelectOption>
            ))}
          </NativeSelect>

          <NativeSelect
            aria-label="Filter by category"
            value={filters.category ?? ""}
            onChange={(e) => update({ category: e.target.value || undefined })}
          >
            <NativeSelectOption value="">All categories</NativeSelectOption>
            {categories.map((category) => (
              <NativeSelectOption key={category.id} value={category.id}>
                {category.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>

          {tags.length > 0 && (
            <NativeSelect
              aria-label="Filter by tag"
              value={filters.tag ?? ""}
              onChange={(e) => update({ tag: e.target.value || undefined })}
            >
              <NativeSelectOption value="">All tags</NativeSelectOption>
              {tags.map((tag) => (
                <NativeSelectOption key={tag} value={tag}>
                  #{tag}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}

          <Button
            type="button"
            size="sm"
            variant={filters.fav ? "default" : "outline"}
            aria-pressed={Boolean(filters.fav)}
            onClick={() => update({ fav: filters.fav ? undefined : "1" })}
          >
            ★ Favorites
          </Button>

          <NativeSelect
            aria-label="Sort by"
            value={filters.sort}
            onChange={(e) => update({ sort: e.target.value as SortOption })}
            className="sm:ml-auto"
          >
            {SORT_OPTIONS.map((sort) => (
              <NativeSelectOption key={sort} value={sort}>
                {SORT_LABELS[sort]}
              </NativeSelectOption>
            ))}
          </NativeSelect>

          {active && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setText("");
                update({
                  q: undefined,
                  status: undefined,
                  category: undefined,
                  fav: undefined,
                  tag: undefined,
                });
              }}
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Loading state while the new results arrive: keep the old list, dimmed. */}
      <div
        aria-busy={isPending}
        className={cn("transition-opacity", isPending && "pointer-events-none opacity-50")}
      >
        {children}
      </div>
    </div>
  );
}
