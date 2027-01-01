import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AnchorHTMLAttributes, ReactNode } from "react";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn() }),
  usePathname: () => "/pos",
  useSearchParams: () => new URLSearchParams(),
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

vi.mock("@/lib/auth/auth-context", () => ({
  useAuth: () => ({
    user: { id: "user-owner", name: "Andi Wijaya", username: "andi.owner", role: "owner" },
    status: "authenticated",
    isOwner: true,
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

import { PosWorkspace } from "@/components/pos/pos-workspace";
import { api } from "@/lib/api/client";
import { ApiError, mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";

function renderPos(props: { initialCustomerId?: string | null; initialVehicleId?: string | null } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <PosWorkspace {...props} />
    </QueryClientProvider>,
  );
}

function getCart() {
  return within(screen.getByRole("complementary", { name: "Keranjang transaksi" }));
}

describe("PosWorkspace (/pos)", () => {
  beforeEach(async () => {
    resetMockDb();
    vi.restoreAllMocks();
    pushMock.mockReset();
    replaceMock.mockReset();
    window.history.replaceState(null, "", "/pos");
    await mockAdapter.login("andi.owner", "owner2026");
  });

  it("menampilkan katalog, menambah item ke keranjang, dan tepat 4 metode pembayaran", async () => {
    renderPos();

    expect(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" })).toBeInTheDocument();
    expect(screen.queryByText(/Sesi Kasir/i)).toBeNull();
    expect(screen.queryByText(/Tahan|Hold/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    const cart = getCart();
    expect(cart.getByRole("heading", { name: "Keranjang" })).toBeInTheDocument();
    expect(cart.getByText("1 item")).toBeInTheDocument();
    expect(cart.getByText("Ganti Oli Mesin")).toBeInTheDocument();
    expect(cart.getByText("Subtotal").parentElement).toHaveTextContent("Rp 75.000");
    expect(cart.getByText("Total Tagihan").parentElement).toHaveTextContent("Rp 75.000");
    expect(cart.queryByLabelText("Uang Diterima")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Tambah Filter Oli ke keranjang" }));
    expect(cart.getByText("2 item")).toBeInTheDocument();
    expect(cart.getByText("Total Tagihan").parentElement).toHaveTextContent("Rp 110.000");

    fireEvent.click(cart.getByRole("button", { name: /Lanjut Bayar/i }));
    expect(cart.getByRole("heading", { name: "Pembayaran" })).toBeInTheDocument();
    const paymentTabs = cart
      .getAllByRole("tab")
      .filter((tab) => ["Tunai", "QRIS", "Transfer", "Kartu"].includes(tab.textContent ?? ""));
    expect(paymentTabs.map((tab) => tab.textContent)).toEqual(["Tunai", "QRIS", "Transfer", "Kartu"]);
  });

  it("mempertahankan state saat berpindah Langkah 1 ↔ Langkah 2 dan reset otomatis saat item terakhir dihapus", async () => {
    renderPos();

    fireEvent.click(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    const cart = getCart();
    fireEvent.click(cart.getByRole("button", { name: /Lanjut Bayar/i }));

    fireEvent.change(cart.getByLabelText("Diskon nominal rupiah"), { target: { value: "5000" } });
    fireEvent.change(cart.getByLabelText(/Catatan Pengerjaan/i), { target: { value: "Cek rem" } });
    fireEvent.click(cart.getByRole("tab", { name: "QRIS" }));

    fireEvent.click(cart.getByRole("button", { name: /Kembali/i }));
    expect(cart.getByRole("heading", { name: "Keranjang" })).toBeInTheDocument();
    expect(cart.getByText("Ganti Oli Mesin")).toBeInTheDocument();

    fireEvent.click(cart.getByRole("button", { name: /Lanjut Bayar/i }));
    expect(cart.getByLabelText("Diskon nominal rupiah")).toHaveValue("5.000");
    expect(cart.getByLabelText(/Catatan Pengerjaan/i)).toHaveValue("Cek rem");
    expect(cart.getByRole("tab", { name: "QRIS" })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(cart.getByRole("button", { name: /Kembali/i }));
    fireEvent.click(cart.getByRole("button", { name: /Hapus Ganti Oli Mesin dari keranjang/i }));
    await waitFor(() => expect(cart.getByRole("heading", { name: "Keranjang" })).toBeInTheDocument());
    expect(cart.getByText("0 item")).toBeInTheDocument();
    expect(cart.getByText(/Keranjang masih kosong/)).toBeInTheDocument();
  });

  it("memvalidasi uang tunai, menghitung kembalian, lalu menyimpan transaksi dan menawarkan Cetak Nota", async () => {
    const spy = vi.spyOn(api, "createTransaction");
    renderPos();

    fireEvent.click(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    const cart = getCart();
    fireEvent.click(cart.getByRole("button", { name: /Lanjut Bayar/i }));
    const paidInput = cart.getByLabelText("Uang Diterima");
    const submit = cart.getByRole("button", { name: /Bayar & Simpan/i });

    fireEvent.change(paidInput, { target: { value: "50000" } });
    expect(paidInput).toHaveValue("50.000");
    expect(cart.getByRole("alert")).toHaveTextContent("Kurang Rp 25.000");
    expect(submit).toBeDisabled();

    fireEvent.click(cart.getByRole("button", { name: "Uang Pas" }));
    expect(paidInput).toHaveValue("75.000");
    expect(submit).toBeEnabled();
    expect(cart.getByText("Kembalian").parentElement).toHaveTextContent("Rp 0");

    fireEvent.change(paidInput, { target: { value: "100000" } });
    expect(cart.getByText("Kembalian").parentElement).toHaveTextContent("Rp 25.000");

    fireEvent.click(submit);

    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    const payload = spy.mock.calls[0][0];
    expect(payload).toMatchObject({
      customer_id: null,
      vehicle_id: null,
      payment_method: "cash",
      paid_amount: 100000,
      discount_amount: 0,
      items: [{ catalog_item_id: "svc-oli", quantity: 1 }],
    });
    expect(payload.idempotency_key).toBeTruthy();

    expect(await screen.findByRole("heading", { name: "Transaksi Berhasil" })).toBeInTheDocument();
    const printLink = screen.getByRole("link", { name: /Cetak Nota/ });
    expect(printLink.getAttribute("href")).toMatch(/^\/transactions\/[^?]+\?print=1$/);
    await waitFor(() => expect(cart.getByText("0 item")).toBeInTheDocument());
    expect(cart.getByText(/Keranjang masih kosong/)).toBeInTheDocument();
  });

  it("Idempotency-Key payload-aware: retry payload sama memakai key sama, ubah pembayaran merotasi key", async () => {
    const spy = vi
      .spyOn(api, "createTransaction")
      .mockRejectedValue(new ApiError(0, "NETWORK_ERROR", "Gagal terhubung ke server."));

    renderPos();
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    const cart = getCart();
    fireEvent.click(cart.getByRole("button", { name: /Lanjut Bayar/i }));
    fireEvent.click(cart.getByRole("button", { name: "Uang Pas" }));
    const submit = cart.getByRole("button", { name: /Bayar & Simpan/i });

    fireEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent("Gagal terhubung ke server.");
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));

    fireEvent.click(submit);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(spy.mock.calls[1][0].idempotency_key).toBe(spy.mock.calls[0][0].idempotency_key);

    fireEvent.click(cart.getByRole("tab", { name: "QRIS" }));
    fireEvent.click(submit);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(3));
    expect(spy.mock.calls[2][0].idempotency_key).not.toBe(spy.mock.calls[0][0].idempotency_key);
  });

  it("Kosongkan meminta konfirmasi lalu mengosongkan keranjang", async () => {
    renderPos();

    fireEvent.click(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    const cart = getCart();
    expect(cart.getByText("1 item")).toBeInTheDocument();

    fireEvent.click(cart.getByRole("button", { name: "Kosongkan keranjang" }));
    expect(await screen.findByRole("heading", { name: "Kosongkan Keranjang?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ya, Kosongkan" }));

    await waitFor(() => expect(cart.getByText("0 item")).toBeInTheDocument());
    expect(cart.getByRole("heading", { name: "Keranjang" })).toBeInTheDocument();
    expect(cart.getByText(/Keranjang masih kosong/)).toBeInTheDocument();
  });

  it("memilih pelanggan & kendaraan lewat combobox searchable serta preselect dari tautan detail", async () => {
    renderPos({ initialCustomerId: "cust-siti" });

    const customerCombobox = await screen.findByRole("combobox", { name: "Pelanggan" });
    await waitFor(() => expect(customerCombobox).toHaveTextContent("Siti Rahma"));

    fireEvent.click(screen.getByRole("combobox", { name: "Kendaraan (Plat Nomor)" }));
    const vehicleSearch = await screen.findByLabelText("Cari kendaraan");
    fireEvent.change(vehicleSearch, { target: { value: "8890" } });
    const vehicleOption = await screen.findByRole("option", { name: /D 8890 XYZ/ });
    fireEvent.click(vehicleOption);
    expect(screen.getByRole("combobox", { name: "Kendaraan (Plat Nomor)" })).toHaveTextContent("D 8890 XYZ");

    fireEvent.click(customerCombobox);
    const customerSearch = await screen.findByLabelText("Cari pelanggan");
    fireEvent.change(customerSearch, { target: { value: "Budi" } });
    await screen.findByRole("option", { name: /Budi Santoso/ });
    await waitFor(() => expect(screen.queryByRole("option", { name: /Agus Pratama/ })).toBeNull());
    fireEvent.keyDown(customerSearch, { key: "ArrowDown" });
    fireEvent.keyDown(customerSearch, { key: "ArrowDown" });
    fireEvent.keyDown(customerSearch, { key: "Enter" });
    await waitFor(() => expect(customerCombobox).toHaveTextContent("Budi Santoso"));
    expect(screen.getByRole("combobox", { name: "Kendaraan (Plat Nomor)" })).toHaveTextContent("Tanpa Kendaraan");
  });

  it("preselect pelanggan & kendaraan dari query tautan detail pelanggan", async () => {
    renderPos({ initialCustomerId: "cust-budi", initialVehicleId: "veh-budi-avanza" });

    const customerCombobox = await screen.findByRole("combobox", { name: "Pelanggan" });
    const vehicleCombobox = screen.getByRole("combobox", { name: "Kendaraan (Plat Nomor)" });
    await waitFor(() => expect(customerCombobox).toHaveTextContent("Budi Santoso"));
    await waitFor(() => expect(vehicleCombobox).toHaveTextContent("B 1234 KJT"));
  });

  it("tidak menampilkan guard saat keranjang kosong", async () => {
    renderPos();
    await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" });

    fireEvent.click(screen.getByRole("link", { name: "Kembali" }));
    expect(screen.queryByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeNull();

    fireEvent.click(screen.getByRole("link", { name: /Riwayat Transaksi/ }));
    expect(screen.queryByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeNull();

    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(screen.queryByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeNull();

    const beforeUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(beforeUnload.defaultPrevented).toBe(false);
  });

  it("meminta konfirmasi AlertDialog saat keluar lewat tautan header dengan keranjang terisi", async () => {
    renderPos();

    fireEvent.click(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    const cart = getCart();
    expect(cart.getByText("1 item")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: /Riwayat Transaksi/ }));
    expect(await screen.findByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeInTheDocument();
    expect(
      screen.getByText("Keranjang masih berisi 1 item yang belum disimpan. Yakin ingin keluar?"),
    ).toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Tetap di Kasir" }));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeNull(),
    );
    expect(cart.getByText("1 item")).toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("link", { name: "Kembali" }));
    expect(await screen.findByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Keluar" }));
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/"));
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("Keluar lewat tautan header memakai router.replace dan cleanup unmount tidak memanggil history.back", async () => {
    const backSpy = vi.spyOn(window.history, "back").mockImplementation(() => {});
    const view = renderPos();

    fireEvent.click(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    fireEvent.click(screen.getByRole("link", { name: /Riwayat Transaksi/ }));
    await screen.findByRole("heading", { name: "Tinggalkan Halaman Kasir?" });
    fireEvent.click(screen.getByRole("button", { name: "Keluar" }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/transactions"));
    view.unmount();
    expect(backSpy).not.toHaveBeenCalled();
  });

  it("tidak meng-intercept klik tautan header dengan modifier atau tombol non-kiri", async () => {
    renderPos();

    fireEvent.click(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    const link = screen.getByRole("link", { name: /Riwayat Transaksi/ });

    const ctrlClick = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      button: 0,
      ctrlKey: true,
    });
    link.dispatchEvent(ctrlClick);
    expect(ctrlClick.defaultPrevented).toBe(false);
    expect(screen.queryByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeNull();

    const middleClick = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      button: 1,
    });
    link.dispatchEvent(middleClick);
    expect(middleClick.defaultPrevented).toBe(false);
    expect(screen.queryByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeNull();
  });

  it("tombol Kembali di panel Pembayaran tidak memicu modal konfirmasi", async () => {
    renderPos();

    fireEvent.click(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    const cart = getCart();
    fireEvent.click(cart.getByRole("button", { name: /Lanjut Bayar/i }));
    expect(cart.getByRole("heading", { name: "Pembayaran" })).toBeInTheDocument();

    fireEvent.click(cart.getByRole("button", { name: "Kembali ke keranjang" }));
    expect(cart.getByRole("heading", { name: "Keranjang" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeNull();
  });

  it("memasang beforeunload dan mengintercept popstate saat keranjang terisi", async () => {
    renderPos();

    fireEvent.click(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    expect(getCart().getByText("1 item")).toBeInTheDocument();

    const beforeUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(beforeUnload.defaultPrevented).toBe(true);

    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(await screen.findByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tetap di Kasir" }));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeNull(),
    );
    expect(getCart().getByText("1 item")).toBeInTheDocument();

    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(await screen.findByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeInTheDocument();
    const goSpy = vi.spyOn(window.history, "go").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Keluar" }));
    await waitFor(() => expect(goSpy).toHaveBeenCalledWith(-2));
  });

  it("menonaktifkan guard setelah pembayaran berhasil dan keranjang dikosongkan", async () => {
    renderPos();

    fireEvent.click(await screen.findByRole("button", { name: "Tambah Ganti Oli Mesin ke keranjang" }));
    const cart = getCart();
    fireEvent.click(cart.getByRole("button", { name: /Lanjut Bayar/i }));
    fireEvent.click(cart.getByRole("button", { name: "Uang Pas" }));
    fireEvent.click(cart.getByRole("button", { name: /Bayar & Simpan/i }));

    expect(await screen.findByRole("heading", { name: "Transaksi Berhasil" })).toBeInTheDocument();
    await waitFor(() => expect(cart.getByText("0 item")).toBeInTheDocument());

    const beforeUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(beforeUnload.defaultPrevented).toBe(false);

    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(screen.queryByRole("heading", { name: "Tinggalkan Halaman Kasir?" })).toBeNull();
  });
});
