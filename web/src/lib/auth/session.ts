"use client";

import type { AuthUser } from "@/lib/api/types";

const STORAGE_KEY = "autopos.web.session";

export function loadStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { user?: AuthUser };
    return parsed.user ?? null;
  } catch {
    return null;
  }
}

export function saveStoredUser(user: AuthUser) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ user }));
  } catch {
    // Penyimpanan lokal tidak tersedia; sesi tetap hidup di memori.
  }
}

export function clearStoredUser() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // abaikan
  }
}
