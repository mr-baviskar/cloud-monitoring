import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/auth-form";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerUser } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create a Sentinel account to run persistent, server-side URL monitoring.",
};

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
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
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground">
          Start monitoring for real.
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Create an account to persist monitors in PostgreSQL and run background checks from an
          independent worker.
        </p>

        <Card className="mt-8">
          <CardHeader>
            <CardTitle>Create account</CardTitle>
          </CardHeader>
          <CardBody>
            <AuthForm mode="register" />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
