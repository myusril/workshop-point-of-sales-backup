# AutoPOS — Web Back-Office

Next.js (App Router) + Tailwind + shadcn/ui untuk back-office **AutoPOS** (bengkel mobil). Frontend-First: seluruh layar berjalan dengan **mock adapter** yang mengikuti `docs/api-contract.md`, dan dapat diarahkan ke API Hono melalui env.

## Menjalankan

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

Akun demo (mode mock):

- Owner/Admin: `andi.owner` / `owner2026`
- Kasir: `rina.kasir` / `kasir2026`

## Skrip

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Mode Data

| Env | Nilai | Keterangan |
| --- | --- | --- |
| `NEXT_PUBLIC_API_MODE` | `mock` (default) / `live` | `mock` memakai data demo in-memory; `live` memanggil API Hono. |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8787/api/v1` | Base URL API untuk mode `live`. |

Mock adapter berada di `src/lib/api/mock-adapter.ts` dan seed konsisten di `src/lib/api/mock-db.ts`. Tanggal demo terkunci di `2026-12-22` (WIB) agar seluruh layar, laporan, dan riwayat kendaraan konsisten.

## Struktur Singkat

- `src/app/` — route App Router: login, dashboard, pelanggan & kendaraan, katalog, stok masuk, riwayat transaksi, laporan, akun, pengaturan.
- `src/components/ui/` — primitif shadcn/ui (Radix) dengan token `DESIGN.md`.
- `src/components/` — `DataTable` (TanStack Table), dialog form, badge semantik, nota cetak.
- `src/lib/api/` — tipe kontrak, mock adapter, live adapter, hook TanStack Query.
- `src/lib/auth/` — sesi & RBAC (`owner` / `kasir`).

## RBAC

- `owner`: akses penuh seluruh menu.
- `kasir`: hanya Pelanggan & Kendaraan dan Riwayat Transaksi; rute owner-only dialihkan ke `/customers`, dan `cost_price` selalu `null` dari adapter.

## Catatan Desain

- Token warna light/dark ada di `src/app/globals.css` sesuai `DESIGN.md`.
- Tanpa SPK/Work Order, tanpa tombol "Simpan draft".
- Cetak nota memakai `@media print` (komponen `Receipt`) dan dapat dipicu dari detail transaksi atau `?print=1`.
