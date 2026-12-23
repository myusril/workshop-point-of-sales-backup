# AutoPOS API (`api/`)

Backend REST API AutoPOS: **Hono** + **TypeScript strict** + **Zod** (`@hono/zod-openapi`) + **Drizzle ORM** + **PostgreSQL 16**.

- Base URL: `/api/v1`
- OpenAPI JSON: `GET /openapi.json`
- Tipe routes Hono RPC: `AppType` diekspor dari `src/app.ts`
- Semua uang disimpan sebagai integer Rupiah (IDR); waktu disimpan UTC dan dilaporkan dalam `Asia/Jakarta` (WIB)

## Struktur Modul (Microservices-Ready Modular Monolith)

```text
src/
  modules/
    auth/      users, refresh_tokens — login, rotasi refresh, RBAC owner/kasir
    crm/       customers, vehicles — 1→N kendaraan, pencarian cepat, riwayat
    catalog/   service_categories, catalog_items, stock_in_entries
    pos/       transactions, transaction_items — checkout, idempotency, void
    reports/   dashboard & laporan penjualan/laba (komposisi pos + catalog)
    system/    settings, audit_logs
    health/    health check publik
  middleware/  autentikasi JWT, RBAC, request logging
  lib/         error envelope, token, password, rate limit, waktu WIB, plat/HP
  db/          koneksi Drizzle, enum, skema agregat, runner migrasi
```

Aturan batas modul: repository hanya menyentuh tabel milik modulnya. Akses lintas modul (mis. POS membaca katalog/kendaraan, laporan membaca POS) melalui service interface eksplisit. Foreign key tetap ditegakkan di PostgreSQL.

## Variabel Lingkungan

Lihat `.env.example`. Pada `NODE_ENV=production`, `JWT_SECRET` wajib berupa nilai acak unik (bukan placeholder `change-me...`/`dev-only...`), dan `COOKIE_SECURE` otomatis `true` bila tidak di-set.

Variabel penting:

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | `postgres://autopos:autopos@localhost:5432/autopos` | Koneksi PostgreSQL |
| `JWT_SECRET` | — (wajib ≥32 karakter di produksi) | Kunci HS256 access token |
| `ACCESS_TOKEN_TTL_SECONDS` | `900` | Umur access token (15 menit) |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Umur refresh token (disimpan sebagai hash SHA-256) |
| `CORS_ORIGINS` | `http://localhost:3000` | Daftar origin dipisah koma; `*` untuk semua |
| `COOKIE_SECURE` | `true` di production | Atribut `Secure` cookie refresh web |
| `TRUST_PROXY` | `false` | Percayai `X-Forwarded-For`/`X-Real-IP` hanya bila API di belakang reverse proxy tepercaya; default memakai IP socket |
| `TRUST_PROXY_HOPS` | `1` | Jumlah hop proxy tepercaya; entri `X-Forwarded-For` diambil dari kanan |
| `RATE_LIMIT_MAX_ATTEMPTS` / `RATE_LIMIT_WINDOW_MINUTES` | `10` / `15` | Rate limit login gagal per IP + username |

## Autentikasi & Sesi Web vs Mobile

- `POST /api/v1/auth/login` mengembalikan `access_token` (JWT HS256, 15 menit), `refresh_token` (opaque `rt_...`), `expires_in`, dan `user` sesuai `docs/api-contract.md`.
- **Web Back-Office:** kirim body `client: "web"` atau header `X-Client-Type: web` saat login/refresh. API juga men-set cookie `refresh_token` dengan atribut `HttpOnly; Secure (production); SameSite=Lax; Path=/api/v1/auth`. Endpoint `POST /api/v1/auth/refresh` dan `/auth/logout` menerima token dari body **atau** cookie, dan `logout` menghapus cookie. Web menyimpan `access_token` di memori dan mengabaikan `refresh_token` di body.
- **Mobile POS:** tidak mengirim `client: web`; simpan `access_token` + `refresh_token` di `expo-secure-store` dan kirim `refresh_token` di body saat refresh/logout.
- Refresh token selalu dirotasi: token lama dicabut secara atomik; replay token lama/logout ditolak `401`.
- Akun nonaktif (`is_active=false`) ditolak saat login, refresh, dan pemakaian access token (status user dicek ulang per request).
- Rate limit login: 10 percobaan gagal per 15 menit per kombinasi IP + username → `429 RATE_LIMITED`.

