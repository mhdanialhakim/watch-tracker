import { z } from "zod";

import { WATCH_STATUSES } from "@/lib/entries/status";

// Dashboard search/filter/sort state lives in the URL, e.g.
//   /dashboard?q=frieren&status=watching&category=<uuid>&fav=1&tag=isekai&sort=rating
// The URL is user-controlled, so every param is validated. `.catch()` means a bad or
// hand-edited value falls back to its default instead of erroring.
// Shared by the server (to query) and the client (to build links), so no "server-only".

export const SORT_OPTIONS = ["updated", "title", "rating", "added"] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export const SORT_LABELS: Record<SortOption, string> = {
  updated: "Recently updated",
  title: "Title A–Z",
  rating: "Highest rated",
  added: "Recently added",
};

export const dashboardFiltersSchema = z.object({
  q: z
    .string()
    .trim()
    .max(200)
    .transform((v) => v || undefined) // "" means no search
    .optional()
    .catch(undefined),
  status: z.enum(WATCH_STATUSES).optional().catch(undefined),
  category: z.uuid().optional().catch(undefined),
  fav: z.literal("1").optional().catch(undefined),
  tag: z.string().trim().min(1).max(30).optional().catch(undefined),
  sort: z.enum(SORT_OPTIONS).catch("updated"),
});

export type DashboardFilters = z.output<typeof dashboardFiltersSchema>;

/** Raw searchParams (values may be string, string[] or undefined) -> clean filters. */
export function parseDashboardFilters(raw: Record<string, string | string[] | undefined>) {
  return dashboardFiltersSchema.parse(raw);
}

/** True when the list is narrowed down (sorting alone doesn't count). */
export function hasActiveFilters(f: DashboardFilters) {
  return Boolean(f.q || f.status || f.category || f.fav || f.tag);
}

/** Filters -> "/dashboard?..." with default values left out, so URLs stay short. */
export function dashboardHref(f: Partial<DashboardFilters>) {
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.status) params.set("status", f.status);
  if (f.category) params.set("category", f.category);
  if (f.fav) params.set("fav", f.fav);
  if (f.tag) params.set("tag", f.tag);
  if (f.sort && f.sort !== "updated") params.set("sort", f.sort);
  const query = params.toString();
  return query ? `/dashboard?${query}` : "/dashboard";
}

/**
 * Escape LIKE wildcards so the search is a literal "contains":
 * without this, typing "100%" or "a_b" would act as a pattern.
 */
export function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}
