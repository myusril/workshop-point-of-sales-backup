import { describe, expect, it } from "vitest";
import {
  auditActionLabel,
  auditModuleLabel,
  buildAuditDetail,
  sanitizeAuditMetadataForDisplay,
} from "@/lib/audit";

describe("format audit log Bahasa Indonesia", () => {
  it("menerjemahkan aksi menjadi kata kerja Title Case dan bukan kode mentah", () => {
    expect(auditActionLabel("transaction.void")).toBe("Membatalkan Transaksi");
    expect(auditActionLabel("pos.void")).toBe("Membatalkan Transaksi");
    expect(auditActionLabel("settings.update")).toBe("Mengubah Pengaturan");
    expect(
      auditActionLabel({ action: "catalog_item.update", metadata: { changed_fields: ["sell_price"] } }),
    ).toBe("Mengubah Harga");
    expect(auditActionLabel("transaction.void")).not.toContain(".");
  });

  it("menerjemahkan modul dan fallback entity type ke label ramah", () => {
    expect(auditModuleLabel("transactions")).toBe("Transaksi");
    expect(auditModuleLabel("catalog")).toBe("Katalog & Kategori");
    expect(auditModuleLabel("transaction")).toBe("Transaksi");
    expect(
      auditModuleLabel("stok", [{ value: "stok", label: "Stok Custom" }]),
    ).toBe("Stok Custom");
  });

  it("membuat perbandingan transaksi void: status, alasan, dan waktu tanpa kode mentah", () => {
    const detail = buildAuditDetail({
      action: "transaction.void",
      metadata: {
        invoice_number: "INV-20261222-0009",
        void_reason: "Salah pilih pelanggan",
        before: { status: "completed", void_reason: null, voided_at: null },
        after: {
          status: "voided",
          void_reason: "Salah pilih pelanggan",
          voided_at: "2026-12-22T08:45:00+07:00",
          restocked_items_count: 1,
        },
      },
    });
    const statusRow = detail.changes.find((row) => row.key === "change-status");
    expect(statusRow).toMatchObject({ label: "Status", before: "Lunas", after: "Dibatalkan" });
    const reasonRow = detail.changes.find((row) => row.key === "change-void_reason");
    expect(reasonRow).toMatchObject({ label: "Alasan Pembatalan", before: "—", after: "Salah pilih pelanggan" });
    expect(detail.changes.some((row) => row.key === "change-voided_at")).toBe(true);
    expect(detail.details.find((row) => row.label === "Nomor Nota")?.value).toBe("INV-20261222-0009");
    const values = [...detail.changes.flatMap((row) => [row.before, row.after]), ...detail.details.map((row) => row.value)];
    expect(values.join(" ")).not.toContain("completed");
    expect(values.join(" ")).not.toContain("voided");
  });

  it("memformat harga Rupiah dan persentase secara terpisah", () => {
    const price = buildAuditDetail({
      action: "catalog_item.update",
      metadata: {
        changed_fields: ["sell_price"],
        before: { name: "Oli", sell_price: 85000 },
        after: { name: "Oli", sell_price: 92000 },
      },
    });
    expect(price.changes).toEqual([
      { key: "change-sell_price", label: "Harga Jual", before: "Rp 85.000", after: "Rp 92.000" },
    ]);

    const tax = buildAuditDetail({
      action: "settings.update",
      metadata: {
        changed_fields: ["tax_rate_percent"],
        before: { tax_rate_percent: 0 },
        after: { tax_rate_percent: 10 },
      },
    });
    expect(tax.changes).toEqual([
      { key: "change-tax_rate_percent", label: "Persentase Pajak", before: "0%", after: "10%" },
    ]);
    expect(JSON.stringify(tax.changes)).not.toContain("Rp");
  });

  it("menyembunyikan field sensitif dan tidak menampilkan UUID di rincian", () => {
    const detail = buildAuditDetail({
      action: "user.update",
      metadata: {
        username: "budi",
        role_code: "cashier",
        role_name: "Kasir",
        entity_id: "11111111-1111-4111-8111-111111111111",
        token: "rahasia-token",
        password: "rahasia",
        before: { role_code: "cashier", is_active: true, entity_id: "11111111-1111-4111-8111-111111111111" },
        after: { role_code: "admin", is_active: true, entity_id: "11111111-1111-4111-8111-111111111111" },
      },
    });
    const serialized = JSON.stringify(detail);
    expect(serialized).not.toContain("rahasia");
    expect(serialized).not.toContain("11111111-1111-4111-8111-111111111111");
    expect(detail.changes).toContainEqual({
      key: "change-role_code",
      label: "Peran",
      before: "Kasir",
      after: "Admin",
    });
    const detailLabels = detail.details.map((row) => row.label);
    expect(new Set(detailLabels).size).toBe(detailLabels.length);
    expect(detailLabels).toContain("Nama Pengguna");
    expect(detailLabels).toContain("Peran");
  });

  it("membuat key unik untuk perbandingan modul hak akses dan daftar item stok masuk", () => {
    const roles = buildAuditDetail({
      action: "role.permissions.update",
      metadata: {
        role_code: "admin",
        role_name: "Admin",
        modules: [{ module: "audit_logs", view: true, create: false, update: false, delete: false }],
        before: {
          modules: [
            { module: "audit_logs", view: false, create: false, update: false, delete: false },
            { module: "catalog", view: true, create: false, update: false, delete: false },
          ],
        },
        after: {
          modules: [
            { module: "audit_logs", view: true, create: false, update: false, delete: false },
            { module: "catalog", view: true, create: false, update: false, delete: false },
          ],
        },
      },
    });
    expect(roles.changes).toEqual([
      {
        key: "modules-audit_logs",
        label: "Lihat Log Aktivitas",
        before: "Tidak Ada Akses",
        after: "Lihat",
      },
    ]);

    const stock = buildAuditDetail({
      action: "stock_in.create",
      metadata: {
        receipt_number: "SB-20261222-0002",
        total_cost: 1250000,
        before: {
          items: [
            { catalog_item_id: "part-oli", name: "Oli Mesin 5W-30", stock_qty: 12, cost_price: 55000 },
            { catalog_item_id: "part-filter", name: "Filter Oli", stock_qty: 20, cost_price: 18000 },
          ],
        },
        after: {
          items: [
            { catalog_item_id: "part-oli", name: "Oli Mesin 5W-30", stock_qty: 18, cost_price: 58000 },
            { catalog_item_id: "part-filter", name: "Filter Oli", stock_qty: 22, cost_price: 18000 },
          ],
        },
      },
    });
    expect(stock.changes).toEqual([
      { key: "items-part-oli-stock_qty", label: "Stok Oli Mesin 5W-30", before: "12", after: "18" },
      {
        key: "items-part-oli-cost_price",
        label: "Harga Modal Oli Mesin 5W-30",
        before: "Rp 55.000",
        after: "Rp 58.000",
      },
      { key: "items-part-filter-stock_qty", label: "Stok Filter Oli", before: "20", after: "22" },
    ]);
    const keys = stock.changes.map((row) => row.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(stock.details.find((row) => row.label === "Nomor Penerimaan")?.value).toBe("SB-20261222-0002");
    expect(stock.details.find((row) => row.label === "Total Biaya")?.value).toBe("Rp 1.250.000");
  });

  it("membersihkan metadata teknis dari field sensitif dan UUID", () => {
    const sanitized = sanitizeAuditMetadataForDisplay({
      name: "Budi",
      actor_id: "11111111-1111-4111-8111-111111111111",
      token: "abc",
      nested: { secret: "x", id: "22222222-2222-4222-8222-222222222222", note: "aman" },
    });
    expect(sanitized).toEqual({
      name: "Budi",
      nested: { note: "aman" },
    });
  });
});
