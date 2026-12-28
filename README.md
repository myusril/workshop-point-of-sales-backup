# AutoPOS — Aplikasi Kasir & Back-Office Bengkel Mobil

AutoPOS adalah sistem Point of Sale (POS) dan back-office untuk bengkel mobil (single-tenant, white-label): pelanggan & kendaraan (1→N) dengan riwayat pengerjaan per kendaraan, katalog jasa & sparepart, stok masuk, transaksi POS dengan pembayaran manual, void, cetak nota, serta laporan penjualan & estimasi laba kotor.

## Struktur Repositori

| Path | Isi |
| --- | --- |
| `api/` | Backend REST API — Hono + TypeScript + Zod + Drizzle ORM + PostgreSQL |
| `web/` | Web Back-Office — Next.js (App Router) + shadcn/ui + TanStack Query/Table |
| `mobile/` | Mobile POS — Expo (React Native) + gluestack-ui + TanStack Query + printer thermal ESC/POS |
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
- Printer thermal Bluetooth ESC/POS 58mm/80mm memakai `@ricka7x/expo-thermal-printer` (modul Expo resmi, ter-autolink via `expo-modules-core`, config plugin resmi di `app.json`). Android memakai Bluetooth Classic SPP untuk printer yang sudah di-pair; iOS memakai BLE. Di Expo Go/Jest modul native tidak tersedia sehingga otomatis memakai transport simulasi yang aman.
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
- Arsitektur baru (New Architecture) aktif secara default di Expo 54 / RN 0.81 — tidak ada lagi flag `newArchEnabled: false`.
- iOS hanya mendukung printer thermal yang mengekspos Bluetooth Low Energy (BLE) / dual-mode; printer Classic-only tetap berfungsi di Android. Deployment target iOS dinaikkan ke **16.4** lewat `expo-build-properties` agar sesuai podspec `@ricka7x/expo-thermal-printer` (Expo 54 default 15.1).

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

## Backup & Restore Database (Lokal, Tanpa S3)

Skrip `scripts/backup-db.sh` menjalankan `pg_dump | gzip` ke direktori `./backups/` dengan **retensi otomatis 14 hari**. Tidak ada unggahan ke S3/cloud; salin arsip secara terpisah (*off-site*, mis. `rsync`/`scp` ke server atau NAS lain) agar memenuhi target pemulihan.

Prasyarat: `pg_dump` (paket `postgresql-client`) di host cron, **atau** mode container Docker (`BACKUP_DOCKER_CONTAINER`) bila PostgreSQL tidak di-expose ke host.

```bash
# 1) Host cron dengan URL yang dapat dijangkau dari host
DATABASE_URL="postgres://autopos:autopos@127.0.0.1:5432/autopos" ./scripts/backup-db.sh

# 2) Otomatis membaca .env repo; BACKUP_DATABASE_URL diprioritaskan bila ada
BACKUP_DATABASE_URL="postgres://autopos:password@127.0.0.1:5432/autopos" ./scripts/backup-db.sh

# 3) pg_dump berjalan di dalam container Docker Compose (port DB tidak perlu dibuka)
BACKUP_DOCKER_CONTAINER="$(docker compose ps -q postgres)" ./scripts/backup-db.sh

# Verifikasi cepat
bash -n scripts/backup-db.sh
gzip -t backups/autopos-*.sql.gz
```

Variabel opsional: `BACKUP_DIR` (default `./backups`), `BACKUP_RETENTION_DAYS` (default `14`), `BACKUP_PREFIX` (default `autopos`), `ENV_FILE` (default `.env` repo), serta `PGUSER`/`PGDATABASE` untuk mode container. File arsip dibuat dengan izin `600` dan direktori `700`.

### Contoh Cron Harian (02:00 WIB / 19:00 UTC)

Jadwalkan dari akun non-root (mis. user `deploy`) dan pastikan direktori log dapat ditulis:

