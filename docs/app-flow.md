# Application Flow & Screen Specification — AutoPOS

Dokumen ini mendefinisikan alur navigasi, interaksi per halaman/layar, dan penanganan state (`loading`, `empty`, `error`, `edge cases`) untuk **Web Back-Office (Next.js + shadcn/ui)** dan **Mobile POS (React Native / Expo + gluestack-ui)**.

---

## 1. Pembagian Aplikasi & Prinsip UX

| Aspek | Web Back-Office (Next.js) | Mobile POS (React Native / Expo) |
| --- | --- | --- |
| **Peran Utama** | `owner` (akses penuh), `kasir` (akses terbatas: Pelanggan & Kendaraan, Riwayat Transaksi) | `kasir` & `owner` (operasional kasir cepat di bengkel) |
| **Fokus Utama** | Manajemen katalog, stok masuk, CRM & riwayat lengkap, laporan omzet/laba, pengaturan bengkel & akun | Transaksi kasir cepat tanpa SPK, cari plat nomor & riwayat mobil, cetak nota thermal Bluetooth |
| **Aturan UX Konsisten** | Tanpa tombol "Simpan draft"; breadcrumb hanya di topbar; form sederhana (Tambah/Ubah entitas) di modal, form stok masuk di halaman khusus dengan tombol kembali di kiri H1; aksi tabel borderless (ikon + teks, warna merah untuk aksi destruktif/void); **tombol close `×` pada semua modal/dialog/card head wajib berbentuk tombol ikon kotak outline ber-border** (`h-8 w-8` / `h-9 w-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]`) dan **rata tengah secara vertikal (`items-center`)** terhadap blok judul + subheading (bukan dipatok absolut `top-3`/`top-4`) | Navigasi bottom tab ringkas; tombol `+` rata kanan pada baris harga katalog; modal/sheet cepat untuk pilih/tambah kendaraan dan checkout |

---

## 2. Alur Web Back-Office (Next.js)

### 2.1 Peta Navigasi (Sidebar & Routes)

```text
/login                          → Halaman Masuk (Publik)
/                               → Dashboard Ringkas (Owner only; Kasir redirect ke /customers)
/customers                      → Daftar Pelanggan & Kendaraan + Pencarian Cepat
/customers/[id]                 → Detail Pelanggan, Daftar Kendaraan & Riwayat Pengerjaan per Kendaraan
/catalog                        → Katalog Jasa & Sparepart (Owner only)
/suppliers                      → Master Data Supplier (Owner only)
/stock-in                       → Riwayat Stok Masuk (Owner only)
/stock-in/new                   → Form Tambah Stok Masuk (Dedicated Page, Owner only)
/transactions                   → Riwayat Transaksi (Owner & Kasir)
/transactions/[id]              → Detail Transaksi, Void & Cetak Nota Browser (Owner & Kasir)
/reports                        → Laporan Penjualan & Estimasi Laba Kotor (Owner only)
/users                          → Manajemen Akun Pengguna (Owner only)
/settings                       → Pengaturan Bengkel & Nota (Owner only)
```

### 2.2 Alur Detail per Halaman

#### A. Login (`/login`)
1. Pengguna memasukkan `username` dan `password`, lalu menekan **Masuk**.
2. Validasi client-side memastikan kedua field terisi.
3. Sukses: simpan `access_token` di memory aplikasi dan `refresh_token` pada cookie `HttpOnly; Secure; SameSite=Lax`, lalu ambil `/api/v1/auth/me`. Jika `role === 'owner'` arahkan ke `/`; jika `role === 'kasir'` arahkan ke `/customers`.
4. Error: tampilkan pesan inline yang jelas (kredensial salah, akun nonaktif, batas percobaan login `429 RATE_LIMITED`, atau server tidak terjangkau).

