import { afterEach, describe, expect, it, vi } from "vitest";
import { clearLiveTokens, liveAdapter } from "@/lib/api/live-adapter";
import { queryKeys } from "@/lib/api/queries";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function binaryResponse(bytes: BlobPart, headers: Record<string, string>, status = 200): Response {
  const normalized = new Map(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  const blob = new Blob([bytes]);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => normalized.get(name.toLowerCase()) ?? null },
    blob: async () => blob,
    json: async () => ({}),
  } as unknown as Response;
}

describe("liveAdapter createTransaction", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("mengirim idempotency_key hanya lewat header Idempotency-Key, bukan di body strict", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ data: { id: "trx-1" } }, 201));

    await liveAdapter.createTransaction({
      customer_id: null,
      vehicle_id: null,
      odometer_km: null,
      discount_amount: 0,
      payment_method: "cash",
      paid_amount: 100000,
      notes: null,
      items: [{ catalog_item_id: "11111111-1111-4111-8111-111111111111", quantity: 1 }],
      idempotency_key: "22222222-2222-4222-8222-222222222222",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/transactions$/);
    expect(init?.method).toBe("POST");
    const headers = init?.headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toBe("22222222-2222-4222-8222-222222222222");

    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty("idempotency_key");
    expect(Object.keys(body).sort()).toEqual([
      "customer_id",
      "discount_amount",
      "items",
      "notes",
      "odometer_km",
      "paid_amount",
      "payment_method",
      "vehicle_id",
    ]);
    expect(body).toMatchObject({
      payment_method: "cash",
      paid_amount: 100000,
      discount_amount: 0,
      items: [{ catalog_item_id: "11111111-1111-4111-8111-111111111111", quantity: 1 }],
    });
  });

  it("tidak mengirim header Idempotency-Key bila key tidak disertakan", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ data: { id: "trx-2" } }, 201));

    await liveAdapter.createTransaction({
      payment_method: "qris",
      items: [{ catalog_item_id: "11111111-1111-4111-8111-111111111111", quantity: 2 }],
    });

    const [, init] = fetchMock.mock.calls[0];
    const headers = init?.headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toBeUndefined();
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty("idempotency_key");
  });
});

describe("liveAdapter createStockIn", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("mengirim idempotency_key hanya lewat header Idempotency-Key, bukan di body strict", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ data: { id: "sinr-1" } }, 201));

    await liveAdapter.createStockIn({
      supplier_id: "sup-sumber",
      reference_no: "SJ-2026-3001",
      notes: "Restok uji",
      received_at: "2026-12-22T09:00:00+07:00",
      items: [{ catalog_item_id: "part-oli", quantity: 2, unit_cost: 60000 }],
      idempotency_key: "33333333-3333-4333-8333-333333333333",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/stock-ins$/);
    expect(init?.method).toBe("POST");
    const headers = init?.headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toBe("33333333-3333-4333-8333-333333333333");

    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty("idempotency_key");
    expect(body).toMatchObject({
      supplier_id: "sup-sumber",
      reference_no: "SJ-2026-3001",
      items: [{ catalog_item_id: "part-oli", quantity: 2, unit_cost: 60000 }],
    });
  });

  it("tidak mengirim header Idempotency-Key bila key tidak disertakan", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ data: { id: "sinr-2" } }, 201));

    await liveAdapter.createStockIn({
      items: [{ catalog_item_id: "part-oli", quantity: 1 }],
    });

    const [, init] = fetchMock.mock.calls[0];
    const headers = init?.headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toBeUndefined();
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty("idempotency_key");
  });
});

