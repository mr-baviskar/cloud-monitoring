"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  DEFAULT_INTERVAL_MS,
  DEFAULT_LATENCY_BUDGET_MS,
  MAX_CHECKS_PER_TARGET,
  SCHEDULER_TICK_MS,
} from "@/lib/config";
import { probe } from "@/lib/probe-client";
import { toCheck } from "@/lib/stats";
import { loadState, saveState } from "@/lib/storage";
import type { CheckResult, Target } from "@/lib/types";
import { hostOf, makeId } from "@/lib/utils";

export interface AddTargetInput {
  url: string;
  name?: string;
  intervalMs?: number;
  latencyBudgetMs?: number;
}

interface MonitorContextValue {
  targets: Target[];
  checks: Record<string, CheckResult[]>;
  hydrated: boolean;
  live: boolean;
  pending: Record<string, boolean>;
  setLive: (value: boolean) => void;
  addTarget: (input: AddTargetInput) => Target;
  removeTarget: (id: string) => void;
  updateTarget: (id: string, patch: Partial<Omit<Target, "id" | "createdAt">>) => void;
  toggleTarget: (id: string) => void;
  checkNow: (id: string) => void;
  clearHistory: (id: string) => void;
}

const MonitorContext = createContext<MonitorContextValue | null>(null);

export function MonitorProvider({ children }: { children: ReactNode }) {
  const [targets, setTargets] = useState<Target[]>([]);
  const [checks, setChecks] = useState<Record<string, CheckResult[]>>({});
  const [live, setLive] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [pending, setPending] = useState<Record<string, boolean>>({});

  const targetsRef = useRef<Target[]>([]);
  const inFlight = useRef<Set<string>>(new Set());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  targetsRef.current = targets;

  /** Run a single probe against a target and record the result. */
  const runCheck = useCallback(async (target: Target) => {
    if (inFlight.current.has(target.id)) return;
    inFlight.current.add(target.id);
    setPending((prev) => ({ ...prev, [target.id]: true }));
    try {
      const outcome = await probe(target.url);
      const check = toCheck(target, outcome);
      setChecks((prev) => ({
        ...prev,
        [target.id]: [...(prev[target.id] ?? []), check].slice(-MAX_CHECKS_PER_TARGET),
      }));
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      const message = cause instanceof Error ? cause.message : "Probe failed";
      const check = toCheck(target, {
        ok: false,
        status: null,
        latencyMs: 0,
        error: message,
        checkedAt: Date.now(),
      });
      setChecks((prev) => ({
        ...prev,
        [target.id]: [...(prev[target.id] ?? []), check].slice(-MAX_CHECKS_PER_TARGET),
      }));
    } finally {
      inFlight.current.delete(target.id);
      setPending((prev) => {
        if (!prev[target.id]) return prev;
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
    }
  }, []);

  // Hydrate persisted state on mount.
  useEffect(() => {
    const persisted = loadState();
    setTargets(persisted.targets);
    setChecks(persisted.checks);
    setHydrated(true);
  }, []);

  // Debounced persistence.
  useEffect(() => {
    if (!hydrated) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveState({ targets, checks }), 400);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [targets, checks, hydrated]);

  // Scheduler: check targets whose interval has elapsed.
  useEffect(() => {
    if (!hydrated || !live) return;
    const tick = () => {
      const now = Date.now();
      for (const target of targetsRef.current) {
        if (!target.enabled) continue;
        const list = checks[target.id] ?? [];
        const last = list.length > 0 ? list[list.length - 1].t : 0;
        if (now - last >= target.intervalMs) void runCheck(target);
      }
    };
    tick();
    const id = setInterval(tick, SCHEDULER_TICK_MS);
    return () => clearInterval(id);
  }, [hydrated, live, runCheck, checks]);

  const addTarget = useCallback(
    (input: AddTargetInput): Target => {
      const target: Target = {
        id: makeId("url"),
        name: input.name?.trim() || hostOf(input.url),
        url: input.url,
        intervalMs: input.intervalMs ?? DEFAULT_INTERVAL_MS,
        latencyBudgetMs: input.latencyBudgetMs ?? DEFAULT_LATENCY_BUDGET_MS,
        enabled: true,
        createdAt: Date.now(),
      };
      setTargets((prev) => [...prev, target]);
      void runCheck(target);
      return target;
    },
    [runCheck],
  );

  const removeTarget = useCallback((id: string) => {
    setTargets((prev) => prev.filter((t) => t.id !== id));
    setChecks((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const updateTarget = useCallback(
    (id: string, patch: Partial<Omit<Target, "id" | "createdAt">>) => {
      setTargets((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },
    [],
  );

  const toggleTarget = useCallback(
    (id: string) => {
      setTargets((prev) => prev.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t)));
    },
    [],
  );

  const checkNow = useCallback(
    (id: string) => {
      const target = targetsRef.current.find((t) => t.id === id);
      if (target) void runCheck(target);
    },
    [runCheck],
  );

  const clearHistory = useCallback((id: string) => {
    setChecks((prev) => ({ ...prev, [id]: [] }));
  }, []);

  const value = useMemo<MonitorContextValue>(
    () => ({
      targets,
      checks,
      hydrated,
      live,
      pending,
      setLive,
      addTarget,
      removeTarget,
      updateTarget,
      toggleTarget,
      checkNow,
      clearHistory,
    }),
    [
      targets,
      checks,
      hydrated,
      live,
      pending,
      addTarget,
      removeTarget,
      updateTarget,
      toggleTarget,
      checkNow,
      clearHistory,
    ],
  );

  return <MonitorContext.Provider value={value}>{children}</MonitorContext.Provider>;
}

export function useMonitor(): MonitorContextValue {
  const ctx = useContext(MonitorContext);
  if (!ctx) throw new Error("useMonitor must be used inside <MonitorProvider>");
  return ctx;
}