#### B. Dashboard Ringkas (`/`) — *Owner Only*
1. Menampilkan 4 kartu KPI hari ini: **Omzet Hari Ini**, **Transaksi Selesai Hari Ini**, **Sparepart Stok Menipis**, dan **Estimasi Laba Hari Ini**.
2. Panel kiri: **Transaksi Terbaru** (5 baris terakhir dengan nomor nota, plat nomor, total, metode bayar, tautan ke `/transactions/[id]`).
3. Panel kanan: **Alert Stok Menipis** (daftar sparepart dengan `stock_qty <= min_stock` beserta tombol cepat **Tambah Stok** → `/stock-in/new?itemId=...`).

#### C. Pelanggan & Kendaraan (`/customers` & `/customers/[id]`)
1. **Halaman Daftar (`/customers`):**
   - Bar pencarian tunggal di bagian atas: *"Cari plat nomor, nama pelanggan, atau no. HP..."* (debounce 300ms).
   - Tabel menampilkan: Nama Pelanggan, No. HP, Daftar Plat Nomor Kendaraan (chip/badge ringkas), Jumlah Kunjungan, Transaksi Terakhir, dan aksi **Detail**.
   - Tombol **+ Tambah Pelanggan** membuka dialog form (Nama, No. HP, Catatan, plus section opsional "Kendaraan Pertama": Plat Nomor, Merk, Model, Tahun, Warna, KM).
2. **Halaman Detail (`/customers/[id]`):**
   - Header profil pelanggan + tombol **Ubah Pelanggan**.
   - **Section Kendaraan Terdaftar:** Kartu/daftar kendaraan milik pelanggan (Plat Nomor, Merk/Model, Tahun, Warna, KM Terakhir) + tombol **+ Tambah Kendaraan** dan aksi **Ubah** per kendaraan.
   - **Section Riwayat Transaksi & Pengerjaan per Kendaraan:**
     - Filter/selector kendaraan (default: kendaraan pertama atau *"Semua Kendaraan"* jika lebih dari satu).
     - Memanggil `GET /api/v1/vehicles/:id/history`.
     - Menampilkan timeline/tabel transaksi: Tanggal, No. Nota, KM saat servis, daftar rincian **Jasa** & **Sparepart** (qty × harga), catatan pengerjaan, total, dan status (`Selesai` / `Dibatalkan`). Klik nomor nota membuka `/transactions/[id]`.

#### D. Katalog Jasa & Sparepart (`/catalog`) — *Owner Only*
1. Filter tab: **Semua**, **Jasa**, **Sparepart**, plus filter status (`Aktif` / `Nonaktif`), toggle filter **Stok Menipis**, dan kotak pencarian nama/SKU.
2. Tabel menampilkan: Nama & SKU, Jenis (`Jasa` / `Sparepart`), Kategori, Harga Jual, Harga Modal (opsional; tampil `—` jika kosong / belum pernah ada Stok Masuk dengan harga beli), Stok (`—` untuk Jasa; angka + badge peringatan amber jika `stock_qty <= min_stock`), Status (`Aktif` / `Nonaktif`), dan aksi borderless (**Ubah**, **Nonaktifkan/Aktifkan**).
3. Tombol **+ Tambah Item** membuka dialog form **Create**:
   - Pilih jenis `Jasa` atau `Sparepart`.
   - Jika `Jasa`: sembunyikan field Stok & Batas Stok Menipis; Harga Modal opsional.
   - Jika `Sparepart`: **tanpa input `Harga Modal`** (stok awal `0` dan `cost_price` kosong sampai ada pencatatan **Stok Masuk** pertama) serta tampilkan field Batas Stok Menipis. Sertakan info singkat bahwa stok awal dan harga modal dicatat lewat menu **Stok Masuk**.
4. Aksi **Ubah** membuka dialog form **Edit**:
   - Jika `Sparepart`: tampilkan `Stok Saat Ini` dan `Harga Modal` sebagai **read-only** dengan keterangan: *"Dihitung otomatis dari rata-rata Stok Masuk"* (tidak bisa diubah manual).
   - Payload `PATCH /api/v1/catalog-items/:id` untuk `Sparepart` **tidak boleh menyertakan `cost_price` maupun `stock_qty`**; backend menolak dengan `400 VALIDATION_ERROR`.
