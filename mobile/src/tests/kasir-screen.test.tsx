import React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../theme/ThemeProvider";
import { ToastProvider } from "../components/ui/Toast";
import { PrinterProvider } from "../printer/PrinterProvider";
import { AuthProvider } from "../auth/AuthContext";
import { setApiForTests } from "../api/adapter";
import { createMockAdapter } from "../api/mock-adapter";
import { KasirScreen } from "../screens/KasirScreen";
import { resetMemoryStorage, storageSet } from "../lib/storage";

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const clients: QueryClient[] = [];

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
}));

function renderKasir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  const navigation = { navigate: mockNavigate, goBack: mockGoBack } as never;
  const route = { key: "Kasir", name: "Kasir", params: undefined } as never;
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ToastProvider>
          <PrinterProvider>
            <AuthProvider>
              <KasirScreen route={route} navigation={navigation} />
            </AuthProvider>
          </PrinterProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("Kasir fullscreen", () => {
  afterEach(() => {
    while (clients.length > 0) {
      clients.pop()?.clear();
    }
  });

  beforeEach(() => {
    resetMemoryStorage();
    void storageSet(
      "autopos.mobile.session",
      JSON.stringify({
        user: { id: "usr-kasir", name: "Rina Marlina", username: "rina.kasir", role: "kasir" },
        access_token: "mock-access-usr-kasir",
        refresh_token: "mock-refresh-usr-kasir",
      }),
    );
    setApiForTests(createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") }));
    mockNavigate.mockClear();
    mockGoBack.mockClear();
  });

  it("tombol kembali ArrowLeft kotak berborder 38px dan tanpa left rail", async () => {
    const screen = renderKasir();
    const back = screen.getByTestId("kasir-back");
    const style = StyleSheet.flatten(back.props.style);
    expect(style.width).toBe(38);
    expect(style.height).toBe(38);
    expect(style.borderWidth).toBe(1);
    expect(style.borderRadius).toBe(11);
    expect(style.borderColor).toBe("#DCE3E0");
    expect(screen.queryByTestId("left-rail")).toBeNull();
    expect(screen.queryByTestId("bottom-nav")).toBeNull();
    expect(screen.getByTestId("topbar")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Ganti Oli Mesin")).toBeTruthy());
  });

  it("menghitung pajak dari subtotal setelah diskon dan memakai total pajak untuk pembayaran", async () => {
    const adapter = createMockAdapter({
      now: () => new Date("2026-12-27T07:55:00.000Z"),
      settings: { tax_rate_percent: 10 },
    });
    const createSpy = jest.spyOn(adapter, "createTransaction");
    setApiForTests(adapter);

    const screen = renderKasir();
    await waitFor(() => expect(screen.getByText("Ganti Oli Mesin")).toBeTruthy());
    fireEvent.press(screen.getByLabelText("Tambah Ganti Oli Mesin ke keranjang"));

    await waitFor(() => expect(screen.getByText("Pajak")).toBeTruthy());
    expect(screen.getByText("Rp 7.500")).toBeTruthy();
    expect(screen.getAllByText("Rp 82.500").length).toBeGreaterThanOrEqual(1);

    fireEvent.press(screen.getByText("Uang Pas"));
    expect(screen.getByTestId("paid-input").props.value).toBe("82.500");
    fireEvent.changeText(screen.getByTestId("paid-input"), "100.000");
    await waitFor(() => expect(screen.getByText("Rp 17.500")).toBeTruthy());

    fireEvent.press(screen.getByLabelText("QRIS"));
    fireEvent.press(screen.getByTestId("checkout-submit"));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(createSpy.mock.calls[0]?.[0]).toMatchObject({
      payment_method: "qris",
      paid_amount: 82500,
      discount_amount: 0,
    });
  });

  it("quick-add kendaraan di Kasir memakai izin customers.create (bukan update)", async () => {
    resetMemoryStorage();
    void storageSet(
      "autopos.mobile.session",
      JSON.stringify({
        user: {
          id: "usr-custom",
          name: "Kasir Custom",
          username: "kasir.custom",
          role: "kasir",
          role_code: "custom",
          permissions: [
            { module: "transactions", view: true, create: true, update: false, delete: false },
            { module: "customers", view: true, create: true, update: false, delete: false },
            { module: "catalog", view: true, create: false, update: false, delete: false },
            { module: "settings", view: true, create: false, update: false, delete: false },
          ],
        },
        access_token: "mock-access-usr-custom",
        refresh_token: "mock-refresh-usr-custom",
      }),
    );

    const screen = renderKasir();
    await waitFor(() => expect(screen.getByText("Ganti Oli Mesin")).toBeTruthy());
    fireEvent.press(screen.getByLabelText("Pilih Pelanggan & Kendaraan"));
    await waitFor(() => expect(screen.getByText("Tambah Kendaraan Baru")).toBeTruthy());
    expect(screen.getByText("Tambah Pelanggan Baru")).toBeTruthy();
  });

  it("double-tap checkout hanya mengirim satu transaksi dan mempertahankan Idempotency-Key saat retry", async () => {
    const adapter = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const originalCreate = adapter.createTransaction.bind(adapter);
    let rejectFirst: (error: Error) => void = () => {};
    const firstAttempt = new Promise<never>((_, reject) => {
      rejectFirst = reject;
    });
    const createSpy = jest
      .spyOn(adapter, "createTransaction")
      .mockImplementationOnce(() => firstAttempt)
      .mockImplementation((input, key) => originalCreate(input, key));
    setApiForTests(adapter);

    const screen = renderKasir();
    await waitFor(() => expect(screen.getByText("Ganti Oli Mesin")).toBeTruthy());
    fireEvent.press(screen.getByLabelText("Tambah Ganti Oli Mesin ke keranjang"));
    fireEvent.press(screen.getByText("Uang Pas"));

    const submit = screen.getByTestId("checkout-submit");
    fireEvent.press(submit);
    fireEvent.press(submit);
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    const firstKey = createSpy.mock.calls[0]?.[1];
    expect(firstKey).toBeTruthy();
    expect((firstKey ?? "").length).toBeLessThanOrEqual(64);

    await act(async () => {
      rejectFirst(new Error("Gagal terhubung ke server."));
    });
    await waitFor(() => expect(screen.getByText("Gagal terhubung ke server.")).toBeTruthy());

    fireEvent.press(screen.getByTestId("checkout-submit"));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2));
    expect(createSpy.mock.calls[1]?.[1]).toBe(firstKey);
  });

  it("menampilkan tepat 4 metode pembayaran: Tunai, QRIS, Transfer, Kartu", async () => {
    const screen = renderKasir();
    for (const label of ["Tunai", "QRIS", "Transfer", "Kartu"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    const tabs = screen.getAllByRole("tab");
    const paymentTabs = tabs.filter((tab) => ["Tunai", "QRIS", "Transfer", "Kartu"].includes(String(tab.props.accessibilityLabel)));
    expect(paymentTabs.map((tab) => tab.props.accessibilityLabel)).toEqual(["Tunai", "QRIS", "Transfer", "Kartu"]);
    await waitFor(() => expect(screen.getByText("Uang Diterima")).toBeTruthy());
    await waitFor(() => expect(screen.getByText("Ganti Oli Mesin")).toBeTruthy());
  });
});
