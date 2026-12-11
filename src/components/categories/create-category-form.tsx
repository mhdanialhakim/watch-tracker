"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { createCategory } from "@/lib/categories/actions";
import { CATEGORY_NAME_MAX, type CategoryFormState } from "@/lib/validation/category";

import { DuplicateNameDialog } from "./duplicate-name-dialog";

export function CreateCategoryForm() {
  const [state, formAction, pending] = useActionState<CategoryFormState, FormData>(
    createCategory,
    {},
  );

  return (
    <>
      <form action={formAction} noValidate className="flex items-end gap-2">
        <Field data-invalid={Boolean(state.error)} className="flex-1">
          <FieldLabel htmlFor="new-category">New category</FieldLabel>
          <Input
            id="new-category"
            name="name"
            required
            maxLength={CATEGORY_NAME_MAX}
            placeholder="e.g. Documentary"
            // Keep the typed value after an error; an empty state (success) clears it.
            key={state.value ?? ""}
            defaultValue={state.value}
            aria-invalid={Boolean(state.error)}
          />
          <FieldError errors={state.error ? [{ message: state.error }] : undefined} />
        </Field>
        <Button type="submit" variant="highlight" disabled={pending}>
          {pending ? "Adding…" : "Add"}
        </Button>
      </form>
      <DuplicateNameDialog result={state} />
    </>
  );
}
