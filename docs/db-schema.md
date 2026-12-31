# Database Schema Specification — AutoPOS (PostgreSQL + Drizzle ORM)

- **Database Engine:** PostgreSQL 16+
- **ORM & Migration:** Drizzle ORM (`drizzle-orm/pg-core`) + `drizzle-kit`
- **Model Deployment:** Single-Tenant (1 database per instalasi bengkel client)

---

## 1. Konvensi & Batas Domain Modul

Untuk menjaga kode backend Hono tetap **microservices-ready modular monolith**, tabel dikelompokkan berdasarkan domain modul:

| Domain Modul | Tabel yang Dimiliki | Tanggung Jawab |
| --- | --- | --- |
| **`auth`** | `users`, `refresh_tokens` | Autentikasi, otorisasi RBAC (`owner`, `kasir`), manajemen sesi |
| **`crm`** | `customers`, `vehicles` | Data pelanggan, kendaraan (1→N), normalisasi & pencarian plat nomor |
| **`catalog`** | `service_categories`, `catalog_items`, `suppliers`, `stock_in_receipts`, `stock_in_items` | Master kategori, jasa, sparepart, supplier, kontrol stok & nota stok masuk multi-item |
| **`pos`** | `transactions`, `transaction_items` | Transaksi POS, snapshot item/harga/modal, pembayaran manual, void |
| **`system`** | `settings`, `audit_logs` | Profil bengkel/nota & jejak audit aksi sensitif |

> **Aturan Akses Lintas-Modul:** Foreign key PostgreSQL tetap ditegakkan pada level database demi integritas referensial penuh di instalasi single-tenant. Pada level kode aplikasi (Hono services), setiap modul mengakses data modul lain melalui service/repository interface yang jelas, bukan query ad-hoc lintas modul.

### Konvensi Tipe Data
- **Primary Key:** `uuid` dengan default `gen_random_uuid()`.
- **Waktu:** `timestamp with time zone` (`timestamptz`), disimpan dalam UTC, dirender ke `Asia/Jakarta` (WIB) di klien.
- **Mata Uang (IDR):** `integer` untuk harga/nominal item & transaksi (mendukung hingga Rp 2,14 miliar per transaksi; gunakan `bigint` di agregasi laporan SQL). Tidak menggunakan `float`/`numeric` untuk rupiah bulat.
- **Stok & Kuantitas:** `integer` non-negatif (`CHECK >= 0` untuk stok, `CHECK > 0` untuk kuantitas transaksi & stok masuk).
- **Soft-Deactivation:** Master data (`users`, `customers`, `vehicles`, `service_categories`, `catalog_items`, `suppliers`) menggunakan `is_active boolean DEFAULT true` (tidak hard-delete jika sudah berelasi transaksi/nota).

---

