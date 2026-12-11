import type { Metadata } from "next";

import { AuthForm } from "@/components/auth/auth-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { login } from "@/lib/auth/actions";

export const metadata: Metadata = { title: "Log in · Watch Tracker" };

// Server Component: renders static markup; the interactive form is the AuthForm client component.
// Logged-in visitors never get here: src/proxy.ts redirects them to /dashboard.
export default function LoginPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Log in</CardTitle>
        <CardDescription>Welcome back. Pick up where you left off.</CardDescription>
      </CardHeader>
      <CardContent>
        <AuthForm
          action={login}
          submitLabel="Log in"
          pendingLabel="Logging in…"
          passwordAutoComplete="current-password"
          footer={{ text: "No account yet?", linkLabel: "Sign up", href: "/signup" }}
        />
      </CardContent>
    </Card>
  );
}
