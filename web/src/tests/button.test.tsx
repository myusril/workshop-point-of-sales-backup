import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Button } from "@/components/ui/button";

describe("Button asChild", () => {
  it("mencegah navigasi sibling Link saat disabled (Cetak transaksi void)", () => {
    render(
      <Button asChild variant="table" size="sm" disabled>
        <a href="#cetak">Cetak</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Cetak" });
    expect(link).toHaveAttribute("aria-disabled", "true");
    const notCancelled = fireEvent.click(link);
    expect(notCancelled).toBe(false);
  });

  it("tetap memanggil onClick saat aktif", () => {
    const onClick = vi.fn();
    render(
      <Button asChild variant="table" size="sm" onClick={onClick}>
        <a href="#detail">Detail</a>
      </Button>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Detail" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
