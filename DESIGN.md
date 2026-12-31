# AutoPOS — Design System (Bengkel Mobil POS)

> Status: Draft untuk review Founder — Checkpoint 1 (POSA-119).
> Brand placeholder netral **AutoPOS**. Dokumen ini adalah SSOT visual untuk Web Back-Office (Next.js + shadcn/ui) dan Mobile POS (React Native / Expo + gluestack-ui).

## 1. Prinsip Desain

- **Quiet SaaS.** Bersih, tajam, modern, tanpa dekorasi berlebihan. Fokus pada data operasional bengkel: pelanggan, kendaraan, transaksi, stok.
- **Satu aksen, banyak netral.** Teal aksi `#0F766E` (Industrial-Minimal: Graphite + Electric Teal) hanya untuk aksi utama, link, dan state aktif. Amber hanya untuk makna peringatan (stok menipis). Merah hanya untuk destruktif (hapus, pembatalan).
- **Cepat dibaca kasir.** Angka memakai `font-variant-numeric: tabular-nums`, format Rupiah Indonesia (`Rp 285.000`), target sentuh mobile minimal 44 px.
- **Padat tapi lapang.** Tabel & form rapat secara horizontal, tetapi setiap blok punya jarak napas yang konsisten.
- **Light & dark parity.** Semua token punya pasangan nilai; tidak ada warna hardcode di komponen.
- **Tanpa AI-SLOP.** Tidak ada gradient ungu-biru/cyan, emoji sebagai ikon, border kiri berwarna pada kartu, metrik karangan, atau testimoni fiktif. Semua ikon dari **Lucide** (`lucide-react` / `lucide-react-native`). Ilustrasi empty state dari **unDraw** yang di-tint ke token aksen.

## 2. Brand & Logo

- Wordmark: **AutoPOS** — Inter SemiBold, tracking `-0.02em`.
- Logomark original: kunci pas geometris di dalam bidang mobil/hexagon sederhana, satu warna (currentColor), 24/32 px. Di light memakai `--text`; di dark memakai `--text`.
- Tidak memakai logo, nama, domain, email, atau aset internal pihak lain. Brand client boleh mengganti wordmark/logomark tanpa mengubah token.

## 3. Token Warna

### Light

| Token | Nilai | Pemakaian |
|---|---|---|
| `--bg` | `#F3F5F4` | Latar aplikasi |
| `--surface` | `#FFFFFF` | Kartu, panel, tabel |
| `--surface-2` | `#ECF0EE` | Header tabel, hover baris, input disabled |
| `--surface-3` | `#E2E8E5` | Latar tersier / hover kuat |
| `--border` | `#DCE3E0` | Border kartu, divider, input |
| `--border-strong` | `#BCC9C4` | Hover border input, fokus ring netral |
| `--text` | `#0E1513` | Teks utama, judul, angka |
| `--text-muted` | `#5B6B65` | Label, caption, placeholder |
| `--accent` | `#0F766E` | Tombol primer, link, tab aktif, focus ring |
| `--accent-hover` | `#115E59` | Hover tombol primer |
| `--accent-soft` | `#E3F3F0` | Latar item aktif navigasi, badge info |
| `--accent-contrast` | `#FFFFFF` | Teks di atas aksen |
| `--accent-ring` | `rgba(15, 118, 110, 0.26)` | Ring fokus halus |
| `--success` | `#166534` | Badge lunas/aktif, delta positif |
| `--success-soft` | `#E7F5EB` | Latar badge sukses |
| `--success-border` | `#9ED0AE` | Border badge sukses |
| `--warn` | `#B45309` | Teks peringatan stok menipis |
| `--warn-soft` | `#FDF3E1` | Latar badge stok menipis |
| `--warn-border` | `#F1D7A4` | Border badge peringatan |
| `--danger` | `#B91C1C` | Hapus, batalkan, error |
| `--danger-hover` | `#991B1B` | Hover aksi destruktif |
| `--danger-soft` | `#FDECEC` | Latar badge gagal/dibatalkan |
| `--danger-border` | `#F0A8A8` | Border badge gagal/dibatalkan |
| `--danger-contrast` | `#FFFFFF` | Teks di atas tombol danger |
| `--overlay` | `rgba(10, 18, 16, 0.48)` | Backdrop dialog/sheet |
| `--plate-bg` | `#0F1614` | Latar pill plat nomor |
| `--plate-text` | `#F2F6F4` | Teks pill plat nomor |
| `--plate-border` | `#2C3A35` | Border pill plat nomor |

