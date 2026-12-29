# Panduan Serah Terima AutoPOS — Aplikasi Kasir & Back-Office Bengkel Mobil

Dokumen ini adalah panduan operasional dan serah terima untuk tim bengkel penerima. Seluruh antarmuka, laporan, dan dokumentasi menggunakan Bahasa Indonesia; nama bengkel, alamat, telepon, dan data usaha sepenuhnya *white-label* dan diatur dari menu **Pengaturan**.

- **Versi aplikasi:** 1.0.0
- **Tanggal serah terima:** `[isi tanggal]`
- **PIC bengkel:** `[isi nama & kontak]`
- **PIC teknis:** `[isi nama & kontak]`

---

## 1. Ringkasan Aplikasi

AutoPOS adalah sistem kasir (*Point of Sale*) dan administrasi bengkel mobil untuk satu usaha (*single-tenant*):

| Komponen | Teknologi | Fungsi |
| --- | --- | --- |
| API (`api/`) | Hono + TypeScript + Zod + Drizzle ORM + PostgreSQL 16 | Layanan REST `/api/v1`, autentikasi JWT, hak akses, transaksi, laporan, ekspor Excel/PDF |
| Web Back-Office (`web/`) | Next.js (App Router) + shadcn/ui | Dasbor, pelanggan & kendaraan, katalog, stok masuk, supplier, kasir POS web, riwayat transaksi, laporan, pengguna, peran & hak akses, pengaturan |
| Mobile POS (`mobile/`) | Expo (React Native) | Kasir mobile, printer thermal ESC/POS Bluetooth 58 mm/80 mm, mode demo lokal dan mode *live* |
| Database | PostgreSQL 16 | Penyimpanan tunggal; uang disimpan sebagai bilangan bulat Rupiah, waktu UTC ditampilkan dalam WIB |
| CI/CD & deploy | Gitea Actions + Docker Compose | Integrasi berkelanjutan, pemindaian rahasia, deploy staging opsional |

Fitur utama: data pelanggan & kendaraan (1 pelanggan memiliki banyak kendaraan) beserta riwayat pengerjaan per kendaraan, katalog jasa & sparepart, stok masuk, transaksi POS dengan pembayaran manual (Tunai, QRIS, Transfer, Kartu), pembatalan transaksi (*void*) dengan pengembalian stok, cetak nota, laporan penjualan & estimasi laba kotor, serta ekspor **Excel (`.xlsx`)** dan **PDF A4**. Tidak tersedia ekspor CSV mentah.

---

## 2. Prasyarat & Instalasi Produksi (VPS)

### 2.1 Prasyarat server
- VPS Linux (Ubuntu 22.04/24.04 LTS atau setara), 2 vCPU, 4 GB RAM, 40 GB disk (sesuaikan volume transaksi).
- Docker Engine 24+ dan Docker Compose v2.
- Domain dan reverse proxy HTTPS (mis. Nginx/Caddy/Traefik) dengan sertifikat TLS aktif, HSTS, dan header keamanan.
- Firewall hanya membuka port `80/443`; port PostgreSQL `5432` **tidak** dibuka ke publik.
- SSH memakai kunci (login password & akun `root` dinonaktifkan), `fail2ban`, dan pembaruan keamanan otomatis.

### 2.2 Langkah instalasi
```bash
# 1. Siapkan direktori aplikasi
sudo mkdir -p /opt/autopos && sudo chown "$USER" /opt/autopos
cd /opt/autopos

# 2. Salin kode aplikasi (git clone / arsip rilis)
git clone <URL-REPOSITORI> . && git checkout main

# 3. Siapkan konfigurasi environment produksi
cp .env.example .env
chmod 600 .env
nano .env   # isi seluruh nilai produksi sesuai bagian 3

# 4. Jalankan database + API
docker compose up -d --build

# 5. Verifikasi
curl -fsS http://127.0.0.1:3001/api/v1/health
```