describe("liveAdapter role & hak akses", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("memanggil endpoint /roles dan /roles/:id/permissions sesuai kontrak PR #14", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse({
          data: [
            {
              id: "role-1",
              code: "owner",
              name: "Owner",
              description: null,
              is_builtin: true,
              users_count: 1,
              created_at: "2026-01-01T00:00:00.000Z",
              updated_at: "2026-01-01T00:00:00.000Z",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            role: {
              id: "role-2",
              code: "admin",
              name: "Admin",
              description: null,
              is_builtin: true,
              users_count: 0,
              created_at: "2026-01-01T00:00:00.000Z",
              updated_at: "2026-01-01T00:00:00.000Z",
            },
            modules: [
              {
                module: "access",
                label: "Hak Akses",
                permissions: { view: true, create: false, update: false, delete: false },
                locked: false,
              },
            ],
          },
        }),
      );

    const roles = await liveAdapter.listRoles();
    expect(roles).toHaveLength(1);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/roles$/);
    expect(fetchMock.mock.calls[0][1]?.method ?? "GET").toBe("GET");

    const permissions = [
      { module: "access" as const, view: true, create: false, update: false, delete: false },
    ];
    const updated = await liveAdapter.updateRolePermissions("role-2", { permissions });
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/roles\/role-2\/permissions$/);
    expect(fetchMock.mock.calls[1][1]?.method).toBe("PUT");
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ permissions });
    expect(updated.modules[0]?.module).toBe("access");
  });

  it("mengirim role_id pada createUser dan tidak menyertakan catatan yang ditolak skema ketat backend", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        jsonResponse(
          {
            data: {
              id: "usr-1",
              name: "Joko",
              username: "joko",
              role: "kasir",
              role_id: "role-custom",
              role_code: "kepala_mekanik",
              role_name: "Kepala Mekanik",
              is_active: true,
              last_login_at: null,
              created_at: "2026-01-01T00:00:00.000Z",
              updated_at: "2026-01-01T00:00:00.000Z",
            },
          },
          201,
        ),
      );

    const created = await liveAdapter.createUser({
      name: "Joko",
      username: "joko",
      password: "password123",
      role_id: "role-custom",
      notes: "Catatan lokal",
    });
    expect(created.role_code).toBe("kepala_mekanik");
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ role_id: "role-custom" });
    expect(body).not.toHaveProperty("notes");
  });
});

describe("liveAdapter export laporan", () => {
  afterEach(() => {
    clearLiveTokens();
    vi.restoreAllMocks();
  });

  it("memanggil endpoint xlsx/pdf dengan from/to, cookie, dan header Authorization", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            access_token: "token-123",
            refresh_token: "refresh-123",
            expires_in: 900,
            user: {
              id: "usr-owner",
              name: "Owner",
              username: "owner",
              role: "owner",
              role_code: "owner",
              is_active: true,
            },
          },
        }),
      )
      .mockResolvedValueOnce(
        binaryResponse("xlsx-bytes", {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": 'attachment; filename="laporan-penjualan-2026-12-01_2026-12-27.xlsx"',
        }),
      )
      .mockResolvedValueOnce(
        binaryResponse("%PDF-1.4", {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="laporan-penjualan-2026-12-01_2026-12-27.pdf"',
        }),
      );

    await liveAdapter.login("owner", "rahasia");

    const xlsx = await liveAdapter.exportSalesReport("2026-12-01", "2026-12-27", "xlsx");
    expect(xlsx.filename).toBe("laporan-penjualan-2026-12-01_2026-12-27.xlsx");
    const [xlsxUrl, xlsxInit] = fetchMock.mock.calls[1];
    expect(String(xlsxUrl)).toMatch(/\/reports\/sales\/export\/xlsx\?from=2026-12-01&to=2026-12-27$/);
    expect(xlsxInit?.method).toBe("GET");
    expect(xlsxInit?.credentials).toBe("include");
    expect((xlsxInit?.headers as Record<string, string>).Authorization).toBe("Bearer token-123");

    const pdf = await liveAdapter.exportSalesReport("2026-12-01", "2026-12-27", "pdf");
    expect(pdf.filename).toBe("laporan-penjualan-2026-12-01_2026-12-27.pdf");
    const [pdfUrl] = fetchMock.mock.calls[2];
    expect(String(pdfUrl)).toMatch(/\/reports\/sales\/export\/pdf\?from=2026-12-01&to=2026-12-27$/);
  });
});