### Dark

| Token | Nilai | Pemakaian |
|---|---|---|
| `--bg` | `#0B1110` | Latar aplikasi |
| `--surface` | `#111A18` | Kartu, panel, tabel |
| `--surface-2` | `#172320` | Header tabel, hover baris, input disabled |
| `--surface-3` | `#1D2D29` | Latar tersier / hover kuat |
| `--border` | `#22312D` | Border kartu, divider, input |
| `--border-strong` | `#334742` | Hover border input |
| `--text` | `#E7EEEB` | Teks utama |
| `--text-muted` | `#8EA39C` | Label, caption, placeholder |
| `--accent` | `#2DD4BF` | Tombol primer, link, tab aktif |
| `--accent-hover` | `#5EEAD4` | Hover tombol primer |
| `--accent-soft` | `#0D2B27` | Latar item aktif navigasi, badge info |
| `--accent-contrast` | `#04241F` | Teks di atas aksen |
| `--accent-ring` | `rgba(45, 212, 191, 0.32)` | Ring fokus halus |
| `--success` | `#4ADE80` | Badge lunas/aktif |
| `--success-soft` | `#0E2819` | Latar badge sukses |
| `--success-border` | `#2C6A44` | Border badge sukses |
| `--warn` | `#FBBF24` | Teks peringatan stok menipis |
| `--warn-soft` | `#2A2110` | Latar badge stok menipis |
| `--warn-border` | `#4A3A16` | Border badge peringatan |
| `--danger` | `#F87171` | Hapus, batalkan, error |
| `--danger-hover` | `#FCA5A5` | Hover aksi destruktif |
| `--danger-soft` | `#2B1515` | Latar badge gagal/dibatalkan |
| `--danger-border` | `#7A3434` | Border badge gagal/dibatalkan |
| `--danger-contrast` | `#2A0808` | Teks di atas tombol danger |
| `--overlay` | `rgba(0, 0, 0, 0.62)` | Backdrop dialog/sheet |
| `--plate-bg` | `#1B2A26` | Latar pill plat nomor |
| `--plate-text` | `#F2F6F4` | Teks pill plat nomor |
| `--plate-border` | `#3B504A` | Border pill plat nomor |

### Aturan warna

- Aksen tidak pernah dipakai sebagai latar besar; maksimal tombol, pill, ikon aktif, dan ring fokus.
- Status stok: `aman` (netral/sukses), `menipis` (amber), `habis` (danger).
- Status transaksi: `Lunas` (success), `Dibatalkan` (danger), `Menunggu` tidak dipakai di MVP (pembayaran manual langsung lunas).
- Kontras teks utama di permukaan ≥ 7:1; teks muted ≥ 4.5:1.

## 4. Tipografi

- Font UI: **Inter** (fallback `system-ui, -apple-system, "Segoe UI", sans-serif`).
- Font angka/plat: **JetBrains Mono** untuk plat nomor dan nomor nota; semua nominal memakai Inter dengan `tabular-nums`.
- Skala:

| Peran | Ukuran | Line-height | Weight | Tracking |
|---|---|---|---|---|
| Display / angka KPI | 28 px | 34 px | 700 | `-0.02em` |
| H1 halaman | 22 px | 28 px | 650 (600) | `-0.02em` |
| H2 section / judul kartu | 16 px | 22 px | 600 | `-0.01em` |
| Body | 14 px | 20 px | 400 | 0 |
| Body medium / label tabel | 13 px | 18 px | 500 | 0 |
| Caption / helper | 12 px | 16 px | 400 | 0 |
| Micro / eyebrow | 11 px | 14 px | 600 | `0.04em` uppercase |
| Nominal KPI / total | 24–28 px | 1.2 | 700 | `-0.02em`, tabular |
| Plat nomor | 12–13 px | 1.2 | 600 | `0.02em`, mono |

