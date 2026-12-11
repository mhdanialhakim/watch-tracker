import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { STATUS_LABELS, type WatchStatus } from "@/lib/entries/status";
import { cn } from "@/lib/utils";

import { EpisodeButton } from "./episode-button";

export type EntryCardData = {
  id: string;
  title: string;
  status: WatchStatus;
  season: number | null;
  current_episode: number;
  total_episodes: number | null;
  is_favorite: boolean;
  category: { name: string } | null;
};

// Lime for "watching" (the thing you act on), navy for completed, quiet tints for the rest.
// Lime is only ever a background with navy text (see CLAUDE.md).
const STATUS_STYLES: Record<WatchStatus, string> = {
  watching: "bg-highlight text-highlight-foreground",
  rewatching: "bg-highlight text-highlight-foreground",
  completed: "bg-primary text-primary-foreground",
  plan_to_watch: "bg-secondary text-secondary-foreground",
  on_hold: "bg-muted text-muted-foreground",
  dropped: "bg-muted text-muted-foreground line-through",
};

// Server Component: only the +1 button needs client JS.
export function EntryCard({ entry }: { entry: EntryCardData }) {
  return (
    <li className="flex items-center gap-4 rounded-xl border bg-card p-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center gap-2">
          {/* User text is rendered as plain text by React (escaped); never dangerouslySetInnerHTML. */}
          <h3 className="truncate font-medium">{entry.title}</h3>
          {entry.is_favorite && (
            <span aria-label="Favorite" title="Favorite">
              ★
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge className={cn("border-transparent", STATUS_STYLES[entry.status])}>
            {STATUS_LABELS[entry.status]}
          </Badge>
          <span>{entry.category?.name ?? "Uncategorized"}</span>
          {entry.season !== null && <span>· Season {entry.season}</span>}
        </div>
      </div>

      <EpisodeButton
        id={entry.id}
        title={entry.title}
        currentEpisode={entry.current_episode}
        totalEpisodes={entry.total_episodes}
        status={entry.status}
      />
      <Link
        href={`/entries/${entry.id}/edit`}
        className={buttonVariants({ variant: "ghost", size: "sm" })}
        aria-label={`Edit ${entry.title}`}
      >
        Edit
      </Link>
    </li>
  );
}
