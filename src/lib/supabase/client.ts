import { createBrowserClient } from "@supabase/ssr";

import type { Database } from "@/types/database";

import { supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Supabase client for Client Components (code running in the browser).
 * It reads and writes the auth cookies through `document.cookie`.
 * `createBrowserClient` returns the same instance on every call, so calling this often is cheap.
 */
export function createClient() {
  return createBrowserClient<Database>(supabaseUrl, supabasePublishableKey);
}
