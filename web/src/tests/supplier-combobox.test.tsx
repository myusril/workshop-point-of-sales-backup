import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { SupplierCombobox } from "@/components/supplier-combobox";
import { mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";

function Harness({ onSubmit, onChange }: { onSubmit: () => void; onChange?: (value: string | null) => void }) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <SupplierCombobox
        id="supplier"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
      <button type="submit">Simpan</button>
    </form>
  );
}

describe("SupplierCombobox", () => {
  beforeEach(() => {
    resetMockDb();
    vi.restoreAllMocks();
  });

  it("Enter pada input pencarian tidak men-submit form dan memilih hasil pertama", async () => {
    await mockAdapter.login("andi.owner", "owner2026");
    const onSubmit = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Harness onSubmit={onSubmit} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("combobox"));
    const search = screen.getByLabelText("Cari supplier aktif");
    fireEvent.change(search, { target: { value: "sumber" } });
    await waitFor(() => expect(screen.getByRole("option", { name: /PT Sumber Sparepart/i })).toBeInTheDocument());
    fireEvent.keyDown(search, { key: "Enter" });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox")).toHaveTextContent("PT Sumber Sparepart");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("Enter dengan term pencarian tanpa hasil menutup listbox tanpa memanggil onChange", async () => {
    await mockAdapter.login("andi.owner", "owner2026");
    const onSubmit = vi.fn();
    const onChange = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Harness onSubmit={onSubmit} onChange={onChange} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("combobox"));
    await waitFor(() => expect(screen.getByRole("option", { name: /PT Sumber Sparepart/i })).toBeInTheDocument());
    const search = screen.getByLabelText("Cari supplier aktif");
    fireEvent.change(search, { target: { value: "zzz-tidak-ada" } });
    fireEvent.keyDown(search, { key: "Enter" });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox")).toHaveTextContent("Tanpa Supplier");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
