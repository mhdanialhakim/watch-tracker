import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import type { Database } from "@/types/database";

import { supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 *
 * Create a new one for every request (never store it in a module-level variable):
 * it is bound to the current request's cookies.
 *
 * For auth checks use `supabase.auth.getUser()`, which asks the Auth server to verify the user.
 * Never trust `getSession()` on the server: it only reads the cookie, which a client can forge.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components may read cookies but not write them, so `set` throws there.
          // That's safe to ignore: src/proxy.ts refreshes the session (and writes the cookies,
          // plus the no-cache headers) before any Server Component runs.
        }
      },
    },
  });
}