Deploy Web Back-Office (`web/`) pada host/Node.js terpisah (atau Vercel) dengan `NEXT_PUBLIC_API_URL` mengarah ke API publik (`https://api.domain-anda`), lalu arahkan domain utama ke Web. Untuk Mobile POS, bangun aplikasi dengan Expo/EAS dan atur `EXPO_PUBLIC_API_URL` ke API publik.

> Saat container API start, entrypoint menjalankan migrasi Drizzle secara otomatis (aditif dan idempotent). Jangan menjalankan seed demo di produksi kecuali pada langkah inisialisasi akun awal (lihat bagian 4).

### 2.3 Pengerasan produksi (wajib sebelum go-live)
- [ ] `.env` berizin `600` dan tidak pernah masuk repositori.
- [ ] `JWT_SECRET` acak minimal 32 karakter (disarankan 64 karakter) dan bukan placeholder `change-me-*`.
- [ ] `SEED_DEMO=false` dan `ALLOW_DEMO_SEED=false` setelah akun awal dibuat.
- [ ] `NODE_ENV=production`, `COOKIE_SECURE=true`, `CORS_ORIGINS` hanya berisi domain resmi.
- [ ] `TRUST_PROXY=true` hanya bila API berada di belakang reverse proxy tepercaya.
- [ ] PostgreSQL hanya dapat diakses jaringan internal Docker/host; gunakan pengguna runtime *least privilege* (terpisah dari pengguna migrasi/DDL).
- [ ] Backup harian + salinan *off-site* aktif dan pernah diuji restore.
- [ ] MFA/2FA aktif pada akun VPS, repositori, DNS, email domain, dan pemilik aplikasi.

---

## 3. Panduan Konfigurasi `.env`

Salin dari `.env.example`; jangan pernah menulis kunci asli di repositori atau tiket.

| Variabel | Contoh / Default | Keterangan |
| --- | --- | --- |
| `POSTGRES_USER` | `autopos` | Pengguna database |
| `POSTGRES_PASSWORD` | `[ganti password kuat]` | Kata sandi database; gunakan karakter acak panjang |
| `POSTGRES_DB` | `autopos` | Nama database |
| `POSTGRES_PORT` | `5432` | Port internal DB; jangan diekspos ke publik |
| `NODE_ENV` | `production` | Mode API; di produksi validasi rahasia JWT diperketat |
| `API_PORT` | `3001` | Port host untuk API (dipetakan ke port container 3001) |
| `DATABASE_URL` | `postgres://autopos:[password]@postgres:5432/autopos` | Koneksi API ke PostgreSQL (host `postgres` di Docker Compose) |
| `JWT_SECRET` | `[ganti 64 karakter acak]` | Kunci tanda tangan token HS256; wajib acak & rahasia |
| `ACCESS_TOKEN_TTL_SECONDS` | `900` | Umur access token (15 menit) |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Umur refresh token (7 hari) |
| `CORS_ORIGINS` | `https://app.domain-anda` | Daftar origin dipisah koma; jangan pakai `*` di produksi |
| `LOG_LEVEL` | `info` | Tingkat log (`debug`, `info`, `warn`, `error`); log tidak memuat password/token |
| `COOKIE_SECURE` | `true` | Atribut `Secure` cookie refresh web; otomatis `true` bila `NODE_ENV=production` |
| `TRUST_PROXY` | `false` atau `true` | Percayai `X-Forwarded-For` hanya di belakang reverse proxy tepercaya |
| `TRUST_PROXY_HOPS` | `1` | Jumlah hop proxy tepercaya |
| `RATE_LIMIT_MAX_ATTEMPTS` | `10` | Batas percobaan login gagal per IP + username |
| `RATE_LIMIT_WINDOW_MINUTES` | `15` | Jendela waktu rate limit login |
| `SEED_DEMO` | `false` | Nonaktifkan seed demo di produksi |
| `ALLOW_DEMO_SEED` | `false` | Pengaman tambahan agar seed demo tidak berjalan di produksi |

