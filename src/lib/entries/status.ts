import { Constants, type Database } from "@/types/database";

// Generated from the database enum, so this list can never drift from SQL.
export const WATCH_STATUSES = Constants.public.Enums.watch_status;
export type WatchStatus = Database["public"]["Enums"]["watch_status"];

export const STATUS_LABELS: Record<WatchStatus, string> = {
  watching: "Watching",
  completed: "Completed",
  plan_to_watch: "Plan to watch",
  on_hold: "On hold",
  dropped: "Dropped",
  rewatching: "Rewatching",
};
