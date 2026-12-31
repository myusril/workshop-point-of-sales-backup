const SENSITIVE_KEY_PATTERN =
  /(password|passwd|pwd|hash|token|secret|authorization|api[_-]?key|credential|private[_-]?key)/i;

const SENSITIVE_VALUE_PATTERN = /^\$2[aby]\$\d{2}\$|^\$argon2/i;

type JsonObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizeAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditValue(item));
  }
  if (isPlainObject(value)) {
    const result: JsonObject = {};
    for (const [key, raw] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) continue;
      if (key === 'changed_fields' && Array.isArray(raw)) {
        result[key] = raw.filter(
          (item) => typeof item !== 'string' || !SENSITIVE_KEY_PATTERN.test(item),
        );
        continue;
      }
      result[key] = sanitizeAuditValue(raw);
    }
    return result;
  }
  if (typeof value === 'string' && SENSITIVE_VALUE_PATTERN.test(value)) {
    return '[DISANITASI]';
  }
  return value;
}

export function sanitizeAuditMetadata(value: unknown): JsonObject {
  const sanitized = sanitizeAuditValue(value);
  return isPlainObject(sanitized) ? sanitized : {};
}

function asObject(value: unknown): JsonObject | null {
  return isPlainObject(value) ? value : null;
}

