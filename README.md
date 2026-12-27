# AutoPOS — Aplikasi Kasir & Back-Office Bengkel Mobil

AutoPOS adalah sistem Point of Sale (POS) dan back-office untuk bengkel mobil (single-tenant, white-label): pelanggan & kendaraan (1→N) dengan riwayat pengerjaan per kendaraan, katalog jasa & sparepart, stok masuk, transaksi POS dengan pembayaran manual, void, cetak nota, serta laporan penjualan & estimasi laba kotor.

## Struktur Repositori

| Path | Isi |
| --- | --- |
| `api/` | Backend REST API — Hono + TypeScript + Zod + Drizzle ORM + PostgreSQL |
| `web/` | Web Back-Office — Next.js (App Router) + shadcn/ui + TanStack Query/Table |
| `mobile/` | Mobile POS — Expo (React Native) + TanStack Query + printer thermal ESC/POS |
| `docs/` | SSOT produk: `prd.md`, `app-flow.md`, `db-schema.md`, `api-contract.md`, `design-preview/` |
| `DESIGN.md` | Panduan desain UI untuk Web Back-Office & Mobile POS |
| `docker-compose.yml` | PostgreSQL 16 + Hono API untuk local dev/demo |

## Menjalankan Mobile POS (`mobile/`)

Prasyarat: Node.js 22+ dan pnpm 12+. Mode default memakai data demo lokal (`EXPO_PUBLIC_API_MODE=mock`).

```bash
cd mobile
cp .env.example .env   # opsional — ubah ke EXPO_PUBLIC_API_MODE=live untuk backend Hono
pnpm install
pnpm start             # Expo Dev Server (bisa dibuka di Expo Go)
pnpm typecheck
pnpm lint
pnpm test
```

- Akun demo mode mock: `rina.kasir` / `kasir2026` (Kasir) atau `andi.owner` / `owner2026` (Owner).
- Printer thermal Bluetooth ESC/POS 58mm/80mm memakai `react-native-bluetooth-classic` (ter-autolink) + config plugin `mobile/plugins/withBluetoothClassic.js` (izin Android 12+ `BLUETOOTH_SCAN`/`BLUETOOTH_CONNECT`, izin & protokol MFi iOS). Di Expo Go/Jest modul native tidak tersedia sehingga otomatis memakai transport simulasi yang aman.
- Mode live membaca `EXPO_PUBLIC_API_URL` (default `http://localhost:3001/api/v1`).

### Development Build Native (Bluetooth Thermal Nyata)

Expo Go tidak dapat memuat modul Bluetooth native. Untuk pairing & cetak ke printer thermal nyata, buat development build:

```bash
cd mobile
npx expo prebuild --clean
npx expo run:android          # atau: npx expo run:ios
# alternatif cloud: npx eas-cli build --profile development --platform android
```

- `expo-dev-client` dan profil `development` di `mobile/eas.json` sudah disiapkan.
- `newArchEnabled: false` di `app.json` dipilih agar bridge native `react-native-bluetooth-classic` kompatibel dengan Expo 54 / RN 0.81.
- iOS Bluetooth Classic membutuhkan protokol MFi sesuai printer (default Epson ESC/P, Star, Zebra dapat disesuaikan di `plugins/withBluetoothClassic.js`).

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
