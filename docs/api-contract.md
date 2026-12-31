# REST API Contract — AutoPOS (Hono + Zod)

- **Base URL:** `/api/v1`
- **Format:** `application/json` (UTF-8)
- **Framework:** Hono (TypeScript) + `@hono/zod-validator`
- **Autentikasi:** Bearer JWT (`Authorization: Bearer <access_token>`) + Refresh Token Rotation

---

## 1. Konvensi Umum

### 1.1 Format Respons Sukses

**Single Resource:**
```json
{
  "data": {
    "id": "0194f0a1-...",
    "name": "Ganti Oli Mesin"
  }
}
```

**Paginated List:**
```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "total_pages": 3
  }
}
```
Parameter paginasi default: `page=1`, `limit=20` (maksimum `limit=100`).

### 1.2 Format Error Konsisten

Semua respons non-2xx menggunakan struktur berikut:
```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Stok sparepart tidak mencukupi.",
    "details": [
      {
        "field": "items[1].quantity",
        "item_id": "0194f0a1-...",
        "item_name": "Oli Mesin 10W-40 1L",
        "requested": 5,
        "available": 2
      }
    ]
  }
}
```

### 1.3 Kode Error Standar

| HTTP Status | `error.code` | Keterangan |
| :---: | --- | --- |
| `400` | `VALIDATION_ERROR` | Payload/query tidak lolos validasi Zod, FK payload invalid (mis. `category_id`/`customer_id` tidak ditemukan), atau mismatch `customer_id` vs pemilik `vehicle_id` (menyertakan `details[].field`) |
| `401` | `UNAUTHORIZED` | Token hilang, tidak valid, atau kredensial login salah |
| `401` | `TOKEN_EXPIRED` | Access token kadaluwarsa (klien memanggil `/auth/refresh`) |
| `403` | `FORBIDDEN` | Peran (`kasir`) tidak memiliki izin mengakses endpoint |
| `404` | `NOT_FOUND` | Resource pada path parameter (`:id`) tidak ditemukan |
| `409` | `DUPLICATE_PLATE` | Plat nomor ternormalisasi sudah terdaftar |
| `409` | `DUPLICATE_USERNAME` | Username sudah dipakai akun lain |
| `409` | `DUPLICATE_SKU` | SKU katalog sudah dipakai item lain |
| `409` | `DUPLICATE_CATEGORY` | Nama kategori (`service_categories.name`) sudah terdaftar |
| `409` | `DUPLICATE_SUPPLIER` | Nama supplier (`suppliers.name`, setelah `trim` & *case-insensitive*) sudah terdaftar |
| `409` | `INSUFFICIENT_STOCK` | Stok sparepart tidak cukup saat checkout |
| `409` | `ALREADY_VOIDED` | Transaksi sudah berstatus `voided` |
| `409` | `IDEMPOTENCY_CONFLICT` | `Idempotency-Key` sama digunakan ulang dengan payload berbeda |
| `422` | `INVALID_PAYMENT_AMOUNT` | Nominal bayar tunai kurang dari `total_amount` |
| `429` | `RATE_LIMITED` | Melebihi batas percobaan login (maks. 10× / 15 menit per IP + username) |
| `500` | `INTERNAL_ERROR` | Kesalahan tak terduga di server |

---

## 2. Health Check

### `GET /api/v1/health`
- **Auth:** Publik
- **Response `200`:**
```json
{
  "data": {
    "status": "ok",
    "database": "connected",
    "timestamp": "2026-12-22T10:00:00.000Z"
  }
}
```

---

## 3. Modul `auth` (Autentikasi & Pengguna)

### `POST /api/v1/auth/login`
- **Auth:** Publik
- **Request:**
```json
{
  "username": "kasir1",
  "password": "secret-password",
  "device_info": "Android Expo POS"
}
```
- **Response `200`:**
```json
{
  "data": {
    "access_token": "eyJhbGciOi...",
    "refresh_token": "rt_9f8a7b...",
    "expires_in": 900,
    "user": {
      "id": "uuid",
      "name": "Budi Kasir",
      "username": "kasir1",
      "role": "kasir"
    }
  }
}
```
- **Errors:** `401 UNAUTHORIZED` (kredensial salah atau akun nonaktif), `429 RATE_LIMITED` (melebihi 10 percobaan gagal dalam 15 menit per IP + username).
- **Penyimpanan Sesi Klien:** Web Back-Office menyimpan `access_token` di memory aplikasi dan `refresh_token` di cookie `HttpOnly; Secure; SameSite=Lax`; Mobile POS menyimpan keduanya di `expo-secure-store`.

### `POST /api/v1/auth/refresh`
- **Auth:** Publik (menggunakan `refresh_token`)
- **Request:** `{ "refresh_token": "rt_9f8a7b..." }`
- **Response `200`:** Mengembalikan pasangan `access_token` dan `refresh_token` baru (rotasi token; token lama dicabut).
- **Errors:** `401 UNAUTHORIZED` (token tidak valid, dicabut, atau kadaluwarsa).

### `POST /api/v1/auth/logout`
- **Auth:** `owner`, `kasir`
- **Request:** `{ "refresh_token": "rt_9f8a7b..." }`
- **Response `200`:** `{ "data": { "logged_out": true } }`

### `GET /api/v1/auth/me`
- **Auth:** `owner`, `kasir`
- **Response `200`:** `{ "data": { "id": "uuid", "name": "...", "username": "...", "role": "owner", "is_active": true } }`

