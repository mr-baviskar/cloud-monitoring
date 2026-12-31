"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { api, ApiError, type ConfigStatus, type SessionUser } from "@/lib/api";

interface SessionContextValue {
  user: SessionUser | null;
  authConfigured: boolean;
  config: ConfigStatus | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authConfigured, setAuthConfigured] = useState(false);
  const [config, setConfig] = useState<ConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [me, status] = await Promise.all([
        api.get<{ user: SessionUser | null; authConfigured: boolean }>("/api/auth/me"),
        api.get<ConfigStatus>("/api/config/status"),
      ]);
      setUser(me.user);
      setAuthConfigured(me.authConfigured);
      setConfig(status);
    } catch {
      // Leave the honest "not configured"/signed-out state on failure.
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(
    async (email: string, password: string) => {
      await api.post("/api/auth/login", { email, password });
      await refresh();
    },
    [refresh],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      await api.post("/api/auth/register", { name, email, password });
      await refresh();
    },
    [refresh],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/api/auth/logout");
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
    }
    setUser(null);
    await refresh();
  }, [refresh]);

  const value = useMemo<SessionContextValue>(
    () => ({ user, authConfigured, config, loading, refresh, login, register, logout }),
    [user, authConfigured, config, loading, refresh, login, register, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}