**Variabel backup (dipakai `scripts/backup-db.sh`, di-set di cron atau `.env` host):**

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `BACKUP_DIR` | `./backups` | Direktori arsip backup lokal |
| `BACKUP_RETENTION_DAYS` | `14` | Retensi otomatis arsip (hari) |
| `BACKUP_DATABASE_URL` | — | URL database dari host; diprioritaskan di atas `DATABASE_URL` |
| `BACKUP_DOCKER_CONTAINER` | — | Nama/ID container PostgreSQL bila menjalankan `pg_dump` via Docker |
| `BACKUP_PREFIX` | `autopos` | Awalan nama berkas arsip |
| `ENV_FILE` | `.env` repo | Berkas environment yang dimuat otomatis bila `DATABASE_URL` kosong |
| `PGUSER` / `PGDATABASE` | `autopos` | Kredensial mode container Docker |

**Variabel CI/CD staging (diatur di pengaturan repositori/runner, bukan di berkas):**

| Nama | Jenis | Keterangan |
| --- | --- | --- |
| `STAGING_DEPLOY_ENABLED` | Variable repositori | Harus bernilai `true` agar workflow deploy staging berjalan; repo mirror tanpa nilai ini otomatis dilewati |
| `TELEGRAM_BOT_TOKEN` | Secret | Opsional, untuk notifikasi hasil CI/deploy ke Telegram |
| `TELEGRAM_CHAT_ID` | Secret | Opsional, ID chat/grup tujuan notifikasi |

---

## 4. Akun Awal & Keamanan Akun

### 4.1 Akun seed demo (hanya untuk pengembangan/demo lokal)
| Peran | Username | Password |
| --- | --- | --- |
| Pemilik (owner) | `owner` | `owner12345` |
| Kasir | `kasir1` | `kasir12345` |

### 4.2 Inisialisasi akun produksi (sekali saja)
1. Siapkan `.env` produksi dengan `SEED_DEMO=true` dan `ALLOW_DEMO_SEED=true` sementara, lalu jalankan `docker compose up -d --build` untuk membuat akun awal.
2. Masuk sebagai `owner`, buka menu **Akun Pengguna**, dan ubah nama, username, serta kata sandi akun pemilik menjadi kredensial nyata yang kuat (minimal 8 karakter, disarankan 14+ dengan campuran huruf, angka, simbol).
3. Buat akun kasir asli melalui tombol tambah pengguna; nonaktifkan akun `kasir1` setelah akun asli dibuat.
4. Kembalikan `SEED_DEMO=false` dan `ALLOW_DEMO_SEED=false` pada `.env`, lalu jalankan ulang container API (`docker compose up -d`).
5. Simpan kredensial awal di pengelola kata sandi bengkel; jangan dikirim melalui chat biasa.

### 4.3 Peran & hak akses (RBAC)
- **Owner:** seluruh fitur, termasuk katalog/stok masuk, laporan, pengguna, peran & hak akses, dan pengaturan.
- **Kasir:** pelanggan & kendaraan, riwayat kendaraan, transaksi POS & void, baca katalog (harga modal disembunyikan), lihat transaksi, serta baca pengaturan untuk nota.
- Peran kustom dapat dibuat di menu **Role & Hak Akses** dengan izin per modul (lihat/ubah/buat/hapus).

---

## 5. Panduan Operasional Harian

