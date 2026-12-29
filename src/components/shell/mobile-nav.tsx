"use client";

import {
  BookOpen,
  Github,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Plus,
  Radar,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useMonitor } from "@/providers/monitor-provider";
import { useSession } from "@/providers/session-provider";

const REPO_URL = "https://github.com/mr-baviskar/cloud-monitoring";

const LINKS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/monitor", label: "Monitor", icon: Radar },
  { href: "/docs", label: "Docs", icon: BookOpen },
];

/** Slide-in navigation for small screens, where the desktop nav is hidden. */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useSession();
  const { live, setLive } = useMonitor();

  async function onSignOut() {
    setOpen(false);
    await logout();
    router.push("/");
    router.refresh();
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="sm:hidden" aria-label="Open navigation menu">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="p-5">
        <SheetTitle className="flex items-center gap-2.5">
          <span className="relative flex size-7 items-center justify-center rounded-lg border border-border bg-surface-2">
            <span className="absolute inset-0 rounded-lg bg-aurora opacity-70" />
            <span className="relative size-2 rounded-full bg-signal shadow-[0_0_12px_var(--glow)]" />
          </span>
          <span className="font-mono text-sm font-semibold tracking-[0.18em] text-foreground">
            SENTINEL
          </span>
        </SheetTitle>

        <nav className="mt-8 flex flex-col gap-1" aria-label="Primary">
          {LINKS.map((link) => {
            const active =
              link.href === "/dashboard"
                ? pathname === link.href || pathname.startsWith("/dashboard")
                : pathname.startsWith(link.href);
            const Icon = link.icon;
            return (
              <SheetClose asChild key={link.href}>
                <Link
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-surface-2 text-foreground ring-1 ring-border"
                      : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
                  )}
                >
                  <Icon className="size-4" />
                  {link.label}
                </Link>
              </SheetClose>
            );
          })}
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            <Github className="size-4" />
            Source
          </a>
        </nav>

        <div className="mt-6 border-t border-border pt-5">
          <SheetClose asChild>
            <Link href="/monitor" className="block">
              <Button variant="primary" size="md" className="w-full gap-1.5">
                <Plus className="size-4" />
                Track a URL
              </Button>
            </Link>
          </SheetClose>
        </div>

        <div className="mt-auto space-y-4 pt-6">
          <div className="flex items-center justify-between rounded-xl border border-border bg-surface-2 px-3 py-2.5">
            <span className="text-xs text-muted-foreground">Live updates</span>
            <Switch checked={live} onCheckedChange={setLive} label={<span className="sr-only">Live updates</span>} />
          </div>

          <div className="flex items-center justify-between">
            {user ? (
              <div className="min-w-0">
                <p className="font-mono text-[0.62rem] uppercase tracking-wider text-muted-foreground">
                  signed in
                </p>
                <p className="truncate text-xs text-foreground">{user.email}</p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Not signed in</p>
            )}
            <ThemeToggle />
          </div>

          {user ? (
            <Button
              variant="subtle"
              size="md"
              className="w-full gap-2"
              onClick={onSignOut}
            >
              <LogOut className="size-4" />
              Sign out
            </Button>
          ) : (
            <SheetClose asChild>
              <Link href="/login" className="block">
                <Button variant="subtle" size="md" className="w-full gap-2">
                  <LogIn className="size-4" />
                  Sign in
                </Button>
              </Link>
            </SheetClose>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
