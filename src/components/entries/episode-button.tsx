"use client";

import { useOptimistic, useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { incrementEpisode } from "@/lib/entries/actions";
import type { WatchStatus } from "@/lib/entries/status";

type EpisodeButtonProps = {
  id: string;
  title: string;
  currentEpisode: number;
  totalEpisodes: number | null;
  status: WatchStatus;
};

/** Today's date in the USER's time zone, as YYYY-MM-DD. */
function localToday() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function EpisodeButton({
  id,
  title,
  currentEpisode,
  totalEpisodes,
  status,
}: EpisodeButtonProps) {
  // useOptimistic: shows `currentEpisode + 1` instantly while the action runs. When the action
  // finishes, React drops the optimistic value and shows the server's value again (the real
  // new number on success, the old one on failure). No manual rollback needed.
  const [episode, setOptimisticEpisode] = useOptimistic(currentEpisode);
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const atTotal = totalEpisodes !== null && episode >= totalEpisodes;
  const nextIsLast = totalEpisodes !== null && currentEpisode + 1 === totalEpisodes;

  function send(complete: boolean) {
    setError(null);
    startTransition(async () => {
      setOptimisticEpisode(currentEpisode + 1);
      const result = await incrementEpisode({
        id,
        // Compare-and-swap uses the SERVER value we were rendered with, not the optimistic one.
        expectedEpisode: currentEpisode,
        complete,
        today: localToday(),
      });
      if (!result.ok) setError(result.error);
    });
  }

  function handleClick() {
    // Reaching the final episode: ask before marking it completed.
    if (nextIsLast && status !== "completed") setConfirmOpen(true);
    else send(false);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <span className="text-sm tabular-nums" aria-live="polite">
          Ep {episode}
          {totalEpisodes !== null && (
            <span className="text-muted-foreground"> / {totalEpisodes}</span>
          )}
        </span>
        <Button
          size="sm"
          variant="secondary"
          onClick={handleClick}
          // Disabled while saving (so a fast second click can't race) and at the last episode.
          disabled={pending || atTotal}
          aria-label={`Mark next episode of ${title} as watched`}
        >
          +1
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Last episode! Mark as completed?</AlertDialogTitle>
            <AlertDialogDescription>
              That&apos;s episode {totalEpisodes} of {totalEpisodes} of &ldquo;{title}&rdquo;.
              Completing sets the status to Completed and the finish date to today.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="outline"
              onClick={() => {
                setConfirmOpen(false);
                send(false);
              }}
            >
              Just add the episode
            </Button>
            <AlertDialogAction
              variant="highlight"
              onClick={() => {
                setConfirmOpen(false);
                send(true);
              }}
            >
              Mark completed
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