1. **Masuk aplikasi:** buka Web Back-Office, login dengan akun masing-masing. Akun kasir langsung diarahkan ke halaman yang sesuai; akun owner ke **Dashboard**.
2. **Master data:** daftarkan **Pelanggan & Kendaraan** (satu pelanggan dapat memiliki beberapa kendaraan; pencarian cepat nama/HP/plat tersedia).
3. **Katalog & Supplier:** isi kategori, jasa, dan sparepart (harga jual, harga modal, stok minimum, satuan); daftarkan supplier untuk stok masuk.
4. **Stok Masuk:** catat pembelian sparepart; stok bertambah otomatis dan dapat disertai pembaruan harga modal. Jasa tidak memakai stok.
5. **Transaksi POS (Kasir):** pilih pelanggan/kendaraan (opsional), tambahkan jasa/sparepart, terapkan diskon bila perlu, pilih metode pembayaran. Untuk **Tunai**, isi nominal diterima; kembalian dihitung otomatis. Cetak nota dari layar transaksi (mobile memakai printer thermal).
6. **Pembatalan transaksi (*void*):** buka **Riwayat Transaksi**, pilih transaksi, isi alasan minimal 3 karakter. Stok sparepart dikembalikan otomatis dan tercatat di log audit.
7. **Laporan:** buka menu **Laporan**, pilih periode (Hari Ini, 7 Hari, Bulan Ini, Kustom), lalu unduh laporan dalam format **Excel (`.xlsx`)** atau **PDF A4** (tombol ekspor di halaman Laporan). Laporan penjualan memuat KPI, penjualan per metode pembayaran, tren harian, jasa & sparepart terlaris, serta estimasi laba kotor.
8. **Pengaturan:** ubah nama bengkel, alamat, telepon, header/footer nota, dan persentase pajak. Nilai ini otomatis muncul pada nota dan kop laporan Excel/PDF.
9. **Rutinitas penutupan harian:** cek Dashboard, pastikan transaksi hari ini selesai, lalu pastikan jadwal backup harian berjalan di log server.

> **Catatan laporan:** omzet dan laba hanya menghitung transaksi berstatus selesai. Estimasi laba kotor = omzet bersih item yang memiliki harga modal − HPP tercatat; item tanpa harga modal (termasuk jasa tanpa HPP) dikeluarkan dari perhitungan dan ditampilkan jumlahnya. Pajak tidak dihitung sebagai laba. Pembulatan tunai (default Rp100, dapat diatur Nonaktif/Rp100/Rp500/Rp1.000 dan mode Terdekat/Ke Bawah/Ke Atas) dicatat terpisah di `rounding_adjustment` dan tidak mengubah omzet. Transaksi void dilaporkan terpisah.

---

## 6. Backup, Restore & Kontinuitas Layanan

### 6.1 Backup otomatis (lokal, tanpa S3)
- Skrip: `scripts/backup-db.sh` menjalankan `pg_dump | gzip` ke `./backups/` (izin file `600`, direktori `700`), memverifikasi arsip dengan `gzip -t`, dan menghapus arsip yang berumur **14 hari** (`BACKUP_RETENTION_DAYS`).
- Jadwal: cron harian pukul **02:00 WIB** (19:00 UTC) dengan `flock` agar tidak tumpang tindih. Contoh lengkap ada di `README.md` bagian *Backup & Restore Database*.
- Salinan **off-site** wajib: setelah backup selesai, salin arsip ke server/NAS terpisah (mis. `rsync`) dan enkripsi sebelum dikirim, contoh:

```bash
gpg --symmetric --cipher-algo AES256 backups/autopos-YYYYMMDD-HHMMSS.sql.gz
rsync -az backups/ backup@offsite-host:/srv/backup/autopos/
```

- Simpan kata sandi enkripsi di pengelola kata sandi terpisah dari server produksi.

### 6.2 Uji restore & drill
- Panduan langkah restore ke database kosong, verifikasi jumlah data, dan restore darurat ke produksi tersedia di `README.md`.
- Lakukan **restore drill minimal 1x per bulan** dan sebelum serah terima; catat hasil (tanggal, nama arsip, durasi, verifikasi) pada tabel di bawah.

| Tanggal Uji | Nama Arsip | Durasi Restore | Verifikasi Jumlah Data | Petugas |
| --- | --- | --- | --- | --- |
| `[isi]` | `autopos-YYYYMMDD-HHMMSS.sql.gz` | `[isi]` | `[OK/tidak]` | `[isi]` |

### 6.3 Target pemulihan
| Metrik | Target | Cara memenuhi |
| --- | --- | --- |
| **RPO** (kehilangan data maksimum) | **≤ 24 jam** | Backup harian berjalan otomatis; salinan off-site minimal harian |
| **RTO** (waktu pemulihan layanan) | **≤ 4 jam** | Prosedur restore terdokumentasi dan pernah diuji; arsip + kredensial dapat diakses PIC cadangan |

