import { createMockAdapter } from "../api/mock-adapter";
import { ApiError } from "../api/types";

const now = () => new Date("2026-12-27T07:55:00.000Z");

describe("mock adapter AutoPOS mobile", () => {
  it("login berhasil untuk kasir dan menolak kredensial salah", async () => {
    const api = createMockAdapter({ now });
    const result = await api.login("rina.kasir", "kasir2026", "Jest");
    expect(result.user.name).toBe("Rina Marlina");
    expect(result.user.role).toBe("kasir");
    expect(result.session.access_token).toContain("mock-access");
    await expect(api.login("rina.kasir", "salah", "Jest")).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("ringkasan beranda sesuai data demo hari ini", async () => {
    const api = createMockAdapter({ now });
    const dashboard = await api.getDashboard();
    expect(dashboard.date).toBe("2026-12-27");
    expect(dashboard.today_revenue).toBe(1505000);
    expect(dashboard.today_transactions_count).toBe(4);
    expect(dashboard.today_completed_count).toBe(4);
    expect(dashboard.today_voided_count).toBe(0);
    expect(dashboard.low_stock_count).toBe(2);
    expect(dashboard.low_stock_items.map((i) => i.name).sort()).toEqual(["Busi Iridium", "Kampas Rem Depan"]);
    const byMethod = Object.fromEntries(dashboard.payment_breakdown.map((p) => [p.method, p.total_amount]));
    expect(byMethod).toEqual({ cash: 465000, qris: 420000, transfer: 620000, card: 0 });
    expect(dashboard.recent_transactions).toHaveLength(4);
    expect(dashboard.recent_transactions[0]?.invoice_number).toBe("INV-20261227-018");
    expect(dashboard.recent_transactions[0]?.customer_name).toBe("Budi Santoso");
  });

  it("memfilter katalog berdasarkan pencarian, jenis, dan stok menipis", async () => {
    const api = createMockAdapter({ now });
    const all = await api.getCatalogItems();
    expect(all).toHaveLength(10);
    const services = await api.getCatalogItems({ type: "service" });
    expect(services.every((item) => item.type === "service")).toBe(true);
    expect(services).toHaveLength(4);
    const parts = await api.getCatalogItems({ type: "part" });
    expect(parts).toHaveLength(6);
    const searched = await api.getCatalogItems({ q: "oli" });
    expect(searched.map((i) => i.name)).toEqual(expect.arrayContaining(["Ganti Oli Mesin", "Oli Mesin 10W-40 1L", "Filter Oli"]));
    const low = await api.getCatalogItems({ low_stock: true });
    expect(low.map((i) => i.name).sort()).toEqual(["Busi Iridium", "Kampas Rem Depan"]);
    expect(low.every((item) => item.is_low_stock)).toBe(true);
  });

  it("mencari pelanggan/kendaraan dengan plat tanpa spasi dan melihat riwayat kendaraan", async () => {
    const api = createMockAdapter({ now });
    const vehicles = await api.getVehicles("b1234");
    expect(vehicles).toHaveLength(1);
    expect(vehicles[0]?.plate_number).toBe("B 1234 KJT");
    expect(vehicles[0]?.customer_name).toBe("Budi Santoso");
    const customers = await api.getCustomers("Budi");
    expect(customers[0]?.name).toBe("Budi Santoso");
    expect(customers[0]?.vehicles[0]?.plate_number).toBe("B 1234 KJT");
    expect(customers[0]?.total_spent).toBe(995000);

    const history = await api.getVehicleHistory("veh-budi");
    expect(history.vehicle.plate_number).toBe("B 1234 KJT");
    expect(history.summary.total_visits).toBe(3);
    expect(history.summary.total_spent).toBe(995000);
    expect(history.transactions).toHaveLength(4);
    expect(history.meta).toMatchObject({ page: 1, total: 4, total_pages: 1 });
    expect(history.transactions.some((t) => t.status === "voided" && t.void_reason)).toBe(true);
    expect(history.transactions[0]?.items.some((i) => i.item_type === "service")).toBe(true);
  });

  it("membuat transaksi tunai, mengurangi stok, dan idempoten", async () => {
    const api = createMockAdapter({ now });
    const before = (await api.getCatalogItems()).find((item) => item.id === "part-kampas");
    expect(before?.stock_qty).toBe(6);
    const input = {
      customer_id: "cust-budi",
      vehicle_id: "veh-budi",
      odometer_km: 69000,
      discount_amount: 5000,
      payment_method: "cash" as const,
      paid_amount: 250000,
      notes: "Tes transaksi",
      items: [
        { catalog_item_id: "svc-oli", quantity: 1 },
        { catalog_item_id: "part-kampas", quantity: 1 },
      ],
    };
    const created = await api.createTransaction(input, "key-1");
    expect(created.invoice_number).toMatch(/^INV-20261227-\d{3}$/);
    expect(created.subtotal).toBe(220000);
    expect(created.discount_amount).toBe(5000);
    expect(created.total_amount).toBe(215000);
    expect(created.change_amount).toBe(35000);
    await expect(api.createTransaction(input, "key-1")).resolves.toMatchObject({ id: created.id });
    const after = (await api.getCatalogItems()).find((item) => item.id === "part-kampas");
    expect(after?.stock_qty).toBe(5);
    const vehicle = await api.getVehicle("veh-budi");
    expect(vehicle.last_odometer_km).toBe(69000);
    const dashboard = await api.getDashboard();
    expect(dashboard.today_transactions_count).toBe(5);
    expect(dashboard.today_revenue).toBe(1505000 + 215000);
  });

  it("RBAC: sesi membawa permissions; dashboard tidak menghitung void; pembulatan tunai eksplisit", async () => {
    const api = createMockAdapter({ now, settings: { cash_rounding_enabled: true, cash_rounding_unit: 500, cash_rounding_mode: "down" } });
    const login = await api.login("rina.kasir", "kasir2026", "Jest");
    expect(login.user.role_code).toBe("cashier");
    expect(login.user.permissions?.find((entry) => entry.module === "transactions")).toMatchObject({
      view: true,
      create: true,
      delete: true,
    });
    expect(login.user.permissions?.find((entry) => entry.module === "reports")?.view).toBe(false);

    const cash = await api.createTransaction(
      {
        customer_id: null,
        vehicle_id: null,
        discount_amount: 50,
        payment_method: "cash",
        paid_amount: 74950,
        items: [{ catalog_item_id: "svc-oli", quantity: 1 }],
      },
      "k-rounding-cash",
    );
    expect(cash).toMatchObject({
      subtotal: 75000,
      discount_amount: 50,
      total_amount: 74950,
      rounding_adjustment: -450,
      paid_amount: 74950,
      change_amount: 450,
    });
    const nonCash = await api.createTransaction(
      {
        customer_id: null,
        vehicle_id: null,
        discount_amount: 50,
        payment_method: "qris",
        items: [{ catalog_item_id: "svc-oli", quantity: 1 }],
      },
      "k-rounding-qris",
    );
    expect(nonCash).toMatchObject({ total_amount: 74950, rounding_adjustment: 0, paid_amount: 74950 });
    await api.voidTransaction(nonCash.id, "Uji void dashboard");
    const dashboard = await api.getDashboard();
    expect(dashboard.today_transactions_count).toBe(dashboard.today_completed_count);
    expect(dashboard.today_voided_count).toBe(1);
  });

  it("menolak uang tunai kurang, stok tidak cukup, dan idempotency conflict", async () => {
    const api = createMockAdapter({ now });
    await expect(
      api.createTransaction(
        {
          customer_id: null,
          vehicle_id: null,
          discount_amount: 0,
          payment_method: "cash",
          paid_amount: 1000,
          items: [{ catalog_item_id: "svc-oli", quantity: 1 }],
        },
        "k-curang",
      ),
    ).rejects.toMatchObject({ code: "INVALID_PAYMENT_AMOUNT", status: 422 });

    await expect(
      api.createTransaction(
        {
          customer_id: null,
          vehicle_id: null,
          discount_amount: 0,
          payment_method: "qris",
          items: [{ catalog_item_id: "part-busi", quantity: 10 }],
        },
        "k-stok",
      ),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK", status: 409 });

    const base = {
      customer_id: null,
      vehicle_id: null,
      discount_amount: 0,
      payment_method: "qris" as const,
      items: [{ catalog_item_id: "svc-oli", quantity: 1 }],
    };
    const first = await api.createTransaction(base, "k-same");
    await expect(api.createTransaction({ ...base, discount_amount: 1000 }, "k-same")).rejects.toMatchObject({
      code: "IDEMPOTENCY_CONFLICT",
    });
    await expect(api.getTransaction(first.id)).resolves.toMatchObject({ total_amount: 75000 });
  });

  it("pembayaran non-tunai otomatis lunas dan void mengembalikan stok", async () => {
    const api = createMockAdapter({ now });
    const created = await api.createTransaction(
      {
        customer_id: null,
        vehicle_id: null,
        discount_amount: 0,
        payment_method: "qris",
        items: [{ catalog_item_id: "part-kampas", quantity: 1 }],
      },
      "k-qris",
    );
    expect(created.paid_amount).toBe(145000);
    expect(created.change_amount).toBe(0);
    const afterBuy = (await api.getCatalogItems()).find((item) => item.id === "part-kampas");
    expect(afterBuy?.stock_qty).toBe(5);

    const voided = await api.voidTransaction(created.id, "Salah input item");
    expect(voided.status).toBe("voided");
    expect(voided.restocked_items_count).toBe(1);
    const afterVoid = (await api.getCatalogItems()).find((item) => item.id === "part-kampas");
    expect(afterVoid?.stock_qty).toBe(6);

    await expect(api.voidTransaction(created.id, "Lagi")).rejects.toMatchObject({ code: "ALREADY_VOIDED" });
    const detail = await api.getTransaction(created.id);
    expect(detail.status).toBe("voided");
    expect(detail.void_reason).toBe("Salah input item");
  });

  it("membuat pelanggan dengan kendaraan pertama dan menolak plat duplikat", async () => {
    const api = createMockAdapter({ now });
    const created = await api.createCustomer({
      name: "Andi Pratama",
      phone: "0812-9988-7766",
      initial_vehicle: { plate_number: "b 5678 xyz", brand: "Honda", model: "Brio Satya", year: 2022, color: "Putih", last_odometer_km: 22000 },
    });
    expect(created.name).toBe("Andi Pratama");
    expect(created.vehicles[0]?.plate_number).toBe("B 5678 XYZ");
    expect(created.transaction_count).toBe(0);

    await expect(
      api.createCustomer({
        name: "Duplikat",
        initial_vehicle: { plate_number: "B5678XYZ", brand: "Honda", model: "Brio" },
      }),
    ).rejects.toMatchObject({ code: "DUPLICATE_PLATE", status: 409 });

    await expect(api.createCustomer({ name: "" })).rejects.toThrow(ApiError);
  });

  it("menambah & mengubah kendaraan serta memfilter transaksi", async () => {
    const api = createMockAdapter({ now });
    const created = await api.createVehicle({ customer_id: "cust-budi", plate_number: "b 9999 zz", brand: "Daihatsu", model: "Xenia", year: 2021 });
    expect(created.plate_number).toBe("B 9999 ZZ");
    const updated = await api.updateVehicle(created.id, { color: "Hitam", last_odometer_km: 12000 });
    expect(updated.color).toBe("Hitam");
    expect(updated.last_odometer_km).toBe(12000);

    const today = await api.getTransactions({ from: "2026-12-27", to: "2026-12-27" });
    expect(today).toHaveLength(4);
    const cash = await api.getTransactions({ payment_method: "cash", from: "2026-12-27", to: "2026-12-27" });
    expect(cash).toHaveLength(2);
    const search = await api.getTransactions({ q: "kjt" });
    expect(search.length).toBeGreaterThanOrEqual(1);
    expect(search[0]?.plate_number).toBe("B 1234 KJT");
    const voided = await api.getTransactions({ status: "voided" });
    expect(voided.every((t) => t.status === "voided")).toBe(true);
    expect(voided.length).toBeGreaterThanOrEqual(1);
  });

  it("mendukung pagination riwayat kendaraan & transaksi di server", async () => {
    const api = createMockAdapter({ now });
    const historyPage1 = await api.getVehicleHistory("veh-budi", { page: 1, limit: 2 });
    expect(historyPage1.transactions).toHaveLength(2);
    expect(historyPage1.meta).toMatchObject({ page: 1, limit: 2, total: 4, total_pages: 2 });
    const historyPage2 = await api.getVehicleHistory("veh-budi", { page: 2, limit: 2 });
    expect(historyPage2.transactions).toHaveLength(2);
    expect(historyPage2.transactions[0]?.id).not.toBe(historyPage1.transactions[0]?.id);

    const paged = await api.getTransactionsPage({ q: "budi", page: 1, limit: 2 });
    expect(paged.data).toHaveLength(2);
    expect(paged.meta).toMatchObject({ page: 1, limit: 2, total: 4, total_pages: 2 });
    expect(paged.data.every((trx) => trx.customer_name === "Budi Santoso")).toBe(true);
  });
});
