"use server";

// Server Actions run on the server but can be called by anyone, with any data, like a public
// API endpoint. So each one: 1) checks auth with getUser(), 2) validates input with Zod.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { loginSchema, signupSchema, type AuthFormState } from "@/lib/validation/auth";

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

  const { data, error } = await supabase.auth.signUp(parsed.data);
  if (error) {
    return { error: error.message, email: raw.email };
  }

  // With "Confirm email" turned off, signUp logs the user in immediately (session is set).
  // If confirmation is still on, there's no session yet: tell them to check their inbox.
  if (!data.session) {
    return {
      message: "Check your email to confirm your account, then log in.",
      email: raw.email,
    };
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
