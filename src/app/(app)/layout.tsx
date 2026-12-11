import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { logout } from "@/lib/auth/actions";

// Shared shell for every logged-in page. "(app)" is a route group: it adds no URL segment.
// This layout reads no cookies, so it stays a static shell; each page checks the user itself.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b bg-card">
        <nav className="mx-auto flex w-full max-w-4xl items-center gap-2 px-6 py-3">
          <Link href="/dashboard" className="mr-auto font-semibold tracking-tight">
            Watch Tracker
          </Link>
          <Link href="/dashboard" className={buttonVariants({ variant: "ghost" })}>
            Dashboard
          </Link>
          <Link href="/categories" className={buttonVariants({ variant: "ghost" })}>
            Categories
          </Link>
          <Link href="/stats" className={buttonVariants({ variant: "ghost" })}>
            Stats
          </Link>
          <Link href="/entries/new" className={buttonVariants({ variant: "highlight" })}>
            Add entry
          </Link>
          {/* A Server Action can be a form's action directly: works without client JS. */}
          <form action={logout}>
            <Button type="submit" variant="outline">
              Log out
            </Button>
          </form>
        </nav>
      </header>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 p-6">{children}</main>
    </div>
  );
}
