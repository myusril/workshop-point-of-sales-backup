import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AnchorHTMLAttributes, ReactNode } from "react";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn() }),
  usePathname: () => "/stock-in/new",
  useSearchParams: () => new URLSearchParams("itemId=part-oli"),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: { href: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import NewStockInPage from "@/app/stock-in/new/page";
import { api } from "@/lib/api/client";
import { ApiError, mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";
import type { StockInReceiptDetail } from "@/lib/api/types";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NewStockInPage />
    </QueryClientProvider>,
  );
}

async function fillQuantity(value = "3") {
  const partTrigger = document.getElementById("stock-part-row-1");
  await waitFor(() => expect(partTrigger).toHaveTextContent(/Oli Mesin/i));
  const qtyInput = document.getElementById("stock-qty-row-1") as HTMLInputElement;
  fireEvent.change(qtyInput, { target: { value } });
  return qtyInput;
}

function receiptDetail(overrides: Partial<StockInReceiptDetail> = {}): StockInReceiptDetail {
  return {
    id: "sinr-test",
    receipt_number: "SIN-20261222-0099",
    supplier_id: null,
    supplier_name: null,
    reference_no: null,
    notes: null,
    total_cost: 0,
    received_at: "2026-12-22T09:00:00+07:00",
    created_by: "usr-owner",
    created_by_name: "Andi Wijaya",
    created_at: "2026-12-22T09:00:05+07:00",
    items_count: 1,
    total_quantity: 3,
    items: [],
    ...overrides,
  } as StockInReceiptDetail;
}

describe("Stok Masuk — Idempotency-Key & anti double-submit", () => {
  beforeEach(async () => {
    resetMockDb();
    vi.restoreAllMocks();
    pushMock.mockReset();
    replaceMock.mockReset();
    await mockAdapter.login("andi.owner", "owner2026");
  });

  it("double-submit hanya memanggil API sekali, tombol disabled saat pending, dan mengirim key <= 64 karakter", async () => {
    let resolveCreate: (value: StockInReceiptDetail) => void = () => {};
    const pending = new Promise<StockInReceiptDetail>((resolve) => {
      resolveCreate = resolve;
    });
    const spy = vi.spyOn(api, "createStockIn").mockImplementation(() => pending);

    renderPage();
    await fillQuantity("3");

    const submit = screen.getByRole("button", { name: /Simpan Stok Masuk/i });
    fireEvent.click(submit);
    fireEvent.click(submit);

    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(submit).toBeDisabled();

    const payload = spy.mock.calls[0][0];
    expect(payload.idempotency_key).toBeTruthy();
    expect(payload.idempotency_key!.length).toBeLessThanOrEqual(64);

    resolveCreate(receiptDetail());
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/stock-in"));
  });

  it("retry error jaringan memakai key yang sama; payload diubah menghasilkan key baru", async () => {
    const original = api.createStockIn.bind(api);
    const spy = vi
      .spyOn(api, "createStockIn")
      .mockRejectedValueOnce(new ApiError(0, "NETWORK_ERROR", "Gagal terhubung ke server."))
      .mockImplementation((input) => original(input));

    renderPage();
    const qtyInput = await fillQuantity("3");
    const submit = screen.getByRole("button", { name: /Simpan Stok Masuk/i });

    fireEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent("Gagal terhubung ke server.");
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));

    fireEvent.click(submit);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(spy.mock.calls[1][0].idempotency_key).toBe(spy.mock.calls[0][0].idempotency_key);

    fireEvent.change(qtyInput, { target: { value: "4" } });
    fireEvent.click(submit);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(3));
    expect(spy.mock.calls[2][0].idempotency_key).not.toBe(spy.mock.calls[0][0].idempotency_key);
  });
});
