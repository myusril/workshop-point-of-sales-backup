"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChartColumn, Eye, EyeOff, LogIn, Moon, Package, Sun, Users } from "lucide-react";
import { useTheme } from "next-themes";
import { LogoMark } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiMode } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { resolveHomePath } from "@/lib/auth/rbac";

function WorkshopIllustration() {
  return (
    <svg
      viewBox="0 0 360 180"
      role="img"
      aria-label="Ilustrasi bengkel mobil dan kasir POS"
      className="h-auto w-full"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="8" y="18" width="344" height="144" rx="16" fill="var(--surface)" stroke="var(--border)" />
      <rect x="28" y="40" width="102" height="70" rx="10" fill="var(--accent-soft)" stroke="var(--border)" />
      <path d="M46 66h66M46 80h44" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" opacity="0.75" />
      <rect x="46" y="90" width="24" height="8" rx="4" fill="var(--accent)" opacity="0.55" />
      <rect x="76" y="90" width="24" height="8" rx="4" fill="var(--accent)" opacity="0.35" />
      <path
        d="M150 92c4-13 12-21 27-21h62c15 0 23 8 27 21l15 5c8 3 13 10 13 18v12c0 5-4 9-9 9h-11a18 18 0 0 1-36 0H194a18 18 0 0 1-36 0h-5c-5 0-9-4-9-9v-19c0-8 2-13 6-16Z"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M166 71h68c8 0 13 5 16 13l1 4h-99l3-8c2-6 5-9 11-9Z" fill="var(--surface)" stroke="var(--border)" strokeWidth="2" />
      <circle cx="176" cy="116" r="10" fill="var(--surface)" stroke="var(--accent)" strokeWidth="3" />
      <circle cx="232" cy="116" r="10" fill="var(--surface)" stroke="var(--accent)" strokeWidth="3" />
      <rect x="286" y="48" width="46" height="58" rx="8" fill="var(--surface)" stroke="var(--border)" />
      <rect x="295" y="58" width="28" height="14" rx="4" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" />
      <path d="M298 84h22M298 92h14" stroke="var(--text-muted)" strokeWidth="3" strokeLinecap="round" />
      <path d="M36 138h288" stroke="var(--border-strong)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { user, status, login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (status === "authenticated" && user) {
      router.replace(resolveHomePath(user));
    }
  }, [status, user, router]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Username dan kata sandi wajib diisi.");
      return;
    }
    setSubmitting(true);
    try {
      const signedIn = await login(username, password);
      router.replace(resolveHomePath(signedIn));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal masuk. Coba lagi.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4 py-8">
      <div className="grid w-full max-w-[1080px] grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="flex flex-col justify-center rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-8 shadow-card dark:shadow-none sm:p-10">
          <div className="mb-8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-[11px] bg-[var(--accent)] text-[var(--accent-contrast)]">
                <LogoMark className="h-5 w-5" />
              </span>
              <span className="text-[20px] font-semibold tracking-[-0.02em]">AutoPOS</span>
            </div>
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              aria-label="Ganti mode terang atau gelap"
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <h1 className="text-[24px] font-semibold leading-8 tracking-[-0.02em]">Masuk ke Back-Office</h1>
          <p className="mt-1.5 text-[13.5px] text-[var(--text-muted)]">
            Kelola pelanggan, katalog, stok, transaksi, dan laporan bengkel.
          </p>

          <form className="mt-7 w-full space-y-4" onSubmit={handleSubmit} noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="login-username">Username</Label>
              <Input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="contoh: andi.owner"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                disabled={submitting}
                aria-invalid={Boolean(error) || undefined}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">Kata Sandi</Label>
              <div className="relative">
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={submitting}
                  className="pr-11"
                  aria-invalid={Boolean(error) || undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="focus-ring absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <p className="text-[12px] text-[var(--text-muted)]">Lupa kata sandi? Hubungi Owner/Admin bengkel.</p>

            {error ? (
              <p
                role="alert"
                className="rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]"
              >
                {error}
              </p>
            ) : null}

            <Button type="submit" variant="primary" className="h-11 w-full" loading={submitting}>
              {!submitting ? <LogIn className="h-4 w-4" aria-hidden="true" /> : null}
              {submitting ? "Memproses…" : "Masuk"}
            </Button>
          </form>

          {apiMode === "mock" ? (
            <div className="mt-6 w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3 text-[12px] text-[var(--text-muted)]">
              <p className="font-medium text-[var(--text)]">Akun demo (mode mock)</p>
              <p className="mt-1">
                Owner: <span className="font-mono">andi.owner</span> / <span className="font-mono">owner2026</span>
              </p>
              <p>
                Kasir: <span className="font-mono">rina.kasir</span> / <span className="font-mono">kasir2026</span>
              </p>
            </div>
          ) : null}

          <p className="mt-6 w-full text-[12px] text-[var(--text-muted)]">
            Akses dibatasi berdasarkan peran. Kasir dapat mengakses Pelanggan &amp; Kendaraan serta Riwayat Transaksi; Owner/Admin mengelola seluruh Back-Office dan pengguna.
          </p>
        </div>

        <div className="hidden flex-col justify-center rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] p-8 sm:flex sm:p-10">
          <WorkshopIllustration />
          <span className="mt-6 inline-flex self-start rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--accent)]">
            AutoPOS Bengkel Mobil
          </span>
          <h2 className="mt-4 text-[20px] font-semibold leading-7 tracking-[-0.01em]">
            Satu tempat untuk operasional bengkel harian.
          </h2>
          <ul className="mt-6 space-y-4 text-[13.5px]">
            <li className="flex items-start gap-3">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)]">
                <Users className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-medium">Pelanggan &amp; Kendaraan</span>
                <span className="block text-[12.5px] text-[var(--text-muted)]">
                  Cari cepat lewat plat nomor, nama, atau no. HP dan lihat riwayat per kendaraan.
                </span>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)]">
                <Package className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-medium">Katalog &amp; Stok</span>
                <span className="block text-[12.5px] text-[var(--text-muted)]">
                  Jasa tanpa stok, sparepart dengan stok otomatis dan peringatan menipis.
                </span>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)]">
                <ChartColumn className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-medium">Laporan Sederhana</span>
                <span className="block text-[12.5px] text-[var(--text-muted)]">
                  Penjualan harian dan estimasi laba kotor dari harga modal opsional.
                </span>
              </span>
            </li>
          </ul>
          <p className="mt-8 text-[12px] text-[var(--text-muted)]">Butuh akun? Hubungi Owner/Admin bengkel Anda.</p>
        </div>
      </div>
    </div>
  );
}
