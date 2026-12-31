"use client";

import { Activity, BarChart3, LayoutDashboard, LogOut, Settings, Siren } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useSession } from "@/providers/session-provider";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/incidents", label: "Incidents", icon: Siren },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/dashboard" ? pathname === href : pathname.startsWith(href);
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useSession();
  const [signingOut, setSigningOut] = useState(false);

  async function onSignOut() {
    setSigningOut(true);
    await logout();
    router.push("/");
    router.refresh();
  }

  const initial = (user?.name?.[0] ?? user?.email?.[0] ?? "?").toUpperCase();

  return (
    <div className="mx-auto flex w-full max-w-7xl gap-10 px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block">
        <div className="sticky top-20 flex flex-col gap-5">
          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-3">
            <span className="relative flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Activity className="size-4" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-medium text-foreground">Console</p>
              <p className="font-mono text-[0.62rem] uppercase tracking-[0.18em] text-muted-foreground">
                sentinel
              </p>
            </div>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Dashboard">
            {LINKS.map((link) => {
              const active = isActive(pathname, link.href);
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-surface-2 font-medium text-foreground"
                      : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "absolute left-0 top-1/2 h-5 -translate-y-1/2 rounded-r-full bg-primary transition-all duration-200",
                      active ? "w-0.5 opacity-100" : "w-0 opacity-0",
                    )}
                  />
                  <Icon className={cn("size-4 transition-colors", active && "text-primary")} />
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="rounded-xl border border-border bg-surface p-3">
            {user ? (
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-xs font-semibold text-accent">
                  {initial}
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-xs font-medium text-foreground">{user.name || "Signed in"}</p>
                  <p className="truncate font-mono text-[0.62rem] text-muted-foreground">{user.email}</p>
                </div>
              </div>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="mt-3 w-full justify-start gap-2 text-muted-foreground hover:text-foreground"
              onClick={onSignOut}
              disabled={signingOut}
            >
              <LogOut className="size-3.5" />
              {signingOut ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="min-w-0 flex-1">
        {/* Mobile / tablet tab bar */}
        <div className="glass sticky top-14 z-30 -mx-4 mb-6 border-b border-border/70 px-4 py-2.5 sm:-mx-6 sm:px-6 lg:hidden">
          <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Dashboard">
            {LINKS.map((link) => {
              const active = isActive(pathname, link.href);
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-all active:scale-[0.97]",
                    active
                      ? "bg-surface-2 font-medium text-foreground ring-1 ring-border"
                      : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5" />
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="animate-fade">{children}</div>
      </div>
    </div>
  );
}
