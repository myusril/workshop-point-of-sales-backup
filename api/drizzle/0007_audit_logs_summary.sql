ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "summary" text;--> statement-breakpoint
UPDATE "audit_logs"
SET "summary" = CASE "action"
  WHEN 'auth.change_password' THEN 'Mengubah kata sandi akun'
  WHEN 'user.create' THEN 'Menambahkan pengguna ' || COALESCE(NULLIF("metadata"->>'name', ''), NULLIF("metadata"->>'username', ''), 'baru')
  WHEN 'user.update' THEN 'Mengubah data pengguna ' || COALESCE(NULLIF("metadata"->>'name', ''), NULLIF("metadata"->>'username', ''), 'pengguna')
  WHEN 'role.create' THEN 'Menambahkan peran ' || COALESCE(NULLIF("metadata"->>'name', ''), 'baru')
  WHEN 'role.update' THEN 'Mengubah peran ' || COALESCE(NULLIF("metadata"->>'name', ''), NULLIF("metadata"->>'code', ''), 'peran')
  WHEN 'role.delete' THEN 'Menghapus peran ' || COALESCE(NULLIF("metadata"->>'name', ''), 'peran')
  WHEN 'role.permissions.update' THEN 'Mengubah hak akses peran ' || COALESCE(NULLIF("metadata"->>'role_code', ''), 'peran')
  WHEN 'settings.update' THEN 'Mengubah pengaturan bengkel'
  WHEN 'customer.create' THEN 'Menambahkan pelanggan ' || COALESCE(NULLIF("metadata"->>'name', ''), 'baru')
  WHEN 'customer.update' THEN 'Mengubah data pelanggan ' || COALESCE(NULLIF("metadata"->>'name', ''), 'pelanggan')
  WHEN 'vehicle.create' THEN 'Menambahkan kendaraan ' || COALESCE(NULLIF("metadata"->>'plate_number', ''), NULLIF("metadata"->>'plate_normalized', ''), 'baru')
  WHEN 'vehicle.update' THEN 'Mengubah data kendaraan ' || COALESCE(NULLIF("metadata"->>'plate_number', ''), NULLIF("metadata"->>'plate_normalized', ''), 'kendaraan')
  WHEN 'category.create' THEN 'Menambahkan kategori ' || COALESCE(NULLIF("metadata"->>'name', ''), 'baru')
  WHEN 'category.update' THEN 'Mengubah kategori ' || COALESCE(NULLIF("metadata"->>'name', ''), 'kategori')
  WHEN 'supplier.create' THEN 'Menambahkan supplier ' || COALESCE(NULLIF("metadata"->>'name', ''), 'baru')
  WHEN 'supplier.update' THEN 'Mengubah supplier ' || COALESCE(NULLIF("metadata"->>'name', ''), 'supplier')
  WHEN 'supplier.deactivate' THEN 'Menonaktifkan supplier ' || COALESCE(NULLIF("metadata"->>'name', ''), '')
  WHEN 'supplier.delete' THEN 'Menghapus supplier ' || COALESCE(NULLIF("metadata"->>'name', ''), '')
  WHEN 'catalog_item.create' THEN 'Menambahkan item katalog ' || COALESCE(NULLIF("metadata"->>'name', ''), 'baru')
  WHEN 'catalog_item.update' THEN 'Mengubah item katalog ' || COALESCE(NULLIF("metadata"->>'name', ''), 'item')
  WHEN 'catalog_item.status' THEN (CASE WHEN ("metadata"->>'is_active')::boolean THEN 'Mengaktifkan item katalog ' ELSE 'Menonaktifkan item katalog ' END) || COALESCE(NULLIF("metadata"->>'name', ''), 'item katalog')
  WHEN 'stock_in.create' THEN 'Mencatat stok masuk ' || COALESCE(NULLIF("metadata"->>'receipt_number', ''), 'baru')
  WHEN 'transaction.create' THEN 'Membuat transaksi ' || COALESCE(NULLIF("metadata"->>'invoice_number', ''), 'baru')
  WHEN 'transaction.void' THEN 'Transaksi ' || COALESCE(NULLIF("metadata"->>'invoice_number', ''), 'tanpa nomor') || ' Dibatalkan' || CASE WHEN COALESCE(NULLIF("metadata"->>'void_reason', ''), '') <> '' THEN '. Alasan: ' || ("metadata"->>'void_reason') ELSE '' END
  ELSE 'Mencatat aktivitas ' || "action"
END
WHERE "summary" IS NULL;