### 6.4 Kesiapan standar (ISO-ready)
Kontrol teknis yang sudah disiapkan: RBAC & isolasi data, audit log, pemindaian rahasia, alur perubahan PR + QA, backup terenkripsi off-site, uji restore, target RPO/RTO, playbook insiden, serta praktik minimasi data. Sertifikasi formal (ISO 27001/27701/22301) dilakukan bila dibutuhkan.

---

## 7. Deploy Staging & Alur Rilis

- Workflow `.gitea/workflows/deploy-staging.yml` berjalan pada push ke `main` atau pemicu manual di runner berlabel `staging`, **hanya jika** variable repositori `STAGING_DEPLOY_ENABLED=true`. Repositori mirror tanpa variable tersebut otomatis dilewati (*mirror-safe*).
- Tidak ada rahasia hardcoded di workflow: `.env` staging disiapkan di host runner, build memakai `BUILDKIT_PROGRESS=plain`, langkah build berurutan, lalu deploy `docker compose up -d --remove-orphans`.
- Pemeriksaan kesehatan memanggil `GET /api/v1/health` (status database `connected`) dengan batas waktu; bila gagal, log container ditampilkan dan job berstatus gagal.
- Notifikasi Telegram bersifat opsional dan hanya aktif bila secret `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_CHAT_ID` tersedia di level organisasi.
- **Rollback aplikasi:** revert commit pada `main` (`git revert <sha>`) atau checkout rilis stabil sebelumnya lalu jalankan ulang workflow/deploy. Migrasi database bersifat *additive-only* dan tidak menghapus kolom/data.
- **Rilis produksi:** uji di staging → CI hijau (typecheck, lint, test, build, secret scan) → persetujuan pemilik → deploy produksi → verifikasi `/api/v1/health` + uji transaksi smoke.

---

## 8. Daftar Periksa Serah Terima (Handover Checklist)

**Infrastruktur & Akses**
- [ ] Server/VPS aktif, domain & HTTPS berfungsi, firewall hanya 80/443.
- [ ] PostgreSQL tidak terekspos publik; kredensial produksi tersimpan di pengelola kata sandi.
- [ ] Akses repositori, DNS, hosting, dan VPS dialihkan ke bengkel/PIC teknis; MFA aktif.
- [ ] `.env` produksi lengkap, berizin `600`, tidak ada placeholder `change-me-*`.

**Aplikasi & Data**
- [ ] Build & container produksi berjalan (`docker compose ps` sehat, `/api/v1/health` OK).
- [ ] Migrasi database berhasil; data awal (pelanggan, kendaraan, katalog, jasa, supplier) siap.
- [ ] Web Back-Office dapat diakses dan login berhasil; Mobile POS mode live terhubung ke API.
- [ ] Printer thermal teruji cetak nota (Bluetooth 58/80 mm) di perangkat kasir.
- [ ] Pengaturan bengkel (nama, alamat, telepon, header/footer nota, pajak) sudah diisi.
- [ ] Ekspor laporan Excel (`.xlsx`) dan PDF A4 berhasil diunduh dan tampil benar.

**Akun & Keamanan**
- [ ] Akun demo (`owner`/`kasir1`) dinonaktifkan atau kata sandinya sudah diganti.
- [ ] Akun pemilik dan kasir asli dibuat; peran & hak akses sesuai struktur bengkel.
- [ ] `SEED_DEMO=false`, `ALLOW_DEMO_SEED=false`, `NODE_ENV=production`, `COOKIE_SECURE=true`.
- [ ] `JWT_SECRET` acak dan hanya diketahui PIC berwenang.

