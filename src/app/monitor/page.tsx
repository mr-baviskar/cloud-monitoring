import type { Metadata } from "next";

import { CommandBar } from "@/components/command/command-bar";
import { TargetList } from "@/components/command/target-list";

export const metadata: Metadata = {
  title: "Monitor",
  description:
    "Paste a production URL and watch its status, latency and outages live - tracked in your browser.",
};

export default function MonitorPage() {
  return (
    <div className="relative mx-auto max-w-6xl px-4 pb-24 pt-12 sm:px-6 sm:pt-16">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-grid"
        style={{ maskImage: "linear-gradient(to bottom, black, transparent)" }}
        aria-hidden
      />

      <section className="animate-rise relative">
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.24em] text-muted-foreground">
          uptime · latency · incidents
        </p>
        <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl">
          Point Sentinel at a URL.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          A focused command center for your production endpoints. Paste a URL and watch it live -
          status, latency and outages, tracked right here in your browser. No sign-in, no agents, no
          demo data.
        </p>

        <div className="mt-8">
          <CommandBar />
        </div>
      </section>

      <TargetList />
    </div>
  );
}
