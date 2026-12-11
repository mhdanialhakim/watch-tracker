"use client";

import { useActionState, useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  deleteCategory,
  moveEntriesAndDeleteCategory,
  renameCategory,
} from "@/lib/categories/actions";
import { CATEGORY_NAME_MAX, type CategoryFormState } from "@/lib/validation/category";

import { DuplicateNameDialog } from "./duplicate-name-dialog";

export type CategoryRowData = { id: string; name: string; entryCount: number };

type CategoryRowProps = {
  category: CategoryRowData;
  /** The user's other categories: possible targets when moving entries before a delete. */
  otherCategories: { id: string; name: string }[];
};

export function CategoryRow({ category, otherCategories }: CategoryRowProps) {
  const [editing, setEditing] = useState(false);

  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-3 pl-4">
      {editing ? (
        <RenameForm category={category} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            <span className="truncate font-medium">{category.name}</span>
            <span className="text-sm text-muted-foreground">
              {category.entryCount} {category.entryCount === 1 ? "entry" : "entries"}
            </span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            Rename
          </Button>
          <DeleteCategoryDialog category={category} otherCategories={otherCategories} />
        </>
      )}
    </li>
  );
}

// ---- Rename (inline form) --------------------------------------------------------------------------

function RenameForm({ category, onDone }: { category: CategoryRowData; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<CategoryFormState, FormData>(
    async (prev, formData) => {
      const result = await renameCategory(category.id, prev, formData);
      if (result.ok) onDone(); // close the inline form on success
      return result;
    },
    {},
  );

  return (
    <form action={formAction} noValidate className="flex flex-1 flex-col gap-1">
      <div className="flex items-center gap-2">
        <Input
          name="name"
          aria-label={`New name for ${category.name}`}
          required
          maxLength={CATEGORY_NAME_MAX}
          key={state.value ?? category.name}
          defaultValue={state.value ?? category.name}
          aria-invalid={Boolean(state.error)}
          autoFocus
        />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <DuplicateNameDialog result={state} />
    </form>
  );
}

// ---- Delete (two steps: try delete -> if blocked, move entries + delete) ---------------------------

function DeleteCategoryDialog({ category, otherCategories }: CategoryRowProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"confirm" | "move">("confirm");
  const [selectedId, setTargetId] = useState(otherCategories[0]?.id ?? "");
  // If the chosen target disappeared (deleted in another tab), fall back to the first option.
  const targetId = otherCategories.some((c) => c.id === selectedId)
    ? selectedId
    : (otherCategories[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      // Reset for next time.
      setStep("confirm");
      setError(null);
    }
  }

  function tryDelete() {
    setError(null);
    startTransition(async () => {
      const result = await deleteCategory(category.id);
      if (result.ok) handleOpenChange(false);
      else if (result.blocked)
        setStep("move"); // the database refused: entries still use it
      else setError(result.error);
    });
  }

  function moveAndDelete() {
    setError(null);
    startTransition(async () => {
      const result = await moveEntriesAndDeleteCategory({
        categoryId: category.id,
        targetCategoryId: targetId,
      });
      if (result.ok) handleOpenChange(false);
      else setError(result.error);
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger render={<Button variant="destructive" size="sm" />}>
        Delete
      </AlertDialogTrigger>
      <AlertDialogContent>
        {step === "confirm" ? (
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{category.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              {category.entryCount > 0
                ? "It still has entries, so you'll be asked where to move them first."
                : "This category is empty. This can't be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
        ) : (
          <AlertDialogHeader>
            <AlertDialogTitle>Move entries first</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{category.name}&rdquo; still has entries, so it can&apos;t be deleted yet.
              {otherCategories.length > 0
                ? " Choose where to move them. Moving and deleting happen together: if anything fails, nothing changes."
                : " Create another category first, then move its entries there."}
            </AlertDialogDescription>
          </AlertDialogHeader>
        )}

        {step === "move" && otherCategories.length > 0 && (
          <NativeSelect
            aria-label="Move entries to"
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="w-full"
          >
            {otherCategories.map((other) => (
              <NativeSelectOption key={other.id} value={other.id}>
                {other.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          {step === "confirm" ? (
            <Button variant="destructive" onClick={tryDelete} disabled={pending}>
              {pending ? "Deleting…" : "Delete"}
            </Button>
          ) : (
            otherCategories.length > 0 && (
              <Button variant="destructive" onClick={moveAndDelete} disabled={pending || !targetId}>
                {pending ? "Moving…" : "Move & delete"}
              </Button>
            )
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
