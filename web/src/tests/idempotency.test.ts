import { describe, expect, it } from "vitest";
import { createIdempotencyController, makeIdempotencyKey } from "@/lib/idempotency";

describe("idempotency controller", () => {
  it("membuat UUID maksimal 64 karakter", () => {
    const key = makeIdempotencyKey();
    expect(key.length).toBeGreaterThan(0);
    expect(key.length).toBeLessThanOrEqual(64);
  });

  it("memakai key yang sama untuk payload sama (retry) dan reset/mengganti payload menghasilkan key baru", () => {
    const controller = createIdempotencyController();
    const payload = { reference_no: "SJ-1", items: [{ catalog_item_id: "part-oli", quantity: 2 }] };

    const first = controller.keyFor(payload);
    const retry = controller.keyFor({ ...payload });
    expect(retry).toBe(first);

    const changed = controller.keyFor({ ...payload, reference_no: "SJ-2" });
    expect(changed).not.toBe(first);

    controller.reset();
    const afterReset = controller.keyFor({ ...payload, reference_no: "SJ-2" });
    expect(afterReset).not.toBe(changed);
  });
});
