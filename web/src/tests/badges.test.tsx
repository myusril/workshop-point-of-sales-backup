import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ActiveBadge, ItemTypeBadge, PaymentMethodBadge, StockBadge, TransactionStatusBadge } from "@/components/badges";

describe("badge semantik", () => {
  it("badge stok: habis, menipis (≤ batas), dan aman", () => {
    render(
      <div>
        <StockBadge item={{ type: "part", stock_qty: 0, min_stock: 5 }} />
        <StockBadge item={{ type: "part", stock_qty: 5, min_stock: 5 }} />
        <StockBadge item={{ type: "part", stock_qty: 24, min_stock: 5 }} />
        <StockBadge item={{ type: "service", stock_qty: null, min_stock: null }} />
      </div>,
    );
    expect(screen.getByText("Habis")).toBeInTheDocument();
    expect(screen.getByText("Sisa 5")).toBeInTheDocument();
    expect(screen.getByText("24")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("badge status transaksi, tipe item, metode, dan aktif", () => {
    render(
      <div>
        <TransactionStatusBadge status="completed" />
        <TransactionStatusBadge status="voided" />
        <ItemTypeBadge type="service" />
        <ItemTypeBadge type="part" />
        <PaymentMethodBadge method="qris" />
        <ActiveBadge active />
        <ActiveBadge active={false} />
      </div>,
    );
    expect(screen.getByText("Lunas")).toBeInTheDocument();
    expect(screen.getByText("Dibatalkan")).toBeInTheDocument();
    expect(screen.queryByText("Void")).not.toBeInTheDocument();
    expect(screen.getByText("Jasa")).toBeInTheDocument();
    expect(screen.getByText("Sparepart")).toBeInTheDocument();
    expect(screen.getByText("QRIS")).toBeInTheDocument();
    expect(screen.getByText("Aktif")).toBeInTheDocument();
    expect(screen.getByText("Nonaktif")).toBeInTheDocument();
  });
});
