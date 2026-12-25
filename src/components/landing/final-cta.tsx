"use client";

import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";

import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";

export function FinalCta() {
  return (
    <section className="relative mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-32">
      <Reveal>
        <div className="relative overflow-hidden rounded-3xl border border-border-strong bg-surface/60 px-6 py-16 text-center sm:px-16">
          <div className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute left-1/2 top-0 size-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 blur-[110px] animate-drift" />
            <div className="absolute inset-0 bg-grid opacity-[0.35] mask-fade-b" />
          </div>

          <p className="font-mono text-[0.68rem] uppercase tracking-[0.24em] text-muted-foreground">
            ready when you are
          </p>
          <h2 className="mx-auto mt-4 max-w-2xl text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Start monitoring in seconds.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            No install, no account, no agents. Point Sentinel at your first URL and watch it come
            alive.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild variant="primary" size="lg" className="gap-2">
              <Link href="/monitor">
                Open the monitor
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="gap-2">
              <Link href="/docs">
                <BookOpen className="size-4" />
                Browse the docs
              </Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
