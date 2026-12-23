# Product Requirements Document (PRD) — AutoPOS (Bengkel Mobil POS)

- **Versi:** 1.0 (Checkpoint 1 — Contracted MVP Spec)
- **Produk:** **AutoPOS** — Aplikasi Kasir & Back-Office Bengkel Mobil (Single-Tenant White-Label)
- **Stack Target:** Hono + Drizzle ORM + PostgreSQL (Backend), Next.js + shadcn/ui (Web Back-Office), React Native / Expo + gluestack-ui (Mobile POS)
- **Strategi Delivery:** Frontend-First (Desain → UI Interaktif + Mock Data → Validasi Client → Wiring Backend → Paket Handover)

---

## 1. Ringkasan Eksekutif & Tujuan Produk

**AutoPOS** adalah sistem Point of Sale (POS) dan Back-Office khusus bengkel mobil berskala kecil–menengah yang dirancang **ringan, cepat digunakan di meja kasir, dan tanpa birokrasi SPK/Work Order**.

### Tujuan Bisnis
1. **Kecepatan Kasir:** Memproses transaksi jasa servis dan pembelian sparepart dalam hitungan detik langsung dari Mobile POS atau Web Back-Office.
2. **Rekam Jejak Kendaraan (Nilai Jual Utama):** Menyimpan profil pelanggan beserta satu atau lebih kendaraan (berdasarkan plat nomor), lengkap dengan **riwayat transaksi dan pengerjaan per kendaraan** (jasa yang pernah dilakukan, sparepart yang diganti, kilometer saat servis, tanggal, dan catatan).
3. **Kontrol Stok Sparepart Sederhana:** Memotong stok sparepart secara otomatis saat transaksi selesai dan menyediakan pencatatan stok masuk sederhana tanpa modul pembelian/PO yang rumit.
4. **Visibilitas Penjualan & Laba:** Menyajikan laporan omzet, metode pembayaran, dan estimasi laba kotor harian/bulanan untuk pemilik bengkel.
5. **100% White-Label & Mandiri:** Proyek single-tenant siap serah terima (*handover*) penuh kepada client beserta kode sumber, konfigurasi Docker, dan dokumentasi operasional.

---

## 2. Batasan Ruang Lingkup (Scope Contract)

### 2.1 In-Scope (Contracted MVP)

| Modul | Cakupan Fitur MVP |
| --- | --- |
| **Autentikasi & RBAC** | Login username & password, JWT access + refresh token, 2 peran tetap: `owner` (Owner/Admin) dan `kasir` (Kasir). |
| **Pelanggan & Kendaraan** | Relasi 1 Pelanggan → N Kendaraan; plat nomor unik & ternormalisasi; atribut merk & model wajib; tahun, warna, dan kilometer terakhir opsional; pencarian cepat lintas **plat nomor / nama pelanggan / no. HP**. |
| **Riwayat per Kendaraan** | Daftar kronologis seluruh transaksi dan pengerjaan pada satu kendaraan (tanggal, nomor nota, km saat servis, daftar jasa & sparepart, catatan pengerjaan, total, status selesai/void). |
| **Katalog Jasa & Sparepart** | Manajemen kategori & item katalog dengan tipe eksplisit `service` (tanpa stok) dan `part` (stok integer, batas stok menipis opsional, harga modal opsional), status aktif/nonaktif. |
| **Stok Masuk Sederhana** | Pencatatan penerimaan stok sparepart multi-item dalam satu nota (`stock_in_receipts` + `stock_in_items`) yang menambah `stock_qty` secara atomik, pembaruan otomatis `cost_price` melalui *moving weighted average*, catatan supplier/referensi. |
| **Transaksi POS (Tanpa SPK)** | Pemilihan cepat Jasa & Sparepart, pengaitan Pelanggan & Kendaraan (atau walk-in opsional), input kilometer saat servis & catatan pengerjaan, diskon nominal opsional, pembayaran manual (**Tunai** + hitung kembalian, **QRIS**, **Transfer**, **Kartu**) tanpa payment gateway. |
| **Pembatalan / Void Transaksi** | Full void transaksi dengan alasan wajib (`void_reason`), pengembalian stok sparepart secara atomik, pencatatan di `audit_logs`. |
| **Cetak Nota** | Web Back-Office: cetak nota via browser print dialog (layout thermal/A5). Mobile POS: pratinjau nota & cetak via printer thermal Bluetooth ESC/POS (58mm/80mm). |
| **Dashboard & Laporan** | Dashboard ringkas (omzet hari ini, jumlah transaksi, alert stok menipis, transaksi terbaru) + Laporan Penjualan & Estimasi Laba Kotor sederhana berdasarkan periode tanggal. |
| **Pengaturan Bengkel & Akun** | Profil bengkel untuk nota (nama, alamat, no. HP, header/footer nota, pajak opsional default 0%) serta manajemen akun user (`owner`/`kasir`). |
| **Paket Handover Client** | `README.md`, `.env.example`, `Dockerfile` + `docker-compose.yml`, migrasi DB & script seed awal, dan `docs/handover-summary.md`. |