**Backup & Pemulihan**
- [ ] Cron backup harian aktif dan log menunjukkan keberhasilan.
- [ ] Salinan off-site berjalan dan terenkripsi.
- [ ] Restore drill ke database kosong berhasil dan tercatat pada tabel bagian 6.2.
- [ ] Target RPO ≤ 24 jam dan RTO ≤ 4 jam disepakati; kontak darurat diisi.

**Operasional & Pelatihan**
- [ ] Pelatihan kasir: transaksi, pembayaran tunai/non-tunai, cetak nota, void.
- [ ] Pelatihan pemilik: katalog, stok masuk, supplier, laporan, pengguna, pengaturan, backup.
- [ ] Panduan ini, `README.md`, dan `docs/api-contract.md` diserahkan kepada bengkel.

**Kepatuhan & Privasi**
- [ ] Halaman Kebijakan Privasi & Syarat & Ketentuan tersedia di Web (bila diwajibkan).
- [ ] Daftar pihak ketiga pemroses data diisi (bagian 10).
- [ ] Prosedur ekspor/hapus data saat berhenti berlangganan disepakati.
- [ ] Pendaftaran PSE Lingkup Privat diproses sebelum rilis publik luas (bila berlaku).

---

## 9. Playbook Insiden (Ringkas — 1 Halaman)

**Tujuan:** memulihkan layanan dengan aman, melindungi data, dan berkomunikasi jelas. Berlaku untuk seluruh insiden produksi.

| Peran | Nama | Kontak | Tanggung Jawab |
| --- | --- | --- | --- |
| PIC Bengkel | `[isi]` | `[isi]` | Keputusan bisnis, komunikasi ke pelanggan/kasir |
| PIC Teknis Utama | `[isi]` | `[isi]` | Deteksi, mitigasi, restore, laporan teknis |
| PIC Teknis Cadangan | `[isi]` | `[isi]` | Pendamping & akses cadangan |

**Klasifikasi:** **S1 Kritis** = layanan mati total/data hilang/dugaan kebocoran; **S2 Tinggi** = fitur inti terganggu (POS/laporan); **S3 Sedang** = fitur non-inti/lambat; **S4 Rendah** = kosmetik/pertanyaan.

**Langkah universal:** (1) **Deteksi** — catat waktu, gejala, dan cakupan dampak; (2) **Triage** — tentukan kelas S1–S4 dan PIC; (3) **Amankan** — hentikan penyebab, jangan menimpa data sebelum backup pengaman; (4) **Pulihkan** — restore/rollback sesuai skenario; (5) **Verifikasi** — `/api/v1/health`, login, transaksi uji, cek laporan; (6) **Komunikasi** — beri tahu bengkel/kasir & pengguna terdampak; (7) **Catatan** — tulis kronologi & tindak lanjut.

| Skenario | Deteksi | Tindakan Pemulihan | Komunikasi |
| --- | --- | --- | --- |
| API/layanan mati atau lambat | Monitoring/health check gagal, keluhan kasir | Cek `docker compose ps` & log; restart service (`docker compose restart api`); cek disk/RAM; rollback rilis terakhir bila penyebab deploy | Kabari kasir; sementara catat transaksi kertas bila perlu |
| Database rusak/data salah terhapus | Query gagal, laporan kosong/aneh, kecurigaan hapus | Stop API; backup pengaman bila mungkin; restore arsip terakhir ke database baru, verifikasi jumlah data, baru arahkan/restore ke produksi (target RTO ≤ 4 jam) | Jelaskan periode data yang dipulihkan (RPO ≤ 24 jam); minta kasir cek transaksi hilang |
| Disk/VPS rusak atau hilang | Server tidak dapat diakses | Siapkan VPS baru; pulihkan aplikasi + `.env` dari pengelola kata sandi; restore arsip off-site terbaru; arahkan DNS | Kabari bengkel estimasi pemulihan; aktifkan prosedur manual |
| Dugaan kebocoran data / akses tak sah | Login anomali, log mencurigakan, laporan pihak luar, audit log janggal | Isolasi (putus akses/rotasi `JWT_SECRET`, password DB, hapus sesi), pertahankan bukti/log, audit cakupan data, perbaiki celah | Wajib beri tahu pengguna terdampak & pihak berwenang sesuai UU PDP (maksimal 3x24 jam); jangan spekulasi publik |
| Deploy gagal/versi baru bermasalah | Job deploy/health check gagal, error setelah rilis | Rollback ke commit/rilis stabil terakhir; hapus image rusak bila perlu; verifikasi health check | Informasikan status rilis & jadwal perbaikan ke bengkel |
| Notifikasi/Telegram tidak terkirim | Notifikasi absen | Tidak memengaruhi transaksi inti; cek secret/chat ID; lanjutkan pemantauan manual | Tidak perlu, kecuali mengganggu operasional |
| Backup harian gagal | Log cron berisi "GAGAL" | Perbaiki koneksi/kredensial; jalankan manual; pastikan arsip off-site tetap ada | Beri tahu PIC teknis; eskalasi bila gagal 2 hari berturut |

