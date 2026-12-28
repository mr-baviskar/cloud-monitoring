import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerUser } from "@/server/auth/server-session";
import { isDbConfigured } from "@/server/db/client";
import { hasSessionSecret } from "@/server/env";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const configured = isDbConfigured() && hasSessionSecret();

  if (!configured) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-24 pt-16 sm:px-6">
        <Card>
          <CardHeader>
            <CardTitle>Dashboard unavailable</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3 text-sm text-muted-foreground">
            <p>The persisted dashboard needs a database and a session secret.</p>
            <ul className="list-inside list-disc space-y-1 font-mono text-xs text-foreground">
              <li>{isDbConfigured() ? "✓" : "✗"} DATABASE_URL — PostgreSQL connection string</li>
              <li>{hasSessionSecret() ? "✓" : "✗"} SESSION_SECRET — 16+ character secret</li>
            </ul>
            <p>Set both in your environment and reload.</p>
          </CardBody>
        </Card>
      </div>
    );
  }

  const user = await getServerUser();
  if (!user) redirect("/login");

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6">
      <DashboardNav />
      <div className="mt-8">{children}</div>
    </div>
  );
}
