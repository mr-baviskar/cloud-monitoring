"use client";

import { Github, LayoutDashboard, LogIn, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { MobileNav } from "@/components/shell/mobile-nav";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { resolveStatus } from "@/lib/status";
import { useMonitor } from "@/providers/monitor-provider";
import { useSession } from "@/providers/session-provider";

const REPO_URL = "https://github.com/mr-baviskar/cloud-monitoring";

export function TopBar() {
  const { targets, checks, live, setLive } = useMonitor();
  const { user } = useSession();

  const aggregate = useMemo(() => {
    let up = 0;
    let down = 0;
    let paused = 0;
    for (const target of targets) {
      const status = resolveStatus(target, checks[target.id] ?? []);
      if (status === "paused") paused += 1;
      else if (status === "down") down += 1;
      else if (status === "up" || status === "degraded") up += 1;
    }
    return { total: targets.length, up, down, paused };
  }, [targets, checks]);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="relative flex size-7 items-center justify-center rounded-lg border border-border bg-surface-2">
            <span className="absolute inset-0 rounded-lg bg-aurora opacity-70" />
            <span className="relative size-2 rounded-full bg-signal shadow-[0_0_12px_var(--glow)]" />
          </span>
          <span className="leading-none">
            <span className="block font-mono text-sm font-semibold tracking-[0.18em] text-foreground">
              SENTINEL
            </span>
            <span className="mt-0.5 block font-mono text-[0.6rem] uppercase tracking-[0.2em] text-muted-foreground">
              url monitor
            </span>
          </span>
        </Link>

        <nav className="ml-3 hidden items-center gap-0.5 sm:flex">
          <Link
            href="/dashboard"
            className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            <LayoutDashboard className="size-3.5" />
            Dashboard
          </Link>
          <Link
            href="/monitor"
            className="rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            Monitor
          </Link>
          <Link
            href="/docs"
            className="rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            Docs
          </Link>
        </nav>

        {aggregate.total > 0 ? (
          <div className="ml-4 hidden items-center gap-3 font-mono text-[0.68rem] text-muted-foreground lg:flex">
            <span className="flex items-center gap-1.5">
              <span className="text-success">{aggregate.up}</span> up
            </span>
            {aggregate.down > 0 ? (
              <span className="flex items-center gap-1.5">
                <span className="text-danger">{aggregate.down}</span> down
              </span>
            ) : null}
            {aggregate.paused > 0 ? <span>{aggregate.paused} paused</span> : null}
          </div>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <Switch
            checked={live}
            onCheckedChange={setLive}
            label={<span className="hidden md:inline">live</span>}
          />
          <span className="hidden h-5 w-px bg-border sm:block" />
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          <Tooltip label="View source on GitHub">
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="hidden sm:inline-flex">
              <Button variant="ghost" size="icon-sm" aria-label="View source on GitHub">
                <Github />
              </Button>
            </a>
          </Tooltip>
          {user ? (
            <Link href="/dashboard" className="hidden sm:block">
              <Button variant="subtle" size="sm" className="gap-1.5">
                <LayoutDashboard className="size-3.5" />
                Dashboard
              </Button>
            </Link>
          ) : (
            <Link href="/login" className="hidden sm:block">
              <Button variant="subtle" size="sm" className="gap-1.5">
                <LogIn className="size-3.5" />
                Sign in
              </Button>
            </Link>
          )}
          <Link href="/monitor" className="hidden sm:block">
            <Button variant="primary" size="sm" className="gap-1.5">
              <Plus className="size-3.5" />
              Track
            </Button>
          </Link>
          <MobileNav />
        </div>
      </div>
    </header>
  );
}