### `POST /api/v1/auth/change-password`
- **Auth:** `owner`, `kasir`
- **Request:**
```json
{
  "current_password": "old-password",
  "new_password": "newPassword123",
  "confirm_password": "newPassword123"
}
```
- **Aturan:** `new_password` minimal 8 karakter dan harus berbeda dari kata sandi saat ini. `confirm_password` opsional, tetapi bila dikirim harus sama dengan `new_password`.
- **Response `200`:** `{ "data": { "changed": true } }`
- **Efek sesi:** seluruh refresh token milik pengguna dicabut sehingga sesi lain harus login ulang.
- **Audit:** tercatat di `audit_logs` dengan `action: "auth.change_password"` tanpa nilai kata sandi.
- **Errors:** `400 VALIDATION_ERROR` (kata sandi saat ini salah, kata sandi baru sama, atau terlalu pendek), `401 UNAUTHORIZED`.

### `GET /api/v1/users`
- **Auth:** `owner`
- **Query:** `page`, `limit`, `role` (`owner|kasir`), `is_active` (`true|false`), `q`
- **Response `200`:** Paginated list user (tanpa `password_hash`).

### `POST /api/v1/users`
- **Auth:** `owner`
- **Request:**
```json
{
  "name": "Siti Kasir",
  "username": "kasir2",
  "password": "minimal8char",
  "role": "kasir"
}
```
- **Response `201`:** Data user baru. **Errors:** `409 DUPLICATE_USERNAME`, `400 VALIDATION_ERROR`.

### `PATCH /api/v1/users/:id`
- **Auth:** `owner`
- **Request (parsial):**
```json
{
  "name": "Siti Rahma",
  "role": "kasir",
  "is_active": false,
  "password": "newPassword123"
}
```
- **Aturan:** Owner tidak boleh mengubah `is_active: false` atau menurunkan `role` pada akun miliknya sendiri (`400 VALIDATION_ERROR`).
- **Response `200`:** Data user terbaru.

---

## 4. Modul `catalog` (Kategori, Jasa, Sparepart, Supplier & Stok Masuk)

### `GET /api/v1/categories`
- **Auth:** `owner`, `kasir`
- **Query:** `type` (`service|part|both`), `is_active` (`true|false`)
- **Response `200`:** `{ "data": [ { "id": "uuid", "name": "Servis Rutin", "type": "service", "sort_order": 1, "is_active": true } ] }`

### `POST /api/v1/categories`
- **Auth:** `owner`
- **Request:** `{ "name": "Oli & Cairan", "type": "part", "sort_order": 2 }`
- **Response `201`:** Kategori baru. **Errors:** `409 DUPLICATE_CATEGORY`, `400 VALIDATION_ERROR`.

### `PATCH /api/v1/categories/:id`
- **Auth:** `owner`
- **Request (parsial):** `{ "name": "...", "type": "both", "sort_order": 3, "is_active": true }`
- **Response `200`:** Kategori terbaru. **Errors:** `404 NOT_FOUND`, `409 DUPLICATE_CATEGORY`, `400 VALIDATION_ERROR`.

### `GET /api/v1/catalog-items`
- **Auth:** `owner`, `kasir`
- **Aturan RBAC Pasti (`kasir`):**
  - Field `cost_price` **selalu dikembalikan sebagai `null`** untuk peran `kasir`.
  - Filter `is_active = true` **selalu dipaksakan** untuk peran `kasir` (query `is_active=false` diabaikan).
- **Query:**
  - `q`: pencarian nama / SKU
  - `type`: `service` | `part`
  - `category_id`: UUID
  - `is_active`: `true` | `false`
  - `low_stock`: `true` (hanya `part` dengan `min_stock != null AND stock_qty <= min_stock`)
  - `page`, `limit`
- **Response `200`:**
```json
{
  "data": [
    {
      "id": "uuid",
      "category_id": "uuid",
      "category_name": "Oli & Cairan",
      "sku": "OLI-10W40-1L",
      "name": "Oli Mesin 10W-40 1L",
      "type": "part",
      "unit": "liter",
      "sell_price": 85000,
      "cost_price": 62000,
      "stock_qty": 4,
      "min_stock": 5,
      "is_low_stock": true,
      "is_active": true
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "total_pages": 1 }
}
```

### `GET /api/v1/catalog-items/:id`
- **Auth:** `owner`, `kasir` (untuk `kasir`: `cost_price` selalu `null`, dan item dengan `is_active = false` mengembalikan `404 NOT_FOUND`)
- **Response `200`:** Detail 1 item katalog.

### `POST /api/v1/catalog-items`
- **Auth:** `owner`
- **Request (contoh `part`):**
```json
{
  "category_id": "uuid",
  "sku": "FLT-OLI-AVZ",
  "name": "Filter Oli Avanza/Xenia",
  "type": "part",
  "unit": "pcs",
  "sell_price": 45000,
  "min_stock": 3,
  "description": "Original OEM"
}
```
- **Aturan:**
  - Jika `type === 'service'`, `stock_qty` dan `min_stock` diabaikan/diset `null`, `cost_price` opsional, dan default `unit` adalah `"jasa"`.
  - Jika `type === 'part'`, default `unit` adalah `"pcs"`, `stock_qty` default `0` (stok awal bengkel dicatat lewat nota **Stok Masuk** pertama), dan `cost_price` default `null` (dihitung otomatis dari rata-rata tertimbang Stok Masuk; jika payload mengirim `cost_price` non-null untuk `part`, tolak dengan `400 VALIDATION_ERROR` `details: [{ field: "cost_price" }]`). Jika payload mengirim `stock_qty` selain `0` untuk `part`, tolak dengan `400 VALIDATION_ERROR` `details: [{ field: "stock_qty" }]` (tidak ada jalur stok awal tanpa jejak Stok Masuk).
  - Jika `category_id` dikirim namun tidak ditemukan, kembalikan `400 VALIDATION_ERROR` (`details: [{ field: "category_id" }]`).
- **Response `201`:** Item baru. **Errors:** `409 DUPLICATE_SKU`, `400 VALIDATION_ERROR`.

