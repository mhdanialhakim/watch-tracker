"use server";

// Server Actions run on the server but can be called by anyone, with any data, like a public
// API endpoint. So each one: 1) checks auth with getUser(), 2) validates input with Zod.

import type { AuthError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { loginSchema, signupSchema, type AuthFormState } from "@/lib/validation/auth";

const CHECK_EMAIL = "Check your email to confirm your account, then log in.";

/**
 * Supabase signup errors -> our own messages. Matched by the stable `code`, not the English text.
 * Everything unknown (including "user_already_exists" / "email_exists", which only appear while
 * Confirm email is OFF) gets one generic message, so the page never says an email is taken.
 */
function signupErrorState(error: AuthError, email: string): AuthFormState {
  console.error("[auth] signup:", error); // full details for us, never for the browser

  switch (error.code) {
    case "weak_password":
      return {
        fieldErrors: {
          password: [
            "Choose a stronger password: at least 8 characters, mixing letters and numbers.",
          ],
        },
        email,
      };
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return { error: "Too many attempts. Please wait a few minutes and try again.", email };
    default:
      return {
        error: "Couldn't create your account. If you already have one, log in instead.",
        email,
      };
  }
}

/** Absolute URL of our email-confirmation route, on whichever site the form was submitted from. */
async function confirmUrl() {
  // Next.js already rejects Server Action requests whose Origin doesn't match the host (CSRF
  // protection), and Supabase only honours allow-listed URLs, so this can't point elsewhere.
  const origin = (await headers()).get("origin") ?? "http://localhost:3000";
  return new URL("/auth/confirm", origin).toString();
}

function readCredentials(formData: FormData) {
  return {
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
}

export async function login(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const supabase = await createClient();

  // 1. Auth check (reversed for login): already signed in? Nothing to do here.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/dashboard");

  // 2. Validate input.
  const raw = readCredentials(formData);
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, email: raw.email };
  }

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // Deliberately vague: don't reveal whether the email exists.
    return { error: "Invalid email or password.", email: raw.email };
  }

  // Throw away cached pages rendered for the logged-out visitor, then go to the dashboard.
  // (redirect() works by throwing, so it must stay outside any try/catch.)
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signup(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const supabase = await createClient();

  // 1. Auth check (reversed): already signed in? Go to the dashboard instead.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/dashboard");

  // 2. Validate input.
  const raw = readCredentials(formData);
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, email: raw.email };
  }

  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    // Where the email link should point: THIS site's /auth/confirm (localhost now, Vercel later).
    // The email template uses it as {{ .RedirectTo }}. Supabase only accepts it if it matches the
    // Redirect URLs allow-list in the dashboard; otherwise it falls back to the Site URL.
    options: { emailRedirectTo: await confirmUrl() },
  });
  if (error) return signupErrorState(error, raw.email);

  // With "Confirm email" ON there is no session yet. Supabase answers the SAME way for a new
  // email and for one that's already registered (no error, no session), and so do we: one
  // message for both, so this page never reveals whether an account exists.
  if (!data.session) {
    return { message: CHECK_EMAIL, email: raw.email };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function logout() {
  const supabase = await createClient();

  // 1. Auth check: only sign out if there's actually a session.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // 2. No input to validate.

  if (user) {
    await supabase.auth.signOut();
  }

  revalidatePath("/", "layout");
  redirect("/login");
}
