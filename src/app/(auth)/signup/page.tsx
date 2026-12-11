import type { Metadata } from "next";

import { AuthForm } from "@/components/auth/auth-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { signup } from "@/lib/auth/actions";

export const metadata: Metadata = { title: "Sign up · Watch Tracker" };

export default function SignupPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Create your account</CardTitle>
        <CardDescription>Start tracking everything you watch.</CardDescription>
      </CardHeader>
      <CardContent>
        <AuthForm
          action={signup}
          submitLabel="Sign up"
          pendingLabel="Creating account…"
          passwordHint="At least 8 characters."
          passwordAutoComplete="new-password"
          footer={{ text: "Already have an account?", linkLabel: "Log in", href: "/login" }}
        />
      </CardContent>
    </Card>
  );
}
