import Link from "next/link";
import { EmptyIllustration } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg)] px-4 py-10 text-center">
      <EmptyIllustration name="no-access-error" className="w-28" />
      <h1 className="text-[16px] font-semibold">Halaman tidak ditemukan</h1>
      <p className="max-w-sm text-[13px] text-[var(--text-muted)]">
        Alamat yang Anda buka tidak tersedia atau Anda tidak memiliki akses ke halaman ini.
      </p>
      <Button asChild variant="secondary" size="sm" className="mt-2">
        <Link href="/">Kembali ke Beranda</Link>
      </Button>
    </div>
  );
}
