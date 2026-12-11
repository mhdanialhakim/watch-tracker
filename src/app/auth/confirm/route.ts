import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";

// The link in the "Confirm signup" email lands here:
//   /auth/confirm?token_hash=<hash>&type=email
// A Route Handler (route.ts) is a plain HTTP endpoint: no page, just code that answers a request.
// It's in the proxy's public allow-list, because the person clicking isn't logged in yet.

const confirmParamsSchema = z.object({
  token_hash: z.string().min(1).max(512),
  // Only the signup-confirmation types. Anything else (recovery, invite, ...) isn't a flow we
  // support yet, so it goes to the error page instead of being verified here.
  type: z.enum(["email", "signup"] satisfies EmailOtpType[]),
});

export async function GET(request: NextRequest) {
  const parsed = confirmParamsSchema.safeParse({
    token_hash: request.nextUrl.searchParams.get("token_hash"),
    type: request.nextUrl.searchParams.get("type"),
  });

  if (parsed.success) {
    const supabase = await createClient();
    // Checks the one-time token with Supabase. On success it sets the session cookies, so the
    // user is logged in. Tokens are single-use and expire.
    const { error } = await supabase.auth.verifyOtp(parsed.data);
    if (!error) {
      // Always the same destination. We deliberately ignore any `next`/`redirect_to` parameter:
      // anyone can edit the link, and an unchecked redirect could send a logged-in user to
      // another site (an "open redirect").
      redirect("/dashboard");
    }
    console.error("[auth] confirm:", error);
  }

  redirect("/auth/error");
}
