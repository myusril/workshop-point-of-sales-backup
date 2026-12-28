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
    expect(dashboard.today_transactions_count).toBe(102);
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
