"use client";

import { Counter } from "@/components/motion/counter";
import { Reveal } from "@/components/motion/reveal";

export function StatsBand() {
  return (
    <section className="relative border-y border-border bg-surface/30">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-16 sm:px-6 lg:grid-cols-4">
        <Reveal>
          <Stat value={<Counter to={10} suffix="s" />} label="Fastest check interval" />
        </Reveal>
        <Reveal delay={0.06}>
          <Stat value={<Counter to={240} />} label="Checks retained per URL" />
        </Reveal>
        <Reveal delay={0.12}>
          <Stat value={<Counter to={0} />} label="Accounts to create" />
        </Reveal>
        <Reveal delay={0.18}>
          <Stat value={<Counter to={100} suffix="%" />} label="Kept on your device" />
        </Reveal>
      </div>
    </section>
  );
}

function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div>
      <div className="font-mono text-4xl font-semibold tabular-nums tracking-tight text-foreground sm:text-5xl">
        {value}
      </div>
      <div className="mt-2 font-mono text-[0.66rem] uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </div>
    </div>
  );
}
