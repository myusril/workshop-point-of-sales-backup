import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AuditLogsPage from "@/app/audit-logs/page";
import { mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AuditLogsPage />
    </QueryClientProvider>,
  );
}

describe("Halaman Log Aktivitas (/audit-logs)", () => {
  beforeEach(async () => {
    resetMockDb();
    vi.restoreAllMocks();
    await mockAdapter.login("andi.owner", "owner2026");
  });

  it("menampilkan filter, kolom manusiawi, dan tanpa kode mentah di tabel", async () => {
    renderPage();

    await waitFor(() => expect(screen.getAllByText("Membatalkan Transaksi").length).toBeGreaterThan(0));
    expect(screen.getByRole("heading", { name: "Log Aktivitas" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Cari aktivitas, nota, atau item...")).toBeInTheDocument();
    for (const label of ["Cari Aktivitas", "Dari", "Sampai", "Pengguna", "Modul / Kategori"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }

    expect(screen.getAllByText("Mengubah Harga").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Mengubah Pengaturan").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Menambah Pengguna").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Mengubah harga Oli Mesin 5W-30 dari Rp 85\.000 menjadi Rp 92\.000/).length).toBeGreaterThan(0);

    const bodyText = document.body.textContent ?? "";
    expect(bodyText).not.toContain("transaction.void");
    expect(bodyText).not.toContain("catalog_item.update");
    expect(bodyText).not.toContain("settings.update");
    expect(bodyText).not.toContain("11111111-1111-4111-8111-111111111111");

    const table = screen.getByTestId("audit-logs-table");
    const headers = within(table).getAllByRole("columnheader").map((node) => node.textContent?.trim());
    expect(headers).toEqual(["Waktu", "Pengguna", "Modul", "Aktivitas", "Ringkasan", "Aksi"]);
    for (const header of within(table).getAllByRole("columnheader")) {
      expect(header.className).toContain("uppercase");
    }
    const actionHeader = within(table).getByRole("columnheader", { name: "Aksi" });
    expect(actionHeader.className).toContain("text-right");
    const timeHeader = within(table).getByRole("columnheader", { name: "Waktu" });
    expect(timeHeader.className).not.toContain("text-right");
  });

  it("membuka modal detail void dengan tabel Sebelum → Sesudah dan Detail Teknis", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByText("Membatalkan Transaksi").length).toBeGreaterThan(0));

    const trigger = screen.getAllByRole("button", { name: "Detail aktivitas Membatalkan Transaksi" })[0];
    fireEvent.click(trigger);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Membatalkan Transaksi" })).toBeInTheDocument();
    expect(within(dialog).getByText("Perubahan (Sebelum → Sesudah)")).toBeInTheDocument();
    expect(within(dialog).getByText("Alasan Pembatalan")).toBeInTheDocument();
    expect(within(dialog).getByText("Dibatalkan")).toBeInTheDocument();
    expect(within(dialog).getByText("Lunas")).toBeInTheDocument();
    expect(within(dialog).getByText("Nomor Nota")).toBeInTheDocument();
    expect(within(dialog).getByText("INV-20261222-0009")).toBeInTheDocument();
    expect(within(dialog).getByText("Detail Teknis")).toBeInTheDocument();
    expect(within(dialog).queryByText("pos.void")).toBeNull();
    expect(within(dialog).queryByText(/11111111-1111-4111-8111-111111111111/)).toBeNull();
  });

  it("menampilkan persentase pajak sebagai % bukan Rupiah di modal detail", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByText("Mengubah Pengaturan").length).toBeGreaterThan(0));

    fireEvent.click(screen.getAllByRole("button", { name: "Detail aktivitas Mengubah Pengaturan" })[0]);
    const dialog = await screen.findByRole("dialog");
    const table = within(dialog).getByTestId("audit-detail-changes");
    expect(within(table).getByText("Persentase Pajak")).toBeInTheDocument();
    const cells = within(table).getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells).toContain("0%");
    expect(cells).toContain("10%");
    expect(cells.join(" ")).not.toContain("Rp 0");
  });

  it("mencari aktivitas dan menampilkan empty state ramah dengan ilustrasi lokal", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByText("Mengubah Harga").length).toBeGreaterThan(0));

    const search = screen.getByLabelText("Cari Aktivitas");
    fireEvent.change(search, { target: { value: "Oli Mesin" } });
    await waitFor(() => expect(screen.queryAllByText("Mengubah Harga").length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.queryAllByText("Membatalkan Transaksi")).toHaveLength(0));

    fireEvent.change(search, { target: { value: "tidak-ada-yang-cocok-xyz" } });
    await waitFor(() => expect(screen.getByText("Tidak ada aktivitas yang cocok")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Tampilkan Semua Aktivitas/ })).toBeInTheDocument();
    expect(document.querySelector('img[src="/illustrations/empty-data.svg"]')).not.toBeNull();
  });

  it("memfilter pengguna lewat combobox searchable", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByText("Membatalkan Transaksi").length).toBeGreaterThan(0));

    fireEvent.click(screen.getByRole("combobox", { name: "Pengguna" }));
    const searchInput = await screen.findByLabelText("Cari pengguna");
    fireEvent.change(searchInput, { target: { value: "Rina" } });
    const option = await screen.findByRole("option", { name: /Rina Marlina/ });
    fireEvent.click(within(option).getByRole("button"));

    await waitFor(() => expect(screen.queryAllByText("Membatalkan Transaksi")).toHaveLength(0));
    await waitFor(() => expect(screen.getAllByText("Membuat Transaksi").length).toBeGreaterThan(0));
  });
});