### 2.2 Out-of-Scope (Phase 2 / Change Request)

Fitur berikut **secara eksplisit tidak termasuk** dalam kontrak MVP dan memerlukan *Change Request* terpisah:
- SPK (Surat Perintah Kerja) / Work Order, status antrean servis, atau penugasan mekanik.
- Perhitungan komisi / insentif mekanik.
- Booking servis online, portal pelanggan, atau pengingat servis otomatis.
- Integrasi payment gateway otomatis (QRIS dinamis, Virtual Account, EDC terintegrasi).
- Multi-tenant, multi-cabang, atau transfer stok antar-gudang.
- Notifikasi WhatsApp, SMS, atau Email otomatis.
- Akuntansi penuh (jurnal umum, buku besar, hutang/piutang, Purchase Order supplier).
- Retur / refund parsial per item (MVP mendukung full void per transaksi).
- Mode offline penuh dengan sinkronisasi konflik kompleks di Mobile POS (MVP membutuhkan koneksi jaringan lokal/internet ke API).

---

## 3. Target Pengguna & Matriks Hak Akses (RBAC)

### 3.1 Persona Pengguna
1. **Owner / Admin (`owner`):** Pemilik atau kepala bengkel. Mengelola katalog jasa & sparepart, mencatat stok masuk, memantau omzet & estimasi laba, mengelola akun kasir, dan mengubah pengaturan bengkel. Dapat menggunakan Web Back-Office maupun Mobile POS.
2. **Kasir (`kasir`):** Staf meja depan/kasir. Fokus melayani pelanggan harian: mencari plat nomor, melihat riwayat servis kendaraan, membuat transaksi POS, memproses pembayaran manual, mencetak nota, dan melakukan void bila ada kesalahan input.

### 3.2 Matriks Hak Akses

| Kapabilitas | `owner` | `kasir` | Aplikasi Utama |
| --- | :---: | :---: | --- |
| Login / Logout / Lihat Profil Sendiri | Ya | Ya | Web & Mobile |
| Buat Transaksi POS & Cetak Nota | Ya | Ya | Mobile POS (utama) & Web |
| Void Transaksi (wajib alasan) | Ya | Ya | Web & Mobile |
| Lihat & Cari Pelanggan & Kendaraan | Ya | Ya | Web & Mobile |
| Tambah & Ubah Pelanggan & Kendaraan | Ya | Ya | Web & Mobile |
| Lihat Riwayat Pengerjaan per Kendaraan | Ya | Ya | Web & Mobile |
| Lihat Katalog Jasa & Sparepart (aktif) | Ya | Ya | Web & Mobile |
| Tambah / Ubah / Nonaktifkan Katalog & Kategori | Ya | Tidak | Web Back-Office |
| Lihat & Catat Stok Masuk Sparepart | Ya | Tidak | Web Back-Office |
| Dashboard Ringkas & Laporan Penjualan / Laba | Ya | Tidak | Web Back-Office |
| Kelola Akun Pengguna (`owner` / `kasir`) | Ya | Tidak | Web Back-Office |
| Ubah Pengaturan Bengkel & Nota | Ya | Tidak | Web Back-Office |

