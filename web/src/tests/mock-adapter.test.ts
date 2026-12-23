import { beforeEach, describe, expect, it } from "vitest";
import { ApiError, mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";
import { todayWib } from "@/lib/utils";

async function loginOwner() {
  await mockAdapter.login("andi.owner", "owner2026");
}

async function loginKasir() {
  await mockAdapter.login("rina.kasir", "kasir2026");
}

describe("mock adapter — paritas kontrak AutoPOS", () => {
  beforeEach(() => {
    resetMockDb();
  });

  it("seed dashboard konsisten: omzet, jumlah transaksi, dan stok menipis", async () => {
    await loginOwner();
    const dashboard = await mockAdapter.getDashboard("2026-12-22");
    expect(dashboard.today_revenue).toBe(3_490_000);
    expect(dashboard.today_transactions_count).toBe(14);
    expect(dashboard.low_stock_count).toBe(3);

    const kampas = dashboard.low_stock_items.find((item) => item.name === "Kampas Rem Depan");
    expect(kampas).toBeDefined();
    expect(kampas?.stock_qty).toBe(5);
    expect(kampas?.min_stock).toBe(5);
    expect(kampas!.stock_qty).toBeLessThanOrEqual(kampas!.min_stock);

    expect(dashboard.low_stock_items.map((item) => item.name).sort()).toEqual(
      ["Aki 12V 45Ah", "Busi Iridium", "Kampas Rem Depan"].sort(),
    );
    const parts = await mockAdapter.listCatalogItems({ type: "part", limit: 100 });
    expect(parts.data.find((item) => item.name === "Filter Udara")?.stock_qty).toBe(0);
    expect(dashboard.recent_transactions).toHaveLength(5);
    expect(dashboard.recent_transactions[0].status).toBe("completed");
  });

  it("Kampas Rem Depan konsisten dengan ambang ≤ 5 di katalog dan filter low_stock", async () => {
    await loginOwner();
    const catalog = await mockAdapter.listCatalogItems({ page: 1, limit: 100 });
    const kampas = catalog.data.find((item) => item.name === "Kampas Rem Depan");
    expect(kampas).toBeDefined();
    expect(kampas?.stock_qty).toBe(5);
    expect(kampas?.min_stock).toBe(5);
    expect(kampas?.is_low_stock).toBe(true);

    const filterUdara = catalog.data.find((item) => item.name === "Filter Udara");
    expect(filterUdara?.stock_qty).toBe(0);
    expect(filterUdara?.min_stock).toBeNull();
    expect(filterUdara?.is_low_stock).toBe(false);

    const low = await mockAdapter.listCatalogItems({ low_stock: true, limit: 100 });
    expect(low.data).toHaveLength(3);
    expect(low.data.map((item) => item.name)).toContain("Kampas Rem Depan");
    expect(low.data.map((item) => item.name)).not.toContain("Filter Udara");
  });

  it("laporan penjualan memakai rumus terkunci dan periode WIB inklusif", async () => {
    await loginOwner();
    const report = await mockAdapter.getSalesReport("2026-12-22", "2026-12-22");
    const summary = report.summary;

    expect(report.period).toEqual({ from: "2026-12-22", to: "2026-12-22", timezone: "Asia/Jakarta" });
    expect(summary.total_subtotal).toBe(3_490_000);
    expect(summary.total_discount).toBe(0);
    expect(summary.total_tax).toBe(0);
    expect(summary.total_revenue).toBe(summary.total_subtotal - summary.total_discount + summary.total_tax);
    expect(summary.completed_transactions).toBe(14);
    expect(summary.voided_transactions).toBe(1);
    expect(summary.average_ticket).toBe(Math.floor(summary.total_revenue / summary.completed_transactions));
    expect(summary.average_ticket).toBe(249_285);
    expect(summary.total_recorded_cogs).toBeGreaterThan(0);
    expect(summary.estimated_gross_profit).toBe(
      summary.total_subtotal - summary.total_discount - summary.total_recorded_cogs,
    );
    expect(summary.items_without_cost_count).toBeGreaterThan(0);

    const methodTotal = report.by_payment_method.reduce((sum, row) => sum + row.total_amount, 0);
    expect(methodTotal).toBe(summary.total_revenue);
    expect(report.by_payment_method.map((row) => row.method)).toEqual(["cash", "qris", "transfer", "card"]);
    expect(report.daily_trend).toEqual([{ date: "2026-12-22", transactions: 14, revenue: 3_490_000 }]);
    expect(report.top_services.length).toBeGreaterThan(0);
    expect(report.top_services.length).toBeLessThanOrEqual(5);
    expect(report.top_parts.length).toBeLessThanOrEqual(5);
  });

  it("RBAC kasir: cost_price null, hanya item aktif, dan endpoint owner ditolak 403", async () => {
    await loginKasir();
    const catalog = await mockAdapter.listCatalogItems({ limit: 100 });
    expect(catalog.data.length).toBeGreaterThan(0);
    expect(catalog.data.every((item) => item.cost_price === null)).toBe(true);
    expect(catalog.data.every((item) => item.is_active)).toBe(true);
    expect(catalog.data.some((item) => item.name === "Servis AC Mobil")).toBe(false);

    await expect(mockAdapter.getCatalogItem("svc-ac")).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    await expect(mockAdapter.getDashboard()).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    await expect(mockAdapter.listStockIns()).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    await expect(mockAdapter.listUsers()).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    await expect(mockAdapter.createStockIn({ catalog_item_id: "part-kampas", quantity: 1 })).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
  });

  it("void transaksi mengembalikan stok, menolak void ganda, dan mewajibkan alasan", async () => {
    await loginOwner();
    const before = await mockAdapter.getCatalogItem("part-busi");
    expect(before.stock_qty).toBe(4);

    const trx = await mockAdapter.getTransaction("trx-0015");
    expect(trx.items[0].item_name).toBe("Busi Iridium");

    await expect(mockAdapter.voidTransaction("trx-0015", "ab")).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });

    const voided = await mockAdapter.voidTransaction("trx-0015", "Salah input pelanggan");
    expect(voided.status).toBe("voided");
    expect(voided.restocked_items_count).toBe(1);

    const after = await mockAdapter.getCatalogItem("part-busi");
    expect(after.stock_qty).toBe(5);

    await expect(mockAdapter.voidTransaction("trx-0015", "Coba lagi")).rejects.toMatchObject({
      status: 409,
      code: "ALREADY_VOIDED",
    });
    expect((await mockAdapter.getCatalogItem("part-busi")).stock_qty).toBe(5);
  });

  it("stok masuk menambah stok sparepart dan opsional memperbarui harga modal", async () => {
    await loginOwner();
    const result = await mockAdapter.createStockIn({
      catalog_item_id: "part-kampas",
      quantity: 5,
      unit_cost: 100_000,
      update_cost_price: true,
      supplier_name: "PT Sumber Sparepart",
      reference_no: "SJ-2026-2001",
      received_at: "2026-12-22T09:00:00+07:00",
    });
    expect(result.updated_stock_qty).toBe(10);
    expect(result.entry.created_by_name).toBe("Andi Wijaya");
    expect(result.entry.item_name).toBe("Kampas Rem Depan");

    const item = await mockAdapter.getCatalogItem("part-kampas");
    expect(item.stock_qty).toBe(10);
    expect(item.cost_price).toBe(100_000);
    expect(item.is_low_stock).toBe(false);

    await expect(
      mockAdapter.createStockIn({ catalog_item_id: "svc-oli", quantity: 2 }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
    await expect(
      mockAdapter.createStockIn({ catalog_item_id: "part-kampas", quantity: 0 }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    const list = await mockAdapter.listStockIns({ q: "Kampas" });
    expect(list.data[0].reference_no).toBe("SJ-2026-2001");
  });

  it("pendaftaran kendaraan menormalkan plat dan menolak duplikat", async () => {
    await loginKasir();
    await expect(
      mockAdapter.createVehicle({ customer_id: "cust-budi", plate_number: "b 1234-kjt", brand: "Toyota", model: "Avanza" }),
    ).rejects.toMatchObject({ status: 409, code: "DUPLICATE_PLATE" });

    const created = await mockAdapter.createVehicle({
      customer_id: "cust-budi",
      plate_number: "d 9999-zz ",
      brand: "Honda",
      model: "Jazz",
      year: 2022,
    });
    expect(created.plate_number).toBe("D 9999 ZZ");
    expect(created.plate_normalized).toBe("D9999ZZ");

    await expect(
      mockAdapter.createCustomer({
        name: "Duplikat",
        initial_vehicle: { plate_number: "B1234KJT", brand: "Toyota", model: "Avanza" },
      }),
    ).rejects.toMatchObject({ status: 409, code: "DUPLICATE_PLATE" });
  });

  it("pencarian pelanggan cepat menemukan plat (tanpa spasi), nama, dan nomor HP", async () => {
    await loginKasir();
    const byPlate = await mockAdapter.listCustomers({ q: "b1234" });
    expect(byPlate.data.map((customer) => customer.name)).toContain("Budi Santoso");

    const byPhone = await mockAdapter.listCustomers({ q: "08123456" });
    expect(byPhone.data.map((customer) => customer.name)).toContain("Budi Santoso");

    const byName = await mockAdapter.listCustomers({ q: "siti" });
    expect(byName.data.map((customer) => customer.name)).toContain("Siti Rahma");
  });

  it("riwayat kendaraan: ringkasan hanya completed, daftar menyertakan void secara default", async () => {
    await loginKasir();
    const history = await mockAdapter.getVehicleHistory("veh-siti-brio");
    expect(history.summary.total_visits).toBe(1);
    expect(history.summary.total_spent).toBe(420_000);
    expect(history.data).toHaveLength(2);
    expect(history.data.some((trx) => trx.status === "voided")).toBe(true);

    const withoutVoid = await mockAdapter.getVehicleHistory("veh-siti-brio", { include_voided: false });
    expect(withoutVoid.data).toHaveLength(1);
    expect(withoutVoid.data[0].status).toBe("completed");
  });

  it("transaksi: mismatch pelanggan-kendaraan 400, stok kurang 409, bayar kurang 422, idempotency aman", async () => {
    await loginKasir();

    await expect(
      mockAdapter.createTransaction({
        customer_id: "cust-budi",
        vehicle_id: "veh-siti-brio",
        payment_method: "qris",
        items: [{ catalog_item_id: "svc-oli", quantity: 1 }],
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      mockAdapter.createTransaction({
        payment_method: "qris",
        items: [{ catalog_item_id: "part-aki", quantity: 99 }],
      }),
    ).rejects.toMatchObject({ status: 409, code: "INSUFFICIENT_STOCK" });

    await expect(
      mockAdapter.createTransaction({
        payment_method: "cash",
        paid_amount: 10_000,
        items: [{ catalog_item_id: "svc-oli", quantity: 1 }],
      }),
    ).rejects.toMatchObject({ status: 422, code: "INVALID_PAYMENT_AMOUNT" });

    const stockBefore = (await mockAdapter.getCatalogItem("part-busi")).stock_qty;
    const payload = {
      customer_id: "cust-budi",
      vehicle_id: "veh-budi-avanza",
      odometer_km: 70_000,
      payment_method: "qris" as const,
      items: [{ catalog_item_id: "part-busi", quantity: 1 }],
      idempotency_key: "idem-1",
    };
    const first = await mockAdapter.createTransaction(payload);
    const second = await mockAdapter.createTransaction(payload);
    expect(second.id).toBe(first.id);
    expect((await mockAdapter.getCatalogItem("part-busi")).stock_qty).toBe((stockBefore ?? 0) - 1);

    await expect(
      mockAdapter.createTransaction({ ...payload, items: [{ catalog_item_id: "part-busi", quantity: 2 }] }),
    ).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_CONFLICT" });

    const vehicle = await mockAdapter.getVehicle("veh-budi-avanza");
    expect(vehicle.last_odometer_km).toBe(70_000);
  });

  it("kasir: riwayat kendaraan tidak membocorkan unit_cost dan parameter role diabaikan", async () => {
    await loginKasir();
    const history = await mockAdapter.getVehicleHistory("veh-siti-brio");
    expect(history.data.length).toBeGreaterThan(0);
    for (const trx of history.data) {
      expect(trx.items.length).toBeGreaterThan(0);
      for (const item of trx.items) {
        expect("unit_cost" in item).toBe(false);
        expect("notes" in item).toBe(false);
        expect(item).toMatchObject({
          item_type: expect.any(String),
          item_name: expect.any(String),
          quantity: expect.any(Number),
          line_total: expect.any(Number),
        });
      }
    }

    const catalog = await mockAdapter.listCatalogItems({ role: "owner", limit: 100 } as never);
    expect(catalog.data.every((item) => item.cost_price === null)).toBe(true);
    expect(catalog.data.some((item) => item.type === "part" && item.cost_price !== null)).toBe(false);
  });

  it("transaksi tunai: diskon, pajak, kembalian, dan snapshot harga modal benar", async () => {
    await loginOwner();
    await mockAdapter.updateSettings({ tax_rate_percent: 10 });
    const before = await mockAdapter.getCatalogItem("part-filter-oli");
    expect(before.stock_qty).toBe(24);

    const trx = await mockAdapter.createTransaction({
      customer_id: "cust-budi",
      vehicle_id: "veh-budi-avanza",
      payment_method: "cash",
      paid_amount: 100_000,
      discount_amount: 5_000,
      notes: "Uji tunai",
      items: [{ catalog_item_id: "part-filter-oli", quantity: 2 }],
    });
    expect(trx.subtotal).toBe(70_000);
    expect(trx.discount_amount).toBe(5_000);
    expect(trx.tax_amount).toBe(6_500);
    expect(trx.total_amount).toBe(71_500);
    expect(trx.paid_amount).toBe(100_000);
    expect(trx.change_amount).toBe(28_500);
    expect(trx.items[0].unit_cost).toBe(22_000);

    const after = await mockAdapter.getCatalogItem("part-filter-oli");
    expect(after.stock_qty).toBe(22);
  });

  it("stok kurang pada salah satu item membatalkan seluruh transaksi tanpa memotong stok item lain", async () => {
    await loginKasir();
    const oliBefore = (await mockAdapter.getCatalogItem("part-oli")).stock_qty;
    const akiBefore = (await mockAdapter.getCatalogItem("part-aki")).stock_qty;

    await expect(
      mockAdapter.createTransaction({
        payment_method: "qris",
        items: [
          { catalog_item_id: "part-oli", quantity: 1 },
          { catalog_item_id: "part-aki", quantity: 99 },
        ],
      }),
    ).rejects.toMatchObject({ status: 409, code: "INSUFFICIENT_STOCK" });

    expect((await mockAdapter.getCatalogItem("part-oli")).stock_qty).toBe(oliBefore);
    expect((await mockAdapter.getCatalogItem("part-aki")).stock_qty).toBe(akiBefore);
  });

  it("validasi tahun & odometer konsisten untuk createCustomer, createVehicle, updateVehicle", async () => {
    await loginKasir();
    await expect(
      mockAdapter.createCustomer({
        name: "Tahun Salah",
        initial_vehicle: { plate_number: "B 7001 TST", brand: "Honda", model: "Jazz", year: 1940 },
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      mockAdapter.createCustomer({
        name: "Odometer Salah",
        initial_vehicle: { plate_number: "B 7002 TST", brand: "Honda", model: "Jazz", last_odometer_km: -1 },
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      mockAdapter.createVehicle({
        customer_id: "cust-budi",
        plate_number: "B 7003 TST",
        brand: "Honda",
        model: "Jazz",
        year: 2200,
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      mockAdapter.createVehicle({
        customer_id: "cust-budi",
        plate_number: "B 7004 TST",
        brand: "Honda",
        model: "Jazz",
        last_odometer_km: -5,
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      mockAdapter.updateVehicle("veh-budi-avanza", { last_odometer_km: -10 }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });

  it("transaksi baru memakai timestamp WIB yang benar, bukan jam UTC", async () => {
    await loginKasir();
    const trx = await mockAdapter.createTransaction({
      payment_method: "qris",
      items: [{ catalog_item_id: "svc-oli", quantity: 1 }],
    });
    expect(trx.transacted_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+07:00$/);
    const today = todayWib(new Date());
    expect(trx.transacted_at.startsWith(today)).toBe(true);
    expect(trx.invoice_number.startsWith(`INV-${today.replace(/-/g, "")}-`)).toBe(true);
  });

  it("akun: owner tidak dapat menonaktifkan akun sendiri dan username unik", async () => {
    await loginOwner();
    await expect(mockAdapter.updateUser("usr-owner", { is_active: false })).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
    await expect(mockAdapter.updateUser("usr-owner", { role: "kasir" })).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
    await expect(
      mockAdapter.createUser({ name: "Dup", username: "rina.kasir", password: "password123", role: "kasir" }),
    ).rejects.toMatchObject({ status: 409, code: "DUPLICATE_USERNAME" });

    const created = await mockAdapter.createUser({
      name: "Siti Kasir",
      username: "siti.kasir",
      password: "password123",
      role: "kasir",
    });
    expect(created.is_active).toBe(true);
  });

  it("error API memiliki envelope code/status yang konsisten", async () => {
    await expect(mockAdapter.login("andi.owner", "salah")).rejects.toBeInstanceOf(ApiError);
    await expect(mockAdapter.login("andi.owner", "salah")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });
    await expect(mockAdapter.login("dedi.kasir", "kasir2026")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });
  });
});