5. Tombol kelola kategori (dialog ringan untuk tambah/ubah nama kategori).

#### E. Master Data Supplier (`/suppliers`) — *Owner Only*
1. **Halaman Daftar (`/suppliers`):**
   - Bar pencarian (`search` — nama, no. HP, alamat) dan filter status (`Semua`, `Aktif`, `Nonaktif`).
   - Tabel index menampilkan: Nama Supplier, No. HP, Alamat, Catatan, Status (`Aktif` / `Nonaktif`), Jumlah Nota, dan aksi borderless (**Ubah**, **Nonaktifkan/Aktifkan**).
   - Tombol **+ Tambah Supplier** dan aksi **Ubah** membuka **modal form sederhana** (Nama Supplier wajib, No. HP opsional, Alamat opsional, Catatan opsional) dengan tombol close `×` kotak outline ber-border rata tengah vertikal (`items-center`).
   - Aksi toggle **Nonaktifkan / Aktifkan** memanggil `PATCH /api/v1/suppliers/:id` dengan `{ is_active: false }` atau `{ is_active: true }` (supplier nonaktif disembunyikan dari opsi aktif `/stock-in/new`, sementara riwayat nota tetap utuh). Endpoint `DELETE /api/v1/suppliers/:id` disediakan khusus untuk aksi hapus eksplisit (otomatis *soft-deactivate* bila sudah dipakai nota, atau hard-delete bila belum pernah dipakai).

#### F. Stok Masuk (`/stock-in` & `/stock-in/new`) — *Owner Only*
1. **Daftar Riwayat (`/stock-in`):**
   - Filter rentang tanggal, filter supplier, & pencarian nomor nota / nama supplier / no. referensi / nama sparepart.
   - Tabel menampilkan per nota penerimaan (`stock_in_receipts`): Tanggal Masuk, No. Nota (`SIN-...`), Supplier (`supplier_name ?? "Tanpa Supplier"`, sehingga nota historis dengan `supplier_id: null` namun `supplier_name` terisi tetap menampilkan snapshot namanya) & No. Referensi, Ringkasan Sparepart (jumlah jenis item & total qty masuk beserta cuplikan nama barang), Total Nilai Pembelian (`Rp ...`), Dicatat Oleh, dan aksi **Detail** (membuka dialog rincian seluruh baris item nota dari `GET /api/v1/stock-ins/:id`, termasuk stok & HPP sebelum/sesudah).
   - Tombol utama **+ Catat Stok Masuk** menuju `/stock-in/new`.
2. **Form Tambah Stok Masuk (`/stock-in/new`):**
   - Halaman khusus (*dedicated single page*, tanpa draft) dengan tombol kembali ikon panah kotak di kiri judul H1 **"Catat Stok Masuk"**.
   - **Header Nota:**
     - **Supplier:** **searchable select / combobox** yang bisa diketik untuk memfilter daftar **supplier aktif** (`GET /api/v1/suppliers?active=true&search=...`), dengan pilihan default **`Tanpa Supplier`** (`supplier_id: null`).
     - No. Referensi/Faktur Supplier (opsional), Tanggal Masuk (default hari ini), Catatan (opsional).
   - **Daftar Baris Sparepart (Multi-Item):**
     - Mendukung tombol **+ Tambah Baris Sparepart** dan tombol hapus baris (minimal 1 baris).
     - Tiap baris berisi: Pilih Sparepart (hanya item `type = 'part'` aktif, menampilkan stok & HPP saat ini; mencegah pemilihan sparepart yang sama pada lebih dari 1 baris), Jumlah Masuk (integer > 0), Harga Beli Satuan (opsional, IDR), dan **Subtotal Baris** (`qty × harga beli`, dihitung otomatis real-time; tampil `—` jika harga beli kosong).
     - **Tanpa checkbox manual *"Perbarui harga modal default di katalog"*** — sertakan keterangan ringkas bahwa **Harga Modal (HPP) katalog diperbarui otomatis** menggunakan rata-rata tertimbang (*moving weighted average*) untuk setiap baris yang mencantumkan harga beli.
     - Mendukung query param `?itemId=...` (dari tombol cepat Alert Stok Menipis di Dashboard) untuk pra-isi baris pertama.
   - **Ringkasan Total Nilai Pembelian:** Menampilkan total jumlah jenis item, total qty masuk, dan **Total Nilai Pembelian** = `SUM(COALESCE(line_total, 0))` — baris tanpa Harga Beli dihitung `0` dalam total, namun subtotal baris tersebut tetap tampil `—`.
   - Aksi: **Batal** dan **Simpan Stok Masuk** (tanpa tombol *Simpan draft*).
   - Sukses: toast konfirmasi dan kembali ke `/stock-in` dengan data terbaru.

