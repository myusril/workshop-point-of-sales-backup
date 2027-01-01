import { createLiveAdapter } from "../api/live-adapter";

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as unknown as Response;
}

describe("live adapter pagination", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("mengambil seluruh halaman transaksi untuk dashboard (tidak terpotong limit 100)", async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => ({
      id: `trx-${i}`,
      invoice_number: `INV-${i}`,
      transacted_at: "2026-12-27T07:00:00.000Z",
      status: "completed",
      payment_method: "cash",
      subtotal: 100000,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: 100000,
      paid_amount: 100000,
      change_amount: 0,
      notes: null,
      void_reason: null,
      voided_at: null,
      customer_id: null,
      customer_name: null,
      vehicle_id: null,
      plate_number: null,
      cashier_id: "usr-kasir",
      cashier_name: "Rina",
      item_count: 1,
    }));
    const page2 = [
      { ...page1[0], id: "trx-100", invoice_number: "INV-100", status: "voided" },
      { ...page1[0], id: "trx-101", invoice_number: "INV-101", status: "voided" },
    ];
    const fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/transactions")) {
        const page = new URL(url).searchParams.get("page");
        if (page === "1") return jsonResponse({ data: page1, meta: { page: 1, limit: 100, total: 102, total_pages: 2 } });
        return jsonResponse({ data: page2, meta: { page: 2, limit: 100, total: 102, total_pages: 2 } });
      }
      if (url.includes("/catalog-items")) {
        return jsonResponse({ data: [], meta: { page: 1, limit: 100, total: 0, total_pages: 1 } });
      }
      return jsonResponse({ data: [] });
    });

    const dashboard = await createLiveAdapter().getDashboard();
    expect(dashboard.today_transactions_count).toBe(100);
    expect(dashboard.today_completed_count).toBe(100);
    expect(dashboard.today_voided_count).toBe(2);
    expect(dashboard.today_revenue).toBe(100 * 100000);

    const transactionUrls = fetchMock.mock.calls.map(([input]) => String(input)).filter((url) => url.includes("/transactions"));
    expect(transactionUrls).toHaveLength(2);
    expect(transactionUrls[0]).toContain("page=1");
    expect(transactionUrls[1]).toContain("page=2");
  });

  it("mengambil halaman katalog berikutnya saat list lebih dari 100", async () => {
    const makeItem = (i: number) => ({ id: `item-${i}`, name: `Item ${i}`, type: "service", is_active: true });
    const page1 = Array.from({ length: 100 }, (_, i) => makeItem(i));
    const page2 = [makeItem(100), makeItem(101)];
    const fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      const page = new URL(url).searchParams.get("page");
      if (page === "1") return jsonResponse({ data: page1, meta: { page: 1, limit: 100, total: 102, total_pages: 2 } });
      return jsonResponse({ data: page2, meta: { page: 2, limit: 100, total: 102, total_pages: 2 } });
    });
    const items = await createLiveAdapter().getCatalogItems({ q: "Item" });
    expect(items).toHaveLength(102);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});


describe("live adapter server-side search & pagination", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("mengambil riwayat transaksi satu halaman saja dengan q server-side", async () => {
    const fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(async () => {
      return jsonResponse({
        data: [{ id: "trx-1", invoice_number: "INV-1" }],
        meta: { page: 2, limit: 20, total: 41, total_pages: 3 },
      });
    });
    const result = await createLiveAdapter().getTransactionsPage({ q: "kjt", page: 2, limit: 20 });
    expect(result.data).toHaveLength(1);
    expect(result.meta).toMatchObject({ page: 2, total: 41, total_pages: 3 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toMatch(/\/transactions$/);
    expect(url.searchParams.get("q")).toBe("kjt");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("limit")).toBe("20");
  });

  it("mengirim page/limit riwayat kendaraan dan mempertahankan meta total", async () => {
    const fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(async () => {
      return jsonResponse({
        data: {
          vehicle: { id: "veh-1", plate_number: "B 1 A", brand: "A", model: "B", year: null, color: null, last_odometer_km: null, customer: null },
          summary: { total_visits: 3, total_spent: 300000, last_visit_at: null },
          transactions: [],
        },
        meta: { page: 2, limit: 20, total: 45, total_pages: 3 },
      });
    });
    const history = await createLiveAdapter().getVehicleHistory("veh-1", { page: 2, limit: 20 });
    expect(history.meta).toMatchObject({ page: 2, limit: 20, total: 45, total_pages: 3 });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("limit")).toBe("20");
  });

  it("memetakan total_spent pelanggan dari live API", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        data: [{ id: "cust-1", name: "Budi", phone: null, notes: null, is_active: true, vehicles: [], transaction_count: 2, total_spent: 425000 }],
        meta: { page: 1, limit: 100, total: 1, total_pages: 1 },
      }),
    );
    const customers = await createLiveAdapter().getCustomers();
    expect(customers[0]?.total_spent).toBe(425000);
  });
});

