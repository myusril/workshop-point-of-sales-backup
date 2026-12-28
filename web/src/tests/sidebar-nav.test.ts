import { describe, expect, it } from "vitest";
import { isKasirRoleCode, isNavItemVisible } from "@/components/layout/app-shell";
import { permissionsMatrixForUser, userCan } from "@/lib/auth/permissions";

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
