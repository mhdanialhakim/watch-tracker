import { Button } from "@/components/ui/button";

// Temporary landing page: proves the brand theme works. Real links arrive with auth in step 5.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">Watch Tracker</h1>
      <p className="text-muted-foreground">Keep track of every anime, movie and show you watch.</p>
      <div className="flex gap-3">
        <Button variant="highlight" size="lg">
          Get started
        </Button>
        <Button size="lg">Log in</Button>
        <Button variant="outline" size="lg">
          Learn more
        </Button>
      </div>
    </main>
  );
}
