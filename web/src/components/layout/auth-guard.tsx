"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth/auth-context";
import { isOwnerOnlyPath } from "@/lib/auth/rbac";
import { Logo } from "./logo";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { status, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (status === "authenticated" && user?.role === "kasir" && isOwnerOnlyPath(pathname)) {
      router.replace("/customers");
    }
  }, [status, user, pathname, router]);

  if (status !== "authenticated" || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg)]">
        <Logo />
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" aria-hidden="true" />
        <span className="text-[12px] text-[var(--text-muted)]">Memuat sesi…</span>
      </div>
    );
  }

  if (user.role === "kasir" && isOwnerOnlyPath(pathname)) {
    return null;
  }

  return <>{children}</>;
}