#### G. Riwayat Transaksi (`/transactions` & `/transactions/[id]`)
1. **Daftar (`/transactions`):** Filter rentang tanggal, Metode Pembayaran (`Semua`, `Tunai`, `QRIS`, `Transfer`, `Kartu`), Status (`Semua`, `Selesai`, `Dibatalkan`), dan pencarian nomor nota / plat nomor / nama pelanggan.
2. **Detail (`/transactions/[id]`):**
   - Header: Nomor Nota, Tanggal, Kasir, Status.
   - Kartu Pelanggan & Kendaraan (atau label *Walk-in* jika tanpa kendaraan) + KM saat servis & catatan pengerjaan.
   - Tabel rincian Jasa & Sparepart + ringkasan Subtotal, Diskon, Pajak (jika > 0), Total, Metode Bayar, Nominal Bayar, Kembalian.
   - Jika `status === 'voided'`: tampilkan banner peringatan merah berisi alasan void, waktu void, dan pelaku void.
   - Aksi: **Cetak Nota** (memicu layout cetak browser) dan **Batalkan / Void Transaksi** (hanya jika `completed`, membuka dialog konfirmasi dengan input teks wajib alasan pembatalan minimal 3 karakter).

#### H. Laporan Penjualan & Estimasi Laba (`/reports`) — *Owner Only*
1. Filter preset periode (**Hari Ini**, **7 Hari Terakhir**, **Bulan Ini**, **Kustom Tanggal**).
2. 4 Kartu Ringkasan: Total Omzet, Jumlah Transaksi Selesai (+ info jumlah void), Rata-rata Transaksi, **Estimasi Laba Kotor** (dengan catatan kaki persentase item yang memiliki harga modal).
3. Breakdown Metode Pembayaran (tabel/bar visual untuk Tunai, QRIS, Transfer, Kartu).
4. Tabel Tren Penjualan Harian + Tabel Top 5 Jasa & Top 5 Sparepart.

#### I. Akun (`/users`) & Pengaturan Bengkel (`/settings`) — *Owner Only*
1. **`/users`:** Daftar akun (Nama, Username, Peran, Status, Login Terakhir), tombol **+ Tambah Akun**, aksi **Ubah / Reset Password** dan **Nonaktifkan/Aktifkan** (disabled pada akun sendiri).
2. **`/settings`:** Form profil bengkel (Nama Bengkel, Alamat, No. HP/WA, Header Nota, Footer Nota, Tarif Pajak `%` default `0`) + pratinjau langsung tampilan header/footer nota.