- Angka uang: `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })` → `Rp 285.000`.
- Tanggal: `12 Des 2026`, waktu `14:32`. Zona waktu mengikuti pengaturan bengkel.

## 5. Spacing, Radius, Elevasi

- Grid 4 px. Skala umum: 4, 8, 12, 16, 20, 24, 32, 40.
- Padding halaman web: 24 px (desktop), 16 px (tablet); lebar konten maksimum 1320 px.
- Padding kartu: 20 px; padding sel tabel: 12 px × 16 px; tinggi baris tabel 48 px.
- Gap form: 16 px antar field, 20 px antar grup.
- Radius: `--radius-sm: 6px` (badge, input kecil), `--radius: 10px` (tombol, input, item nav), `--radius-lg: 14px` (kartu, dialog, sheet), `--radius-full: 999px` (avatar, pill).
- Elevasi (refresh POSA-219): light memakai border 1 px + `--shadow-card: 0 1px 2px rgba(14,21,19,.05), 0 1px 3px rgba(14,21,19,.04)`; hover kartu (KPI & card produk POS) memakai `--shadow-card-hover: 0 6px 16px rgba(14,21,19,.09)`; dark memakai border 1 px + `--shadow-card: 0 1px 2px rgba(0,0,0,.35)` dan `--shadow-card-hover: 0 8px 20px rgba(0,0,0,.45)` (tanpa bayangan lebar). Dialog/dropdown/toast: `--shadow-pop: 0 16px 40px rgba(10,18,16,.18)` light / `0 16px 40px rgba(0,0,0,.45)` dark.
- Surface depth: `--bg` canvas → `--surface` kartu → `--surface-2` aside/hover → `--surface-3` hover kuat. Kartu POS terpilih memakai `--tint-accent` (light `rgba(15,118,110,.10)`) atau ring 1 px `--accent`, bukan gradient.
- Kontrol form seragam: tinggi **40 px** web, **48 px** mobile; font 14 px; radius 10 px; border 1 px `--border`; focus ring 2 px `--accent` offset 1 px.

## 5a. Paket Ilustrasi Lokal (`web/public/illustrations/`)

Ilustrasi SVG gaya **unDraw** dibuat orisinal (flat, geometris, sedikit bayangan), disimpan **lokal** (tanpa hotlink), dan di-tint ke aksen hijau AutoPOS.

| File | Pemakaian | Ukuran tampil |
|---|---|---|
| `login-workshop.svg` | Hero panel kanan halaman Login (rasio 3:2) | lebar maks. 420 px, tinggi ±210–280 px |
| `empty-cart.svg` | Keranjang POS kosong (Langkah 1 panel kanan) | 96–120 px (default 112 px) |
| `empty-data.svg` | Empty state tabel/halaman (Pelanggan, Katalog, Riwayat, Stok Masuk, Supplier, Laporan) | 96–120 px (default 112 px) |
| `no-access-error.svg` | State tanpa akses / error halaman | 96–120 px (default 112 px) |

- **Tint & tema:** setiap SVG memakai variabel `--accent`, `--accent-soft`, `--surface`, `--surface-2`, `--border`, `--text`, `--text-muted` (fallback hex light + override `prefers-color-scheme: dark`). Saat di-inline di React, token aplikasi (`.dark`) otomatis dipakai; saat dimuat lewat `<img>`, fallback gelap mengikuti preferensi sistem.
- **Aksesibilitas:** ilustrasi dekoratif `aria-hidden="true" focusable="false"`; jika bermakna, sediakan `alt` deskriptif. Jangan menaruh teks penting di dalam SVG.
- **Riset referensi (SSOT 68ae57a9):** Dribbble *BrightPOS — Point of Sale Dashboard UI* (aksen hijau, hierarki data jelas), Behance *Garage Management Dashboard* & *Modern Garage Management Dashboard* (navigasi bengkel, beban kognitif rendah), unDraw (gaya ilustrasi flat dengan satu warna aksen) dan Figma Community *Empty States: Perfect SVG Illustrations*. Tidak menyalin layout atau signature visual Posafecto SaaS v2.

