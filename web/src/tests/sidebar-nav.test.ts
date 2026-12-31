import { describe, expect, it } from "vitest";
import { isKasirRoleCode, isNavItemVisible } from "@/components/layout/app-shell";
import { canChangeOwnPassword, permissionsMatrixForUser, userCan } from "@/lib/auth/permissions";

const allowAll = () => true;
const allowSettingsOnly = (module: string) => module === "settings";
const settingsItem = { href: "/settings", module: "settings" as const };

describe("isKasirRoleCode", () => {
  it("hanya mengenali kode role cashier sebagai Kasir", () => {
    expect(isKasirRoleCode("cashier")).toBe(true);
    expect(isKasirRoleCode("supervisor")).toBe(false);
    expect(isKasirRoleCode("owner")).toBe(false);
    expect(isKasirRoleCode(null)).toBe(false);
  });
});

describe("isNavItemVisible", () => {
  it("menyembunyikan menu Pengaturan dari sidebar Kasir", () => {
    expect(isNavItemVisible(settingsItem, isKasirRoleCode("cashier"), allowAll)).toBe(false);
    expect(isNavItemVisible({ href: "/transactions", module: "transactions" }, isKasirRoleCode("cashier"), allowAll)).toBe(true);
  });

  it("tetap menampilkan Pengaturan untuk Owner dan mengikuti izin modul", () => {
    expect(isNavItemVisible(settingsItem, isKasirRoleCode("owner"), allowSettingsOnly)).toBe(true);
    expect(isNavItemVisible({ href: "/reports", module: "reports" }, isKasirRoleCode("owner"), allowSettingsOnly)).toBe(false);
  });

  it("menu Log Aktivitas hanya tampil untuk Owner atau role dengan izin audit_logs.view", () => {
    const auditItem = { href: "/audit-logs", module: "audit_logs" as const };
    const owner = {
      role: "owner" as const,
      role_code: "owner",
      permissions: [{ module: "audit_logs" as const, view: true, create: false, update: false, delete: false }],
    };
    const adminWithout = {
      role: "kasir" as const,
      role_code: "admin",
      permissions: [{ module: "audit_logs" as const, view: false, create: false, update: false, delete: false }],
    };
    const adminWith = {
      role: "kasir" as const,
      role_code: "admin",
      permissions: [{ module: "audit_logs" as const, view: true, create: false, update: false, delete: false }],
    };
    expect(isNavItemVisible(auditItem, isKasirRoleCode("owner"), (m, a) => userCan(owner, m, a))).toBe(true);
    expect(isNavItemVisible(auditItem, isKasirRoleCode("admin"), (m, a) => userCan(adminWithout, m, a))).toBe(false);
    expect(isNavItemVisible(auditItem, isKasirRoleCode("admin"), (m, a) => userCan(adminWith, m, a))).toBe(true);
    expect(isNavItemVisible(auditItem, isKasirRoleCode("cashier"), () => false)).toBe(false);
  });

  it("role kustom non-owner dengan izin settings.view tetap melihat Pengaturan", () => {
    const supervisor = {
      role: "kasir" as const,
      role_code: "supervisor",
      permissions: [
        { module: "settings" as const, view: true, create: false, update: false, delete: false },
        { module: "transactions" as const, view: true, create: true, update: false, delete: false },
      ],
    };
    const matrix = permissionsMatrixForUser(supervisor);
    const can = (module: Parameters<typeof userCan>[1], action?: Parameters<typeof userCan>[2]) =>
      userCan(supervisor, module, action);

    expect(matrix.settings.view).toBe(true);
    expect(isNavItemVisible(settingsItem, isKasirRoleCode(supervisor.role_code), can)).toBe(true);
  });
});

describe("canChangeOwnPassword", () => {
  const owner = {
    role: "owner" as const,
    role_code: "owner",
    permissions: [
      { module: "users" as const, view: true, create: true, update: true, delete: true },
    ],
  };
  const adminWithUsers = {
    role: "kasir" as const,
    role_code: "admin",
    permissions: [
      { module: "users" as const, view: true, create: true, update: true, delete: true },
    ],
  };
  const kasirWithoutUsers = {
    role: "kasir" as const,
    role_code: "cashier",
    permissions: [
      { module: "users" as const, view: false, create: false, update: false, delete: false },
      { module: "customers" as const, view: true, create: true, update: true, delete: false },
    ],
  };
  const kasirLegacy = { role: "kasir" as const };

  it("menyembunyikan untuk Owner dan Admin dengan akses Akun Pengguna", () => {
    expect(canChangeOwnPassword(owner)).toBe(false);
    expect(canChangeOwnPassword(adminWithUsers)).toBe(false);
  });

  it("menampilkan untuk Kasir atau role tanpa akses Akun Pengguna", () => {
    expect(canChangeOwnPassword(kasirWithoutUsers)).toBe(true);
    expect(canChangeOwnPassword(kasirLegacy)).toBe(true);
    expect(canChangeOwnPassword(null)).toBe(false);
  });
});
