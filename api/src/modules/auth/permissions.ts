export const PERMISSION_MODULES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'customers', label: 'Pelanggan & Kendaraan' },
  { key: 'catalog', label: 'Katalog Jasa & Sparepart' },
  { key: 'suppliers', label: 'Supplier' },
  { key: 'stock_in', label: 'Stok Masuk' },
  { key: 'transactions', label: 'Transaksi' },
  { key: 'reports', label: 'Laporan Penjualan' },
  { key: 'users', label: 'Akun Pengguna' },
  { key: 'settings', label: 'Pengaturan Bengkel' },
  { key: 'audit_logs', label: 'Lihat Log Aktivitas' },
  { key: 'access', label: 'Hak Akses' },
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number]['key'];
export type PermissionModuleInfo = (typeof PERMISSION_MODULES)[number];

export const PERMISSION_MODULE_KEYS = PERMISSION_MODULES.map((item) => item.key) as PermissionModule[];

export const PERMISSION_ACTIONS = ['view', 'create', 'update', 'delete'] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export type PermissionEntry = {
  module: PermissionModule;
  view: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
};

export type PermissionMatrix = Record<PermissionModule, Record<PermissionAction, boolean>>;

export type PermissionRow = {
  module: string;
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
};

export const MODULE_LABELS: Record<PermissionModule, string> = PERMISSION_MODULES.reduce(
  (acc, item) => {
    acc[item.key] = item.label;
    return acc;
  },
  {} as Record<PermissionModule, string>,
);

export function isPermissionModule(value: string): value is PermissionModule {
  return (PERMISSION_MODULE_KEYS as string[]).includes(value);
}

export function emptyPermissionEntry(module: PermissionModule): PermissionEntry {
  return { module, view: false, create: false, update: false, delete: false };
}

export function emptyPermissionMatrix(): PermissionMatrix {
  const matrix = {} as PermissionMatrix;
  for (const module of PERMISSION_MODULE_KEYS) {
    matrix[module] = { view: false, create: false, update: false, delete: false };
  }
  return matrix;
}

export function fullPermissionMatrix(): PermissionMatrix {
  const matrix = {} as PermissionMatrix;
  for (const module of PERMISSION_MODULE_KEYS) {
    matrix[module] = { view: true, create: true, update: true, delete: true };
  }
  return matrix;
}

export function permissionMatrixFromRows(rows: PermissionRow[]): PermissionMatrix {
  const matrix = emptyPermissionMatrix();
  for (const row of rows) {
    if (!isPermissionModule(row.module)) continue;
    matrix[row.module] = {
      view: row.canView,
      create: row.canCreate,
      update: row.canUpdate,
      delete: row.canDelete,
    };
  }
  matrix.dashboard = { ...matrix.reports };
  return matrix;
}

export function permissionEntriesFromMatrix(matrix: PermissionMatrix): PermissionEntry[] {
  return PERMISSION_MODULE_KEYS.map((module) => ({
    module,
    view: matrix[module].view,
    create: matrix[module].create,
    update: matrix[module].update,
    delete: matrix[module].delete,
  }));
}

export function hasPermission(
  matrix: PermissionMatrix | undefined,
  module: PermissionModule,
  action: PermissionAction,
): boolean {
  if (module === 'dashboard') return matrix?.reports?.[action] === true;
  return matrix?.[module]?.[action] === true;
}

export function permissionMatrixForRoleCode(
  roleCode: string,
  rows: PermissionRow[],
): PermissionMatrix {
  if (roleCode === 'owner') return fullPermissionMatrix();
  const matrix = permissionMatrixFromRows(rows);
  if (roleCode !== 'admin') {
    matrix.access = { view: false, create: false, update: false, delete: false };
  }
  return matrix;
}

export function isPermissionSubset(candidate: PermissionMatrix, actor: PermissionMatrix): boolean {
  for (const module of PERMISSION_MODULE_KEYS) {
    for (const action of PERMISSION_ACTIONS) {
      if (candidate[module][action] && !actor[module][action]) return false;
    }
  }
  return true;
}

export function permissionMatrixAllowsOnlyAdminAccess(
  roleCode: string,
  matrix: PermissionMatrix,
): boolean {
  if (roleCode === 'owner' || roleCode === 'admin') return true;
  return !matrix.access.view && !matrix.access.create && !matrix.access.update && !matrix.access.delete;
}