### 2.3 Standar Tombol Close (`×`) pada Modal, Dialog & Card Head
Seluruh modal, dialog, dan card head yang memiliki tombol tutup (`×`) pada Web Back-Office — termasuk `catalog-item-dialog`, `customer-form-dialog`, `vehicle-form-dialog`, `user-dialog`, `void-dialog`, `stock-in-detail-dialog`, dialog kategori, dan dialog supplier — wajib menerapkan standar konsisten berikut:
- **Bentuk & Border:** tombol ikon kotak ber-pembungkus **outline ber-border** berukuran `h-8 w-8` atau `h-9 w-9` (`rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]`).
- **Alignment Vertikal:** header menggunakan layout flex `items-center justify-between` sehingga tombol `×` **rata tengah secara vertikal** terhadap blok judul + subheading (tidak dipatok absolut `top-3` / `top-4`).

---

## 3. Alur Mobile POS (React Native / Expo)

### 3.1 Peta Navigasi (Bottom Tabs + Stack)

```text
AuthStack:
  └── LoginScreen

MainTabs:
  ├── Tab 1: Kasir (POSStack)
  │     ├── PosCatalogScreen          (Pilih Jasa & Sparepart + Ringkasan Keranjang)
  │     ├── CustomerVehiclePickerModal (Cari/Pilih atau Tambah Cepat Pelanggan & Kendaraan)
  │     ├── CheckoutScreen            (Review Keranjang, KM, Catatan, Diskon, Pembayaran Manual)
  │     └── ReceiptPreviewScreen      (Pratinjau Nota + Cetak Bluetooth ESC/POS)
  ├── Tab 2: Kendaraan (VehicleStack)
  │     ├── VehicleSearchScreen       (Cari Cepat Plat Nomor / Nama / HP)
  │     └── VehicleHistoryScreen      (Detail Kendaraan + Riwayat Pengerjaan + CTA "Transaksi Baru")
  ├── Tab 3: Riwayat (TransactionStack)
  │     ├── TransactionListScreen     (Riwayat Transaksi Hari Ini / Filter Tanggal)
  │     └── TransactionDetailScreen   (Detail, Cetak Ulang Nota, Void wajib alasan)
  └── Tab 4: Lainnya (SettingsStack)
        └── PrinterAndProfileScreen   (Pairing Printer Thermal Bluetooth, Test Print, Profil & Logout)
```

### 3.2 Autentikasi & Alur Utama Kasir (Happy Path End-to-End)
0. **Login Mobile:** Setelah `POST /api/v1/auth/login` berhasil, simpan `access_token` dan `refresh_token` secara terenkripsi menggunakan `expo-secure-store` (`SecureStore`).
1. Kasir membuka Tab **Kasir**.
2. **(Opsional tapi dianjurkan)** Kasir mengetuk bar **Pelanggan & Kendaraan** di bagian atas:
   - Ketik plat nomor (mis. `B 1234` atau `B1234`).
   - Jika ditemukan: tap kendaraan untuk mengaitkan ke keranjang (juga tersedia tombol info cepat untuk mengintip riwayat servis terakhir).
   - Jika belum terdaftar: tap **+ Tambah Baru**, isi Nama Pelanggan, No. HP (opsional), Plat Nomor, Merk, Model → simpan dan otomatis terpasang di keranjang.
3. Kasir memilih item dari daftar **Jasa** / **Sparepart** (filter tab + pencarian):
   - Mengetuk tombol `+` (rata kanan baris harga) menambahkan item ke keranjang; jika sudah ada, muncul stepper `- qty +`.
   - Untuk sparepart dengan stok 0, tombol `+` dinonaktifkan dengan label *"Stok Habis"*.
4. Bar melayang bawah menampilkan jumlah item & subtotal → tap **Lanjut Bayar** menuju `CheckoutScreen`.
5. Di `CheckoutScreen`:
   - Input opsional: **KM Saat Servis** (jika kendaraan dipilih), **Catatan Pengerjaan**, **Diskon (Rp)**.
   - Pilih metode bayar manual: **Tunai**, **QRIS**, **Transfer**, atau **Kartu**.
   - Jika **Tunai**: input nominal uang diterima (disediakan tombol cepat *Uang Pas*, `+50.000`, `+100.000`), sistem langsung menghitung **Kembalian** secara real-time. Tombol **Selesaikan Transaksi** nonaktif jika nominal bayar < total.
   - Jika **QRIS / Transfer / Kartu**: nominal bayar otomatis sama dengan total; kasir mengonfirmasi setelah melihat bukti pembayaran pelanggan.
