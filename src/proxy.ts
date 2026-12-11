import { NextResponse, type NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

// Next.js 16 runs this file before every matched request (it replaced middleware.ts).
// It 1) keeps the Supabase session fresh and 2) sends visitors to the right place.
// It is NOT the only auth check: protected pages and Server Actions call getUser() themselves.

const PROTECTED_PREFIXES = ["/dashboard"];
const AUTH_PAGES = ["/login", "/signup"];

export async function proxy(request: NextRequest) {
  const { response, isAuthenticated } = await updateSession(request);
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  const isAuthPage = AUTH_PAGES.includes(pathname);

  if (isProtected && !isAuthenticated) {
    return redirectKeepingSession(request, "/login", response);
  }
  if (isAuthPage && isAuthenticated) {
    return redirectKeepingSession(request, "/dashboard", response);
  }

  return response;
}

/**
 * A redirect is a brand-new response, so copy over what updateSession put on `from`:
 * the refreshed auth cookies and the no-cache headers. Without this, a token refreshed
 * during this request would be lost and the user would be logged out.
 */
function redirectKeepingSession(request: NextRequest, pathname: string, from: NextResponse) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";

  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = from.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }
  return redirect;
}

export const config = {
  matcher: [
    // Run on every path except static files and images, which never need a session.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
