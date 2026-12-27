import React from "react";
import { StyleSheet } from "react-native";
import { render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../theme/ThemeProvider";
import { ToastProvider } from "../components/ui/Toast";
import { PrinterProvider } from "../printer/PrinterProvider";
import { AuthProvider } from "../auth/AuthContext";
import { setApiForTests } from "../api/adapter";
import { createMockAdapter } from "../api/mock-adapter";
import { KasirScreen } from "../screens/KasirScreen";
import { resetMemoryStorage } from "../lib/storage";

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
}));

function renderKasir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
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
  beforeEach(() => {
    resetMemoryStorage();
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