---

## 4. Kebutuhan Fungsional & Acceptance Criteria (AC)

### AC-01: Autentikasi & Manajemen Pengguna
1. Pengguna masuk menggunakan `username` dan `password` pada Web Back-Office maupun Mobile POS.
2. Sistem menerbitkan JWT access token berumur pendek (15 menit) dan refresh token (7 hari) yang dapat dirotasi serta dicabut saat logout.
3. Pengguna dengan `is_active = false` tidak dapat login dan refresh token aktifnya otomatis ditolak (`401`).
4. `kasir` yang mencoba mengakses endpoint khusus `owner` (katalog write, stok masuk, laporan, users, update settings) selalu menerima respons `403 FORBIDDEN`.
5. `owner` dapat membuat akun baru (`owner` atau `kasir`), menonaktifkan akun, dan mereset password akun lain, tetapi tidak dapat menonaktifkan akun miliknya sendiri agar sistem tidak terkunci tanpa admin.

### AC-02: Pelanggan & Kendaraan (1 → N)
1. Satu pelanggan (`customers`) dapat memiliki `0`, `1`, atau banyak kendaraan (`vehicles`).
2. Field pelanggan: `name` (wajib), `phone` (opsional, dinormalisasi untuk pencarian), `notes` (opsional).
3. Field kendaraan: `plate_number` (wajib), `brand` (wajib), `model` (wajib), `year` (opsional, integer 1950–2100), `color` (opsional), `last_odometer_km` (opsional, integer ≥ 0), `notes` (opsional).
4. **Normalisasi & Unik Plat Nomor:** Input plat nomor (contoh: `"b 1234-abc "` atau `"B 1234 ABC"`) disimpan sebagai `plate_number` (tampilan rapi uppercase, mis. `"B 1234 ABC"`) dan `plate_normalized` (`"B1234ABC"`, hanya huruf & angka uppercase). Sistem menolak pendaftaran plat nomor duplikat berdasarkan `plate_normalized` dengan status `409 DUPLICATE_PLATE`.
5. **Pencarian Cepat:** Pencarian menggunakan satu input (`q`) pada daftar Pelanggan atau Kendaraan dapat menemukan hasil berdasarkan potongan **plat nomor** (dengan atau tanpa spasi), **nama pelanggan**, maupun **nomor HP**, dengan target waktu respons API < 200ms untuk dataset hingga 10.000 kendaraan.
6. Kasir dapat menambah pelanggan sekaligus kendaraan baru secara cepat langsung dari alur transaksi POS tanpa meninggalkan halaman kasir.

### AC-03: Riwayat Transaksi & Pengerjaan per Kendaraan
1. Halaman detail kendaraan (Web & Mobile) menampilkan seluruh riwayat transaksi kendaraan tersebut diurutkan dari yang terbaru (`transacted_at DESC`).
2. Setiap entri riwayat menampilkan: nomor nota (`invoice_number`), tanggal & waktu transaksi, kilometer saat servis (`odometer_km` jika diisi), status (`completed` / `voided`), daftar item **jasa** dan **sparepart** (nama, qty, harga satuan, subtotal), catatan pengerjaan (`notes`), dan total transaksi.
3. Transaksi yang berstatus `voided` tetap tampil dengan penanda jelas (*badge* "Dibatalkan" + alasan void) agar jejak audit tidak hilang, namun dibedakan secara visual dari transaksi selesai.
4. Dari halaman riwayat kendaraan di Mobile POS, kasir dapat langsung menekan aksi **"Transaksi Baru untuk Kendaraan Ini"** sehingga pelanggan & kendaraan otomatis terpilih di keranjang POS.

### AC-04: Katalog Jasa & Sparepart
1. Setiap item katalog wajib memiliki `type`:
   - `service` (Jasa): tidak memiliki stok (`stock_qty = null`, `min_stock = null`).
   - `part` (Sparepart): wajib memiliki `stock_qty` integer ≥ 0 (default `0` saat create; stok awal hanya lewat nota **Stok Masuk** pertama) dan opsional `min_stock` integer ≥ 0.
