import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

// Landing page. Navigation uses <Link> (a real <a> element) styled like a button,
// rather than a <button> that navigates.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">Watch Tracker</h1>
      <p className="text-muted-foreground">Keep track of every anime, movie and show you watch.</p>
      <div className="flex gap-3">
        <Link href="/signup" className={buttonVariants({ variant: "highlight", size: "lg" })}>
          Get started
        </Link>
        <Link href="/login" className={buttonVariants({ size: "lg" })}>
          Log in
        </Link>
      </div>
    </main>
  );
}