**Kontak darurat eksternal (isi):** VPS/hosting `[isi]` · Domain/DNS `[isi]` · Email `[isi]` · Repositori `[isi]`.

**Komunikasi pengguna (template):** *"Terjadi gangguan pada [layanan] sejak [waktu] yang memengaruhi [dampak]. Tim sedang memulihkan; perkiraan selesai [waktu]. Data transaksi setelah [waktu backup] mungkin perlu dicatat manual. Update berikutnya pada [waktu]."*

**Setelah insiden (≤ 3 hari kerja):** catat kronologi, akar penyebab, data terdampak, langkah perbaikan, dan pencegahan; simpan di catatan bengkel; perbarui runbook bila perlu.

---

## 10. Daftar Pihak Ketiga & Privasi Data

| Penyedia / Peran | Data yang Diproses | Lokasi Data | Kontak |
| --- | --- | --- | --- |
| VPS/hosting | Aplikasi, database, arsip backup lokal | `[isi]` | `[isi]` |
| Layanan email/domain | Notifikasi operasional | `[isi]` | `[isi]` |
| Layanan backup off-site (NAS/server bengkel) | Arsip backup terenkripsi | `[isi]` | `[isi]` |
| `[pihak ketiga lain, mis. gateway pembayaran/WA]` | `[isi]` | `[isi]` | `[isi]` |

- **Minimasi data:** hanya simpan data pelanggan/kendaraan yang diperlukan untuk layanan bengkel.
- **Hak subjek data:** pelanggan dapat meminta koreksi/penghapusan data melalui PIC bengkel; lakukan melalui menu pelanggan atau prosedur tertulis.
- **Offboarding:** saat kerja sama berakhir, serahkan ekspor data (laporan Excel/PDF + `pg_dump`) kepada bengkel, lalu hapus database, arsip backup, dan akses secara aman; buat berita acara penghapusan.
- **Insiden kebocoran:** ikuti playbook bagian 9 dan ketentuan UU PDP yang berlaku.

---

## 11. Referensi Dokumen

| Dokumen | Isi |
| --- | --- |
| `README.md` | Instalasi, Docker Compose, backup/cron/restore drill, deploy staging |
| `api/README.md` | Arsitektur API, RBAC, idempotency, rumus laporan, variabel environment |
| `docs/prd.md` | Ruang lingkup MVP dan kriteria penerimaan |
| `docs/app-flow.md` | Alur layar Web & Mobile |
| `docs/db-schema.md` | Skema database dan aturan transaksional |
| `docs/api-contract.md` | Kontrak REST API `/api/v1` termasuk endpoint ekspor Excel/PDF |
| `docs/handover-summary.md` | Dokumen ini — panduan operasional & serah terima |

---

*Serah terima dinyatakan selesai setelah seluruh butir daftar periksa bagian 8 tercentang dan ditandatangani oleh PIC bengkel serta PIC teknis.*

| Nama | Peran | Tanda Tangan | Tanggal |
| --- | --- | --- | --- |
| `[isi]` | PIC Bengkel | | |
| `[isi]` | PIC Teknis | | |
