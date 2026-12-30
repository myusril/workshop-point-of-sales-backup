"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { EmptyIllustration } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg)] px-4 py-10 text-center">
      <EmptyIllustration name="no-access-error" className="w-28" />
      <h1 className="text-[16px] font-semibold">Terjadi kesalahan</h1>
      <p className="max-w-sm text-[13px] text-[var(--text-muted)]">
        Halaman gagal dimuat. Coba muat ulang atau kembali ke beranda.
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        <Button type="button" variant="primary" size="sm" onClick={() => reset()}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Coba Lagi
        </Button>
        <Button asChild variant="secondary" size="sm">
          <Link href="/">Kembali ke Beranda</Link>
        </Button>
      </div>
    </div>
  );
}
