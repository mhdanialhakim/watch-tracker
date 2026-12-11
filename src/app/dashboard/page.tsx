import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { logout } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard · Watch Tracker" };

// The page itself is a static shell. Everything that reads cookies (i.e. who is logged in)
// lives in <DashboardContent>, inside <Suspense>: that's how Cache Components wants
// request-specific data, and the fallback doubles as our loading state.
export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        {/* A Server Action can be a form's action directly, no client JS needed. */}
        <form action={logout}>
          <Button type="submit" variant="outline">
            Log out
          </Button>
        </form>
      </header>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

async function DashboardContent() {
  const supabase = await createClient();

  // Defense in depth: the proxy already redirects logged-out visitors, but the page
  // verifies the user itself with getUser() (asks the Auth server, can't be faked).
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // No `where user_id = ...` needed: RLS only returns this user's rows.
  // (We still never cache this with "use cache": it's per-user data.)
  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name")
    .order("name");

  // Error state: throwing hands off to app/dashboard/error.tsx.
  if (error) throw new Error("Could not load your categories.");

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted-foreground">
        Signed in as <span className="font-medium text-foreground">{user.email}</span>
      </p>

      <Card>
        <CardHeader>
          <CardTitle>Your categories</CardTitle>
          <CardDescription>
            Created automatically when you signed up. Only you can see these.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {categories.length === 0 ? (
            // Empty state.
            <p className="text-sm text-muted-foreground">
              No categories yet. They&apos;re normally created at signup. If this account existed
              before the database migration, it won&apos;t have any.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <li
                  key={category.id}
                  className="rounded-full bg-secondary px-3 py-1 text-sm font-medium"
                >
                  {category.name}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Loading state: grey placeholder blocks shaped like the real content.
function DashboardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-6" aria-busy="true" aria-label="Loading">
      <div className="h-5 w-64 rounded bg-muted" />
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <div className="h-5 w-40 rounded bg-muted" />
        <div className="flex gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-7 w-20 rounded-full bg-muted" />
          ))}
        </div>
      </div>
    </div>
  );
}