describe("liveAdapter sesi web (B-01)", () => {
  afterEach(() => {
    clearLiveTokens();
    vi.restoreAllMocks();
  });

  const user = {
    id: "usr-owner",
    name: "Owner",
    username: "owner",
    role: "owner",
    role_id: "role-owner",
    role_code: "owner",
    role_name: "Owner",
    is_active: true,
  };

  it("login mengirim client web dan restore setelah reload memakai cookie + header web", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse({
          data: { access_token: "acc-1", refresh_token: "ref-1", expires_in: 900, user },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: { access_token: "acc-2", refresh_token: "ref-2", expires_in: 900, user },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ data: user }));

    await liveAdapter.login("owner", "rahasia");
    const [loginUrl, loginInit] = fetchMock.mock.calls[0];
    expect(String(loginUrl)).toMatch(/\/auth\/login$/);
    expect(loginInit?.credentials).toBe("include");
    expect((loginInit?.headers as Record<string, string>)["X-Client-Type"]).toBe("web");
    expect(JSON.parse(String(loginInit?.body))).toMatchObject({
      username: "owner",
      client: "web",
    });

    clearLiveTokens();
    const restored = await liveAdapter.refresh();
    expect(restored.access_token).toBe("acc-2");

    const [refreshUrl, refreshInit] = fetchMock.mock.calls[1];
    expect(String(refreshUrl)).toMatch(/\/auth\/refresh$/);
    expect(refreshInit?.credentials).toBe("include");
    const refreshHeaders = refreshInit?.headers as Record<string, string>;
    expect(refreshHeaders["X-Client-Type"]).toBe("web");
    expect(refreshHeaders["Content-Type"]).toBe("application/json");
    expect(refreshInit?.body).toBe("{}");

    const me = await liveAdapter.me();
    expect(me.username).toBe("owner");
    const [, meInit] = fetchMock.mock.calls[2];
    expect((meInit?.headers as Record<string, string>).Authorization).toBe("Bearer acc-2");
  });

  it("retry 401 me-refresh dengan header web lalu logout mengirim refresh_token hasil rotasi", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse({
          data: { access_token: "acc-1", refresh_token: "ref-1", expires_in: 900, user },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: "TOKEN_EXPIRED", message: "Token kedaluwarsa." } }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: { access_token: "acc-2", refresh_token: "ref-2", expires_in: 900, user },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            workshop_name: "AutoPOS",
            workshop_address: "",
            workshop_phone: "",
            receipt_header: "",
            receipt_footer: "",
            tax_rate_percent: 0,
            currency: "IDR",
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ data: { logged_out: true } }));

    await liveAdapter.login("owner", "rahasia");
    const settings = await liveAdapter.getSettings();
    expect(settings.workshop_name).toBe("AutoPOS");

    const [, refreshInit] = fetchMock.mock.calls[2];
    expect(String(fetchMock.mock.calls[2][0])).toMatch(/\/auth\/refresh$/);
    expect((refreshInit?.headers as Record<string, string>)["X-Client-Type"]).toBe("web");
    expect((refreshInit?.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect(refreshInit?.body).toBe("{}");
    expect(refreshInit?.credentials).toBe("include");

    const [, retryInit] = fetchMock.mock.calls[3];
    expect(String(fetchMock.mock.calls[3][0])).toMatch(/\/settings$/);
    expect((retryInit?.headers as Record<string, string>).Authorization).toBe("Bearer acc-2");

    await liveAdapter.logout();
    const [logoutUrl, logoutInit] = fetchMock.mock.calls[4];
    expect(String(logoutUrl)).toMatch(/\/auth\/logout$/);
    expect((logoutInit?.headers as Record<string, string>)["X-Client-Type"]).toBe("web");
    expect(logoutInit?.credentials).toBe("include");
    expect(JSON.parse(String(logoutInit?.body))).toEqual({ refresh_token: "ref-2" });
  });
});

describe("liveAdapter auth/refresh POSA-216", () => {
  afterEach(() => {
    clearLiveTokens();
    vi.restoreAllMocks();
  });

  const user = {
    id: "usr-owner",
    name: "Owner",
    username: "owner",
    role: "owner",
    role_id: "role-owner",
    role_code: "owner",
    role_name: "Owner",
    is_active: true,
  };

  it("refresh selalu mengirim body {} dengan Content-Type application/json", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse({
        data: { access_token: "acc-1", refresh_token: "ref-1", expires_in: 900, user },
      }),
    );

    await liveAdapter.refresh();

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/refresh$/);
    const headers = init?.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
    expect(init?.body).toBe("{}");
  });

  it("request tanpa body tidak mengirim Content-Type application/json", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ data: user }));

    await liveAdapter.me();

    const [, init] = fetchMock.mock.calls[0];
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(init?.body).toBeUndefined();
    expect(headers["Content-Type"]).toBeUndefined();
    expect(headers["X-Client-Type"]).toBe("web");
  });
});

