import { createIdempotencyController, makeIdempotencyKey } from "../lib/idempotency";

describe("idempotency controller mobile", () => {
  it("membuat key <= 64 karakter", () => {
    const key = makeIdempotencyKey();
    expect(key.length).toBeGreaterThan(0);
    expect(key.length).toBeLessThanOrEqual(64);
  });

  it("stabil untuk retry payload sama, baru setelah reset atau payload berubah", () => {
    const controller = createIdempotencyController();
    const payload = { items: [{ catalog_item_id: "svc-oli", quantity: 1 }], payment_method: "cash" };
    const first = controller.keyFor(payload);
    expect(controller.keyFor({ ...payload })).toBe(first);
    const changed = controller.keyFor({ ...payload, discount_amount: 1000 });
    expect(changed).not.toBe(first);
    controller.reset();
    expect(controller.keyFor({ ...payload, discount_amount: 1000 })).not.toBe(changed);
  });
});
