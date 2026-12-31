import { describe, expect, it } from "vitest";
import { canAccessPath, canRoleAccessPath, isOwnerOnlyPath, requiredPermissionForPath, resolveHomePath, roleHomePath } from "@/lib/auth/rbac";
import { permissionEntriesFromMatrix, emptyPermissionMatrix } from "@/lib/auth/permissions";

describe("RBAC rute web", () => {
  it("menandai rute owner-only termasuk sub-rute", () => {
    for (const path of ["/", "/catalog", "/stock-in", "/stock-in/new", "/reports", "/users", "/settings"]) {
      expect(isOwnerOnlyPath(path)).toBe(true);
    }
  });

  it("rute bersama boleh untuk kasir", () => {
    for (const path of ["/customers", "/customers/cust-budi", "/pos", "/transactions", "/transactions/trx-0014"]) {
      expect(isOwnerOnlyPath(path)).toBe(false);
    }
  });

  it("kasir ditolak di rute owner-only, owner boleh semua", () => {
    expect(canRoleAccessPath("kasir", "/customers")).toBe(true);
    expect(canRoleAccessPath("kasir", "/transactions")).toBe(true);
    expect(canRoleAccessPath("kasir", "/pos")).toBe(true);
    expect(canRoleAccessPath("kasir", "/")).toBe(false);
    expect(canRoleAccessPath("kasir", "/catalog")).toBe(false);
    expect(canRoleAccessPath("kasir", "/stock-in/new")).toBe(false);
    expect(canRoleAccessPath("owner", "/settings")).toBe(true);
    expect(roleHomePath("kasir")).toBe("/customers");
    expect(roleHomePath("owner")).toBe("/");
  });
});

describe("RBAC berbasis role_code & permissions", () => {
  it("mengikuti matriks izin untuk rute /roles dan modul lain", () => {
    const base = emptyPermissionMatrix();
    base.access = { view: true, create: false, update: false, delete: false };
    base.customers = { view: true, create: false, update: false, delete: false };
    const user = {
      role: "kasir" as const,
      role_code: "admin",
      permissions: permissionEntriesFromMatrix(base),
    };

    expect(canAccessPath(user, "/roles")).toBe(true);
    expect(canAccessPath(user, "/customers")).toBe(true);
    expect(canAccessPath(user, "/")).toBe(false);
    expect(canAccessPath(user, "/stock-in/new")).toBe(false);
    expect(resolveHomePath(user)).toBe("/customers");
  });

  it("Dashboard mengikuti izin Laporan Penjualan (reports.view), bukan modul dashboard terpisah", () => {
    expect(requiredPermissionForPath("/")).toMatchObject({ module: "reports", action: "view" });

    const dashboardOnly = emptyPermissionMatrix();
    dashboardOnly.dashboard = { view: true, create: false, update: false, delete: false };
    dashboardOnly.customers = { view: true, create: false, update: false, delete: false };
    const user = {
      role: "kasir" as const,
      role_code: "custom",
      permissions: permissionEntriesFromMatrix(dashboardOnly),
    };

    // Toggle Dashboard saja tidak membuka halaman Dashboard yang di-enforce reports.view.
    expect(canAccessPath(user, "/")).toBe(false);
    expect(resolveHomePath(user)).toBe("/customers");

    const withReports = { ...dashboardOnly, reports: { view: true, create: false, update: false, delete: false } };
    const userWithReports = {
      role: "kasir" as const,
      role_code: "custom",
      permissions: permissionEntriesFromMatrix(withReports),
    };
    expect(canAccessPath(userWithReports, "/")).toBe(true);
    expect(resolveHomePath(userWithReports)).toBe("/");
  });

  it("rute /audit-logs membutuhkan izin audit_logs.view (bukan sekadar role)", () => {
    expect(requiredPermissionForPath("/audit-logs")).toMatchObject({
      module: "audit_logs",
      action: "view",
    });
    const allowedMatrix = emptyPermissionMatrix();
    allowedMatrix.customers = { view: true, create: false, update: false, delete: false };
    allowedMatrix.audit_logs = { view: true, create: false, update: false, delete: false };
    const allowedUser = {
      role: "kasir" as const,
      role_code: "supervisor",
      permissions: permissionEntriesFromMatrix(allowedMatrix),
    };
    expect(canAccessPath(allowedUser, "/audit-logs")).toBe(true);

    const deniedMatrix = emptyPermissionMatrix();
    deniedMatrix.customers = { view: true, create: false, update: false, delete: false };
    const deniedUser = {
      role: "kasir" as const,
      role_code: "supervisor",
      permissions: permissionEntriesFromMatrix(deniedMatrix),
    };
    expect(canAccessPath(deniedUser, "/audit-logs")).toBe(false);
    expect(canAccessPath({ role: "owner" as const }, "/audit-logs")).toBe(true);
    expect(canAccessPath({ role: "kasir" as const }, "/audit-logs")).toBe(false);
  });

  it("role tanpa izin tidak dapat mengakses rute modul", () => {
    const user = {
      role: "kasir" as const,
      role_code: "custom",
      permissions: permissionEntriesFromMatrix(emptyPermissionMatrix()),
    };
    expect(canAccessPath(user, "/customers")).toBe(false);
    expect(canAccessPath(user, "/roles")).toBe(false);
    expect(canAccessPath(user, "/login")).toBe(true);
  });

  it("fallback sesi lama tanpa permissions memakai matriks bawaan", () => {
    const owner = { role: "owner" as const };
    const kasir = { role: "kasir" as const };
    expect(canAccessPath(owner, "/roles")).toBe(true);
    expect(canAccessPath(owner, "/stock-in/new")).toBe(true);
    expect(canAccessPath(kasir, "/roles")).toBe(false);
    expect(canAccessPath(kasir, "/customers")).toBe(true);
    expect(resolveHomePath(owner)).toBe("/");
    expect(resolveHomePath(kasir)).toBe("/customers");
  });
});