## 5b. Visual Refresh (POSA-219, CP1 Mini)

Proposal yang menaikkan kedalaman visual tanpa mengubah struktur informasi. Lihat preview interaktif `docs/design-preview/visual-refresh.html`.

- **KPI StatCard:** ikon Lucide 16 px di dalam chip 34 px (`--radius: 10px`). Chip `--accent-soft`/`--accent` hanya untuk metrik utama (Penjualan Hari Ini); metrik pendukung memakai `--surface-2`/`--text-muted`; metrik peringatan memakai `--warn-soft`/`--warn`. Label 12.5 px medium muted; nilai 26–28 px bold `-0.02em` tabular; hint 12 px dengan dot semantik. Hover: border `--border-strong` + `--shadow-card-hover`. Tanpa border kiri berwarna dan tanpa gradient.
- **Card produk POS:** min-height 132 px, padding 14 px, radius 14 px, `--shadow-card`. Hover: border `--accent` + `--shadow-card-hover` + `translateY(-1px)`. Active: `scale(.995)`. Terpilih (qty > 0): border `--accent` + ring 1 px inset. Stok habis: opacity 62% + tombol `+` disabled. Badge stok menempel kanan atas (Menipis = amber, Habis = danger). Tombol tambah 36 px `--accent-soft` → hover `--accent` dengan ikon `--accent-contrast`; stepper qty 36 px. Harga 13.5 px bold tabular.
- **Badge/pill:** tinggi 22 px, radius penuh, teks 11.5 px SemiBold, latar soft + teks semantik; `success`, `danger`, `warn`, & `muted` memakai border tipis. Status selalu berteks.
- **Spacing:** padding kartu 20 px (KPI/POS 20 px, panel POS 16 px), gap grid 16 px, section gap 16–20 px; header tabel `UPPERCASE` 11 px.
- **Panel POS 2 langkah (selaras POSA-218):** header & footer `shrink-0`, hanya area tengah yang scroll; Langkah 1 `Keranjang` (Pelanggan & Kendaraan → daftar item → ringkasan + `Lanjut Bayar`), Langkah 2 `Pembayaran` (tombol `Kembali` → ringkasan → metode → uang diterima + kembalian → `Bayar & Simpan`). Empty cart memakai `empty-cart.svg` 112 px.
- **Login (selaras POSA-217):** form `w-full` (tanpa `max-w-[380px]`), tiga kotak ikon seragam `--accent-soft`/`--accent`, ilustrasi `login-workshop.svg` di atas panel kanan.

## 6. Komponen & State

Setiap komponen wajib punya state: **default, hover, active, focus-visible, disabled, loading, empty, error**.

### Tombol

| Varian | Default | Hover | Active | Disabled | Loading |
|---|---|---|---|---|---|
| Primary | bg `--accent`, teks putih | bg `--accent-hover` | scale 0.99 / gelap | opacity 45%, cursor not-allowed | spinner Lucide + label tetap |
| Secondary | bg `--surface`, border `--border`, teks `--text` | bg `--surface-2` | bg `--surface-2` | opacity 45% | spinner |
| Ghost | transparan, teks `--text-muted` | bg `--surface-2` | bg `--surface-2` | opacity 45% | spinner |
| Danger | bg `--danger`, teks putih | bg `--danger-hover` | — | opacity 45% | spinner |
| Table action (borderless) | ikon + teks, tanpa border/latar | latar `--surface-2`, radius 8 px | — | opacity 45% | spinner kecil |

- Aksi destruktif di tabel (Hapus, Batalkan) selalu memakai `--danger` dan wajib dialog konfirmasi (alasan wajib untuk pembatalan transaksi).
- Tombol kembali pada halaman form (mis. Stok Masuk): **ikon panah di dalam kotak (square-arrow-left / arrow-left-square) di kiri H1**, varian secondary ghost, `aria-label="Kembali"`. Bukan breadcrumb.

### Input & Form

