"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ChartColumn,
  ChevronRight,
  ChevronsUpDown,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PackagePlus,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Truck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth/auth-context";
import { canChangeOwnPassword } from "@/lib/auth/permissions";
import { resolveHomePath } from "@/lib/auth/rbac";
import type { PermissionAction, PermissionModuleKey } from "@/lib/api/types";
import { cn, initials } from "@/lib/utils";
import { Logo } from "./logo";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
  module: PermissionModuleKey;
  action?: PermissionAction;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Utama",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard, module: "reports" },
      { href: "/customers", label: "Pelanggan & Kendaraan", icon: Users, module: "customers" },
      { href: "/catalog", label: "Katalog", icon: Package, module: "catalog" },
      { href: "/stock-in", label: "Stok Masuk", icon: PackagePlus, module: "stock_in" },
      { href: "/suppliers", label: "Supplier", icon: Truck, module: "suppliers" },
    ],
  },
  {
    label: "Operasional",
    items: [
      { href: "/pos", label: "Kasir (POS)", icon: ShoppingCart, module: "transactions", action: "create" },
      { href: "/transactions", label: "Riwayat Transaksi", icon: ReceiptText, module: "transactions" },
      { href: "/reports", label: "Laporan", icon: ChartColumn, module: "reports" },
    ],
  },
  {
    label: "Sistem",
    items: [
      { href: "/roles", label: "Role & Hak Akses", icon: ShieldCheck, module: "access" },
      { href: "/users", label: "Akun Pengguna", icon: UserCog, module: "users" },
      { href: "/settings", label: "Pengaturan", icon: Settings, module: "settings" },
      { href: "/audit-logs", label: "Log Aktivitas", icon: History, module: "audit_logs" },
    ],
  },
];

const BREADCRUMBS: Array<{ pattern: RegExp; section: string; page: string | ((path: string) => string) }> = [
  { pattern: /^\/$/, section: "Web Back-Office", page: "Dashboard" },
  { pattern: /^\/customers$/, section: "Web Back-Office", page: "Pelanggan & Kendaraan" },
  { pattern: /^\/customers\/[^/]+$/, section: "Pelanggan & Kendaraan", page: "Detail Pelanggan" },
  { pattern: /^\/catalog$/, section: "Web Back-Office", page: "Katalog" },
  { pattern: /^\/stock-in$/, section: "Web Back-Office", page: "Stok Masuk" },
  { pattern: /^\/stock-in\/new$/, section: "Stok Masuk", page: "Catat Stok Masuk" },
  { pattern: /^\/suppliers$/, section: "Web Back-Office", page: "Master Data Supplier" },
  { pattern: /^\/pos$/, section: "Web Back-Office", page: "Kasir (POS)" },
  { pattern: /^\/transactions$/, section: "Web Back-Office", page: "Riwayat Transaksi" },
  { pattern: /^\/transactions\/[^/]+$/, section: "Riwayat Transaksi", page: "Detail Transaksi" },
  { pattern: /^\/reports$/, section: "Web Back-Office", page: "Laporan" },
  { pattern: /^\/roles$/, section: "Web Back-Office", page: "Role & Hak Akses" },
  { pattern: /^\/users$/, section: "Web Back-Office", page: "Akun Pengguna" },
  { pattern: /^\/settings$/, section: "Web Back-Office", page: "Pengaturan Bengkel" },
  { pattern: /^\/audit-logs$/, section: "Web Back-Office", page: "Log Aktivitas" },
  { pattern: /^\/change-password$/, section: "Web Back-Office", page: "Ubah Kata Sandi" },
];

function getBreadcrumb(pathname: string) {
  const match = BREADCRUMBS.find((crumb) => crumb.pattern.test(pathname));
  if (!match) return { section: "Web Back-Office", page: "AutoPOS" };
  const page = typeof match.page === "function" ? match.page(pathname) : match.page;
  return { section: match.section, page };
}

export function isKasirRoleCode(roleCode: string | null | undefined): boolean {
  return roleCode === "cashier";
}