describe("liveAdapter vehicle history pagination", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("mengirim page/limit dan mempertahankan meta.total", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        data: {
          vehicle: {
            id: "veh-1",
            plate_number: "B 1 A",
            brand: "A",
            model: "B",
            year: null,
            color: null,
            last_odometer_km: null,
            customer: null,
          },
          summary: { total_visits: 3, total_spent: 300000, last_visit_at: null },
          transactions: [],
        },
        meta: { page: 2, limit: 20, total: 45, total_pages: 3 },
      }),
    );

    const history = await liveAdapter.getVehicleHistory("veh-1", {
      include_voided: false,
      page: 2,
      limit: 20,
    });
    expect(history.meta).toMatchObject({ page: 2, limit: 20, total: 45, total_pages: 3 });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toMatch(/\/vehicles\/veh-1\/history$/);
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("limit")).toBe("20");
    expect(url.searchParams.get("include_voided")).toBe("false");
  });

  it("query key riwayat kendaraan membedakan page, limit, dan include voided", () => {
    const first = queryKeys.vehicleHistory("veh-1", true, 1, 20);
    const second = queryKeys.vehicleHistory("veh-1", true, 2, 20);
    const third = queryKeys.vehicleHistory("veh-1", true, 1, 50);
    const fourth = queryKeys.vehicleHistory("veh-1", false, 1, 20);
    expect(first).not.toEqual(second);
    expect(first).not.toEqual(third);
    expect(first).not.toEqual(fourth);
    expect(first).toEqual(["vehicle-history", "veh-1", true, 1, 20]);
  });
});

describe("liveAdapter changePassword — kontrak POST /auth/change-password", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearLiveTokens();
  });

  it("mengirim payload lengkap dengan confirm dan membersihkan token sesi setelah sukses", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            access_token: "acc-1",
            refresh_token: "ref-1",
            expires_in: 900,
            user: { id: "usr-kasir", name: "Rina Marlina", username: "rina.kasir", role: "kasir" },
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ data: { changed: true } }))
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            id: "usr-kasir",
            name: "Rina Marlina",
            username: "rina.kasir",
            role: "kasir",
            role_id: "role-cashier",
            role_code: "cashier",
            role_name: "Kasir",
            permissions: [],
            is_active: true,
          },
        }),
      );

    await liveAdapter.login("rina.kasir", "kasir2026");
    await expect(
      liveAdapter.changePassword({
        current_password: "kasir2026",
        new_password: "PasswordBaru123",
        confirm_password: "PasswordBaru123",
      }),
    ).resolves.toEqual({ changed: true });

    const [changeUrl, changeInit] = fetchMock.mock.calls[1];
    expect(String(changeUrl)).toMatch(/\/auth\/change-password$/);
    expect(changeInit?.method).toBe("POST");
    expect(JSON.parse(String(changeInit?.body))).toEqual({
      current_password: "kasir2026",
      new_password: "PasswordBaru123",
      confirm_password: "PasswordBaru123",
    });
    expect((changeInit?.headers as Record<string, string>).Authorization).toBe("Bearer acc-1");

    await liveAdapter.me();
    const [, meInit] = fetchMock.mock.calls[2];
    expect((meInit?.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("tidak mengirim confirm bila opsional tidak disertakan dan tetap membersihkan token sesi", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            access_token: "acc-2",
            refresh_token: "ref-2",
            expires_in: 900,
            user: { id: "usr-kasir", name: "Rina Marlina", username: "rina.kasir", role: "kasir" },
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ data: { changed: true } }))
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            id: "usr-kasir",
            name: "Rina Marlina",
            username: "rina.kasir",
            role: "kasir",
            role_id: "role-cashier",
            role_code: "cashier",
            role_name: "Kasir",
            permissions: [],
            is_active: true,
          },
        }),
      );

    await liveAdapter.login("rina.kasir", "kasir2026");
    await liveAdapter.changePassword({
      current_password: "kasir2026",
      new_password: "PasswordBaru123",
    });

    const [, changeInit] = fetchMock.mock.calls[1];
    expect(JSON.parse(String(changeInit?.body))).toEqual({
      current_password: "kasir2026",
      new_password: "PasswordBaru123",
    });

    await liveAdapter.me();
    const [, meInit] = fetchMock.mock.calls[2];
    expect((meInit?.headers as Record<string, string>).Authorization).toBeUndefined();
  });
});