- Label 13 px medium di atas field; helper 12 px muted; error 12 px `--danger` + ikon `circle-alert`.
- Select memakai chevron Lucide; date picker memakai ikon kalender; input nominal Rupiah memakai prefix `Rp` di dalam field.
- Checkbox dan radio memakai komponen shadcn/ui (web) dan gluestack-ui (mobile); tidak ada switch ganda di tabel.
- State loading: skeleton shimmer netral (`--surface-2`) dengan radius sama; state error: banner `--danger-soft` + tombol "Coba lagi"; state empty: ilustrasi lokal gaya unDraw **96–120 px** (default 112 px, lihat §5a) + satu kalimat + CTA bila relevan.
- **Tidak ada tombol "Simpan draft"** di form mana pun.

### Tabel

- Header: latar transparan, teks 11 px uppercase muted, border bawah 1 px.
- Baris: 48 px, hover `--surface-2`, divider bawah 1 px `--border`.
- Kolom angka/nominal rata kiri + tabular-nums (selaras POSA-217); plat nomor memakai mono pill netral. Header & sel nominal memakai perataan yang sama agar mudah dipindai.
- Aksi baris: borderless **ikon + teks**, rata kanan; `Edit`, `Nonaktifkan`/`Aktifkan`; `Hapus`/`Batalkan` berwarna danger.
- Status memakai badge pill lembut (soft background + teks semantik), bukan toggle switch.
- Responsif: di bawah 768 px web, tabel menjadi daftar kartu bertumpuk (bukan scroll horizontal).

### Navigasi

- Web: sidebar kiri 240 px (logo, grup menu, profil di bawah), topbar 56 px berisi **breadcrumb satu-satunya tempat breadcrumb** + aksi global (tema, notifikasi ringan, avatar). Menu aktif: latar `--accent-soft`, teks `--accent`, ikon Lucide. Dropdown akun di sidebar desktop terbuka ke kanan (`side="right"`) agar tidak menutupi navigasi (POSA-217).
- Mobile: tanpa sidebar; header halaman + bottom nav untuk Kasir, Riwayat, Pelanggan opsional; alur checkout memakai bottom sheet/full-screen sheet.
- Breadcrumb tidak muncul di dalam kartu atau konten halaman.

### Feedback

- Toast pojok kanan bawah (mobile: atas), durasi 4 detik, ikon semantik.
- Dialog konfirmasi destruktif: judul tindakan, ringkasan dampak, tombol batal (secondary) + tombol destruktif (danger).
- Badge stok menipis di dashboard memakai amber; klik menuju Katalog terfilter stok menipis.

## 7. Layout Web Back-Office

- Sidebar: Dashboard, Pelanggan & Kendaraan, Katalog, Stok Masuk, Riwayat Transaksi, Laporan, Akun, Pengaturan.
- Konten: judul halaman H1 + deskripsi singkat + aksi primer di kanan (satu aksi primer per halaman).
- Dashboard: 4 kartu KPI (Penjualan hari ini, Transaksi selesai, Estimasi laba kotor, Sparepart stok menipis) → tabel Transaksi Terbaru → panel Stok Menipis. Kartu KPI tanpa border aksen kiri; ikon Lucide dalam chip (aksen untuk metrik utama, netral untuk pendukung, amber untuk peringatan); konteks pembanding berupa teks kecil (mis. "sejak 00:00").
- Pelanggan & Kendaraan: daftar dengan pencarian tunggal cepat placeholder "Cari plat nomor, nama, atau no. HP…" (debounce 250 ms, hasil ≤ 250 ms), filter jumlah kendaraan tidak diperlukan. Detail pelanggan: header identitas + tombol Edit; kartu Kendaraan (plat mono, merk/model, tahun, warna, km); tab per kendaraan menampilkan **Riwayat Belanja & Pengerjaan** lengkap (tanggal, nota, km, daftar jasa + sparepart, total, metode, catatan).
- Katalog Jasa & Sparepart: tab `Semua`, `Jasa`, `Sparepart`; pencarian; tombol "Tambah Item". Tabel: Nama, Jenis badge, Harga Jual, Harga Modal (opsional, tampil "—" untuk Jasa), Stok (khusus sparepart; badge menipis/habis), Status, Aksi. Status aktif/nonaktif hanya badge + aksi teks, tanpa toggle switch ganda. Form item: nama, jenis, harga jual, harga modal opsional, stok awal (hanya sparepart), status.
- Stok Masuk: halaman form khusus (bukan dialog), tombol kembali ikon panah kotak di kiri H1 "Stok Masuk". Field: Sparepart, Jumlah, Harga modal satuan (opsional), Tanggal, Supplier (opsional), Catatan (opsional). Aksi: Batal + "Simpan Stok Masuk". Tanpa draft. Tabel riwayat stok masuk ringkas di bawah form.
- Riwayat Transaksi: filter rentang tanggal, metode, status, pencarian nota/plat/nama; tabel dengan aksi Detail, Cetak Nota, Batalkan (danger, alasan wajib). Detail transaksi menampilkan item, pembayaran, kembalian, dan tombol Cetak.
- Laporan: filter periode (Hari ini, 7 hari, Bulan ini, kustom); kartu ringkasan Penjualan, Estimasi Laba Kotor, Jumlah Transaksi, Rata-rata/transaksi; tabel breakdown per metode pembayaran dan item terjual; catatan estimasi laba memakai harga modal saat transaksi, item tanpa modal dihitung omit dan ditandai.
- Akun: daftar pengguna dengan peran `Owner/Admin` atau `Kasir`, status aktif, aksi Edit / Nonaktifkan; tambah pengguna; tidak menghapus akun sendiri.
- Pengaturan Bengkel: identitas bengkel (nama, alamat, telepon, footer nota), ambang stok menipis, format nomor nota, preferensi cetak; simpan dengan tombol primer.

