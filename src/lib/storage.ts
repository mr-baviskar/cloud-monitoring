import { MAX_CHECKS_PER_TARGET, STORAGE_KEYS } from "@/lib/config";
import type { CheckResult, Target } from "@/lib/types";

export interface PersistedMonitorState {
  targets: Target[];
  checks: Record<string, CheckResult[]>;
}

const EMPTY: PersistedMonitorState = { targets: [], checks: {} };

function sanitizeTarget(raw: unknown): Target | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  if (typeof t.id !== "string" || typeof t.url !== "string" || typeof t.name !== "string") {
    return null;
  }
  return {
    id: t.id,
    name: t.name,
    url: t.url,
    intervalMs: typeof t.intervalMs === "number" ? t.intervalMs : 30_000,
    enabled: t.enabled !== false,
    createdAt: typeof t.createdAt === "number" ? t.createdAt : Date.now(),
    latencyBudgetMs: typeof t.latencyBudgetMs === "number" ? t.latencyBudgetMs : 800,
  };
}

/** Read the persisted monitor state from localStorage (SSR-safe). */
export function loadState(): PersistedMonitorState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const rawTargets = window.localStorage.getItem(STORAGE_KEYS.targets);
    const rawChecks = window.localStorage.getItem(STORAGE_KEYS.checks);
    const targets = rawTargets
      ? (JSON.parse(rawTargets) as unknown[]).map(sanitizeTarget).filter((t): t is Target => !!t)
      : [];
    const checks = rawChecks
      ? (JSON.parse(rawChecks) as Record<string, CheckResult[]>)
      : {};
    return { targets, checks };
  } catch {
    return EMPTY;
  }
}

/** Persist the monitor state to localStorage (SSR-safe). */
export function saveState(state: PersistedMonitorState): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed: Record<string, CheckResult[]> = {};
    for (const [id, list] of Object.entries(state.checks)) {
      trimmed[id] = list.slice(-MAX_CHECKS_PER_TARGET);
    }
    window.localStorage.setItem(STORAGE_KEYS.targets, JSON.stringify(state.targets));
    window.localStorage.setItem(STORAGE_KEYS.checks, JSON.stringify(trimmed));
  } catch {
    /* quota / private mode - non-fatal */
  }
}
