import { beforeEach, describe, expect, it } from "vitest";
import { mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";
import type { PermissionEntry } from "@/lib/api/types";

async function loginOwner() {
  await mockAdapter.login("andi.owner", "owner2026");
}

function permissionOf(entries: PermissionEntry[] | undefined, module: PermissionEntry["module"]) {
  return entries?.find((entry) => entry.module === module);
}

describe("mock adapter — role & hak akses (paritas backend PR #14)", () => {
  beforeEach(() => {
    resetMockDb();
  });

  it("seed 3 role bawaan dengan jumlah akun berlabel dan role_code pada sesi", async () => {
    const ownerLogin = await mockAdapter.login("andi.owner", "owner2026");
    expect(ownerLogin.user.role_code).toBe("owner");
    expect(ownerLogin.user.role_name).toBe("Owner");
    expect(permissionOf(ownerLogin.user.permissions, "access")).toMatchObject({
      view: true,
      create: true,
      update: true,
      delete: true,
    });

    const roles = await mockAdapter.listRoles();
    expect(roles.map((role) => role.name)).toEqual(["Owner", "Admin", "Kasir"]);
    expect(roles.map((role) => role.code)).toEqual(["owner", "admin", "cashier"]);
    expect(roles.every((role) => role.is_builtin)).toBe(true);
    expect(roles.map((role) => role.users_count)).toEqual([1, 0, 2]);

    const users = await mockAdapter.listUsers();
    const owner = users.data.find((user) => user.username === "andi.owner");
    expect(owner).toMatchObject({ role_code: "owner", role_name: "Owner", role_id: "role-owner" });
    const kasir = users.data.find((user) => user.username === "rina.kasir");
    expect(kasir).toMatchObject({ role_code: "cashier", role_name: "Kasir" });
  });

  it("role custom: buat, ubah, tugaskan ke akun, tolak hapus saat dipakai, lalu hapus bila kosong", async () => {
    await loginOwner();
    const created = await mockAdapter.createRole({ name: "Kepala Mekanik", description: "Pimpin mekanik" });
    expect(created).toMatchObject({
      code: "kepala_mekanik",
      name: "Kepala Mekanik",
      description: "Pimpin mekanik",
      is_builtin: false,
      users_count: 0,
    });

    await expect(mockAdapter.createRole({ name: "kepala mekanik" })).rejects.toMatchObject({
      status: 409,
      code: "DUPLICATE_ROLE",
    });

    const updated = await mockAdapter.updateRole(created.id, { name: "Kepala Bengkel", description: null });
    expect(updated).toMatchObject({ name: "Kepala Bengkel", description: null });

    const user = await mockAdapter.createUser({
      name: "Joko",
      username: "joko.mekanik",
      password: "password123",
      role_id: created.id,
    });
    expect(user).toMatchObject({ role: "kasir", role_code: "kepala_mekanik", role_name: "Kepala Bengkel" });

    await expect(mockAdapter.deleteRole(created.id)).rejects.toMatchObject({
      status: 409,
      code: "ROLE_IN_USE",
    });

    const cashier = (await mockAdapter.listRoles()).find((role) => role.code === "cashier")!;
    await mockAdapter.updateUser(user.id, { role_id: cashier.id });
    await expect(mockAdapter.deleteRole(created.id)).resolves.toEqual({ id: created.id, action: "deleted" });
    expect((await mockAdapter.listRoles()).some((role) => role.id === created.id)).toBe(false);
  });

  it("role bawaan terkunci: tidak bisa dihapus, Owner tidak bisa diubah hak aksesnya", async () => {
    await loginOwner();
    const [ownerRole, adminRole, cashierRole] = await mockAdapter.listRoles();
    await expect(mockAdapter.deleteRole(ownerRole.id)).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    await expect(mockAdapter.deleteRole(adminRole.id)).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    const ownerMatrix = await mockAdapter.getRolePermissions(ownerRole.id);
    expect(ownerMatrix.modules).toHaveLength(11);
    expect(ownerMatrix.modules.every((item) => item.locked)).toBe(true);
    expect(ownerMatrix.modules.every((item) => item.permissions.view && item.permissions.delete)).toBe(true);

    await expect(
      mockAdapter.updateRolePermissions(ownerRole.id, {
        permissions: ownerMatrix.modules.map((item) => ({ module: item.module, ...item.permissions })),
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    const cashierMatrix = await mockAdapter.getRolePermissions(cashierRole.id);
    const accessRow = cashierMatrix.modules.find((item) => item.module === "access")!;
    expect(accessRow.locked).toBe(true);
    expect(accessRow.permissions).toEqual({ view: false, create: false, update: false, delete: false });
  });

  it("hak akses hanya untuk Admin, delegasi Owner bekerja, dan Admin tidak dapat eskalasi", async () => {
    await loginOwner();
    const roles = await mockAdapter.listRoles();
    const adminRole = roles.find((role) => role.code === "admin")!;
    const cashierRole = roles.find((role) => role.code === "cashier")!;

    const custom = await mockAdapter.createRole({ name: "Gudang" });
    await expect(
      mockAdapter.updateRolePermissions(custom.id, {
        permissions: [{ module: "access", view: true, create: false, update: false, delete: false }],
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      mockAdapter.updateRolePermissions(cashierRole.id, {
        permissions: [{ module: "access", view: true, create: false, update: false, delete: false }],
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    const before = await mockAdapter.getRolePermissions(adminRole.id);
    expect(before.modules.find((item) => item.module === "access")).toMatchObject({
      locked: false,
      permissions: { view: false, create: false, update: false, delete: false },
    });

    const delegated = await mockAdapter.updateRolePermissions(adminRole.id, {
      permissions: [{ module: "access", view: true, create: true, update: true, delete: false }],
    });
    expect(delegated.modules.find((item) => item.module === "access")?.permissions).toMatchObject({
      view: true,
      create: true,
      update: true,
      delete: false,
    });

    await mockAdapter.createUser({
      name: "Admin Bengkel",
      username: "admin.bengkel",
      password: "password123",
      role_id: adminRole.id,
    });

    const adminLogin = await mockAdapter.login("admin.bengkel", "password123");
    expect(adminLogin.user.role_code).toBe("admin");
    expect(permissionOf(adminLogin.user.permissions, "access")?.view).toBe(true);

    // Admin tidak boleh mengubah hak akses perannya sendiri.
    await expect(
      mockAdapter.updateRolePermissions(adminRole.id, {
        permissions: [{ module: "customers", view: false, create: false, update: false, delete: false }],
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    // Admin tidak boleh mengubah akun Owner atau membuat akun Owner.
    await expect(mockAdapter.updateUser("usr-owner", { name: "Diubah Admin" })).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    await expect(
      mockAdapter.createUser({ name: "Owner Palsu", username: "owner.palsu", password: "password123", role_id: "role-owner" }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    // Admin tetap bisa mengubah izin role lain sesuai izin yang dimilikinya.
    const updatedCashier = await mockAdapter.updateRolePermissions(cashierRole.id, {
      permissions: [{ module: "catalog", view: true, create: true, update: false, delete: false }],
    });
    expect(updatedCashier.modules.find((item) => item.module === "catalog")?.permissions).toMatchObject({
      view: true,
      create: true,
      update: false,
    });

    const kasirLogin = await mockAdapter.login("rina.kasir", "kasir2026");
    expect(permissionOf(kasirLogin.user.permissions, "catalog")).toMatchObject({ view: true, create: true });
    // Kasir tetap tidak pernah punya akses Hak Akses.
    expect(permissionOf(kasirLogin.user.permissions, "access")).toMatchObject({
      view: false,
      create: false,
      update: false,
      delete: false,
    });
  });

  it("guard owner aktif terakhir dan role sendiri", async () => {
    await loginOwner();
    await expect(mockAdapter.updateUser("usr-owner", { is_active: false })).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
    await expect(mockAdapter.updateUser("usr-owner", { role_id: "role-cashier" })).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
  });

  it("Log Aktivitas default mati untuk Admin dan aktif setelah Owner mencentang Lihat Log Aktivitas", async () => {
    await loginOwner();
    const adminRole = (await mockAdapter.listRoles()).find((role) => role.code === "admin")!;
    const before = await mockAdapter.getRolePermissions(adminRole.id);
    const auditRow = before.modules.find((item) => item.module === "audit_logs")!;
    expect(auditRow).toMatchObject({
      label: "Lihat Log Aktivitas",
      locked: false,
      permissions: { view: false, create: false, update: false, delete: false },
    });

    await mockAdapter.createUser({
      name: "Admin Bengkel",
      username: "admin.bengkel",
      password: "password123",
      role_id: adminRole.id,
    });

    await mockAdapter.login("admin.bengkel", "password123");
    await expect(mockAdapter.listAuditLogs()).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    await loginOwner();
    const updated = await mockAdapter.updateRolePermissions(adminRole.id, {
      permissions: [{ module: "audit_logs", view: true, create: false, update: false, delete: false }],
    });
    expect(updated.modules.find((item) => item.module === "audit_logs")?.permissions.view).toBe(true);

    await mockAdapter.login("admin.bengkel", "password123");
    const logs = await mockAdapter.listAuditLogs({ page: 1, limit: 5 });
    expect(logs.data.length).toBeGreaterThan(0);
    expect(logs.data.every((item) => typeof item.summary === "string")).toBe(true);
    const options = await mockAdapter.getAuditLogOptions();
    expect(options.modules.map((item) => item.value)).toContain("transactions");
    expect(options.modules.map((item) => item.label)).toContain("Transaksi");
  });
});