```cron
# /etc/cron.d/autopos-backup — server memakai UTC: 19:00 UTC = 02:00 WIB
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
0 19 * * * deploy cd /opt/autopos && /usr/bin/flock -n /tmp/autopos-backup.lock ./scripts/backup-db.sh >> /var/log/autopos-backup.log 2>&1
```

Bila cron mendukung `CRON_TZ=Asia/Jakarta`, gunakan `0 2 * * *` dengan `CRON_TZ=Asia/Jakarta`. Tambahkan juga salinan *off-site* harian, contoh (jalankan setelah backup selesai, mis. `30 19 * * *`):

```cron
30 19 * * * deploy rsync -az /opt/autopos/backups/ backup@offsite-host:/srv/backup/autopos/ >> /var/log/autopos-backup.log 2>&1
```

### Panduan Restore Drill (Uji ke Database Kosong)

Uji restore secara berkala (minimal 1x per bulan/sebelum serah terima) ke database **kosong** agar prosedur terbukti berjalan.

```bash
# 1) Buat database kosong (contoh koneksi host; ganti kredensial sesuai .env produksi)
psql "postgres://autopos:PASSWORD@127.0.0.1:5432/postgres" -c "CREATE DATABASE autopos_restore;"
#    Alternatif Docker Compose:
#    docker compose exec postgres createdb -U autopos autopos_restore

# 2) Restore arsip terbaru ke database kosong, berhenti pada error pertama
gunzip -c backups/autopos-YYYYMMDD-HHMMSS.sql.gz \
  | psql "postgres://autopos:PASSWORD@127.0.0.1:5432/autopos_restore" -v ON_ERROR_STOP=1

# 3) Verifikasi jumlah data kunci (bandingkan dengan database produksi)
psql "postgres://autopos:PASSWORD@127.0.0.1:5432/autopos_restore" -c \
  "SELECT count(*) AS users FROM users; SELECT count(*) AS transactions FROM transactions; SELECT count(*) AS audit_logs FROM audit_logs;"
psql "postgres://autopos:PASSWORD@127.0.0.1:5432/autopos_restore" -c "SELECT workshop_name, tax_rate_percent FROM settings;"

# 4) Bersihkan database uji setelah verifikasi
psql "postgres://autopos:PASSWORD@127.0.0.1:5432/postgres" -c "DROP DATABASE autopos_restore;"
```

Restore darurat ke database produksi (target **RTO ≤ 4 jam**, **RPO ≤ 24 jam**):

```bash
docker compose stop api
# Backup pengaman kondisi terakhir sebelum menimpa (bila database masih bisa diakses)
./scripts/backup-db.sh || true
psql "postgres://autopos:PASSWORD@127.0.0.1:5432/postgres" -c "DROP DATABASE autopos WITH (FORCE);"
psql "postgres://autopos:PASSWORD@127.0.0.1:5432/postgres" -c "CREATE DATABASE autopos OWNER autopos;"
gunzip -c backups/autopos-YYYYMMDD-HHMMSS.sql.gz \
  | psql "postgres://autopos:PASSWORD@127.0.0.1:5432/autopos" -v ON_ERROR_STOP=1
docker compose start api
curl -fsS http://localhost:3001/api/v1/health
```

> Setelah restore, API/entrypoint menjalankan migrasi Drizzle otomatis (idempotent, additive-only) saat container start. Detail prosedur insiden, target RPO/RTO, dan checklist serah terima ada di `docs/handover-summary.md`.

## Deploy Staging (Gitea Actions)

Workflow `.gitea/workflows/deploy-staging.yml` hanya berjalan pada push `main` (atau manual) di runner berlabel `staging`, dan **hanya bila** variable repositori `STAGING_DEPLOY_ENABLED=true` — repo mirror tanpa variable tersebut otomatis dilewati. Workflow tidak memuat secret hardcoded: `.env` staging dibaca dari host runner, build memakai `BUILDKIT_PROGRESS=plain`, health check memanggil `/api/v1/health`, dan notifikasi Telegram bersifat opsional melalui secret organisasi `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`.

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
- `docs/handover-summary.md` — panduan operasional, akun awal, `.env`, checklist serah terima, RPO/RTO & playbook insiden