## 2. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : has
    users ||--o{ stock_in_receipts : records
    users ||--o{ transactions : creates_as_cashier
    users ||--o{ transactions : voids_as_actor
    users ||--o{ audit_logs : performs

    customers ||--o{ vehicles : owns
    customers ||--o{ transactions : places
    vehicles ||--o{ transactions : serviced_in

    service_categories ||--o{ catalog_items : groups
    suppliers ||--o{ stock_in_receipts : supplies
    stock_in_receipts ||--|{ stock_in_items : contains
    catalog_items ||--o{ stock_in_items : restocked_in
    catalog_items ||--o{ transaction_items : referenced_in

    transactions ||--|{ transaction_items : contains
```

---

## 3. Definisi Enum PostgreSQL

```sql
CREATE TYPE user_role AS ENUM ('owner', 'kasir');
CREATE TYPE catalog_item_type AS ENUM ('service', 'part');
CREATE TYPE category_scope_type AS ENUM ('service', 'part', 'both');
CREATE TYPE payment_method_type AS ENUM ('cash', 'qris', 'transfer', 'card');
CREATE TYPE transaction_status_type AS ENUM ('completed', 'voided');
```

---

## 4. Detail Skema Tabel per Modul

### 4.1 Modul `auth`

#### `users`
| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | ID user |
| `name` | `varchar(120)` | `NOT NULL` | Nama lengkap |
| `username` | `varchar(50)` | `NOT NULL UNIQUE` | Disimpan lowercase trimmed |
| `password_hash` | `text` | `NOT NULL` | Hash bcrypt/argon2id |
| `role` | `user_role` | `NOT NULL DEFAULT 'kasir'` | `owner` \| `kasir` |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | Status aktif akun |
| `last_login_at` | `timestamptz` | `NULL` | Waktu login terakhir |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

#### `refresh_tokens`
| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | |
| `token_hash` | `varchar(64)` | `NOT NULL UNIQUE` | SHA-256 hex dari refresh token |
| `device_info` | `varchar(180)` | `NULL` | Info browser/perangkat mobile |
| `expires_at` | `timestamptz` | `NOT NULL` | Masa berlaku (default 7 hari) |
| `revoked_at` | `timestamptz` | `NULL` | Diisi saat logout/rotasi |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

---

### 4.2 Modul `crm` (Pelanggan & Kendaraan)

#### `customers`
| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `name` | `varchar(150)` | `NOT NULL` | Nama pelanggan |
| `phone` | `varchar(30)` | `NULL` | Format tampilan (mis. `0812-3456-7890`) |
| `phone_normalized` | `varchar(20)` | `NULL` | Hanya digit (mis. `081234567890`) untuk pencarian cepat |
| `notes` | `text` | `NULL` | Catatan opsional pelanggan |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

#### `vehicles`
| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `customer_id` | `uuid` | `NOT NULL REFERENCES customers(id) ON DELETE RESTRICT` | Pemilik kendaraan (1→N) |
| `plate_number` | `varchar(20)` | `NOT NULL` | Format tampilan rapi uppercase (mis. `B 1234 ABC`) |
| `plate_normalized` | `varchar(20)` | `NOT NULL UNIQUE` | Uppercase alfanumerik tanpa spasi/tanda hubung (mis. `B1234ABC`) |
| `brand` | `varchar(60)` | `NOT NULL` | Merk mobil (mis. `Toyota`, `Honda`) |
| `model` | `varchar(80)` | `NOT NULL` | Model/tipe (mis. `Avanza G`, `Brio RS`) |
| `year` | `smallint` | `NULL CHECK (year IS NULL OR (year >= 1950 AND year <= 2100))` | Tahun produksi opsional |
| `color` | `varchar(40)` | `NULL` | Warna opsional |
| `last_odometer_km` | `integer` | `NULL CHECK (last_odometer_km IS NULL OR last_odometer_km >= 0)` | KM terakhir tercatat |
| `notes` | `text` | `NULL` | Catatan kendaraan (mis. nomor rangka/oli favorit) |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

---

### 4.3 Modul `catalog` (Jasa, Sparepart & Stok Masuk)

#### `service_categories`
| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `name` | `varchar(80)` | `NOT NULL UNIQUE` | Nama kategori (mis. `Servis Rutin`, `Oli & Cairan`, `Rem`) |
| `type` | `category_scope_type` | `NOT NULL DEFAULT 'both'` | `service` \| `part` \| `both` |
| `sort_order` | `smallint` | `NOT NULL DEFAULT 0` | Urutan tampilan |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

#### `catalog_items`
| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `category_id` | `uuid` | `NULL REFERENCES service_categories(id) ON DELETE SET NULL` | Kategori opsional |
| `sku` | `varchar(50)` | `NULL UNIQUE` | Kode barang/jasa opsional |
| `name` | `varchar(150)` | `NOT NULL` | Nama jasa atau sparepart |
| `type` | `catalog_item_type` | `NOT NULL` | `service` \| `part` |
| `unit` | `varchar(30)` | `NOT NULL` | Satuan; default ditetapkan di service layer (`'jasa'` untuk `service`, `'pcs'` untuk `part`) |
| `sell_price` | `integer` | `NOT NULL CHECK (sell_price >= 0)` | Harga jual (IDR) |
| `cost_price` | `integer` | `NULL CHECK (cost_price IS NULL OR cost_price >= 0)` | Harga modal (IDR). Untuk `part`: dihitung otomatis melalui *moving weighted average* dari Stok Masuk (default `NULL` saat create, tidak diubah manual via `PATCH`). Untuk `service`: opsional |
| `stock_qty` | `integer` | `NULL` | `NULL` untuk `service`, integer `>= 0` untuk `part` |
| `min_stock` | `integer` | `NULL CHECK (min_stock IS NULL OR min_stock >= 0)` | Ambang alert stok menipis (hanya `part`) |
| `description` | `text` | `NULL` | Deskripsi singkat opsional |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

**Table Check Constraints (`catalog_items`):**
```sql
CONSTRAINT chk_catalog_stock_by_type CHECK (
  (type = 'service' AND stock_qty IS NULL AND min_stock IS NULL)
  OR
  (type = 'part' AND stock_qty IS NOT NULL AND stock_qty >= 0)
)
```

#### `suppliers`
Master data pemasok/supplier sparepart (dikelola oleh `owner`).

| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | ID supplier |
| `name` | `varchar(120)` | `NOT NULL CHECK (length(trim(name)) > 0)` | Nama supplier (wajib, unik *case-insensitive* + `trim` via unique index) |
| `phone` | `varchar(30)` | `NULL` | Nomor telepon/WhatsApp supplier (opsional) |
| `address` | `text` | `NULL` | Alamat supplier (opsional) |
| `notes` | `text` | `NULL` | Catatan opsional supplier |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` | Status aktif (`false` = soft-deactivated, disembunyikan dari combobox stok masuk baru) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

#### `stock_in_receipts`
Header nota/faktur penerimaan stok masuk dari supplier. Satu nota dapat memuat satu atau banyak baris sparepart (`stock_in_items`).

| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | ID nota stok masuk |
| `receipt_number` | `varchar(30)` | `NOT NULL UNIQUE` | Nomor nota internal otomatis (format `SIN-YYYYMMDD-XXXX`) |
| `supplier_id` | `uuid` | `NULL REFERENCES suppliers(id) ON DELETE RESTRICT` | Referensi opsional ke master `suppliers` (`NULL` = `"Tanpa Supplier"`) |
| `supplier_name` | `varchar(120)` | `NULL` | Snapshot nama supplier saat nota dicatat (otomatis disalin dari `suppliers.name` bila `supplier_id` diisi; `NULL` bila tanpa supplier) |
| `reference_no` | `varchar(80)` | `NULL` | Nomor nota/faktur supplier opsional |
| `notes` | `text` | `NULL` | Catatan opsional |
| `total_cost` | `integer` | `NOT NULL DEFAULT 0 CHECK (total_cost >= 0)` | Total nilai pembelian seluruh baris yang memiliki `unit_cost` (IDR) |
| `received_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Waktu barang diterima |
| `created_by` | `uuid` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` | User `owner` pencatat |
| `idempotency_key` | `varchar(64)` | `NULL UNIQUE` | Mencegah duplikasi nota stok masuk saat retry jaringan |
| `idempotency_payload_hash` | `varchar(64)` | `NULL` | SHA-256 canonical JSON payload stok masuk untuk mendeteksi konflik replay |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

#### `stock_in_items`
Detail baris sparepart di dalam satu nota penerimaan (`stock_in_receipts`), lengkap dengan snapshot stok dan HPP sebelum/sesudah penerapan *moving weighted average* untuk jejak audit.

| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | ID baris item |
| `receipt_id` | `uuid` | `NOT NULL REFERENCES stock_in_receipts(id) ON DELETE CASCADE` | Referensi ke header nota |
| `catalog_item_id` | `uuid` | `NOT NULL REFERENCES catalog_items(id) ON DELETE RESTRICT` | Harus item `type = 'part'` (divalidasi service layer) |
| `quantity` | `integer` | `NOT NULL CHECK (quantity > 0)` | Jumlah masuk (positif) |
| `unit_cost` | `integer` | `NULL CHECK (unit_cost IS NULL OR unit_cost >= 0)` | Harga beli/modal satuan saat masuk (opsional, IDR) |
| `line_total` | `integer` | `NULL` | Subtotal baris (`quantity * unit_cost`); `NULL` jika `unit_cost IS NULL` |
| `previous_stock_qty` | `integer` | `NOT NULL CHECK (previous_stock_qty >= 0)` | Snapshot `stock_qty` sebelum stok masuk diterapkan |
| `new_stock_qty` | `integer` | `NOT NULL CHECK (new_stock_qty = previous_stock_qty + quantity)` | Snapshot `stock_qty` sesudah stok masuk diterapkan |
| `previous_cost_price` | `integer` | `NULL CHECK (previous_cost_price IS NULL OR previous_cost_price >= 0)` | Snapshot `cost_price` katalog sebelum masuk |
| `new_cost_price` | `integer` | `NULL CHECK (new_cost_price IS NULL OR new_cost_price >= 0)` | Snapshot `cost_price` katalog sesudah *moving weighted average* |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

**Table Constraints (`stock_in_items`):**
```sql
CONSTRAINT uq_stock_in_items_receipt_catalog UNIQUE (receipt_id, catalog_item_id),
CONSTRAINT chk_stock_in_items_line_total CHECK (
  (unit_cost IS NULL AND line_total IS NULL)
  OR
  (unit_cost IS NOT NULL AND line_total = quantity * unit_cost)
)
```

---

### 4.4 Modul `pos` (Transaksi & Nota)

#### `transactions`
| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `invoice_number` | `varchar(30)` | `NOT NULL UNIQUE` | Format `INV-YYYYMMDD-XXXX` |
| `idempotency_key` | `varchar(64)` | `NULL UNIQUE` | Mencegah duplikasi checkout saat retry jaringan |
| `idempotency_payload_hash` | `varchar(64)` | `NULL` | SHA-256 canonical JSON payload checkout untuk mendeteksi konflik replay |
| `customer_id` | `uuid` | `NULL REFERENCES customers(id) ON DELETE RESTRICT` | Opsional (walk-in = NULL) |
| `vehicle_id` | `uuid` | `NULL REFERENCES vehicles(id) ON DELETE RESTRICT` | Opsional; jika diisi, `customer_id` wajib cocok dengan `vehicles.customer_id` (divalidasi service layer) |
| `odometer_km` | `integer` | `NULL CHECK (odometer_km IS NULL OR odometer_km >= 0)` | KM kendaraan saat transaksi/servis |
| `subtotal` | `integer` | `NOT NULL CHECK (subtotal >= 0)` | Total harga item sebelum diskon & pajak |
| `discount_amount` | `integer` | `NOT NULL DEFAULT 0 CHECK (discount_amount >= 0 AND discount_amount <= subtotal)` | Diskon nominal (IDR) |
| `tax_amount` | `integer` | `NOT NULL DEFAULT 0 CHECK (tax_amount >= 0)` | Nominal pajak (IDR) |
| `total_amount` | `integer` | `NOT NULL CHECK (total_amount >= 0)` | `subtotal - discount_amount + tax_amount` (total eksak, tidak berubah oleh pembulatan) |
| `rounding_adjustment` | `integer` | `NOT NULL DEFAULT 0 CHECK (rounding_adjustment = 0 OR payment_method = 'cash')` | Selisih pembulatan tunai bertanda; `total_bayar = total_amount + rounding_adjustment` |
| `payment_method` | `payment_method_type` | `NOT NULL` | `cash` \| `qris` \| `transfer` \| `card` |
| `paid_amount` | `integer` | `NOT NULL CHECK (paid_amount >= total_amount + rounding_adjustment)` | Uang diterima (non-tunai = `total_amount`) |
| `change_amount` | `integer` | `NOT NULL DEFAULT 0 CHECK (change_amount >= 0)` | Kembalian (`paid_amount - (total_amount + rounding_adjustment)`) |
| `status` | `transaction_status_type` | `NOT NULL DEFAULT 'completed'` | `completed` \| `voided` |
| `notes` | `text` | `NULL` | Catatan pengerjaan/transaksi di nota |
| `void_reason` | `text` | `NULL` | Wajib diisi saat `status = 'voided'` |
| `voided_at` | `timestamptz` | `NULL` | Waktu pembatalan |
| `voided_by` | `uuid` | `NULL REFERENCES users(id) ON DELETE RESTRICT` | User yang membatalkan |
| `cashier_id` | `uuid` | `NOT NULL REFERENCES users(id) ON DELETE RESTRICT` | Kasir pembuat transaksi |
| `transacted_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Waktu transaksi |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

**Table Check Constraints (`transactions`):**
```sql
CONSTRAINT chk_transactions_rounding CHECK (
  rounding_adjustment = 0 OR payment_method = 'cash'
),
CONSTRAINT chk_transactions_paid CHECK (
  paid_amount >= total_amount + rounding_adjustment
),
CONSTRAINT chk_transactions_amount_consistency CHECK (
  total_amount = subtotal - discount_amount + tax_amount
  AND paid_amount >= total_amount + rounding_adjustment
  AND change_amount = paid_amount - (total_amount + rounding_adjustment)
),
CONSTRAINT chk_transactions_void_consistency CHECK (
  (status = 'completed' AND void_reason IS NULL AND voided_at IS NULL AND voided_by IS NULL)
  OR
  (status = 'voided' AND void_reason IS NOT NULL AND length(trim(void_reason)) >= 3 AND voided_at IS NOT NULL AND voided_by IS NOT NULL)
),
CONSTRAINT chk_transactions_vehicle_requires_customer CHECK (
  vehicle_id IS NULL OR customer_id IS NOT NULL
)
```

#### `transaction_items`
| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `transaction_id` | `uuid` | `NOT NULL REFERENCES transactions(id) ON DELETE CASCADE` | |
| `catalog_item_id` | `uuid` | `NOT NULL REFERENCES catalog_items(id) ON DELETE RESTRICT` | Referensi ke item asal |
| `item_type` | `catalog_item_type` | `NOT NULL` | Snapshot tipe (`service` \| `part`) |
| `item_name` | `varchar(150)` | `NOT NULL` | Snapshot nama saat transaksi |
| `item_unit` | `varchar(30)` | `NOT NULL` | Snapshot satuan saat transaksi |
| `quantity` | `integer` | `NOT NULL CHECK (quantity > 0)` | Kuantitas item |
| `unit_price` | `integer` | `NOT NULL CHECK (unit_price >= 0)` | Snapshot harga jual satuan (IDR) |
| `unit_cost` | `integer` | `NULL CHECK (unit_cost IS NULL OR unit_cost >= 0)` | Snapshot harga modal satuan (IDR) |
| `line_total` | `integer` | `NOT NULL CHECK (line_total = quantity * unit_price)` | Subtotal baris (IDR) |
| `notes` | `text` | `NULL` | Catatan opsional per baris item |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

---

### 4.5 Modul `system` (Pengaturan & Audit)

#### `settings`
| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `varchar(20)` | `PRIMARY KEY DEFAULT 'default' CHECK (id = 'default')` | Singleton row |
| `workshop_name` | `varchar(120)` | `NOT NULL DEFAULT 'AutoPOS Bengkel'` | Nama bengkel pada header nota |
| `workshop_address` | `text` | `NULL` | Alamat bengkel |
| `workshop_phone` | `varchar(30)` | `NULL` | No. HP / WhatsApp bengkel |
| `receipt_header` | `text` | `NULL` | Baris tambahan header nota |
| `receipt_footer` | `text` | `NULL DEFAULT 'Terima kasih atas kepercayaan Anda.'` | Pesan footer nota |
| `receipt_paper_size` | `varchar(5)` | `NOT NULL DEFAULT '80mm' CHECK (receipt_paper_size IN ('58mm', '80mm'))` | Ukuran kertas struk (`58mm` / `80mm`) |
| `tax_rate_percent` | `smallint` | `NOT NULL DEFAULT 0 CHECK (tax_rate_percent >= 0 AND tax_rate_percent <= 100)` | Persentase pajak default (bilangan bulat, 0 = tanpa pajak) |
| `cash_rounding_enabled` | `boolean` | `NOT NULL DEFAULT true` | Aktif/nonaktif pembulatan tunai (`Nonaktif` = false) |
| `cash_rounding_unit` | `smallint` | `NOT NULL DEFAULT 100 CHECK (cash_rounding_unit IN (100, 500, 1000))` | Unit pembulatan tunai Rupiah (default Rp100) |
| `cash_rounding_mode` | `varchar(10)` | `NOT NULL DEFAULT 'nearest' CHECK (cash_rounding_mode IN ('nearest', 'down', 'up'))` | Mode pembulatan: Terdekat (half-up), Ke Bawah, Ke Atas |
| `currency` | `varchar(10)` | `NOT NULL DEFAULT 'IDR'` | Kode mata uang |
| `updated_by` | `uuid` | `NULL REFERENCES users(id) ON DELETE SET NULL` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

**Table Check Constraints (`settings`):**
```sql
CONSTRAINT chk_settings_singleton CHECK (id = 'default'),
CONSTRAINT chk_settings_tax_rate CHECK (tax_rate_percent >= 0 AND tax_rate_percent <= 100),
CONSTRAINT chk_settings_rounding_unit CHECK (cash_rounding_unit IN (100, 500, 1000)),
CONSTRAINT chk_settings_rounding_mode CHECK (cash_rounding_mode IN ('nearest', 'down', 'up')),
CONSTRAINT chk_settings_paper_size CHECK (receipt_paper_size IN ('58mm', '80mm'))
```

#### `audit_logs`
| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
| --- | --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `actor_id` | `uuid` | `NULL REFERENCES users(id) ON DELETE SET NULL` | User pelaku |
| `action` | `varchar(60)` | `NOT NULL` | Mis. `transaction.void`, `stock_in.create`, `user.create`, `settings.update` |
| `entity_type` | `varchar(40)` | `NOT NULL` | Mis. `transaction`, `catalog_item`, `user`, `settings` |
| `entity_id` | `varchar(64)` | `NOT NULL` | UUID/ID entitas target |
| `metadata` | `jsonb` | `NOT NULL DEFAULT '{}'::jsonb` | Payload ringkas perubahan (mis. alasan void, delta stok) |
| `ip_address` | `varchar(45)` | `NULL` | IP request (opsional) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

---

## 5. Strategi Indexing & Performa Pencarian

Aktifkan ekstensi `pg_trgm` pada migrasi awal untuk mendukung pencarian substring `ILIKE '%...%'` yang tetap cepat pada plat nomor, nama pelanggan, dan nomor HP.

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Pencarian cepat Pelanggan & Kendaraan (< 200ms)
CREATE INDEX idx_vehicles_plate_trgm ON vehicles USING gin (plate_normalized gin_trgm_ops);
CREATE INDEX idx_vehicles_customer_id ON vehicles (customer_id);
CREATE INDEX idx_customers_name_trgm ON customers USING gin (name gin_trgm_ops);
CREATE INDEX idx_customers_phone_trgm ON customers USING gin (phone_normalized gin_trgm_ops);

-- Riwayat transaksi & pengerjaan per kendaraan
CREATE INDEX idx_transactions_vehicle_history ON transactions (vehicle_id, transacted_at DESC) WHERE vehicle_id IS NOT NULL;
CREATE INDEX idx_transactions_customer_history ON transactions (customer_id, transacted_at DESC) WHERE customer_id IS NOT NULL;

-- Laporan penjualan & filter transaksi
CREATE INDEX idx_transactions_status_date ON transactions (status, transacted_at DESC);
CREATE INDEX idx_transaction_items_tx_id ON transaction_items (transaction_id);

-- Katalog, supplier & alert stok menipis
CREATE UNIQUE INDEX uq_suppliers_name_normalized ON suppliers (lower(trim(name)));
CREATE INDEX idx_suppliers_name_trgm ON suppliers USING gin (name gin_trgm_ops);
CREATE INDEX idx_suppliers_is_active ON suppliers (is_active);
CREATE INDEX idx_catalog_items_type_active ON catalog_items (type, is_active);
CREATE INDEX idx_catalog_items_low_stock ON catalog_items (stock_qty)
  WHERE type = 'part' AND is_active = true AND min_stock IS NOT NULL;
CREATE INDEX idx_stock_in_receipts_received_at ON stock_in_receipts (received_at DESC);
CREATE INDEX idx_stock_in_receipts_supplier_id ON stock_in_receipts (supplier_id) WHERE supplier_id IS NOT NULL;
CREATE INDEX idx_stock_in_items_receipt_id ON stock_in_items (receipt_id);
CREATE INDEX idx_stock_in_items_catalog_item ON stock_in_items (catalog_item_id, created_at DESC);

-- Audit & sesi
CREATE INDEX idx_refresh_tokens_user_active ON refresh_tokens (user_id) WHERE revoked_at IS NULL;
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id, created_at DESC);
```

---

## 6. Aturan Transaksional & Konkurensi (Drizzle ORM)

1. **Checkout Transaksi (`POST /api/v1/transactions`):**
   - Jika header `Idempotency-Key` dikirim, cek apakah key sudah ada: bila `idempotency_payload_hash` cocok kembalikan transaksi lama (`200`); bila berbeda tolak dengan `409 IDEMPOTENCY_CONFLICT`.
   - Jika `vehicle_id` diisi: baca `vehicles.customer_id`; jika `customer_id` tidak dikirim otomatis isi dengan `vehicles.customer_id`, namun jika `customer_id` dikirim dan berbeda tolak dengan `400 VALIDATION_ERROR`.
   - Jalankan seluruh proses di dalam `db.transaction(async (tx) => { ... })`.
   - Kumpulkan seluruh `catalog_item_id` unik, urutkan ascending (mencegah deadlock), lalu kunci baris dengan `FOR UPDATE`.
   - Validasi `is_active = true` dan untuk `type = 'part'`, pastikan `stock_qty >= qty`.
   - Update `stock_qty = stock_qty - qty` untuk setiap sparepart.
   - Insert `transactions` + `transaction_items` (dengan snapshot `unit_price` & `unit_cost`).
   - Jika `vehicle_id` dan `odometer_km` ada, update `vehicles.last_odometer_km = GREATEST(COALESCE(last_odometer_km, 0), odometer_km)`.
2. **Void Transaksi (`POST /api/v1/transactions/:id/void`):**
   - Di dalam `db.transaction(...)`, kunci baris `transactions` dengan `FOR UPDATE`.
   - Jika `status === 'voided'`, lempar `409 ALREADY_VOIDED`.
   - Kunci baris `catalog_items` terkait (urutan ascending) dan kembalikan `stock_qty = stock_qty + qty` untuk semua `transaction_items` bertipe `part`.
   - Update `transactions` (`status = 'voided'`, `void_reason`, `voided_at`, `voided_by`) dan tulis `audit_logs`.
3. **Stok Masuk Multi-Item & Moving Weighted Average (`POST /api/v1/stock-ins`):**
   - Jika header `Idempotency-Key` dikirim, cek apakah key sudah ada: bila `idempotency_payload_hash` cocok kembalikan nota lama (`200`); bila berbeda tolak dengan `409 IDEMPOTENCY_CONFLICT`. Re-check di dalam transaksi setelah row lock katalog untuk menangani request konkuren.
   - Validasi payload sebelum/di awal transaksi: `items` wajib memuat minimal 1 baris (`items.length >= 1`), setiap `quantity > 0`, `unit_cost` (bila ada) `>= 0`, dan tidak boleh ada duplikasi `catalog_item_id` dalam satu nota (`400 VALIDATION_ERROR`).
   - **Validasi & Snapshot Supplier:** jika `supplier_id` dikirim (non-null), validasi bahwa baris pada `suppliers` ditemukan dan `is_active = true` (jika tidak ditemukan atau nonaktif, rollback dan kembalikan `400 VALIDATION_ERROR` dengan `details: [{ field: "supplier_id" }]`), lalu isi snapshot `stock_in_receipts.supplier_name = supplier.name`. Jika `supplier_id` adalah `null` atau tidak dikirim, simpan `supplier_id = NULL` dan `supplier_name = NULL` (dirender di UI sebagai `"Tanpa Supplier"`).
   - Jalankan seluruh proses secara atomik di dalam `db.transaction(async (tx) => { ... })` — jika 1 baris item invalid atau gagal, seluruh transaksi di-rollback (tidak ada nota atau pembaruan stok parsial).
   - Kumpulkan seluruh `catalog_item_id` dari `items`, urutkan ascending (mencegah deadlock saat beberapa request paralel menyentuh item yang sama), lalu kunci seluruh baris target pada `catalog_items` dengan `FOR UPDATE`.
   - Validasi setiap `catalog_item_id`:
     - Semua ID wajib ditemukan pada `catalog_items` (jika tidak ditemukan, rollback dan kembalikan `400 VALIDATION_ERROR` dengan `details[].field = "items[i].catalog_item_id"`).
     - Semua item wajib bertipe `type = 'part'` (jika ada yang bertipe `service`, rollback dan kembalikan `400 VALIDATION_ERROR` dengan `details[].field = "items[i].catalog_item_id"`).
   - Untuk setiap baris item, hitung stok baru dan **Moving Weighted Average `cost_price`**:
     - Misalkan `stok_lama = item.stock_qty`, `HPP_lama = item.cost_price`, `qty_masuk = row.quantity`, `harga_beli_baru = row.unit_cost`.
     - `stok_baru = stok_lama + qty_masuk`.
     - Perhitungan `HPP_baru`:
       - Jika `harga_beli_baru IS NULL` → `HPP_baru = HPP_lama` (`cost_price` katalog tidak berubah).
       - Jika `harga_beli_baru IS NOT NULL` dan (`stok_lama <= 0` atau `HPP_lama IS NULL`) → `HPP_baru = harga_beli_baru`.
       - Jika `harga_beli_baru IS NOT NULL`, `stok_lama > 0`, dan `HPP_lama IS NOT NULL` →
         `HPP_baru = round(((stok_lama * HPP_lama) + (qty_masuk * harga_beli_baru)) / (stok_lama + qty_masuk))`
         (gunakan pembulatan standar setengah ke atas / `Math.round` dengan aritmetika presisi aman agar terhindar dari overflow integer pada perkalian nilai besar).
     - `line_total = harga_beli_baru IS NULL ? NULL : qty_masuk * harga_beli_baru`.
   - Hitung `total_cost = SUM(COALESCE(line_total, 0))` untuk header nota.
   - Generate `receipt_number` unik (`SIN-YYYYMMDD-XXXX`), insert 1 baris ke `stock_in_receipts`, insert seluruh baris ke `stock_in_items` (termasuk snapshot `previous_stock_qty`, `new_stock_qty`, `previous_cost_price`, `new_cost_price`), update `catalog_items.stock_qty = stok_baru` dan `catalog_items.cost_price = HPP_baru` (jika berubah), serta tulis 1 entri `audit_logs` (`action: 'stock_in.create'`, `entity_type: 'stock_in_receipt'`, `entity_id: receipt.id`).
4. **Master Supplier & Soft-Deactivation (`POST/PATCH/DELETE /api/v1/suppliers`):**
   - Sebelum insert/update, `name` wajib di-`trim()` dan divalidasi non-empty; pelanggaran `uq_suppliers_name_normalized` (`lower(trim(name))`) dipetakan menjadi `409 DUPLICATE_SUPPLIER`.
   - Perubahan `suppliers.name` tidak menimpa snapshot `stock_in_receipts.supplier_name` pada nota historis yang sudah tercatat.
   - Karena `stock_in_receipts.supplier_id` memakai `ON DELETE RESTRICT`, saat `DELETE /api/v1/suppliers/:id` dipanggil: jika supplier sudah direferensikan oleh minimal 1 nota stok masuk, ubah menjadi **soft-deactivate** (`is_active = false`); jika belum pernah direferensikan nota mana pun, baris dapat dihapus permanen. Catat aksi di `audit_logs`.

---

## 7. Rencana Migrasi Skema dari Wave 1 (Clean Drop-Replace)

Karena sistem **belum masuk produksi** (baru menyelesaikan fondasi Wave 1 pada lingkungan pengembangan/pengujian), pembaruan dari tabel tunggal `stock_in_entries` ke model header-detail `stock_in_receipts` + `stock_in_items` diterapkan dengan pendekatan **clean drop-replace** melalui file migrasi Drizzle baru (`0001_...sql`):

1. **Hapus tabel lama:** `DROP TABLE IF EXISTS stock_in_entries CASCADE;` (sekaligus menghapus index `idx_stock_in_item_date`).
2. **Buat tabel & index baru:** buat `stock_in_receipts` dan `stock_in_items` beserta seluruh `CHECK`, `UNIQUE (receipt_id, catalog_item_id)`, foreign key, dan index (`idx_stock_in_receipts_received_at`, `idx_stock_in_items_receipt_id`, `idx_stock_in_items_catalog_item`).
3. **Kompatibilitas `catalog_items`:** tidak ada perubahan DDL pada `catalog_items` karena kolom `cost_price` sudah bertipe `integer NULL CHECK (cost_price IS NULL OR cost_price >= 0)` dan `stock_qty` sudah `integer`. Penegakan aturan `cost_price` read-only untuk `type = 'part'` (default `NULL` saat create, ditolak pada `PATCH`) dilakukan di service & validation layer Hono.
4. **Reset data dev/test:** tidak diperlukan skrip migrasi data lama; lingkungan lokal/CI cukup menjalankan migrasi (`pnpm db:migrate`) dan memperbarui seed (`pnpm db:seed`) agar contoh stok masuk menggunakan `stock_in_receipts` + `stock_in_items`.

### Migrasi Tambahan Master Data Supplier (`0002_suppliers.sql`)

Penambahan fitur Master Data Supplier bersifat **additive (non-destructive)** di atas migrasi `0001`:
1. Buat tabel `suppliers` beserta `CHECK (length(trim(name)) > 0)`, unique functional index `uq_suppliers_name_normalized` pada `(lower(trim(name)))`, `idx_suppliers_name_trgm`, dan `idx_suppliers_is_active`.
2. Tambahkan kolom `supplier_id uuid NULL REFERENCES suppliers(id) ON DELETE RESTRICT` pada `stock_in_receipts` serta partial index `idx_stock_in_receipts_supplier_id`.
3. Kolom `stock_in_receipts.supplier_name` tetap dipertahankan sebagai snapshot teks historis (baris lama yang belum berelasi tetap valid dengan `supplier_id = NULL`).