2. Field item: `name` (wajib), `category_id` (opsional), `sku` (opsional, unik jika diisi), `unit` (default `"jasa"` untuk service, `"pcs"` untuk part), `sell_price` (integer ≥ 0, IDR), `cost_price` (integer ≥ 0, IDR — untuk `part` bersifat **read-only** dan dihitung otomatis via *moving weighted average* dari Stok Masuk, sehingga `POST`/`PATCH` dengan `cost_price` untuk `part` ditolak `400 VALIDATION_ERROR`; untuk `service` opsional), `is_active` (default `true`). Payload `POST`/`PATCH` item `part` juga menolak `stock_qty` yang diubah manual (`400 VALIDATION_ERROR`).
3. Item dengan `is_active = false` tidak muncul di layar POS untuk transaksi baru, tetapi tetap tampil utuh pada riwayat transaksi lama (menggunakan snapshot nama & harga saat transaksi).
4. Item `part` dengan `min_stock != null` dan `stock_qty <= min_stock` muncul pada indikator **Stok Menipis** di Dashboard dan filter Katalog.

### AC-05: Stok Masuk Sederhana
1. Hanya `owner` yang dapat mencatat stok masuk melalui halaman form khusus (*dedicated page*, tanpa fitur simpan draft).
2. Stok masuk hanya boleh dibuat untuk item bertipe `part` (`quantity` integer > 0). Mencoba mencatat stok masuk pada item `service` ditolak dengan `400 VALIDATION_ERROR`.
3. Saat stok masuk disimpan, sistem dalam satu transaksi database (multi-item, atomik — semua baris sukses atau semua rollback):
   - Membuat record header `stock_in_receipts` (`receipt_number`, `supplier_name` opsional, `reference_no` opsional, `notes` opsional, `total_cost`, `received_at`, `created_by`) dan seluruh baris `stock_in_items` (`catalog_item_id`, `quantity` integer > 0, `unit_cost` opsional, `line_total`, snapshot `previous_stock_qty`/`new_stock_qty`/`previous_cost_price`/`new_cost_price`). Satu nota dapat memuat ≥ 1 sparepart berbeda, tanpa duplikasi `catalog_item_id`.
   - Menambahkan `catalog_items.stock_qty` sebesar `quantity` untuk setiap baris.
   - Jika `unit_cost` diisi, memperbarui `catalog_items.cost_price` secara otomatis dengan **moving weighted average**: `round(((stok_lama * HPP_lama) + (qty_masuk * harga_beli_baru)) / (stok_lama + qty_masuk))`; edge case `stok_lama <= 0` atau `HPP_lama IS NULL` → pakai `harga_beli_baru`; `unit_cost IS NULL` → `cost_price` tidak berubah. Tidak ada lagi opsi manual `update_cost_price`.
   - Mencatat entri pada `audit_logs`.

### AC-06: Transaksi POS (Tanpa SPK / Work Order)
1. Transaksi wajib memiliki minimal 1 item (`service` dan/atau `part`) dengan `quantity` integer > 0.
2. Pengaitan `customer_id` dan `vehicle_id` bersifat opsional (mendukung pembeli sparepart walk-in). Jika `vehicle_id` diisi:
   - Apabila `customer_id` tidak dikirim, sistem otomatis mengisi `customer_id` dari pemilik kendaraan tersebut.
   - Apabila `customer_id` turut dikirim namun tidak sesuai dengan pemilik `vehicle_id`, sistem **menolak transaksi dengan `400 VALIDATION_ERROR`** (tidak melakukan *silent override* agar transaksi tidak pernah tercatat ke pelanggan yang salah).