### `PATCH /api/v1/catalog-items/:id`
- **Auth:** `owner`
- **Request (parsial):** `category_id`, `sku`, `name`, `unit`, `sell_price`, `cost_price` (khusus `type = 'service'`), `min_stock` (khusus `type = 'part'`), `description`, `is_active`.
- **Aturan:**
  - `type` dan `stock_qty` tidak dapat diubah lewat endpoint ini (penambahan stok melalui `POST /api/v1/stock-ins` agar jejak stok tercatat; mengirim field terlarang ditolak dengan `400 VALIDATION_ERROR`).
  - **Proteksi `cost_price` untuk Sparepart (`type = 'part'`):** perubahan manual `cost_price` **ditolak dengan `400 VALIDATION_ERROR`** (`details: [{ field: "cost_price" }]`) — harga modal sparepart hanya diperbarui otomatis oleh sistem melalui *moving weighted average* pada `POST /api/v1/stock-ins`.
- **Response `200`:** Item terbaru.

### `PATCH /api/v1/catalog-items/:id/status`
- **Auth:** `owner`
- **Request:** `{ "is_active": false }`
- **Response `200`:** `{ "data": { "id": "uuid", "is_active": false } }`

### `GET /api/v1/suppliers`
- **Auth:** `owner` (`kasir` → `403 FORBIDDEN`)
- **Query:**
  - `search`: pencarian *case-insensitive* substring pada `name`, `phone`, atau `address`
  - `active`: `true` | `false` (opsional; bila tidak dikirim mengembalikan seluruh status)
  - `page`, `limit` (default `page=1`, `limit=20`, maks `limit=100`)
- **Response `200`:**
```json
{
  "data": [
    {
      "id": "uuid",
      "name": "PT Sumber Oli Jaya",
      "phone": "021-5551234",
      "address": "Jl. Industri Raya No. 8, Jakarta",
      "notes": "Pengiriman rutin setiap Selasa",
      "is_active": true,
      "receipts_count": 5,
      "created_at": "2026-12-23T05:00:00.000Z",
      "updated_at": "2026-12-23T05:00:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "total_pages": 1 }
}
```

### `POST /api/v1/suppliers`
- **Auth:** `owner` (`kasir` → `403 FORBIDDEN`)
- **Request:**
```json
{
  "name": "PT Sumber Oli Jaya",
  "phone": "021-5551234",
  "address": "Jl. Industri Raya No. 8, Jakarta",
  "notes": "Pengiriman rutin setiap Selasa"
}
```
- **Aturan:**
  - `name` wajib diisi (non-empty setelah `trim()`, maksimal 120 karakter) dan unik secara *case-insensitive* + `trim`.
  - `phone` (maks. 30 karakter), `address`, dan `notes` bersifat opsional (`null` bila kosong).
  - `is_active` otomatis `true` saat dibuat.
- **Response `201`:** Objek supplier baru (format item sama seperti `GET /api/v1/suppliers` dengan `receipts_count: 0`).
- **Errors:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `409 DUPLICATE_SUPPLIER`.

### `PATCH /api/v1/suppliers/:id`
- **Auth:** `owner` (`kasir` → `403 FORBIDDEN`)
- **Request (parsial):**
```json
{
  "name": "PT Sumber Oli Nusantara",
  "phone": "021-5559999",
  "address": "Jl. Industri Raya No. 10, Jakarta",
  "notes": "PIC: Pak Hendra",
  "is_active": true
}
```
- **Aturan:**
  - Jika `name` dikirim, wajib non-empty setelah `trim()` dan tidak bentrok (*case-insensitive* + `trim`) dengan supplier lain (`409 DUPLICATE_SUPPLIER`).
  - Perubahan `name` tidak mengubah snapshot `supplier_name` pada nota stok masuk yang sudah tersimpan sebelumnya.
  - Field `is_active` dapat digunakan untuk menonaktifkan (`false`) maupun mengaktifkan kembali (`true`) supplier.