## RBAC

| Kapabilitas | owner | kasir |
| --- | :---: | :---: |
| Auth (login/refresh/logout/me), settings GET | Ya | Ya |
| Pelanggan, kendaraan, riwayat kendaraan | Ya | Ya |
| Transaksi POS, lihat transaksi, void | Ya | Ya |
| Katalog: baca | Ya | Ya (hanya item aktif; `cost_price` selalu `null`; detail item nonaktif → `404`) |
| Katalog & kategori: tulis, status | Ya | Tidak (`403`) |
| Stok masuk: baca & catat | Ya | Tidak (`403`) |
| Laporan dashboard & penjualan | Ya | Tidak (`403`) |
| Pengguna (`/users`) & settings PATCH | Ya | Tidak (`403`) |

Owner tidak dapat menonaktifkan atau menurunkan peran akun miliknya sendiri (`400 VALIDATION_ERROR`, `details[].field` = `is_active` / `role`).

## Catatan Perilaku Penting

- **Error envelope** seragam: `{ "error": { "code", "message", "details?" } }` sesuai daftar kode di `docs/api-contract.md`.
- **Normalisasi plat nomor:** `plate_number` tampilan rapi uppercase (mis. `B 1234 ABC`), `plate_normalized` alfanumerik uppercase unik (`B1234ABC`). Duplikat → `409 DUPLICATE_PLATE`.
- **Pencarian cepat:** `q` pada pelanggan/kendaraan/transaksi memakai `pg_trgm` GIN index untuk nama, HP ternormalisasi, dan plat nomor (dengan/tanpa spasi).
- **Stok masuk:** hanya untuk item `type=part`; atomik (`FOR UPDATE` pada `catalog_items`), menambah `stock_qty`, opsional memperbarui `cost_price` jika `update_cost_price=true`, menulis `stock_in_entries` dan `audit_logs`.
- **Checkout POS (`POST /transactions`):**
  - `Idempotency-Key` opsional (maks. 64 karakter). Hash SHA-256 dari canonical JSON payload disimpan di `transactions.idempotency_payload_hash`. Replay identik → `200` transaksi lama tanpa potong stok; payload berbeda → `409 IDEMPOTENCY_CONFLICT`.
  - `vehicle_id` tanpa `customer_id` → `customer_id` diisi otomatis dari pemilik kendaraan. `customer_id` yang berbeda dari pemilik `vehicle_id` → `400 VALIDATION_ERROR` (`details[].field = "customer_id"`), tanpa silent override.
  - Item dikunci berurutan ascending dengan `FOR UPDATE` di dalam satu transaksi database. Validasi item aktif, stok sparepart, dan seluruh item sebelum potong stok; stok kurang → `409 INSUFFICIENT_STOCK` dengan `details` (`item_id`, `item_name`, `requested`, `available`) dan seluruh perubahan di-rollback.
  - Snapshot `item_name`, `item_type`, `item_unit`, `unit_price`, `unit_cost` disimpan di `transaction_items`.
  - `subtotal = Σ line_total`; `discount_amount` harus `0..subtotal`; `tax_amount = round((subtotal - discount) * tax_rate_percent / 100)` dari `settings`; `total_amount = subtotal - discount + tax`.
  - `cash`: `paid_amount` wajib dan `>= total` (kurang → `422 INVALID_PAYMENT_AMOUNT`), `change_amount = paid - total`. `qris|transfer|card`: `paid_amount = total`, `change_amount = 0`.
  - Nomor nota `INV-YYYYMMDD-XXXX` (tanggal WIB), dibangkitkan serial dalam transaksi dengan lock baris `settings` agar aman konkurensi.
  - Bila `vehicle_id` + `odometer_km` dikirim, `vehicles.last_odometer_km = GREATEST(old, odometer_km)`.