3. Saat transaksi disimpan (`POST /api/v1/transactions`), dalam satu transaksi database dengan *row-level lock* (`SELECT ... FOR UPDATE`):
   - Memverifikasi semua item aktif dan tersedia.
   - Untuk setiap item bertipe `part`, memverifikasi `stock_qty >= requested_qty`; jika kurang, seluruh transaksi dibatalkan (*rollback*) dengan `409 INSUFFICIENT_STOCK` yang mencantumkan nama item dan sisa stok.
   - Memotong `stock_qty` secara atomik.
   - Menyimpan snapshot `item_name`, `item_type`, `item_unit`, `unit_price`, dan `unit_cost` pada `transaction_items` agar perubahan harga katalog di masa depan tidak mengubah angka historis.
   - Menghitung `subtotal`, `discount_amount` (0 ≤ diskon ≤ subtotal), `tax_amount` (berdasarkan `settings.tax_rate_percent`), dan `total_amount = subtotal - discount_amount + tax_amount`.
   - Validasi pembayaran manual (`cash`, `qris`, `transfer`, `card`):
     - Untuk `cash`: `paid_amount >= total_amount`, sistem menghitung `change_amount = paid_amount - total_amount`.
     - Untuk `qris`, `transfer`, `card`: `paid_amount` diset otomatis sama dengan `total_amount` dan `change_amount = 0`.
   - Jika `vehicle_id` dan `odometer_km` diisi, sistem memperbarui `vehicles.last_odometer_km` apabila nilai baru lebih besar dari nilai sebelumnya (atau sebelumnya kosong).
   - Menerbitkan nomor nota unik berformat `INV-YYYYMMDD-XXXX`.

### AC-07: Pembatalan / Void Transaksi
1. Transaksi berstatus `completed` dapat dibatalkan (`POST /api/v1/transactions/:id/void`) dengan wajib menyertakan `void_reason` (minimal 3 karakter non-spasi).
2. Dalam satu transaksi database:
   - Mengubah `status` menjadi `voided`, mengisi `void_reason`, `voided_at`, dan `voided_by`.
   - Mengembalikan `stock_qty` seluruh item bertipe `part` pada transaksi tersebut secara atomik.
   - Mencatat aksi `transaction.void` pada `audit_logs`.
3. Mencoba melakukan void pada transaksi yang sudah `voided` ditolak dengan `409 ALREADY_VOIDED` (mencegah pengembalian stok ganda).

### AC-08: Cetak Nota (Web & Mobile)
1. Nota memuat: Nama bengkel, alamat, no. HP (dari `settings`), nomor nota, tanggal/jam, nama kasir, info pelanggan & plat nomor + merk/model + km saat servis (jika ada), daftar item (nama, qty × harga, subtotal), diskon, pajak (jika > 0), total, metode bayar, nominal bayar & kembalian (jika tunai), catatan transaksi (jika ada), dan teks footer nota.
2. **Web Back-Office:** Tombol "Cetak Nota" membuka tampilan nota bersih dengan `@media print` yang siap cetak di printer thermal maupun kertas standar.
3. **Mobile POS:** Menyediakan layar pratinjau nota dan pengiriman perintah ESC/POS ke printer thermal Bluetooth 58mm/80mm yang sudah dipasangkan, plus aksi cetak ulang dari riwayat transaksi.

