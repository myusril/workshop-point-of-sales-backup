"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, apiMode } from "@/lib/api/client";
import { restoreMockUser } from "@/lib/api/mock-adapter";
import type { AuthUser, PermissionAction, PermissionMatrix, PermissionModuleKey } from "@/lib/api/types";
import { permissionsMatrixForUser } from "./permissions";
import { clearStoredUser, loadStoredUser, saveStoredUser } from "./session";

interface AuthContextValue {
  user: AuthUser | null;
  status: "loading" | "authenticated" | "unauthenticated";
  isOwner: boolean;
  roleCode: string | null;
  roleName: string | null;
  permissions: PermissionMatrix;
  can: (module: PermissionModuleKey, action?: PermissionAction) => boolean;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading");
  const queryClient = useQueryClient();

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      const stored = loadStoredUser();
      if (apiMode === "mock") {
        if (stored && restoreMockUser(stored.id)) {
          try {
            const me = await api.me();
            if (cancelled) return;
            const next: AuthUser = {
              id: me.id,
              name: me.name,
              username: me.username,
              role: me.role,
              role_id: me.role_id,
              role_code: me.role_code,
              role_name: me.role_name,
              permissions: me.permissions,
            };
            saveStoredUser(next);
            setUser(next);
            setStatus("authenticated");
          } catch {
            clearStoredUser();
            if (!cancelled) setStatus("unauthenticated");
          }
          return;
        }
        if (!cancelled) setStatus("unauthenticated");
        return;
      }
      try {
        await api.refresh();
        const me = await api.me();
        if (cancelled) return;
        const next: AuthUser = {
          id: me.id,
          name: me.name,
          username: me.username,
          role: me.role,
          role_id: me.role_id,
          role_code: me.role_code,
          role_name: me.role_name,
          permissions: me.permissions,
        };
        saveStoredUser(next);
        setUser(next);
        setStatus("authenticated");
      } catch {
        if (cancelled) return;
        clearStoredUser();
        setStatus("unauthenticated");
      }
    }
    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const result = await api.login(username, password);
    saveStoredUser(result.user);
    queryClient.clear();
    setUser(result.user);
    setStatus("authenticated");
    return result.user;
  }, [queryClient]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Logout lokal tetap dilakukan walau API tidak terjangkau.
    }
    clearStoredUser();
    queryClient.clear();
    setUser(null);
    setStatus("unauthenticated");
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(() => {
    const permissions = permissionsMatrixForUser(user);
    const roleCode = user ? user.role_code ?? (user.role === "owner" ? "owner" : "cashier") : null;
    return {
      user,
      status,
      isOwner: roleCode === "owner",
      roleCode,
      roleName: user?.role_name ?? null,
      permissions,
      can: (module, action = "view") => permissions[module]?.[action] === true,
      login,
      logout,
    };
  }, [user, status, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth harus dipakai di dalam AuthProvider");
  return context;
}
