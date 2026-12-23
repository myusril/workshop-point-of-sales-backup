# AutoPOS — Aplikasi Kasir & Back-Office Bengkel Mobil

AutoPOS adalah sistem Point of Sale (POS) dan back-office untuk bengkel mobil (single-tenant, white-label): pelanggan & kendaraan (1→N) dengan riwayat pengerjaan per kendaraan, katalog jasa & sparepart, stok masuk, transaksi POS dengan pembayaran manual, void, cetak nota, serta laporan penjualan & estimasi laba kotor.

## Struktur Repositori

| Path | Isi |
| --- | --- |
| `api/` | Backend REST API — Hono + TypeScript + Zod + Drizzle ORM + PostgreSQL |
| `docs/` | SSOT produk: `prd.md`, `app-flow.md`, `db-schema.md`, `api-contract.md`, `design-preview/` |
| `DESIGN.md` | Panduan desain UI untuk Web Back-Office & Mobile POS |
| `docker-compose.yml` | PostgreSQL 16 + Hono API untuk local dev/demo |

Web Back-Office (`web/`) dan Mobile POS (`mobile/`) dikerjakan pada wave berikutnya.

## Menjalankan Cepat (Docker Compose)

```bash
cp .env.example .env
docker compose up -d --build
```

- API: `http://localhost:3001/api/v1/health`
- OpenAPI JSON: `http://localhost:3001/openapi.json`
- PostgreSQL: `localhost:5432` (kredensial default `autopos` / `autopos`, database `autopos`)

Container API menjalankan migrasi Drizzle otomatis saat start. Pada mode development/demo, seed demo idempotent ikut dijalankan kecuali `SEED_DEMO=false`.

### Akun Seed Demo

| Peran | Username | Password |
| --- | --- | --- |
| Owner | `owner` | `owner12345` |
| Kasir | `kasir1` | `kasir12345` |

> Seed demo ditolak saat `NODE_ENV=production` kecuali `ALLOW_DEMO_SEED=true` di-set secara eksplisit. Untuk produksi, set `SEED_DEMO=false` dan ganti `JWT_SECRET` serta kredensial PostgreSQL.

## Menjalankan API Tanpa Docker

Prasyarat: Node.js 22+, pnpm 12+, PostgreSQL 16+.

```bash
cd api
cp .env.example .env
pnpm install
pnpm db:migrate
pnpm db:seed      # opsional — hanya untuk dev/demo
pnpm dev
```

Verifikasi:

```bash
cd api
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Detail arsitektur, autentikasi, RBAC, idempotency, dan rumus laporan ada di `api/README.md`.

## Dokumentasi

- `docs/prd.md` — ruang lingkup MVP dan acceptance criteria
- `docs/app-flow.md` — alur layar Web & Mobile
- `docs/db-schema.md` — skema PostgreSQL & aturan transaksional
- `docs/api-contract.md` — kontrak REST API `/api/v1`
