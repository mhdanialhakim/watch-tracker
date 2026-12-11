import { z } from "zod";

import { WATCH_STATUSES } from "@/lib/entries/status";

// Shape of the JSON returned by the SQL function public.get_watch_stats().
// The generated types only say "Json", so we validate it here before trusting any field.
// count(*) comes back as a JSON number; round(avg(...), 1) as a number or null.

const count = z.number().int().min(0);

export const watchStatsSchema = z.object({
  total_entries: count,
  episodes_watched: count,
  favorites: count,
  completed_total: count,
  completed_this_year: count,
  average_rating: z.number().min(1).max(10).nullable(),
  rated_count: count,
  by_status: z.array(z.object({ status: z.enum(WATCH_STATUSES), count })),
  by_category: z.array(z.object({ id: z.uuid(), name: z.string(), count })),
  top_tags: z.array(z.object({ tag: z.string(), count })),
});

export type WatchStats = z.infer<typeof watchStatsSchema>;