- **Void (`POST /transactions/:id/void`):** alasan minimal 3 karakter; mengunci transaksi (`FOR UPDATE`), mengembalikan stok item `part`, menulis `audit_logs` (`transaction.void`), mengembalikan `restocked_items_count`. Void kedua → `409 ALREADY_VOIDED`.
- **Riwayat kendaraan (`GET /vehicles/:id/history`):** `summary` (`total_visits`, `total_spent`, `last_visit_at`) hanya menghitung transaksi `completed`; daftar `transactions` menyertakan `voided` secara default (`include_voided=true`).
- **Laporan penjualan (`GET /reports/sales?from=YYYY-MM-DD&to=YYYY-MM-DD`):** rentang inklusif WIB `[from 00:00:00+07:00, to 23:59:59.999+07:00]` (implementasi `>= start`, `< next day start`). Hanya transaksi `completed` untuk omzet/laba; `voided_transactions` dihitung terpisah. Rumus terkunci:
  - `total_revenue = total_subtotal - total_discount + total_tax`
  - `total_recorded_cogs = SUM(COALESCE(unit_cost, 0) * quantity)`
  - `estimated_gross_profit = (total_subtotal - total_discount) - total_recorded_cogs` (pajak tidak dihitung laba; diskon tidak dikurangkan dua kali)
  - `items_without_cost_count = COUNT(item)` dengan `unit_cost IS NULL`
  - `average_ticket = FLOOR(total_revenue / completed_transactions)` (0 bila tidak ada transaksi)
- **Audit log:** aksi sensitif (`transaction.create`, `transaction.void`, `stock_in.create`, `settings.update`, pengguna, katalog, pelanggan/kendaraan) dicatat di `audit_logs`. Untuk `transaction.create`, `transaction.void`, dan `stock_in.create`, entri audit ditulis di dalam transaksi database yang sama dengan perubahan datanya; mutasi lain (settings, pengguna, katalog, pelanggan/kendaraan) menulis audit setelah perubahan tersimpan.
- **Structured logging:** logger JSON menulis method/path/status/duration/request_id; kunci sensitif (`password`, `token`, `authorization`, `cookie`, dll.) diredaksi. Body request tidak pernah dilog.

## Perintah

```bash
pnpm dev            # tsx watch src/index.ts
pnpm build          # tsup → dist/
pnpm start          # node dist/index.js
pnpm typecheck      # tsc --noEmit
pnpm lint           # eslint .
pnpm test           # vitest run (integration test dengan PostgreSQL embedded)
pnpm db:generate    # drizzle-kit generate
pnpm db:migrate     # jalankan migrasi dari ./drizzle
pnpm db:seed        # seed demo idempotent (dev/demo saja)
```

Test integrasi memakai `embedded-postgres` (PostgreSQL asli, sementara, tanpa Docker) di `tests/` dan mencakup health/auth/RBAC, rotasi refresh token, rate limit, normalisasi plat/HP, pencarian CRM, stok masuk atomik, validasi checkout, rollback stok, idempotency, void + restore stok, serta rumus dan batas hari WIB laporan.

## Migrasi & Seed

- SQL migrasi: `drizzle/0000_*.sql` (termasuk `CREATE EXTENSION IF NOT EXISTS pg_trgm`, GIN trigram index, CHECK constraint, dan baris singleton `settings`).
- `pnpm db:migrate` atau `node dist/db/migrate.js` (dipakai entrypoint Docker).
- Seed demo idempotent: membuat owner + kasir, pelanggan + kendaraan multi-plat, kategori/jasa/sparepart, stok masuk, dan transaksi contoh hari ini. Aman dijalankan ulang tanpa duplikasi stok/transaksi. Di production seed menolak berjalan kecuali `ALLOW_DEMO_SEED=true`.
