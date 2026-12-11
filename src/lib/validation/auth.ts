import { z } from "zod";

// Shared by the login and signup Server Actions. Zod checks untrusted input on the server;
// the browser's own `required` / `type="email"` checks are only a convenience for the user.

// Trim + lowercase first, then validate the cleaned value.
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

export const loginSchema = z.object({
  email,
  // Login only checks that something was typed: the real check is Supabase comparing passwords.
  password: z.string().min(1, "Enter your password."),
});

export const signupSchema = z.object({
  email,
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    // Supabase hashes passwords with bcrypt, which ignores anything past 72 bytes.
    .max(72, "Use at most 72 characters."),
});

/** What a login/signup action sends back to its form via useActionState. */
export type AuthFormState = {
  /** Problem with the whole form (e.g. wrong password). */
  error?: string;
  /** Problems with individual fields, from Zod. */
  fieldErrors?: { email?: string[]; password?: string[] };
  /** Non-error notice (e.g. "check your email"). */
  message?: string;
  /** Echoed back so the email input keeps its value after a failed submit. */
  email?: string;
};
