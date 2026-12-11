import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Refreshes the Supabase session on every matched request. Called from src/proxy.ts.
 *
 * Why here: Server Components can't write cookies, so if the access token expired while the user
 * was away, only the proxy (which runs before rendering) can store the refreshed tokens.
 *
 * Returns the response to send on, plus whether the request has a valid session.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        // 1. Put the new tokens on the incoming request so Server Components see them now.
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        // 2. Rebuild the response from that updated request...
        response = NextResponse.next({ request });
        // 3. ...and send the new tokens back to the browser.
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // 4. Stop CDNs from caching a response that carries someone's session.
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // IMPORTANT: don't put any code between createServerClient and getClaims().
  // getClaims() verifies the access token's signature and refreshes it when expired.
  // Doing other work first can cause hard-to-debug random logouts.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims);

  // IMPORTANT: return `response` as-is (it carries the refreshed cookies). If you ever return a
  // different response (e.g. a redirect), copy the cookies onto it first or the user gets logged out.
  return { response, isAuthenticated };
}
