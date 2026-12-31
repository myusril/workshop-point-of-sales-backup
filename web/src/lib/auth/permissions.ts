import type {
  AuthUser,
  PermissionAction,
  PermissionEntry,
  PermissionMatrix,
  PermissionModuleKey,
  Role,
} from "@/lib/api/types";

export const PERMISSION_MODULES: ReadonlyArray<{ key: PermissionModuleKey; label: string }> = [
  { key: "dashboard", label: "Dashboard" },
  { key: "customers", label: "Pelanggan & Kendaraan" },
  { key: "catalog", label: "Katalog Jasa & Sparepart" },
  { key: "suppliers", label: "Supplier" },
  { key: "stock_in", label: "Stok Masuk" },
  { key: "transactions", label: "Transaksi" },
  { key: "reports", label: "Laporan Penjualan" },
  { key: "users", label: "Akun Pengguna" },
  { key: "settings", label: "Pengaturan Bengkel" },
  { key: "audit_logs", label: "Lihat Log Aktivitas" },
  { key: "access", label: "Hak Akses" },
];

export const PERMISSION_MODULE_KEYS = PERMISSION_MODULES.map((item) => item.key);

export const PERMISSION_ACTIONS: ReadonlyArray<PermissionAction> = ["view", "create", "update", "delete"];

export const PERMISSION_ACTION_LABELS: Record<PermissionAction, string> = {
  view: "Lihat",
  create: "Tambah",
  update: "Ubah",
  delete: "Hapus",
};

export function emptyPermissionMatrix(): PermissionMatrix {
  const matrix = {} as PermissionMatrix;
  for (const moduleKey of PERMISSION_MODULE_KEYS) {
    matrix[moduleKey] = { view: false, create: false, update: false, delete: false };
  }
  return matrix;
}

export function fullPermissionMatrix(): PermissionMatrix {
  const matrix = {} as PermissionMatrix;
  for (const moduleKey of PERMISSION_MODULE_KEYS) {
    matrix[moduleKey] = { view: true, create: true, update: true, delete: true };
  }
  return matrix;
}

export function permissionMatrixFromEntries(entries: PermissionEntry[]): PermissionMatrix {
  const matrix = emptyPermissionMatrix();
  for (const entry of entries) {
    if (!PERMISSION_MODULE_KEYS.includes(entry.module)) continue;
    matrix[entry.module] = {
      view: entry.view,
      create: entry.create,
      update: entry.update,
      delete: entry.delete,
    };
  }
  return matrix;
}

export function permissionEntriesFromMatrix(matrix: PermissionMatrix): PermissionEntry[] {
  return PERMISSION_MODULE_KEYS.map((moduleKey) => ({
    module: moduleKey,
    view: matrix[moduleKey].view,
    create: matrix[moduleKey].create,
    update: matrix[moduleKey].update,
    delete: matrix[moduleKey].delete,
  }));
}

export function permissionMatrixForRoleCode(code: string, matrix: PermissionMatrix): PermissionMatrix {
  if (code === "owner") return fullPermissionMatrix();
  const normalized = { ...matrix, dashboard: { ...matrix.reports } };
  if (code !== "admin") {
    return {
      ...normalized,
      access: { view: false, create: false, update: false, delete: false },
    };
  }
  return normalized;
}

export function hasPermission(
  matrix: PermissionMatrix | undefined,
  moduleKey: PermissionModuleKey,
  action: PermissionAction,
): boolean {
  return matrix?.[moduleKey]?.[action] === true;
}

export function legacyPermissionsForRole(role: Role): PermissionMatrix {
  if (role === "owner") return fullPermissionMatrix();
  const matrix = emptyPermissionMatrix();
  matrix.customers = { view: true, create: true, update: true, delete: false };
  matrix.catalog = { view: true, create: false, update: false, delete: false };
  matrix.transactions = { view: true, create: true, update: true, delete: true };
  matrix.settings = { view: true, create: false, update: false, delete: false };
  return matrix;
}

export function permissionsMatrixForUser(
  user: Pick<AuthUser, "role" | "role_code" | "permissions"> | null | undefined,
): PermissionMatrix {
  if (!user) return emptyPermissionMatrix();
  if (Array.isArray(user.permissions)) {
    return permissionMatrixForRoleCode(
      user.role_code ?? (user.role === "owner" ? "owner" : "cashier"),
      permissionMatrixFromEntries(user.permissions),
    );
  }
  return legacyPermissionsForRole(user.role);
}

export function userCan(
  user: Pick<AuthUser, "role" | "role_code" | "permissions"> | null | undefined,
  moduleKey: PermissionModuleKey,
  action: PermissionAction = "view",
): boolean {
  return hasPermission(permissionsMatrixForUser(user), moduleKey, action);
}

export function isPermissionSubset(candidate: PermissionMatrix, actor: PermissionMatrix): boolean {
  for (const moduleKey of PERMISSION_MODULE_KEYS) {
    for (const action of PERMISSION_ACTIONS) {
      if (candidate[moduleKey][action] && !actor[moduleKey][action]) return false;
    }
  }
  return true;
}

export function isOwnerRole(user: Pick<AuthUser, "role" | "role_code"> | null | undefined): boolean {
  if (!user) return false;
  return user.role_code === "owner" || user.role === "owner";
}

export function canChangeOwnPassword(
  user: Pick<AuthUser, "role" | "role_code" | "permissions"> | null | undefined,
): boolean {
  if (!user) return false;
  if (isOwnerRole(user)) return false;
  return !userCan(user, "users", "view");
}
