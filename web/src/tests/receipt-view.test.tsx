import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Receipt } from "@/components/receipt-view";
import { mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";
import type { TransactionDetail } from "@/lib/api/types";

function withPaperSize(transaction: TransactionDetail, size: "58mm" | "80mm"): TransactionDetail {
  return {
    ...transaction,
    workshop: { ...transaction.workshop, receipt_paper_size: size },
  };
}

describe("Receipt responsif 58mm/80mm", () => {
  beforeEach(async () => {
    resetMockDb();
    await mockAdapter.login("andi.owner", "owner2026");
  });

  it("menampilkan layout item 2 baris klasik thermal yang aman untuk subtotal", async () => {
    const trx = await mockAdapter.getTransaction("trx-0014");
    const longItem = {
      ...trx,
      items: [
        {
          ...trx.items[0]!,
          item_name: "Paket Servis Lengkap Mesin Berkala Beserta Pemeriksaan Menyeluruh",
          quantity: 2,
          unit_price: 125000,
          line_total: 250000,
        },
      ],
    };
    const { container } = render(<Receipt transaction={withPaperSize(longItem, "58mm")} />);

    expect(screen.getByTestId("receipt-paper")).toHaveAttribute("data-paper-size", "58mm");
    expect(screen.getByTestId("receipt-paper").className).toContain("receipt-print--58");
    expect(screen.getByTestId("receipt-paper").className).toContain("max-w-[58mm]");

    const itemName = screen.getByText(/Paket Servis Lengkap Mesin Berkala/);
    expect(itemName.className).toContain("break-words");

    const qtyLine = screen.getByText(/2 jasa ×/);
    expect(qtyLine.className).toContain("min-w-0");
    expect(qtyLine.className).toContain("flex-1");
    const subtotal = screen.getByText("Rp 250.000");
    expect(subtotal.className).toContain("shrink-0");
    expect(subtotal.className).toContain("whitespace-nowrap");
    expect(subtotal.className).toContain("tabular-nums");

    expect(container.querySelectorAll(".receipt-print li")).toHaveLength(1);
  });

  it("menampilkan Kendaraan dua baris di 58mm dan satu baris ringkas di 80mm", async () => {
    const trx = await mockAdapter.getTransaction("trx-0014");

    const view58 = render(<Receipt transaction={withPaperSize(trx, "58mm")} />);
    expect(view58.getByText("B 1234 KJT").tagName).toBe("SPAN");
    expect(view58.getByText("Toyota Avanza")).toBeInTheDocument();
    view58.unmount();

    const view80 = render(<Receipt transaction={withPaperSize(trx, "80mm")} />);
    expect(view80.getByTestId("receipt-paper")).toHaveAttribute("data-paper-size", "80mm");
    expect(view80.getByTestId("receipt-paper").className).toContain("receipt-print--80");
    expect(view80.getByText("B 1234 KJT · Toyota Avanza")).toBeInTheDocument();
  });

  it("memakai label Tanpa Pelanggan/Tanpa Kendaraan dan mempertahankan Dibatalkan", async () => {
    const trx = await mockAdapter.getTransaction("trx-0014");
    const voided: TransactionDetail = {
      ...withPaperSize(trx, "80mm"),
      customer: null,
      vehicle: null,
      status: "voided",
      void_reason: "Salah input",
    };
    render(<Receipt transaction={voided} />);
    expect(screen.getByText("Tanpa Pelanggan")).toBeInTheDocument();
    expect(screen.getByText("Tanpa Kendaraan")).toBeInTheDocument();
    expect(screen.getByText("Transaksi Dibatalkan")).toBeInTheDocument();
    expect(screen.queryByText(/Walk-in/i)).toBeNull();
  });
});
