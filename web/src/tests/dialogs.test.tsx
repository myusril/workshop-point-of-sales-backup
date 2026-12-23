import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { VoidDialog } from "@/components/void-dialog";
import { CustomerFormDialog } from "@/components/customer-form-dialog";
import { CatalogItemDialog } from "@/components/catalog-item-dialog";
import { api } from "@/lib/api/client";
import { resetMockDb } from "@/lib/api/mock-adapter";
import type { CatalogItem } from "@/lib/api/types";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const serviceItem: CatalogItem = {
  id: "svc-oli",
  category_id: "cat-servis-rutin",
  category_name: "Servis Rutin",
  sku: "JSA-OLI",
  name: "Ganti Oli Mesin",
  type: "service",
  unit: "jasa",
  sell_price: 75000,
  cost_price: null,
  stock_qty: null,
  min_stock: null,
  is_low_stock: false,
  is_active: true,
  description: "Jasa",
};

const partItem: CatalogItem = {
  ...serviceItem,
  id: "part-kampas",
  category_id: "cat-rem",
  category_name: "Rem & Kopling",
  sku: "KMP-REM-DPN",
  name: "Kampas Rem Depan",
  type: "part",
  unit: "pcs",
  sell_price: 145000,
  cost_price: 98000,
  stock_qty: 5,
  min_stock: 5,
  is_low_stock: true,
};

describe("VoidDialog", () => {
  beforeEach(() => {
    resetMockDb();
    vi.restoreAllMocks();
  });

  it("mewajibkan alasan minimal 3 karakter sebelum memanggil API", async () => {
    const spy = vi.spyOn(api, "voidTransaction").mockResolvedValue({
      id: "trx-1",
      invoice_number: "INV-20261222-0001",
      status: "voided",
      void_reason: "Salah input",
      voided_at: "2026-12-22T09:00:00Z",
      restocked_items_count: 1,
    });
    const onOpenChange = vi.fn();
    renderWithQuery(
      <VoidDialog
        open
        onOpenChange={onOpenChange}
        transaction={{ id: "trx-1", invoice_number: "INV-20261222-0001", total_amount: 75000, status: "completed" }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ya, Batalkan" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Alasan pembatalan minimal 3 karakter.");
    expect(spy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Alasan Pembatalan"), { target: { value: "Salah input jumlah oli" } });
    fireEvent.click(screen.getByRole("button", { name: "Ya, Batalkan" }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith("trx-1", "Salah input jumlah oli"));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});

describe("CustomerFormDialog", () => {
  beforeEach(() => {
    resetMockDb();
    vi.restoreAllMocks();
  });

  it("memvalidasi nama wajib dan menampilkan error duplikat plat dari API", async () => {
    const onOpenChange = vi.fn();
    const spy = vi
      .spyOn(api, "createCustomer")
      .mockRejectedValueOnce(new Error("Plat nomor sudah terdaftar."));
    renderWithQuery(<CustomerFormDialog open onOpenChange={onOpenChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Tambah Pelanggan" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nama pelanggan wajib diisi.");
    expect(spy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Nama Pelanggan"), { target: { value: "Budi Baru" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Sekaligus tambahkan kendaraan pertama" }));
    fireEvent.change(screen.getByLabelText("Plat Nomor"), { target: { value: "B 1234 KJT" } });
    fireEvent.change(screen.getByLabelText("Merk"), { target: { value: "Toyota" } });
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "Avanza" } });
    fireEvent.click(screen.getByRole("button", { name: "Tambah Pelanggan" }));

    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("alert")).toHaveTextContent("Plat nomor sudah terdaftar.");
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

describe("CatalogItemDialog", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("menyembunyikan field stok untuk Jasa dan menampilkannya untuk Sparepart", () => {
    const { unmount } = renderWithQuery(
      <CatalogItemDialog open onOpenChange={() => {}} item={serviceItem} categories={[]} />,
    );
    expect(screen.queryByLabelText(/Batas Stok Menipis/i)).toBeNull();
    expect(screen.queryByLabelText(/Stok Saat Ini/i)).toBeNull();
    unmount();

    renderWithQuery(<CatalogItemDialog open onOpenChange={() => {}} item={partItem} categories={[]} />);
    expect(screen.getByLabelText(/Batas Stok Menipis/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Stok Saat Ini/i)).toBeInTheDocument();
  });

  it("memvalidasi nama item wajib diisi", async () => {
    renderWithQuery(<CatalogItemDialog open onOpenChange={() => {}} item={null} categories={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Tambah Item" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nama item wajib diisi.");
  });

  it("Edit Sparepart: Stok Saat Ini dan Harga Modal read-only, payload tanpa cost_price/stock_qty", async () => {
    const spy = vi
      .spyOn(api, "updateCatalogItem")
      .mockResolvedValue({ ...partItem, name: "Kampas Rem Depan OEM" });
    renderWithQuery(<CatalogItemDialog open onOpenChange={() => {}} item={partItem} categories={[]} />);

    const stockInput = screen.getByLabelText("Stok Saat Ini") as HTMLInputElement;
    const costInput = screen.getByLabelText("Harga Modal") as HTMLInputElement;
    expect(stockInput).toHaveAttribute("readonly");
    expect(costInput).toHaveAttribute("readonly");
    expect(stockInput.value).toBe("5");
    expect(costInput.value).toMatch(/98\.000/);
    expect(screen.getByText(/Dihitung otomatis dari rata-rata Stok Masuk/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Nama Item"), { target: { value: "Kampas Rem Depan OEM" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    const payload = spy.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.name).toBe("Kampas Rem Depan OEM");
    expect("cost_price" in payload).toBe(false);
    expect("stock_qty" in payload).toBe(false);
    expect(payload.min_stock).toBe(5);
  });

  it("Edit Jasa: Harga Modal tetap dapat diubah", async () => {
    const spy = vi.spyOn(api, "updateCatalogItem").mockResolvedValue({ ...serviceItem, cost_price: 25_000 });
    renderWithQuery(<CatalogItemDialog open onOpenChange={() => {}} item={serviceItem} categories={[]} />);

    const costInput = screen.getByLabelText(/Harga Modal/i) as HTMLInputElement;
    expect(costInput).not.toHaveAttribute("readonly");
    fireEvent.change(costInput, { target: { value: "25000" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Perubahan" }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(spy.mock.calls[0][1]).toMatchObject({ cost_price: 25_000 });
  });
});
