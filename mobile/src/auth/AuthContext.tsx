import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getApi } from "../api/adapter";
import { restoreMockUser } from "../api/mock-adapter";
import type { User } from "../api/types";
import { storageDelete, storageGet, storageSet } from "../lib/storage";

const SESSION_KEY = "autopos.mobile.session";

interface StoredSession {
  user: User;
  access_token: string;
  refresh_token: string;
}

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  login: (username: string, password: string, remember?: boolean) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const memoryRefreshToken = useRef<string | null>(null);

  useEffect(() => {
    if (getApi().mode !== "live") return;
    let setListener: typeof import("../api/live-adapter").setLiveSessionListener;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require("../api/live-adapter") as typeof import("../api/live-adapter");
      setListener = mod.setLiveSessionListener;
    } catch {
      return;
    }
    setListener(async (session) => {
      memoryRefreshToken.current = session.refresh_token;
      try {
        const raw = await storageGet(SESSION_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as StoredSession;
        if (!parsed?.user) return;
        await storageSet(
          SESSION_KEY,
          JSON.stringify({
            ...parsed,
            access_token: session.access_token,
            refresh_token: session.refresh_token,
          }),
        );
      } catch {
        // sesi tersimpan rusak, cukup sinkronkan memori
      }
    });
    return () => setListener(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await storageGet(SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as StoredSession;
          if (parsed?.user && parsed.access_token) {
            if (active) {
              memoryRefreshToken.current = parsed.refresh_token ?? null;
              setUser(parsed.user);
              setStatus("authenticated");
              if (getApi().mode === "live") {
                try {
                  // eslint-disable-next-line @typescript-eslint/no-require-imports
                  const { setLiveSession } = require("../api/live-adapter") as typeof import("../api/live-adapter");
                  setLiveSession({ access_token: parsed.access_token, refresh_token: parsed.refresh_token });
                } catch {
                  // abaikan pada mode mock
                }
              } else {
                restoreMockUser(parsed.user.id);
              }
              return;
            }
          }
        }
      } catch {
        // sesi rusak, lanjut ke login
      }
      if (active) setStatus("unauthenticated");
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (username: string, password: string, remember = true): Promise<User> => {
    const result = await getApi().login(username, password, "PostgreSQL");
    memoryRefreshToken.current = result.session.refresh_token ?? null;
    if (remember) {
      const session: StoredSession = {
        user: result.user,
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      };
      await storageSet(SESSION_KEY, JSON.stringify(session));
    } else {
      await storageDelete(SESSION_KEY);
    }
    setUser(result.user);
    setStatus("authenticated");
    return result.user;
  }, []);

  const logout = useCallback(async () => {
    let refreshToken = memoryRefreshToken.current;
    try {
      const raw = await storageGet(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredSession;
        refreshToken = parsed.refresh_token ?? refreshToken;
      }
    } catch {
      // sesi tersimpan rusak, tetap coba cabut token di memori
    }
    try {
      if (refreshToken) await getApi().logout(refreshToken);
    } catch {
      // logout lokal tetap jalan
    }
    memoryRefreshToken.current = null;
    await storageDelete(SESSION_KEY);
    if (getApi().mode === "live") {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { setLiveSession } = require("../api/live-adapter") as typeof import("../api/live-adapter");
        setLiveSession(null);
      } catch {
        // abaikan
      }
    }
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  const value = useMemo<AuthContextValue>(() => ({ status, user, login, logout }), [status, user, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus dipakai di dalam AuthProvider");
  return ctx;
}
