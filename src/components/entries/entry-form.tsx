"use client";

// Shared by /entries/new and /entries/[id]/edit. Client Component because it uses
// useActionState (validation errors + pending state). The Server Action does the real work.

import Link from "next/link";
import { useActionState, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { localToday } from "@/lib/dates";
import type { CategoryOption } from "@/lib/entries/queries";

import { CoverField } from "./cover-field";
import { STATUS_LABELS, WATCH_STATUSES } from "@/lib/entries/status";
import {
  ENTRY_LIMITS,
  type EntryField,
  type EntryFormState,
  type EntryFormValues,
} from "@/lib/validation/entry";

type EntryFormProps = {
  action: (prev: EntryFormState, formData: FormData) => Promise<EntryFormState>;
  categories: CategoryOption[];
  /** Starting values (edit mode). Strings, exactly as the inputs hold them. */
  initialValues?: EntryFormValues;
  submitLabel: string;
  pendingLabel: string;
  /** Edit mode shows "More details" expanded. */
  detailsOpen?: boolean;
};

/** Fields that live inside "More details"; if one has an error, open the section. */
const DETAIL_FIELDS: EntryField[] = [
  "status",
  "season",
  "current_episode",
  "total_episodes",
  "rating",
  "start_date",
  "finish_date",
  "platform",
  "cover_image_url",
  "tags",
  "is_favorite",
  "rewatch_count",
  "notes",
];

export function EntryForm({
  action,
  categories,
  initialValues = {},
  submitLabel,
  pendingLabel,
  detailsOpen = false,
}: EntryFormProps) {
  const [state, formAction, pending] = useActionState(action, {});
  const [resizing, setResizing] = useState(false); // cover image still being resized
  const finishDateInput = useRef<HTMLInputElement>(null);

  /**
   * Switching status to Completed fills an EMPTY finish date with today's local date, so the
   * entry shows up in "completed this year". It's still editable before saving, and a date the
   * user already set is never overwritten.
   */
  function fillFinishDateOnComplete(event: React.ChangeEvent<HTMLSelectElement>) {
    const input = finishDateInput.current;
    if (event.target.value === "completed" && input && input.value === "") {
      input.value = localToday();
    }
  }

  // After a failed submit, show what the user typed (React resets the form after every action).
  const values = state.values ?? initialValues;
  const errorsFor = (field: EntryField) =>
    state.fieldErrors?.[field]?.map((message) => ({ message }));
  const invalid = (field: EntryField) => Boolean(state.fieldErrors?.[field]);
  const hasDetailError = DETAIL_FIELDS.some(invalid) || Boolean(state.fieldErrors?.cover_file);

  return (
    // `key` remounts the form when the echoed values change, so every input picks up its
    // defaultValue again.
    <form key={JSON.stringify(values)} action={formAction} noValidate>
      <FieldGroup>
        {/* ---- Quick add: the only two required fields ---- */}
        <Field data-invalid={invalid("title")}>
          <FieldLabel htmlFor="title">Title</FieldLabel>
          <Input
            id="title"
            name="title"
            required
            maxLength={ENTRY_LIMITS.title}
            defaultValue={values.title}
            placeholder="e.g. Frieren: Beyond Journey's End"
            aria-invalid={invalid("title")}
            autoFocus={!initialValues.title}
          />
          <FieldError errors={errorsFor("title")} />
        </Field>

        <Field data-invalid={invalid("category_id")}>
          <FieldLabel htmlFor="category_id">Category</FieldLabel>
          <NativeSelect
            id="category_id"
            name="category_id"
            required
            defaultValue={values.category_id ?? categories[0]?.id}
            aria-invalid={invalid("category_id")}
            className="w-full"
          >
            {categories.map((category) => (
              <NativeSelectOption key={category.id} value={category.id}>
                {category.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldError errors={errorsFor("category_id")} />
        </Field>

        {/* ---- Everything else. <details> opens/closes without any JavaScript. ---- */}
        <details open={detailsOpen || hasDetailError} className="group rounded-xl border bg-card">
          <summary className="cursor-pointer list-none rounded-xl px-4 py-3 text-sm font-medium select-none hover:bg-muted">
            <span className="mr-2 inline-block transition-transform group-open:rotate-90">›</span>
            More details
          </summary>

          <div className="grid gap-5 border-t p-4 sm:grid-cols-2">
            <Field data-invalid={invalid("status")}>
              <FieldLabel htmlFor="status">Status</FieldLabel>
              <NativeSelect
                id="status"
                name="status"
                defaultValue={values.status ?? "plan_to_watch"}
                onChange={fillFinishDateOnComplete}
                className="w-full"
              >
                {WATCH_STATUSES.map((status) => (
                  <NativeSelectOption key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldError errors={errorsFor("status")} />
            </Field>

            <Field data-invalid={invalid("rating")}>
              <FieldLabel htmlFor="rating">Rating</FieldLabel>
              <NativeSelect
                id="rating"
                name="rating"
                defaultValue={values.rating ?? ""}
                className="w-full"
              >
                <NativeSelectOption value="">No rating</NativeSelectOption>
                {Array.from({ length: 10 }, (_, i) => 10 - i).map((n) => (
                  <NativeSelectOption key={n} value={String(n)}>
                    {n} / 10
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldError errors={errorsFor("rating")} />
            </Field>

            <NumberField
              name="current_episode"
              label="Current episode"
              min={0}
              defaultValue={values.current_episode ?? "0"}
              invalid={invalid("current_episode")}
              errors={errorsFor("current_episode")}
            />
            <NumberField
              name="total_episodes"
              label="Total episodes"
              min={1}
              defaultValue={values.total_episodes}
              invalid={invalid("total_episodes")}
              errors={errorsFor("total_episodes")}
              hint="Leave empty if unknown or ongoing."
            />
            <NumberField
              name="season"
              label="Season"
              min={1}
              defaultValue={values.season}
              invalid={invalid("season")}
              errors={errorsFor("season")}
            />
            <NumberField
              name="rewatch_count"
              label="Times rewatched"
              min={0}
              defaultValue={values.rewatch_count ?? "0"}
              invalid={invalid("rewatch_count")}
              errors={errorsFor("rewatch_count")}
            />

            <Field data-invalid={invalid("start_date")}>
              <FieldLabel htmlFor="start_date">Started</FieldLabel>
              <Input
                id="start_date"
                name="start_date"
                type="date"
                defaultValue={values.start_date}
              />
              <FieldError errors={errorsFor("start_date")} />
            </Field>
            <Field data-invalid={invalid("finish_date")}>
              <FieldLabel htmlFor="finish_date">Finished</FieldLabel>
              <Input
                ref={finishDateInput}
                id="finish_date"
                name="finish_date"
                type="date"
                defaultValue={values.finish_date}
                aria-invalid={invalid("finish_date")}
              />
              <FieldError errors={errorsFor("finish_date")} />
            </Field>

            <Field data-invalid={invalid("platform")}>
              <FieldLabel htmlFor="platform">Platform</FieldLabel>
              <Input
                id="platform"
                name="platform"
                maxLength={ENTRY_LIMITS.platform}
                defaultValue={values.platform}
                placeholder="e.g. Netflix, Crunchyroll"
              />
              <FieldError errors={errorsFor("platform")} />
            </Field>

            <CoverField
              initialUrl={values.cover_image_url || undefined}
              fileErrors={state.fieldErrors?.cover_file?.map((message) => ({ message }))}
              urlErrors={errorsFor("cover_image_url")}
              onBusyChange={setResizing}
            />

            <Field data-invalid={invalid("tags")} className="sm:col-span-2">
              <FieldLabel htmlFor="tags">Tags</FieldLabel>
              <Input
                id="tags"
                name="tags"
                defaultValue={values.tags}
                placeholder="isekai, comfort, with friends"
                aria-invalid={invalid("tags")}
              />
              <FieldDescription>
                Separate with commas. Up to {ENTRY_LIMITS.tags} tags, {ENTRY_LIMITS.tagLength}{" "}
                characters each.
              </FieldDescription>
              <FieldError errors={errorsFor("tags")} />
            </Field>

            <Field data-invalid={invalid("notes")} className="sm:col-span-2">
              <FieldLabel htmlFor="notes">Notes</FieldLabel>
              <Textarea
                id="notes"
                name="notes"
                rows={4}
                maxLength={ENTRY_LIMITS.notes}
                defaultValue={values.notes}
                aria-invalid={invalid("notes")}
              />
              <FieldError errors={errorsFor("notes")} />
            </Field>

            <Field orientation="horizontal" className="sm:col-span-2">
              <Checkbox
                id="is_favorite"
                name="is_favorite"
                defaultChecked={values.is_favorite === "on" || values.is_favorite === "true"}
              />
              <FieldLabel htmlFor="is_favorite">Favorite</FieldLabel>
            </Field>
          </div>
        </details>

        {/* Form-level error (e.g. "Please fix the highlighted fields", or a database message). */}
        {state.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}

        <div className="flex gap-3">
          <Button type="submit" variant="highlight" size="lg" disabled={pending || resizing}>
            {pending ? pendingLabel : resizing ? "Preparing image…" : submitLabel}
          </Button>
          <Link href="/dashboard" className={buttonVariants({ variant: "ghost", size: "lg" })}>
            Cancel
          </Link>
        </div>
      </FieldGroup>
    </form>
  );
}

function NumberField({
  name,
  label,
  min,
  defaultValue,
  invalid,
  errors,
  hint,
}: {
  name: EntryField;
  label: string;
  min: number;
  defaultValue?: string;
  invalid: boolean;
  errors?: { message: string }[];
  hint?: string;
}) {
  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input
        id={name}
        name={name}
        type="number"
        inputMode="numeric"
        min={min}
        step={1}
        defaultValue={defaultValue}
        aria-invalid={invalid}
      />
      {hint && <FieldDescription>{hint}</FieldDescription>}
      <FieldError errors={errors} />
    </Field>
  );
}
