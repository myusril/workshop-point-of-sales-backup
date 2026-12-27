import { afterEach, describe, expect, it, vi } from "vitest";
import { liveAdapter } from "@/lib/api/live-adapter";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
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