## 8. Layout Mobile POS

- Token warna, tipografi, radius, dan semantik sama dengan web. Komponen gluestack-ui, ikon Lucide React Native.
- Target sentuh ≥ 44 px; kontras luar ruangan; tinggi kontrol form 48 px; font 14–16 px.
- **Login:** logo AutoPOS, field email/username + kata sandi, tombol primer "Masuk", tautan bantuan ke owner.
- **Kasir / POS:** header nama kasir + shift; pencarian item; tab `Jasa` / `Sparepart`; daftar item dengan nama, harga, dan tombol **`+` rata kanan baris harga** (tombol bulat 36 px, aksen); item di keranjang menampilkan stepper `− qty +`. Bar keranjang bawah menampilkan jumlah item + total + tombol "Lanjut ke Pembayaran". Tombol "Pelanggan" membuka sheet **Pilih/Tambah Pelanggan & Kendaraan** dengan pencarian plat nomor/nama/HP; hasil menampilkan pelanggan + kendaraan; opsi "Tambah pelanggan baru" dan "Tambah kendaraan".
- **Checkout:** ringkasan item ringkas, total, pilihan metode (Tunai, QRIS, Transfer, Kartu) sebagai segmented control; Tunai menampilkan input "Uang diterima" + saran nominal cepat + **Kembalian** real-time; metode non-tunai menampilkan field referensi opsional (4 digit terakhir kartu / nomor referensi transfer). Tombol primer "Bayar & Cetak Nota". Validasi uang diterima < total menampilkan error inline.
- **Riwayat & Cari Plat Nomor:** pencarian plat nomor di atas; saat plat dipilih, tampil kartu kendaraan + timeline "Pernah dikerjakan" (tanggal, km, jasa, sparepart, total, kasir); daftar transaksi terbaru di bawahnya dengan filter tanggal sederhana.
- **Nota Thermal:** pratinjau struk 58 mm (mono, tabular, font 12 px), berisi nama bengkel, alamat/telepon, nomor nota, tanggal, pelanggan, kendaraan/plat, daftar item + qty + subtotal, total, metode, tunai, kembalian, catatan, footer "Terima kasih". Aksi: Cetak Thermal (Bluetooth) dan Bagikan. Tidak ada data karangan/testimoni.

## 9. Mobile ↔ Web Mapping

