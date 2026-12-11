import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Link not valid · Watch Tracker" };

// Public page (proxy allow-list). Shown when an email link is invalid, expired or already used.
// Deliberately vague about which: the details are in the server log.
export default function AuthErrorPage() {
  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">This link isn’t valid</h1>
      <p className="text-muted-foreground">
        It may have expired or already been used. Try logging in. If your account isn’t confirmed
        yet, sign up again to get a new email.
      </p>
      <div className="flex gap-2">
        <Link href="/login" className={buttonVariants({ variant: "highlight" })}>
          Log in
        </Link>
        <Link href="/signup" className={buttonVariants({ variant: "outline" })}>
          Sign up
        </Link>
      </div>
    </main>
  );
}
