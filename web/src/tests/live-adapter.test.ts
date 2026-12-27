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