### AC-09: Dashboard & Laporan Penjualan + Estimasi Laba Kotor
1. Hanya transaksi berstatus `completed` yang dihitung dalam omzet, jumlah transaksi efektif, dan estimasi laba kotor; transaksi `voided` dilaporkan terpisah sebagai metrik pembatalan.
2. **Dashboard Ringkas:** Menampilkan omzet hari ini, jumlah transaksi selesai hari ini, jumlah sparepart dengan stok menipis (`stock_qty <= min_stock`), dan 5 transaksi terbaru.
3. **Laporan Penjualan & Estimasi Laba:**
   - Filter rentang tanggal (`from` – `to`, format `YYYY-MM-DD`, **inklusif dalam zona waktu `Asia/Jakarta` / WIB**: `[from 00:00:00+07:00, to 23:59:59.999+07:00]`, default bulan berjalan atau 7 hari terakhir).
   - Metrik utama (hanya dari transaksi `completed`, kecuali jumlah void): `total_subtotal`, `total_discount`, `total_tax`, `total_revenue` (`total_subtotal - total_discount + total_tax`), `completed_transactions`, `voided_transactions`, dan `average_ticket` (`FLOOR(total_revenue / completed_transactions)`).
   - Breakdown omzet & jumlah transaksi per metode pembayaran (`cash`, `qris`, `transfer`, `card`).
   - **Estimasi Laba Kotor Sederhana (Rumus Tunggal Terkunci):**
     - `total_recorded_cogs = SUM(COALESCE(transaction_items.unit_cost, 0) * transaction_items.quantity)` dari seluruh transaksi `completed` pada periode tersebut.
     - `estimated_gross_profit = (total_subtotal - total_discount) - total_recorded_cogs` (pajak tidak dihitung sebagai laba; diskon tidak dikurangkan dua kali).
     - `items_without_cost_count = COUNT(transaction_items.id)` untuk baris item transaksi `completed` pada periode tersebut yang memiliki `unit_cost IS NULL`, agar pemilik bengkel mengetahui tingkat kelengkapan data harga modal.
   - Daftar Top 5 Jasa dan Top 5 Sparepart terlaris.
4. Ringkasan kunjungan pada daftar pelanggan (`transaction_count`) maupun riwayat kendaraan (`total_visits`, `total_spent`, `last_visit_at`) juga **hanya menghitung transaksi berstatus `completed`** (mengecualikan `voided`).

### AC-10: Paket Handover Client
Sebelum serah terima final, repositori client wajib berisi:
1. `README.md` — arsitektur singkat, prasyarat, cara menjalankan lokal (Backend, Web, Mobile), dan kredensial akun seed awal.
2. `.env.example` — seluruh variabel lingkungan yang dibutuhkan pada masing-masing app tanpa rahasia produksi.
3. `Dockerfile` & `docker-compose.yml` — menjalankan PostgreSQL, Hono API, dan Next.js Web Back-Office dengan satu perintah `docker compose up -d`.
4. Script migrasi Drizzle & seed awal (1 akun `owner`, 1 akun `kasir`, profil bengkel default, kategori dasar Jasa & Sparepart, dan data contoh opsional yang dapat dinonaktifkan di produksi).
5. `docs/handover-summary.md` — panduan deploy server, backup/restore PostgreSQL, konfigurasi printer Bluetooth mobile, dan daftar fitur Phase 2 (out-of-scope).

---

## 5. Kebutuhan Non-Fungsional

- **Isolasi & White-Label:** Seluruh kode, dokumentasi, nama paket, aset visual, dan pesan error menggunakan identitas **AutoPOS** (atau konfigurasi nama bengkel dari `settings`) tanpa jejak aset/domain/identitas pihak internal lain.
- **Akurasi Finansial:** Seluruh nilai uang dalam Rupiah (`IDR`) disimpan sebagai bilangan bulat (`INTEGER`/`BIGINT`), tanpa tipe `float`/`double`.
- **Integritas Data:** Operasi potong stok, stok masuk, dan void wajib berjalan dalam database transaction ACID dengan row-level locking pada `catalog_items`.
- **Keamanan & Penyimpanan Sesi:** Password di-hash dengan `argon2id` atau `bcrypt` (cost ≥ 10); refresh token disimpan di DB dalam bentuk hash SHA-256; Web Back-Office menyimpan `access_token` di memory aplikasi dan `refresh_token` di cookie `HttpOnly; Secure; SameSite=Lax`; Mobile POS menyimpan token di `expo-secure-store` (`SecureStore`); endpoint `POST /api/v1/auth/login` menerapkan rate-limit dasar (maks. 10 percobaan per 15 menit per kombinasi IP + username, mengembalikan `429 RATE_LIMITED`); validasi input ketat menggunakan Zod di semua endpoint.
- **Bahasa & Format:** Antarmuka pengguna menggunakan Bahasa Indonesia yang ringkas dan operasional, format mata uang `Rp 150.000`, format tanggal `DD MMM YYYY, HH:mm WIB`, angka tabel menggunakan `tabular-nums`.
