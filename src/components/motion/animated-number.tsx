"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { EASE } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";

interface AnimatedNumberProps {
  value: number;
  /** Format the interpolated value, e.g. `formatMs`. */
  format: (value: number) => string;
  duration?: number;
  className?: string;
}

/**
 * SmoothUI-style number flow: tweens between values so metrics animate on mount
 * and morph when live data updates. Renders at rest under reduced motion.
 */
export function AnimatedNumber({ value, format, duration = 0.8, className }: AnimatedNumberProps) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(reduce ? value : 0);
  const previous = useRef(reduce ? value : 0);

  useEffect(() => {
    if (reduce) {
      setDisplay(value);
      previous.current = value;
      return;
    }
    const from = previous.current;
    if (from === value) return;
    const controls = animate(from, value, {
      duration,
      ease: EASE,
      onUpdate: (latest) => setDisplay(latest),
    });
    previous.current = value;
    return () => controls.stop();
  }, [value, duration, reduce]);

  return <span className={cn("tabular-nums", className)}>{format(display)}</span>;
}
