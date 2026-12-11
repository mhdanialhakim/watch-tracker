import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

// Shown by notFound(): the entry doesn't exist, or it isn't yours (RLS hides it).
export default function EntryNotFound() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Entry not found</h1>
      <p className="text-muted-foreground">It may have been deleted.</p>
      <Link href="/dashboard" className={buttonVariants()}>
        Back to dashboard
      </Link>
    </div>
  );
}
