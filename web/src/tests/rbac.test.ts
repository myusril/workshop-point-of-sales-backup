import { describe, expect, it } from "vitest";
import { canRoleAccessPath, isOwnerOnlyPath, roleHomePath } from "@/lib/auth/rbac";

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
