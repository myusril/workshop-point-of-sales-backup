import type { PermissionAction, PermissionEntry, PermissionMatrix, PermissionModuleKey, User } from "../api/types";

export const PERMISSION_MODULE_KEYS: PermissionModuleKey[] = [
  "dashboard",
  "customers",
  "catalog",
  "suppliers",
  "stock_in",
  "transactions",
  "reports",
  "users",
  "settings",
  "access",
];

export const PERMISSION_ACTIONS: PermissionAction[] = ["view", "create", "update", "delete"];

function emptyMatrix(): PermissionMatrix {
  const matrix = {} as PermissionMatrix;
  for (const moduleKey of PERMISSION_MODULE_KEYS) {
    matrix[moduleKey] = { view: false, create: false, update: false, delete: false };
  }
  return matrix;
}

export function fullPermissionMatrix(): PermissionMatrix {
  const matrix = emptyMatrix();
  for (const moduleKey of PERMISSION_MODULE_KEYS) {
    matrix[moduleKey] = { view: true, create: true, update: true, delete: true };
  }
  return matrix;
}

function fromEntries(entries: PermissionEntry[]): PermissionMatrix {
  const matrix = emptyMatrix();
  for (const entry of entries) {
    if (!PERMISSION_MODULE_KEYS.includes(entry.module)) continue;
    matrix[entry.module] = {
      view: entry.view,
      create: entry.create,
      update: entry.update,
      delete: entry.delete,
    };
  }
  matrix.dashboard = { ...matrix.reports };
  return matrix;
}

function legacyMatrix(role: User["role"]): PermissionMatrix {
  if (role === "owner") return fullPermissionMatrix();
  const matrix = emptyMatrix();
  matrix.customers = { view: true, create: true, update: true, delete: false };
  matrix.catalog = { view: true, create: false, update: false, delete: false };
  matrix.transactions = { view: true, create: true, update: true, delete: true };
  matrix.settings = { view: true, create: false, update: false, delete: false };
  return matrix;
}

type PermissionSubject = Pick<User, "role" | "role_code" | "permissions">;

export function permissionsMatrixForUser(user: PermissionSubject | null | undefined): PermissionMatrix {
  if (!user) return emptyMatrix();
  if (Array.isArray(user.permissions)) {
    const matrix = fromEntries(user.permissions);
    if ((user.role_code ?? (user.role === "owner" ? "owner" : "cashier")) !== "admin") {
      matrix.access = { view: false, create: false, update: false, delete: false };
    }
    if ((user.role_code ?? "") === "owner" || user.role === "owner") return fullPermissionMatrix();
    return matrix;
  }
  return legacyMatrix(user.role);
}

export function userCan(
  user: PermissionSubject | null | undefined,
  moduleKey: PermissionModuleKey,
  action: PermissionAction = "view",
): boolean {
  if (moduleKey === "dashboard") return permissionsMatrixForUser(user).reports[action] === true;
  return permissionsMatrixForUser(user)[moduleKey][action] === true;
}

export function isOwnerRole(user: Pick<User, "role" | "role_code"> | null | undefined): boolean {
  if (!user) return false;
  return user.role_code === "owner" || user.role === "owner";
}

export function canChangeOwnPassword(
  user: Pick<User, "role" | "role_code" | "permissions"> | null | undefined,
): boolean {
  if (!user) return false;
  if (isOwnerRole(user)) return false;
  return !userCan(user, "users", "view");
}

export function permissionEntriesForRole(role: "owner" | "kasir"): PermissionEntry[] {
  const matrix = legacyMatrix(role);
  if (role === "owner") {
    for (const moduleKey of PERMISSION_MODULE_KEYS) {
      matrix[moduleKey] = { view: true, create: true, update: true, delete: true };
    }
  }
  return PERMISSION_MODULE_KEYS.map((moduleKey) => ({
    module: moduleKey,
    ...matrix[moduleKey],
  }));
}