export function isNavItemVisible(
  item: Pick<NavItem, "href" | "module" | "action">,
  isKasirRole: boolean,
  can: (module: PermissionModuleKey, action?: PermissionAction) => boolean,
): boolean {
  if (isKasirRole && item.href === "/settings") return false;
  return can(item.module, item.action ?? "view");
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, can, roleCode } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  if (!user) return null;

  const isKasirRole = isKasirRoleCode(roleCode);
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => isNavItemVisible(item, isKasirRole, can)),
  })).filter((group) => group.items.length > 0);
  const canSettings = isNavItemVisible({ href: "/settings", module: "settings" }, isKasirRole, can);
  const canChangePassword = canChangeOwnPassword(user);

  const breadcrumb = getBreadcrumb(pathname);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  const renderSidebar = (mobile: boolean) => (
    <div className="flex h-full w-[240px] flex-col border-r border-[var(--border)] bg-[var(--surface)]">
      <div className="flex h-14 items-center justify-between border-b border-[var(--border)] px-4">
        <Link href={resolveHomePath(user)} className="focus-ring rounded-lg">
          <Logo />
        </Link>
        <button
          type="button"
          className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-2)] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Tutup menu navigasi"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Navigasi utama">
        {visibleGroups.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "focus-ring flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]",
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-[var(--border)] p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="focus-ring flex w-full items-center gap-2.5 rounded-[10px] px-2 py-2 text-left transition-colors hover:bg-[var(--surface-2)] data-[state=open]:bg-[var(--surface-2)]"
              aria-label="Menu akun"
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-semibold text-[var(--accent)]">
                {initials(user.name)}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[13px] font-medium">{user.name}</span>
                <span className="block truncate text-[11px] text-[var(--text-muted)]">@{user.username}</span>
              </span>
              <ChevronsUpDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={mobile ? "top" : "right"}
            align={mobile ? "start" : "end"}
            sideOffset={mobile ? 6 : 8}
            className="w-[216px] bg-[var(--surface)]"
            style={{ backgroundColor: "var(--surface)", animation: "none" }}
          >
            <div className="flex items-center gap-2.5 px-2.5 py-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-semibold text-[var(--accent)]">
                {initials(user.name)}
              </span>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[13px] font-medium">{user.name}</p>
                <p className="truncate text-[11.5px] text-[var(--text-muted)]">@{user.username}</p>
              </div>
            </div>
            {canSettings || canChangePassword ? (
              <>
                <DropdownMenuSeparator />
                {canSettings ? (
                  <DropdownMenuItem
                    onSelect={() => {
                      setSidebarOpen(false);
                      router.push("/settings");
                    }}
                  >
                    <Settings aria-hidden="true" />
                    Pengaturan
                  </DropdownMenuItem>
                ) : null}
                {canChangePassword ? (
                  <DropdownMenuItem
                    onSelect={() => {
                      setSidebarOpen(false);
                      router.push("/change-password");
                    }}
                  >
                    <KeyRound aria-hidden="true" />
                    Ubah Kata Sandi
                  </DropdownMenuItem>
                ) : null}
              </>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void handleLogout()} className="text-[var(--danger)]">
              <LogOut aria-hidden="true" />
              Keluar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg)]">
      <aside className="sticky top-0 hidden h-screen shrink-0 lg:block">{renderSidebar(false)}</aside>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-[var(--overlay)]"
            aria-label="Tutup menu navigasi"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 h-full">{renderSidebar(true)}</div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
          <button
            type="button"
            className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--surface-2)] lg:hidden"
            aria-label="Buka menu navigasi"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <nav className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--text-muted)]" aria-label="Breadcrumb">
            <span className="hidden sm:inline">AutoPOS</span>
            <ChevronRight className="hidden h-3.5 w-3.5 sm:inline" aria-hidden="true" />
            <span className="hidden truncate sm:inline">{breadcrumb.section}</span>
            <ChevronRight className="hidden h-3.5 w-3.5 sm:inline" aria-hidden="true" />
            <span className="truncate font-medium text-[var(--text)]">{breadcrumb.page}</span>
          </nav>

          <div className="ml-auto flex items-center gap-2">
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
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-5 sm:px-6 sm:py-6">{children}</main>
      </div>
    </div>
  );
}

