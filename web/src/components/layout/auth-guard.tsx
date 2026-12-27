"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth/auth-context";
import { canAccessPath, resolveHomePath } from "@/lib/auth/rbac";
import { Logo } from "./logo";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { status, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const allowed = Boolean(user && canAccessPath(user, pathname));
  const homePath = user ? resolveHomePath(user) : "/login";

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (status === "authenticated" && user && !allowed && homePath !== pathname) {
      router.replace(homePath);
    }
  }, [status, user, allowed, homePath, pathname, router]);

  if (status !== "authenticated" || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg)]">
        <Logo />
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" aria-hidden="true" />
        <span className="text-[12px] text-[var(--text-muted)]">Memuat sesi…</span>
      </div>
    );
  }

  if (!allowed) {
    if (homePath !== pathname) return null;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg)] px-4 text-center">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--danger-soft)] text-[var(--danger)]">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="text-[15px] font-semibold">Belum ada modul yang dapat diakses</p>
        <p className="max-w-sm text-[13px] text-[var(--text-muted)]">
          Peran Anda belum memiliki hak akses ke modul mana pun. Hubungi Owner untuk mengatur Hak Akses.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