6. Tap **Selesaikan Transaksi** → `POST /api/v1/transactions` (dengan header `Idempotency-Key` UUID per sesi checkout agar klik ganda tidak membuat transaksi duplikat).
7. Sukses → pindah ke `ReceiptPreviewScreen`:
   - Menampilkan pratinjau nota thermal.
   - Tombol **Cetak Nota** (mengirim byte ESC/POS ke printer Bluetooth terpilih) dan **Transaksi Baru** (mengosongkan keranjang dan kembali ke `PosCatalogScreen`).

---

## 4. Matriks State: Loading, Empty, Error & Edge Cases

| Area / Layar | Loading State | Empty State | Error State & Pemulihan |
| --- | --- | --- | --- |
| **Login (Web & Mobile)** | Spinner di dalam tombol *Masuk*, input disabled | N/A | Banner/inline error spesifik (*Username/password salah*, *Akun nonaktif*, *Gagal terhubung ke server*) |
| **Dashboard (Web)** | 4 skeleton KPI card + skeleton 5 baris tabel | *"Belum ada transaksi hari ini"* & *"Semua stok sparepart aman"* | Banner error + tombol **Muat Ulang** per panel |
| **Daftar Pelanggan / Pencarian Plat Nomor** | Skeleton baris / spinner kecil di input cari | Jika data kosong: ilustrasi ringan + CTA **+ Tambah Pelanggan**. Jika pencarian nihil: *"Plat/pelanggan tidak ditemukan"* + CTA **Tambah Baru** dengan teks pencarian pra-isi | Toast/banner error jaringan + tombol **Coba Lagi** |
| **Riwayat Pengerjaan Kendaraan** | Skeleton kartu riwayat | *"Kendaraan ini belum memiliki riwayat transaksi."* + CTA **Mulai Transaksi** (Mobile) | Pesan error + tombol **Muat Ulang** |
| **Katalog Jasa & Sparepart** | Skeleton tabel / list item | *"Belum ada item katalog"* + CTA **+ Tambah Item** (Owner) atau *"Katalog belum tersedia"* (Kasir) | Banner error + **Coba Lagi**; saat create/edit tampilkan validasi per field (mis. SKU duplikat) |
| **Checkout Transaksi POS** | Tombol *Selesaikan Transaksi* disabled + spinner; blokir back navigation sementara | Keranjang kosong: tombol *Lanjut Bayar* disabled | **409 `INSUFFICIENT_STOCK`**: dialog menyebutkan item & sisa stok terbaru, refresh katalog agar kasir menyesuaikan qty. **Network timeout**: retry aman menggunakan `Idempotency-Key` yang sama |
| **Void Transaksi** | Spinner di tombol konfirmasi *Ya, Batalkan* | N/A | Validasi alasan < 3 karakter inline; **409 `ALREADY_VOIDED`**: refresh detail transaksi & tampilkan status terbaru |
| **Cetak Nota Bluetooth (Mobile)** | Indikator *"Mencetak..."* | Printer belum dipasangkan: banner *"Printer belum terhubung"* + tombol **Atur Printer** | Gagal kirim Bluetooth: dialog *"Gagal mencetak ke printer"* dengan opsi **Coba Cetak Ulang** atau **Lewati & Selesai** (transaksi tetap tersimpan aman) |
| **Sesi Kadaluwarsa (`401`)** | Silent refresh token di background (1× percobaan) | N/A | Jika refresh gagal: hapus `access_token` memory + cookie refresh (Web) atau hapus kunci `SecureStore` (Mobile), tampilkan toast *"Sesi berakhir, silakan masuk kembali"*, redirect ke Login |