describe("live adapter Idempotency-Key transaksi", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("mengirim header Idempotency-Key pada POST /transactions tanpa menyisipkannya ke body", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ data: { id: "trx-1" } }));
    const adapter = createLiveAdapter();

    await adapter.createTransaction(
      {
        customer_id: null,
        vehicle_id: null,
        discount_amount: 0,
        payment_method: "qris",
        items: [{ catalog_item_id: "svc-oli", quantity: 1 }],
      },
      "44444444-4444-4444-8444-444444444444",
    );

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/transactions$/);
    expect(init?.method).toBe("POST");
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers["Idempotency-Key"]).toBe("44444444-4444-4444-8444-444444444444");
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty("idempotency_key");
  });
});

describe("live adapter logout", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("mengirim refresh_token ke /auth/logout dan membersihkan token di memori", async () => {
    const fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/login")) {
        return jsonResponse({
          data: {
            access_token: "acc-1",
            refresh_token: "ref-1",
            user: { id: "usr-kasir", name: "Rina Marlina", role: "kasir" },
          },
        });
      }
      if (url.endsWith("/auth/logout")) return jsonResponse({ data: null });
      return jsonResponse({ data: { workshop_name: "AutoPOS" } });
    });

    const adapter = createLiveAdapter();
    await adapter.login("rina.kasir", "kasir2026", "device");
    await adapter.logout("ref-1");

    const logoutCall = fetchMock.mock.calls.find(([input]) => String(input).endsWith("/auth/logout"));
    expect(logoutCall).toBeDefined();
    if (!logoutCall) throw new Error("request /auth/logout tidak terkirim");
    const [, logoutInit] = logoutCall;
    expect(logoutInit?.method).toBe("POST");
    expect(JSON.parse(String(logoutInit?.body))).toEqual({ refresh_token: "ref-1" });

    fetchMock.mockClear();
    await adapter.getSettings();
    const settingsCall = fetchMock.mock.calls[0];
    expect(settingsCall).toBeDefined();
    if (!settingsCall) throw new Error("request settings tidak terkirim");
    const [, settingsInit] = settingsCall;
    expect((settingsInit?.headers as Record<string, string>).Authorization).toBeUndefined();
  });
});

describe("live adapter changePassword — kontrak POST /auth/change-password", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function loginResponse(prefix: string) {
    return jsonResponse({
      data: {
        access_token: `acc-${prefix}`,
        refresh_token: `ref-${prefix}`,
        expires_in: 900,
        user: { id: "usr-kasir", name: "Rina Marlina", username: "rina.kasir", role: "kasir" },
      },
    });
  }

  it("mengirim payload lengkap, memakai token, dan membersihkan token sesi setelah sukses", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(loginResponse("1"))
      .mockResolvedValueOnce(jsonResponse({ data: { changed: true } }))
      .mockResolvedValueOnce(
        jsonResponse({
          data: { id: "usr-kasir", name: "Rina Marlina", username: "rina.kasir", role: "kasir" },
        }),
      );

    const adapter = createLiveAdapter();
    await adapter.login("rina.kasir", "kasir2026", "Jest");
    await expect(
      adapter.changePassword({
        current_password: "kasir2026",
        new_password: "PasswordBaru123",
        confirm_password: "PasswordBaru123",
      }),
    ).resolves.toEqual({ changed: true });

    const changeCall = fetchMock.mock.calls[1];
    if (!changeCall) throw new Error("request change password tidak terkirim");
    const [changeUrl, changeInit] = changeCall;
    expect(String(changeUrl)).toMatch(/\/auth\/change-password$/);
    expect(changeInit?.method).toBe("POST");
    expect(JSON.parse(String(changeInit?.body))).toEqual({
      current_password: "kasir2026",
      new_password: "PasswordBaru123",
      confirm_password: "PasswordBaru123",
    });
    expect((changeInit?.headers as Record<string, string>).Authorization).toBe("Bearer acc-1");

    await adapter.me();
    const meCall = fetchMock.mock.calls[2];
    if (!meCall) throw new Error("request me tidak terkirim");
    const [, meInit] = meCall;
    expect((meInit?.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("tidak mengirim confirm bila opsional tidak disertakan dan tetap membersihkan token sesi", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(loginResponse("2"))
      .mockResolvedValueOnce(jsonResponse({ data: { changed: true } }))
      .mockResolvedValueOnce(
        jsonResponse({
          data: { id: "usr-kasir", name: "Rina Marlina", username: "rina.kasir", role: "kasir" },
        }),
      );

    const adapter = createLiveAdapter();
    await adapter.login("rina.kasir", "kasir2026", "Jest");
    await adapter.changePassword({
      current_password: "kasir2026",
      new_password: "PasswordBaru123",
    });

    const changeCall = fetchMock.mock.calls[1];
    if (!changeCall) throw new Error("request change password tidak terkirim");
    const [, changeInit] = changeCall;
    expect(JSON.parse(String(changeInit?.body))).toEqual({
      current_password: "kasir2026",
      new_password: "PasswordBaru123",
    });

    await adapter.me();
    const meCall = fetchMock.mock.calls[2];
    if (!meCall) throw new Error("request me tidak terkirim");
    const [, meInit] = meCall;
    expect((meInit?.headers as Record<string, string>).Authorization).toBeUndefined();
  });
});