function asString(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

function pick(metadata: JsonObject, keys: string[]): string | undefined {
  const before = asObject(metadata.before);
  const after = asObject(metadata.after);
  for (const key of keys) {
    const direct = asString(metadata[key]);
    if (direct) return direct;
    const fromAfter = after ? asString(after[key]) : undefined;
    if (fromAfter) return fromAfter;
    const fromBefore = before ? asString(before[key]) : undefined;
    if (fromBefore) return fromBefore;
  }
  return undefined;
}

export function formatRupiah(value: unknown): string | undefined {
  const numeric =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim().length > 0
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(numeric)) return undefined;
  const rounded = Math.round(numeric);
  const sign = rounded < 0 ? '-' : '';
  const digits = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp ${digits}`;
}

export function formatPercent(value: unknown): string | undefined {
  const numeric =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim().length > 0
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(numeric)) return undefined;
  return `${numeric}%`;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

const SETTINGS_FIELD_LABELS: Record<string, string> = {
  workshop_name: 'nama bengkel',
  workshop_address: 'alamat bengkel',
  workshop_phone: 'nomor telepon bengkel',
  receipt_header: 'header nota',
  receipt_footer: 'footer nota',
  receipt_paper_size: 'ukuran kertas nota',
  tax_rate_percent: 'persentase pajak',
  cash_rounding_enabled: 'pembulatan tunai',
  cash_rounding_unit: 'satuan pembulatan',
  cash_rounding_mode: 'mode pembulatan',
};

function describeBeforeAfter(
  metadata: JsonObject,
  fieldLabels: Record<string, string>,
  moneyFields: Set<string> = new Set(),
  ignoredFields: Set<string> = new Set(),
  percentFields: Set<string> = new Set(),
): string[] {
  const before = asObject(metadata.before);
  const after = asObject(metadata.after);
  const changedFields = Array.isArray(metadata.changed_fields)
    ? metadata.changed_fields.filter(
        (item): item is string => typeof item === 'string' && !ignoredFields.has(item),
      )
    : [];
  const candidateFields = changedFields.length > 0
    ? changedFields
    : before && after
      ? Object.keys(after).filter(
          (key) =>
            !ignoredFields.has(key) &&
            JSON.stringify(before[key]) !== JSON.stringify(after[key]),
        )
      : [];
  const changes: string[] = [];
  for (const field of candidateFields) {
    if (ignoredFields.has(field)) continue;
    const label = fieldLabels[field] ?? field.replace(/_/g, ' ');
    const beforeValue = before ? before[field] : undefined;
    const afterValue = after ? after[field] : undefined;
    if (before && after && JSON.stringify(beforeValue) === JSON.stringify(afterValue)) continue;
    const format = (value: unknown) => {
      if (moneyFields.has(field)) return formatRupiah(value) ?? formatValue(value);
      if (percentFields.has(field)) return formatPercent(value) ?? formatValue(value);
      return formatValue(value);
    };
    if (before && after) {
      changes.push(`${label} dari ${format(beforeValue)} menjadi ${format(afterValue)}`);
    } else if (after) {
      changes.push(`${label} menjadi ${format(afterValue)}`);
    } else if (before) {
      changes.push(`${label} dari ${format(beforeValue)}`);
    } else {
      changes.push(label);
    }
  }
  return changes;
}

function joinChanges(prefix: string, changes: string[]): string | undefined {
  if (changes.length === 0) return undefined;
  return `${prefix}: ${changes.join('; ')}`;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer',
  card: 'Kartu',
};

const ACTION_LABELS: Record<string, string> = {
  'auth.change_password': 'Mengubah kata sandi',
  'user.create': 'Menambahkan pengguna',
  'user.update': 'Mengubah pengguna',
  'role.create': 'Menambahkan peran',
  'role.update': 'Mengubah peran',
  'role.delete': 'Menghapus peran',
  'role.permissions.update': 'Mengubah hak akses peran',
  'settings.update': 'Mengubah pengaturan bengkel',
  'customer.create': 'Menambahkan pelanggan',
  'customer.update': 'Mengubah pelanggan',
  'vehicle.create': 'Menambahkan kendaraan',
  'vehicle.update': 'Mengubah kendaraan',
  'category.create': 'Menambahkan kategori',
  'category.update': 'Mengubah kategori',
  'supplier.create': 'Menambahkan supplier',
  'supplier.update': 'Mengubah supplier',
  'supplier.deactivate': 'Menonaktifkan supplier',
  'supplier.delete': 'Menghapus supplier',
  'catalog_item.create': 'Menambahkan item katalog',
  'catalog_item.update': 'Mengubah item katalog',
  'catalog_item.status': 'Mengubah status item katalog',
  'stock_in.create': 'Mencatat stok masuk',
  'transaction.create': 'Membuat transaksi',
  'transaction.void': 'Membatalkan transaksi',
};

export const AUDIT_ACTION_OPTIONS = Object.entries(ACTION_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export function buildAuditSummary(action: string, metadata: JsonObject): string {
  const name = pick(metadata, ['name', 'entity_name']);
  const username = pick(metadata, ['username']);
  const plate = pick(metadata, ['plate_number', 'plate_normalized']);
  const roleName = pick(metadata, ['role_name', 'role_code']);
  const invoice = pick(metadata, ['invoice_number']);

  switch (action) {
    case 'auth.change_password': {
      const who = name && username ? `${name} (${username})` : name ?? username;
      return who ? `Mengubah kata sandi akun ${who}` : 'Mengubah kata sandi akun';
    }
    case 'user.create': {
      const who = name && username ? `${name} (${username})` : username ?? name ?? 'baru';
      const role = pick(metadata, ['role_code', 'role_name', 'role']);
      return role
        ? `Menambahkan pengguna ${who} dengan peran ${role}`
        : `Menambahkan pengguna ${who}`;
    }
    case 'user.update': {
      const who = name && username ? `${name} (${username})` : username ?? name ?? 'pengguna';
      const changes: string[] = [];
      const before = asObject(metadata.before);
      const after = asObject(metadata.after);
      if (before && after && before.role_code !== after.role_code) {
        changes.push(`peran dari ${formatValue(before.role_code)} menjadi ${formatValue(after.role_code)}`);
      }
      if (before && after && before.is_active !== after.is_active) {
        changes.push(`status akun menjadi ${after.is_active ? 'Aktif' : 'Nonaktif'}`);
      }
      if (metadata.kata_sandi_diubah === true) changes.push('kata sandi diubah');
      if (changes.length > 0) return `Mengubah pengguna ${who}: ${changes.join('; ')}`;
      return `Mengubah data pengguna ${who}`;
    }
    case 'role.create':
      return `Menambahkan peran ${name ?? 'baru'}`;
    case 'role.update': {
      const changes = describeBeforeAfter(metadata, {
        name: 'nama peran',
        description: 'deskripsi',
      });
      const role = name ?? pick(metadata, ['code']) ?? 'peran';
      return joinChanges(`Mengubah peran ${role}`, changes) ?? `Mengubah peran ${role}`;
    }
    case 'role.delete':
      return `Menghapus peran ${name ?? 'peran'}`;
    case 'role.permissions.update': {
      const role = roleName ?? pick(metadata, ['role_code']) ?? 'peran';
      const modules = Array.isArray(metadata.modules) ? metadata.modules.length : 0;
      return modules > 0
        ? `Mengubah hak akses peran ${role} (${modules} modul)`
        : `Mengubah hak akses peran ${role}`;
    }
    case 'settings.update': {
      const changes = describeBeforeAfter(
        metadata,
        SETTINGS_FIELD_LABELS,
        new Set(),
        new Set(),
        new Set(['tax_rate_percent']),
      );
      return joinChanges('Mengubah pengaturan bengkel', changes) ?? 'Mengubah pengaturan bengkel';
    }
    case 'customer.create':
      return `Menambahkan pelanggan ${name ?? 'baru'}`;
    case 'customer.update': {
      const changes = describeBeforeAfter(metadata, {
        name: 'nama pelanggan',
        phone: 'nomor telepon',
        notes: 'catatan',
        is_active: 'status pelanggan',
      });
      const target = name ?? pick(metadata, ['entity_name']) ?? 'pelanggan';
      return joinChanges(`Mengubah data pelanggan ${target}`, changes) ?? `Mengubah data pelanggan ${target}`;
    }
    case 'vehicle.create':
      return `Menambahkan kendaraan ${plate ?? 'baru'}`;
    case 'vehicle.update': {
      const changes = describeBeforeAfter(metadata, {
        plate_number: 'plat nomor',
        brand: 'merek',
        model: 'model',
        year: 'tahun',
        color: 'warna',
        last_odometer_km: 'odometer',
        notes: 'catatan',
        is_active: 'status kendaraan',
      });
      const target = plate ?? 'kendaraan';
      return joinChanges(`Mengubah data kendaraan ${target}`, changes) ?? `Mengubah data kendaraan ${target}`;
    }
    case 'category.create':
      return `Menambahkan kategori ${name ?? 'baru'}`;
    case 'category.update': {
      const changes = describeBeforeAfter(metadata, {
        name: 'nama kategori',
        type: 'tipe kategori',
        sort_order: 'urutan',
        is_active: 'status kategori',
      });
      const target = name ?? 'kategori';
      return joinChanges(`Mengubah kategori ${target}`, changes) ?? `Mengubah kategori ${target}`;
    }
    case 'supplier.create':
      return `Menambahkan supplier ${name ?? 'baru'}`;
    case 'supplier.update': {
      const changes = describeBeforeAfter(metadata, {
        name: 'nama supplier',
        phone: 'nomor telepon',
        address: 'alamat',
        notes: 'catatan',
        is_active: 'status supplier',
      });
      const target = name ?? 'supplier';
      return joinChanges(`Mengubah supplier ${target}`, changes) ?? `Mengubah supplier ${target}`;
    }
    case 'supplier.deactivate':
      return `Menonaktifkan supplier ${name ?? ''}`.trim();
    case 'supplier.delete':
      return `Menghapus supplier ${name ?? ''}`.trim();
    case 'catalog_item.create':
      return `Menambahkan item katalog ${name ?? 'baru'}`;
    case 'catalog_item.update': {
      const before = asObject(metadata.before);
      const after = asObject(metadata.after);
      const itemName = (after && asString(after.name)) ?? (before && asString(before.name)) ?? name ?? 'item';
      if (
        before &&
        after &&
        before.sell_price !== undefined &&
        after.sell_price !== undefined &&
        before.sell_price !== after.sell_price
      ) {
        const priceSummary = `Mengubah harga ${itemName} dari ${formatRupiah(before.sell_price) ?? formatValue(before.sell_price)} menjadi ${formatRupiah(after.sell_price) ?? formatValue(after.sell_price)}`;
        const extra = describeBeforeAfter(
          metadata,
          {
            name: 'nama item',
            sku: 'SKU',
            unit: 'satuan',
            min_stock: 'stok minimum',
            description: 'deskripsi',
            is_active: 'status item',
            cost_price: 'harga modal',
          },
          new Set(),
          new Set(['sell_price', 'sellPrice']),
        );
        return extra.length > 0 ? `${priceSummary}; ${extra.join('; ')}` : priceSummary;
      }
      const changes = describeBeforeAfter(metadata, {
        name: 'nama item',
        sku: 'SKU',
        unit: 'satuan',
        sell_price: 'harga jual',
        min_stock: 'stok minimum',
        description: 'deskripsi',
        is_active: 'status item',
        cost_price: 'harga modal',
      });
      return joinChanges(`Mengubah item katalog ${itemName}`, changes) ?? `Mengubah item katalog ${itemName}`;
    }
    case 'catalog_item.status': {
      const target = name ?? pick(metadata, ['entity_name']) ?? 'item katalog';
      return metadata.is_active === true
        ? `Mengaktifkan item katalog ${target}`
        : `Menonaktifkan item katalog ${target}`;
    }
    case 'stock_in.create': {
      const receipt = pick(metadata, ['receipt_number']) ?? 'baru';
      const count = asString(metadata.items_count);
      const total = formatRupiah(metadata.total_cost);
      const extras = [count ? `${count} item` : undefined, total].filter(Boolean);
      return extras.length > 0
        ? `Mencatat stok masuk ${receipt} (${extras.join(', ')})`
        : `Mencatat stok masuk ${receipt}`;
    }
    case 'transaction.create': {
      const method = pick(metadata, ['payment_method']);
      const total = formatRupiah(metadata.total_amount);
      const parts = [
        method ? PAYMENT_METHOD_LABELS[method] ?? method : undefined,
        total,
      ].filter(Boolean);
      const suffix = parts.length > 0 ? ` (${parts.join(', ')})` : '';
      return `Membuat transaksi ${invoice ?? 'baru'}${suffix}`;
    }
    case 'transaction.void': {
      const reason = pick(metadata, ['void_reason', 'reason']);
      const base = `Transaksi ${invoice ?? 'tanpa nomor'} Dibatalkan`;
      return reason ? `${base}. Alasan: ${reason}` : base;
    }
    default: {
      const label = ACTION_LABELS[action] ?? `Mencatat aktivitas ${action}`;
      const target = name ?? invoice ?? plate ?? username;
      return target ? `${label} ${target}` : label;
    }
  }
}

export type AuditModuleGroup = {
  value: string;
  label: string;
  entity_types: string[];
};

export const AUDIT_MODULE_GROUPS: AuditModuleGroup[] = [
  { value: 'users', label: 'Pengguna & Autentikasi', entity_types: ['user'] },
  { value: 'roles', label: 'Peran & Hak Akses', entity_types: ['role'] },
  { value: 'settings', label: 'Pengaturan Bengkel', entity_types: ['settings'] },
  { value: 'customers', label: 'Pelanggan', entity_types: ['customer'] },
  { value: 'vehicles', label: 'Kendaraan', entity_types: ['vehicle'] },
  { value: 'catalog', label: 'Katalog & Kategori', entity_types: ['catalog_item', 'service_category'] },
  { value: 'suppliers', label: 'Supplier', entity_types: ['supplier'] },
  { value: 'stock_in', label: 'Stok Masuk', entity_types: ['stock_in_receipt'] },
  { value: 'transactions', label: 'Transaksi', entity_types: ['transaction'] },
];

export const AUDIT_MODULE_OPTIONS = AUDIT_MODULE_GROUPS.map(({ value, label }) => ({
  value,
  label,
}));

export function entityTypesForModuleFilter(moduleValue: string): string[] | null {
  const normalized = moduleValue.trim().toLowerCase();
  const group = AUDIT_MODULE_GROUPS.find((item) => item.value === normalized);
  if (group) return group.entity_types;
  return null;
}
