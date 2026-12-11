"use client";

import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * Warning popup for "that category name already exists". Nothing was saved.
 *
 * `result` is the action's return value. Each submit returns a NEW object, so remembering which
 * result was dismissed lets the popup show again on the next duplicate attempt, without effects.
 */
export function DuplicateNameDialog({ result }: { result: { duplicateName?: string } }) {
  const [dismissed, setDismissed] = useState<object | null>(null);
  const open = Boolean(result.duplicateName) && dismissed !== result;

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && setDismissed(result)}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Category already exists</AlertDialogTitle>
          <AlertDialogDescription>
            You already have a category named &ldquo;{result.duplicateName}&rdquo; (names ignore
            upper/lower case). Nothing was changed.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={() => setDismissed(result)}>OK</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
