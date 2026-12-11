"use client";

// Client Component because it needs useActionState (form state + pending flag).
// The actual work happens in the Server Action passed in as `action`.

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { AuthFormState } from "@/lib/validation/auth";

type AuthFormProps = {
  action: (prev: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  submitLabel: string;
  pendingLabel: string;
  passwordHint?: string;
  passwordAutoComplete: "current-password" | "new-password";
  footer: { text: string; linkLabel: string; href: "/login" | "/signup" };
};

const toErrors = (messages?: string[]) => messages?.map((message) => ({ message }));

export function AuthForm({
  action,
  submitLabel,
  pendingLabel,
  passwordHint,
  passwordAutoComplete,
  footer,
}: AuthFormProps) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} noValidate>
      <FieldGroup>
        <Field data-invalid={Boolean(state.fieldErrors?.email)}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            // `key` remounts the input when the server echoes the email back, so the
            // value survives React's automatic form reset after an action.
            key={state.email}
            defaultValue={state.email}
            aria-invalid={Boolean(state.fieldErrors?.email)}
          />
          <FieldError errors={toErrors(state.fieldErrors?.email)} />
        </Field>

        <Field data-invalid={Boolean(state.fieldErrors?.password)}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={passwordAutoComplete}
            required
            aria-invalid={Boolean(state.fieldErrors?.password)}
          />
          {passwordHint && <FieldDescription>{passwordHint}</FieldDescription>}
          <FieldError errors={toErrors(state.fieldErrors?.password)} />
        </Field>

        {/* Error state: problems with the whole form, announced to screen readers. */}
        {state.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}
        {state.message && (
          <p role="status" className="rounded-lg bg-secondary p-3 text-sm">
            {state.message}
          </p>
        )}

        {/* Loading state: disable the button and change its label while the action runs. */}
        <Button type="submit" variant="highlight" size="lg" disabled={pending} className="w-full">
          {pending ? pendingLabel : submitLabel}
        </Button>

        <p className="text-center text-sm text-muted-foreground">
          {footer.text}{" "}
          <Link
            href={footer.href}
            className="font-medium text-foreground underline underline-offset-4"
          >
            {footer.linkLabel}
          </Link>
        </p>
      </FieldGroup>
    </form>
  );
}
