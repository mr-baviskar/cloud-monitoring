"use client";

import { useEffect, useRef } from "react";

/**
 * Invoke `onRefresh` on a fixed interval, and immediately when the tab regains
 * focus or becomes visible. Polling pauses while the tab is hidden so a
 * backgrounded dashboard does not keep hitting the server.
 */
export function useAutoRefresh(onRefresh: () => void, intervalMs: number, enabled = true): void {
  const callback = useRef(onRefresh);
  callback.current = onRefresh;

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;

    const tick = () => {
      if (document.visibilityState === "hidden") return;
      callback.current();
    };

    const id = window.setInterval(tick, intervalMs);
    const onAttention = () => {
      if (document.visibilityState === "visible") callback.current();
    };
    window.addEventListener("focus", onAttention);
    document.addEventListener("visibilitychange", onAttention);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onAttention);
      document.removeEventListener("visibilitychange", onAttention);
    };
  }, [intervalMs, enabled]);
}