- **Response `200`:** Objek supplier terbaru.
- **Errors:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 DUPLICATE_SUPPLIER`.

### `DELETE /api/v1/suppliers/:id`
- **Auth:** `owner` (`kasir` → `403 FORBIDDEN`)
- **Aturan Soft-Deactivate vs Hard-Delete:**
  - Jika supplier **sudah pernah dipakai** pada minimal 1 nota `stock_in_receipts` (`receipts_count > 0`), backend melakukan **soft-deactivate** (`is_active = false`) agar integritas riwayat nota tetap terjaga, lalu mengembalikan `200` dengan `action: "deactivated"`.
  - Jika supplier **belum pernah dipakai** pada nota mana pun (`receipts_count === 0`), backend menghapus baris supplier secara permanen dan mengembalikan `200` dengan `action: "deleted"`.
- **Response `200`:**
```json
{
  "data": {
    "id": "uuid",
    "action": "deactivated",
    "is_active": false
  }
}
```
- **Errors:** `403 FORBIDDEN`, `404 NOT_FOUND`.

### `GET /api/v1/stock-ins`
- **Auth:** `owner`
- **Query:** `catalog_item_id` (filter nota yang memuat sparepart tersebut), `supplier_id` (filter nota berdasarkan UUID supplier tertentu), `from` (`YYYY-MM-DD`), `to` (`YYYY-MM-DD`) — rentang tanggal bersifat **inklusif dalam zona waktu `Asia/Jakarta` (WIB)**: `[from 00:00:00+07:00, to 23:59:59.999+07:00]` —, `q` (pencarian `receipt_number`, `supplier_name`, `reference_no`, atau nama/SKU barang pada baris nota), `page`, `limit`.
- **Response `200`:** Paginated list header nota (`stock_in_receipts`) beserta ringkasan baris item (UI merender `supplier_name ?? "Tanpa Supplier"` agar nota historis sebelum migrasi supplier tetap menampilkan snapshot `supplier_name`, sementara nota baru tanpa supplier menyimpan `supplier_id: null` & `supplier_name: null`):
```json
{
  "data": [
    {
      "id": "uuid",
      "receipt_number": "SIN-20261222-0001",
      "supplier_id": "uuid-supplier",
      "supplier_name": "PT Sumber Oli Jaya",
      "reference_no": "SJ-2026-1102",
      "notes": "Restok rutin Desember",
      "received_at": "2026-12-22T09:00:00.000Z",
      "items_count": 2,
      "total_quantity": 30,
      "total_cost": 1480000,
      "created_by": "uuid",
      "created_by_name": "Budi Owner",
      "created_at": "2026-12-22T09:00:05.000Z",
      "items": [
        {
          "id": "uuid",
          "catalog_item_id": "uuid-oli",
          "item_name": "Oli Mesin 10W-40 1L",
          "item_sku": "OLI-10W40-1L",
          "item_unit": "liter",
          "quantity": 20,
          "unit_cost": 60000,
          "line_total": 1200000
        },
        {
          "id": "uuid",
          "catalog_item_id": "uuid-filter",
          "item_name": "Filter Oli Avanza/Xenia",
          "item_sku": "FLT-OLI-AVZ",
          "item_unit": "pcs",
          "quantity": 10,
          "unit_cost": 28000,
          "line_total": 280000
        }
      ]
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "total_pages": 1 }
}
```

### `GET /api/v1/stock-ins/:id`
- **Auth:** `owner`
- **Response `200`:** Detail lengkap 1 nota stok masuk beserta snapshot perubahan stok & HPP per baris item:
```json
{
  "data": {
    "id": "uuid",
    "receipt_number": "SIN-20261222-0001",
    "supplier_id": "uuid-supplier",
    "supplier_name": "PT Sumber Oli Jaya",
    "reference_no": "SJ-2026-1102",
    "notes": "Restok rutin Desember",
    "received_at": "2026-12-22T09:00:00.000Z",
    "items_count": 2,
    "total_quantity": 30,
    "total_cost": 1480000,
    "created_by": "uuid",
    "created_by_name": "Budi Owner",
    "created_at": "2026-12-22T09:00:05.000Z",
    "items": [
      {
        "id": "uuid",
        "catalog_item_id": "uuid-oli",
        "item_name": "Oli Mesin 10W-40 1L",
        "item_sku": "OLI-10W40-1L",
        "item_unit": "liter",
        "quantity": 20,
        "unit_cost": 60000,
        "line_total": 1200000,
        "previous_stock_qty": 4,
        "new_stock_qty": 24,
        "previous_cost_price": 62000,
        "new_cost_price": 60333
      },
      {
        "id": "uuid",
        "catalog_item_id": "uuid-filter",
        "item_name": "Filter Oli Avanza/Xenia",
        "item_sku": "FLT-OLI-AVZ",
        "item_unit": "pcs",
        "quantity": 10,
        "unit_cost": 28000,
        "line_total": 280000,
        "previous_stock_qty": 0,
        "new_stock_qty": 10,
        "previous_cost_price": null,
        "new_cost_price": 28000
      }
    ]
  }
}
```
- **Errors:** `404 NOT_FOUND`.

### `POST /api/v1/stock-ins`
- **Auth:** `owner`
- **Headers Opsional:** `Idempotency-Key: <uuid>` (maks. 64 karakter)
  - Backend menyimpan SHA-256 canonical JSON payload pada `stock_in_receipts.idempotency_payload_hash`.
  - Jika `Idempotency-Key` sama dikirim ulang dengan payload **identik**, kembalikan `200` dengan nota stok masuk yang sudah tersimpan tanpa menambah stok dua kali.
  - Jika `Idempotency-Key` sama dikirim ulang dengan payload **berbeda**, tolak dengan `409 IDEMPOTENCY_CONFLICT`.
- **Request (Multi-Item Nota):**
```json
{
  "supplier_id": "uuid-supplier",
  "reference_no": "SJ-2026-1102",
  "notes": "Restok rutin Desember",
  "received_at": "2026-12-22T09:00:00Z",
  "items": [
    {
      "catalog_item_id": "uuid-oli",
      "quantity": 20,
      "unit_cost": 60000
    },
    {
      "catalog_item_id": "uuid-filter",
      "quantity": 10,
      "unit_cost": 28000
    }
  ]
}
```
- **Aturan Bisnis & Moving Weighted Average:**
  - `supplier_id` bersifat opsional / nullable (`null` atau tidak dikirim = `"Tanpa Supplier"`, sehingga `supplier_id` dan `supplier_name` disimpan sebagai `null`). Jika `supplier_id` diisi, wajib merujuk ke baris `suppliers` yang ditemukan dan berstatus `is_active = true`; backend otomatis menyalin `suppliers.name` ke snapshot `stock_in_receipts.supplier_name`. Bila `supplier_id` tidak ditemukan atau berstatus nonaktif, tolak dengan `400 VALIDATION_ERROR` (`details: [{ field: "supplier_id" }]`).
  - `items` wajib berisi minimal 1 baris (`>= 1`) dan tidak boleh memiliki `catalog_item_id` duplikat dalam satu nota.
  - Setiap baris: `catalog_item_id` wajib merujuk ke item `type = 'part'`, `quantity` integer `> 0`, dan `unit_cost` opsional (integer `>= 0` atau `null`).
  - Field lama `update_cost_price` **dihapus**; pembaruan `cost_price` katalog berjalan otomatis melalui **moving weighted average** di dalam transaksi DB (`FOR UPDATE`):
    - `HPP_baru = round(((stok_lama * HPP_lama) + (qty_masuk * harga_beli_baru)) / (stok_lama + qty_masuk))`
    - Jika `stok_lama <= 0` atau `HPP_lama IS NULL` → `HPP_baru = harga_beli_baru`.
    - Jika `harga_beli_baru IS NULL` → `cost_price` katalog tidak berubah (`new_cost_price = previous_cost_price`).
  - Eksekusi bersifat **atomik penuh**: apabila 1 baris invalid (`catalog_item_id` tidak ditemukan, bertipe `service`, duplikat, atau `quantity <= 0`), seluruh nota di-rollback.
- **Response `201`:** Objek nota stok masuk lengkap (struktur sama seperti `GET /api/v1/stock-ins/:id`) untuk nota baru.
- **Response `200`:** Objek nota stok masuk lama saat replay `Idempotency-Key` dengan payload identik (stok tidak bertambah lagi).
- **Errors:** `400 VALIDATION_ERROR` (`supplier_id` tidak valid/nonaktif, daftar `items` kosong, duplikat `catalog_item_id`, `catalog_item_id` tidak ditemukan, item bukan `part`, `quantity <= 0`, atau `Idempotency-Key` > 64 karakter — menyertakan `details[].field`, mis. `supplier_id` atau `items[1].catalog_item_id`), `409 IDEMPOTENCY_CONFLICT` (`Idempotency-Key` sama dengan payload berbeda).

---

## 5. Modul `crm` (Pelanggan, Kendaraan & Riwayat Pengerjaan)

### `GET /api/v1/customers`
- **Auth:** `owner`, `kasir`
- **Query:** `q` (mencocokkan **nama pelanggan**, **no. HP**, maupun **plat nomor kendaraan** miliknya), `is_active`, `page`, `limit`
- **Response `200`:** Paginated list pelanggan beserta ringkasan `vehicles: [{ id, plate_number, brand, model }]` dan `transaction_count` (hanya menghitung transaksi berstatus `completed`, mengecualikan `voided`).

### `GET /api/v1/customers/:id`
- **Auth:** `owner`, `kasir`
- **Response `200`:** Detail pelanggan lengkap beserta array `vehicles` penuh (`plate_number`, `plate_normalized`, `brand`, `model`, `year`, `color`, `last_odometer_km`, `notes`).

### `POST /api/v1/customers`
- **Auth:** `owner`, `kasir`
- **Request:** (mendukung opsional `initial_vehicle` agar kasir bisa daftar cepat dalam 1 request)
```json
{
  "name": "Andi Pratama",
  "phone": "0812-9988-7766",
  "notes": "Pelanggan tetap",
  "initial_vehicle": {
    "plate_number": "B 1234 ABC",
    "brand": "Toyota",
    "model": "Avanza G",
    "year": 2021,
    "color": "Hitam",
    "last_odometer_km": 45000
  }
}
```
- **Response `201`:** Data pelanggan + `vehicles` (jika `initial_vehicle` disertakan).
- **Errors:** `409 DUPLICATE_PLATE` jika plat nomor pada `initial_vehicle` sudah terdaftar.

### `PATCH /api/v1/customers/:id`
- **Auth:** `owner`, `kasir`
- **Request (parsial):** `{ "name": "...", "phone": "...", "notes": "...", "is_active": true }`
- **Response `200`:** Data pelanggan terbaru.

### `GET /api/v1/vehicles`
- **Auth:** `owner`, `kasir`
- **Query:** `q` (pencarian cepat **plat nomor** dengan/tanpa spasi, merk/model, nama pelanggan, atau no. HP), `customer_id`, `page`, `limit`
- **Response `200`:**
```json
{
  "data": [
    {
      "id": "uuid",
      "customer_id": "uuid",
      "customer_name": "Andi Pratama",
      "customer_phone": "0812-9988-7766",
      "plate_number": "B 1234 ABC",
      "plate_normalized": "B1234ABC",
      "brand": "Toyota",
      "model": "Avanza G",
      "year": 2021,
      "color": "Hitam",
      "last_odometer_km": 45200
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "total_pages": 1 }
}
```

### `GET /api/v1/vehicles/:id`
- **Auth:** `owner`, `kasir`
- **Response `200`:** Detail kendaraan beserta ringkasan `customer`.

### `POST /api/v1/vehicles`
- **Auth:** `owner`, `kasir`
- **Request:**
```json
{
  "customer_id": "uuid",
  "plate_number": "b 5678 xyz",
  "brand": "Honda",
  "model": "Brio Satya",
  "year": 2022,
  "color": "Putih",
  "last_odometer_km": 22000,
  "notes": "Ganti oli tiap 5.000 km"
}
```
- **Response `201`:** Kendaraan baru (`plate_number: "B 5678 XYZ"`, `plate_normalized: "B5678XYZ"`).
- **Errors:** `409 DUPLICATE_PLATE`, `400 VALIDATION_ERROR` (`details: [{ field: "customer_id" }]` bila `customer_id` tidak ditemukan).

### `PATCH /api/v1/vehicles/:id`
- **Auth:** `owner`, `kasir`
- **Request (parsial):** `plate_number`, `brand`, `model`, `year`, `color`, `last_odometer_km`, `notes`, `is_active`.
- **Response `200`:** Kendaraan terbaru. **Errors:** `409 DUPLICATE_PLATE`.

### `GET /api/v1/vehicles/:id/history`
- **Auth:** `owner`, `kasir`
- **Deskripsi:** Endpoint kunci untuk menampilkan **riwayat transaksi & pengerjaan lengkap per kendaraan**. Nilai `summary` (`total_visits`, `total_spent`, `last_visit_at`) **hanya menghitung transaksi berstatus `completed`** (mengecualikan `voided`), sedangkan daftar `transactions` menyertakan transaksi `voided` secara default (`include_voided=true`) agar jejak audit tetap terlihat.
- **Query:** `page`, `limit`, `include_voided` (`true` default | `false`)
- **Response `200`:**
```json
{
  "data": {
    "vehicle": {
      "id": "uuid",
      "plate_number": "B 1234 ABC",
      "brand": "Toyota",
      "model": "Avanza G",
      "year": 2021,
      "color": "Hitam",
      "last_odometer_km": 50150,
      "customer": {
        "id": "uuid",
        "name": "Andi Pratama",
        "phone": "0812-9988-7766"
      }
    },
    "summary": {
      "total_visits": 3,
      "total_spent": 1450000,
      "last_visit_at": "2026-12-20T07:30:00.000Z"
    },
    "transactions": [
      {
        "id": "uuid",
        "invoice_number": "INV-20261220-0004",
        "transacted_at": "2026-12-20T07:30:00.000Z",
        "odometer_km": 50150,
        "status": "completed",
        "payment_method": "qris",
        "total_amount": 485000,
        "notes": "Ganti oli mesin + cek rem depan, kampas rem masih tebal 60%.",
        "void_reason": null,
        "items": [
          {
            "item_type": "service",
            "item_name": "Jasa Ganti Oli & Cek Rem",
            "item_unit": "jasa",
            "quantity": 1,
            "unit_price": 100000,
            "line_total": 100000
          },
          {
            "item_type": "part",
            "item_name": "Oli Mesin 10W-40 1L",
            "item_unit": "liter",
            "quantity": 4,
            "unit_price": 85000,
            "line_total": 340000
          },
          {
            "item_type": "part",
            "item_name": "Filter Oli Avanza/Xenia",
            "item_unit": "pcs",
            "quantity": 1,
            "unit_price": 45000,
            "line_total": 45000
          }
        ]
      }
    ]
  },
  "meta": { "page": 1, "limit": 20, "total": 3, "total_pages": 1 }
}
```

---

## 6. Modul `pos` (Transaksi & Void)

### `GET /api/v1/transactions`
- **Auth:** `owner`, `kasir`
- **Query:** `from`, `to`, `payment_method` (`cash|qris|transfer|card`), `status` (`completed|voided`), `customer_id`, `vehicle_id`, `q` (invoice / plat nomor / nama pelanggan), `page`, `limit`
- **Response `200`:** Paginated list transaksi ringkas (beserta info pelanggan, plat nomor, nama kasir, jumlah item).

### `GET /api/v1/transactions/:id`
- **Auth:** `owner`, `kasir`
- **Response `200`:** Detail lengkap transaksi + `items[]` + `customer` + `vehicle` + `cashier` + `workshop` (dari `settings`) siap untuk render/cetak nota.

### `POST /api/v1/transactions`
- **Auth:** `owner`, `kasir`
- **Headers Opsional:** `Idempotency-Key: <uuid>`
  - Backend menyimpan SHA-256 canonical JSON payload pada `idempotency_payload_hash`.
  - Jika `Idempotency-Key` sama dikirim ulang dengan payload **identik**, kembalikan `200` dengan transaksi yang sudah tersimpan tanpa memotong stok dua kali.
  - Jika `Idempotency-Key` sama dikirim ulang dengan payload **berbeda**, tolak dengan `409 IDEMPOTENCY_CONFLICT`.
- **Request:**
```json
{
  "customer_id": "uuid",
  "vehicle_id": "uuid",
  "odometer_km": 50150,
  "discount_amount": 0,
  "payment_method": "cash",
  "paid_amount": 500000,
  "notes": "Ganti oli + cek rem",
  "items": [
    { "catalog_item_id": "uuid-service", "quantity": 1 },
    { "catalog_item_id": "uuid-oli", "quantity": 4, "notes": "10W-40" }
  ]
}
```
- **Aturan:**
  - `customer_id` dan `vehicle_id` opsional (walk-in). Jika `vehicle_id` dikirim tanpa `customer_id`, backend otomatis mengisi `customer_id` dari pemilik kendaraan. Jika **keduanya** dikirim dan `customer_id !== vehicle.customer_id`, backend **menolak dengan `400 VALIDATION_ERROR`** (`details: [{ field: "customer_id" }]`).
  - Jika `customer_id`, `vehicle_id`, atau `catalog_item_id` tidak ditemukan, kembalikan `400 VALIDATION_ERROR` dengan `details[].field`.
  - **Pembulatan Tunai Rupiah:** khusus `payment_method = cash`, server membulatkan total ke `cash_rounding_unit` (`100` default / `500` / `1000`) dengan mode `nearest` (default, half-up) / `down` / `up` bila `cash_rounding_enabled = true`. Selisih disimpan eksplisit di `rounding_adjustment` (`total_bayar = total_amount + rounding_adjustment`, `change_amount = paid_amount - (total_amount + rounding_adjustment)`), serta **tidak mengubah** `total_amount`, pajak, atau omzet. Non-tunai selalu eksak Rp1 (`rounding_adjustment = 0`).
  - `paid_amount` wajib untuk `cash` dan harus `>= total_amount + rounding_adjustment`; untuk `qris|transfer|card`, backend otomatis menetapkan `paid_amount = total_amount` dan `change_amount = 0`.
- **Response `201`:** Objek transaksi lengkap (sama seperti `GET /api/v1/transactions/:id`) siap langsung dicetak sebagai nota.
- **Errors:** `400 VALIDATION_ERROR`, `409 INSUFFICIENT_STOCK`, `409 IDEMPOTENCY_CONFLICT`, `422 INVALID_PAYMENT_AMOUNT`.

### `POST /api/v1/transactions/:id/void`
- **Auth:** `owner`, `kasir`
- **Request:**
```json
{
  "void_reason": "Salah input jumlah liter oli, dibuatkan nota pengganti"
}
```
- **Response `200`:**
```json
{
  "data": {
    "id": "uuid",
    "invoice_number": "INV-20261220-0004",
    "status": "voided",
    "void_reason": "Salah input jumlah liter oli, dibuatkan nota pengganti",
    "voided_at": "2026-12-20T08:05:00.000Z",
    "restocked_items_count": 2
  }
}
```
- **Errors:** `400 VALIDATION_ERROR` (alasan < 3 karakter), `404 NOT_FOUND`, `409 ALREADY_VOIDED`.

---

## 7. Modul `reports` (Dashboard & Laporan Penjualan / Laba)

### `GET /api/v1/reports/dashboard`
- **Auth:** `owner`
- **Query:** `date` (opsional `YYYY-MM-DD`, default hari ini WIB)
- **Response `200`:**
```json
{
  "data": {
    "today_revenue": 2450000,
    "today_transactions_count": 7,
    "today_estimated_gross_profit": 980000,
    "low_stock_count": 3,
    "low_stock_items": [
      { "id": "uuid", "name": "Oli Mesin 10W-40 1L", "stock_qty": 4, "min_stock": 5, "unit": "liter" }
    ],
    "recent_transactions": [
      {
        "id": "uuid",
        "invoice_number": "INV-20261222-0007",
        "plate_number": "B 1234 ABC",
        "customer_name": "Andi Pratama",
        "total_amount": 485000,
        "payment_method": "qris",
        "status": "completed",
        "transacted_at": "2026-12-22T09:15:00.000Z"
      }
    ]
  }
}
```

### `GET /api/v1/reports/sales`
- **Auth:** `owner`
- **Query:** `from` (`YYYY-MM-DD`, wajib), `to` (`YYYY-MM-DD`, wajib). Rentang bersifat **inklusif dalam zona waktu `Asia/Jakarta` (WIB)**: `[from 00:00:00+07:00, to 23:59:59.999+07:00]`.
- **Rumus Finansial Terkunci (hanya transaksi `completed`):**
  - `total_revenue = total_subtotal - total_discount + total_tax`
  - `total_recorded_cogs = SUM(COALESCE(ti.unit_cost, 0) * ti.quantity)` (hanya baris dengan `unit_cost` tidak `NULL`)
  - `estimated_gross_profit = omzet bersih baris item yang memiliki HPP - total_recorded_cogs` — omzet item dengan `unit_cost IS NULL` **dikeluarkan** dari laba kotor (Opsi A) dan dilaporkan lewat `items_without_cost_count`; diskon dialokasikan proporsional terhadap baris item
  - `items_without_cost_count = COUNT(ti.id)` untuk baris item transaksi `completed` yang memiliki `unit_cost IS NULL`
  - `total_rounding_adjustment = SUM(transactions.rounding_adjustment)` untuk transaksi `completed` (pembulatan tunai tidak mengubah omzet/pajak)
  - `total_service_revenue` / `total_part_revenue` = total omzet seluruh item jasa/sparepart pada periode (pembanding `top_services`/`top_parts` yang dibatasi 5 item)
- **Response `200`:**
```json
{
  "data": {
    "period": { "from": "2026-12-01", "to": "2026-12-22", "timezone": "Asia/Jakarta" },
    "summary": {
      "total_subtotal": 49250000,
      "total_discount": 750000,
      "total_tax": 0,
      "total_revenue": 48500000,
      "completed_transactions": 112,
      "voided_transactions": 2,
      "average_ticket": 433035,
      "total_recorded_cogs": 21200000,
      "estimated_gross_profit": 27300000,
      "items_without_cost_count": 4,
      "total_rounding_adjustment": 0
    },
    "by_payment_method": [
      { "method": "cash", "transactions": 58, "total_amount": 22100000, "rounding_adjustment": 0 },
      { "method": "qris", "transactions": 34, "total_amount": 15400000 },
      { "method": "transfer", "transactions": 15, "total_amount": 8500000 },
      { "method": "card", "transactions": 5, "total_amount": 2500000 }
    ],
    "daily_trend": [
      { "date": "2026-12-21", "transactions": 6, "revenue": 2800000 },
      { "date": "2026-12-22", "transactions": 7, "revenue": 2450000 }
    ],
    "top_services": [
      { "catalog_item_id": "uuid", "name": "Servis Berkala Ringan", "quantity_sold": 45, "revenue": 9000000 }
    ],
    "top_parts": [
      { "catalog_item_id": "uuid", "name": "Oli Mesin 10W-40 1L", "quantity_sold": 160, "revenue": 13600000 }
    ],
    "total_service_revenue": 18500000,
    "total_part_revenue": 30000000
  }
}
```

### `GET /api/v1/reports/sales/export/xlsx`
- **Auth:** `owner` (izin `reports.view`)
- **Query:** `from`, `to` (`YYYY-MM-DD`, sama seperti laporan penjualan)
- **Response `200`:** `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`; header `Content-Disposition: attachment; filename="laporan-penjualan-<from>_<to>.xlsx"`; `Cache-Control: no-store`.
- **Isi berkas:** kop bengkel (nama, alamat, telepon), periode & waktu cetak WIB, ringkasan KPI, tabel-tabel dengan header `UPPERCASE` (metode pembayaran, tren harian, jasa terlaris, sparepart terlaris), *zebra striping*, format mata uang `"Rp" #,##0`, dan baris `TOTAL` tebal.
- **Error:** `400 VALIDATION_ERROR` (tanggal tidak valid / `from > to`), `401`, `403`.

### `GET /api/v1/reports/sales/export/pdf`
- **Auth:** `owner` (izin `reports.view`)
- **Query:** `from`, `to` (`YYYY-MM-DD`)
- **Response `200`:** `Content-Type: application/pdf`; header `Content-Disposition: attachment; filename="laporan-penjualan-<from>_<to>.pdf"`; `Cache-Control: no-store`.
- **Isi berkas:** A4 *print-ready* tanpa Chromium — kop bengkel, periode, KPI ringkas, tabel header `UPPERCASE`, *zebra striping*, format `Rp`, baris `TOTAL` tebal, *auto page-break* dengan header tabel berulang, footer `Halaman X dari Y`.
- **Error:** `400`, `401`, `403`.

> **Tidak ada endpoint ekspor CSV mentah.** Seluruh ekspor laporan memakai format siap pakai bisnis: Excel (`.xlsx`) dan PDF A4.

---

## 8. Modul `system` (Pengaturan Bengkel & Log Aktivitas)

### `GET /api/v1/settings`
- **Auth:** `owner`, `kasir` (dibutuhkan kasir untuk mencetak header/footer nota)
- **Response `200`:**
```json
{
  "data": {
    "workshop_name": "AutoPOS Bengkel Mobil",
    "workshop_address": "Jl. Raya Otomotif No. 12, Jakarta",
    "workshop_phone": "0812-0000-1111",
    "receipt_header": "Spesialis Servis & Sparepart Mobil",
    "receipt_footer": "Terima kasih atas kepercayaan Anda. Garansi jasa 7 hari.",
    "receipt_paper_size": "80mm",
    "tax_rate_percent": 0,
    "cash_rounding_enabled": true,
    "cash_rounding_unit": 100,
    "cash_rounding_mode": "nearest",
    "currency": "IDR"
  }
}
```

### `PATCH /api/v1/settings`
- **Auth:** `owner`
- **Request (parsial):** `workshop_name`, `workshop_address`, `workshop_phone`, `receipt_header`, `receipt_footer`, `receipt_paper_size` (`58mm` | `80mm`, default `80mm`), `tax_rate_percent` (bilangan bulat `0..100`), `cash_rounding_enabled` (`boolean`, default `true`), `cash_rounding_unit` (`100` | `500` | `1000`, default `100`), `cash_rounding_mode` (`nearest` | `down` | `up`, default `nearest`).
- **Response `200`:** Objek pengaturan terbaru.

### `GET /api/v1/audit-logs`
- **Auth:** permission `audit_logs.read` (label **Lihat Log Aktivitas**). Owner otomatis memiliki akses; Admin/role lain default mati dan hanya dapat diaktifkan lewat halaman **Role & Hak Akses**.
- **Query:** `page`, `limit`, `from`, `to`, `actor_id` (UUID pengguna), `module`, `entity_type`, `action`, `q`.
- **Batasan tanggal (`from`/`to`):** nilai tanggal-only `YYYY-MM-DD` ditafsirkan sebagai batas hari kalender **Asia/Jakarta (WIB)** — `from` inklusif mulai `00:00 WIB`, `to` inklusif sampai akhir hari (`< 00:00 WIB` hari berikutnya). Nilai timestamp ISO-8601 juga diterima. Tanggal tidak valid menghasilkan `400 VALIDATION_ERROR`.
- **`module` vs `entity_type`:** `module` memakai grup kanonik: `users` (Pengguna & Autentikasi), `roles`, `settings`, `customers`, `vehicles`, `catalog` (Katalog & Kategori, mencakup `catalog_item` dan `service_category`), `suppliers`, `stock_in`, `transactions`. `entity_type` menyaring nilai `entity_type` persis (`user`, `role`, `settings`, `customer`, `vehicle`, `catalog_item`, `service_category`, `supplier`, `stock_in_receipt`, `transaction`). Bila keduanya dikirim, `entity_type` dipakai.
- **Pencarian `q`:** mencari `summary` yang tersimpan (ringkasan Bahasa Indonesia), nama/username pelaku, `action`, `entity_type`, `entity_id`, serta metadata mentah tersimpan (termasuk nama entitas dan nomor nota).
- **Response `200`:**
```json
{
  "data": [
    {
      "id": "uuid",
      "action": "transaction.void",
      "entity_type": "transaction",
      "entity_id": "uuid",
      "module": "transactions",
      "summary": "Transaksi INV-20261230-0004 Dibatalkan. Alasan: Salah input kasir",
      "actor_id": "uuid",
      "actor_name": "Pemilik Bengkel",
      "actor_username": "owner",
      "actor_role": "Owner",
      "actor_role_code": "owner",
      "metadata": {
        "invoice_number": "INV-20261230-0004",
        "before": { "status": "completed" },
        "after": { "status": "voided" }
      },
      "ip_address": "127.0.0.1",
      "created_at": "2026-12-31T18:20:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "total_pages": 1 }
}
```
- **Catatan:** `summary` selalu Bahasa Indonesia; transaksi void memakai istilah **Dibatalkan** (bukan `Void`). `metadata` sudah disanitasi (tanpa password/hash/token/secret) dan memuat `before`/`after` untuk aksi kritis seperti `settings.update`, `transaction.void`, perubahan role/user, perubahan katalog/stok, dan `auth.change_password`.

### `GET /api/v1/audit-logs/actors`
- **Auth:** `audit_logs.read` (modul `audit_logs`).
- **Query:** `q` (opsional, cari nama/username pelaku) dan `limit` (`1..100`, default `50`). Dipakai untuk dropdown filter **Pengguna** yang searchable.
- **Response `200`:** `{ "data": [{ "id", "name", "username", "role_code", "role_name", "total" }] }`.

### `GET /api/v1/audit-logs/options`
- **Auth:** `audit_logs.read` (modul `audit_logs`).
- **Response `200`:** `{ "data": { "actors": [...], "modules": [{ "value", "label" }], "actions": [{ "value", "label" }] } }` — opsi filter siap pakai untuk frontend.