| Kapabilitas | Web Back-Office | Mobile POS |
|---|---|---|
| Login | Ya | Ya |
| Dashboard | Ya | Tidak |
| Kasir/Checkout | Tidak | Ya |
| Pelanggan & Kendaraan | Ya (CRUD + riwayat detail) | Ya (pilih/tambah cepat + cari plat) |
| Katalog | Ya (CRUD) | Baca untuk kasir |
| Stok Masuk | Ya | Tidak |
| Riwayat + Cari Plat | Ya (global) | Ya (prioritas plat nomor) |
| Laporan | Ya | Tidak |
| Akun & Pengaturan | Ya | Tidak |
| Nota | Cetak browser | Pratinjau thermal + cetak Bluetooth |

## 10. Aksesibilitas

- Fokus terlihat jelas (ring 2 px `--accent`) pada semua elemen interaktif; urutan tab logis. Kelas `.focus-ring` memakai ring halus (`color-mix` aksen 25%) tanpa `ring-offset-1` (selaras POSA-217).
- Semua ikon dekoratif `aria-hidden`; tombol ikon-only punya `aria-label`.
- Status tidak hanya bergantung warna: badge selalu berteks (Lunas, Dibatalkan, Menipis, Habis).
- Dialog/sheet memerangkap fokus, `Esc` menutup, fokus kembali ke pemicu.
- Kontras target WCAG AA; area sentuh mobile ≥ 44 px; dukung `prefers-reduced-motion`.
- Bahasa antarmuka: Indonesia konsisten; format Rupiah & tanggal Indonesia.

## 11. Anti-SLOP Checklist (wajib lolos review)

- [ ] Tidak ada `#6366f1`/indigo default atau gradient hero ungu-biru/cyan.
- [ ] Tidak ada emoji sebagai ikon; seluruh ikon Lucide.
- [ ] Tidak ada kartu dengan border kiri berwarna.
- [ ] Tidak ada metrik karangan ("10x lebih cepat", "99.9% uptime") atau testimoni fiktif.
- [ ] Tidak ada data ganda/placeholder lorem; satu set data contoh konsisten antar layar.
- [ ] Tidak ada tombol "Simpan draft".
- [ ] Aksi tabel borderless ikon + teks; danger untuk hapus/batal.
- [ ] Breadcrumb hanya di topbar; tombol kembali ikon panah kotak di kiri H1 untuk form pages.
- [ ] Tidak ada toggle switch di tabel status; status memakai badge.
- [ ] Tinggi & font kontrol form seragam.
- [ ] Light dan dark sama-sama diperiksa.

## 12. Preview Interaktif

- File: `docs/design-preview/index.html` (HTML + Tailwind, satu file mandiri) untuk seluruh layar Web Back-Office dan Mobile POS.
- **Visual Refresh CP1 Mini (POSA-219):** `docs/design-preview/visual-refresh.html` — preview mandiri (tanpa Tailwind CDN) berisi Login, Dashboard, POS 2 langkah interaktif, Empty State, dan Token & State; mendukung toggle Light/Dark, serta mode screenshot bersih via `?shot=1&screen=login|dashboard|pos|empty&theme=light|dark`.
- Navigasi kiri: seluruh layar Web Back-Office dan Mobile POS dalam frame ponsel.
- Header preview: toggle **Light / Dark**, petunjuk interaksi (tab Katalog, pencarian plat mobile, metode pembayaran + kembalian, tab kendaraan di detail pelanggan).
- Preview bukan kode produksi; implementasi memakai shadcn/ui (web) dan gluestack-ui (mobile) dengan token yang sama.

## 13. Handoff Implementasi

- Web: Next.js App Router + shadcn/ui; pindahkan token ke `globals.css` sebagai CSS vars dan `tailwind.config.ts`; ikon `lucide-react`; empty state memakai ilustrasi lokal di `web/public/illustrations/` (`empty-data.svg`, `empty-cart.svg`, `no-access-error.svg`, `login-workshop.svg`) — bisa via `<img>` atau komponen inline yang mewarisi token tema.
- Mobile: Expo + gluestack-ui; token yang sama dalam theme gluestack; `lucide-react-native`; cetak thermal via modul Bluetooth yang disepakati di spec.
- Nama file/route mengikuti `docs/app-flow.md` dan kontrak API mengikuti `docs/api-contract.md` (POSA-120).
