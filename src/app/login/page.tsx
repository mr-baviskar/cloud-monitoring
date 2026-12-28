import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/auth-form";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerUser } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Sentinel to manage persistent 24/7 URL monitoring.",
};

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getServerUser();
  if (user) redirect("/dashboard");

  return (
    <div className="relative mx-auto flex max-w-md flex-col px-4 pb-24 pt-16 sm:pt-24">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-grid"
        style={{ maskImage: "linear-gradient(to bottom, black, transparent)" }}
        aria-hidden
      />
      <div className="animate-rise relative">
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.24em] text-muted-foreground">
          sentinel · account
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground">Welcome back.</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sign in to manage 24/7 monitors that keep checking even when this browser is closed.
        </p>

        <Card className="mt-8">
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
          </CardHeader>
          <CardBody>
            <AuthForm mode="login" />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
