import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../theme/ThemeProvider";
import { ToastProvider } from "../components/ui/Toast";
import { PrinterProvider } from "../printer/PrinterProvider";
import { setApiForTests } from "../api/adapter";
import { createMockAdapter } from "../api/mock-adapter";
import { PrinterScreen } from "../screens/PrinterScreen";
import { AuthProvider } from "../auth/AuthContext";
import { printerController } from "../lib/printer";
import { resetMemoryStorage, storageSet } from "../lib/storage";

const clients: QueryClient[] = [];

function renderScreen(adapter: ReturnType<typeof createMockAdapter>) {
  void adapter;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  clients.push(client);
  const navigation = { goBack: jest.fn(), navigate: jest.fn() } as never;
  const route = { key: "Printer", name: "Printer", params: undefined } as never;
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ToastProvider>
          <PrinterProvider>
            <AuthProvider>
              <PrinterScreen route={route} navigation={navigation} />
            </AuthProvider>
          </PrinterProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

async function setSession(role: "owner" | "kasir") {
  const user =
    role === "owner"
      ? { id: "usr-owner", name: "Andi Wijaya", username: "andi.owner", role: "owner", role_code: "owner", role_name: "Owner" }
      : { id: "usr-kasir", name: "Rina Marlina", username: "rina.kasir", role: "kasir", role_code: "cashier", role_name: "Kasir" };
  await storageSet(
    "autopos.mobile.session",
    JSON.stringify({ user, access_token: "mock-access", refresh_token: "mock-refresh" }),
  );
}

describe("PrinterScreen — sinkronisasi ukuran kertas API", () => {
  beforeEach(() => {
    resetMemoryStorage();
    printerController.resetForTests();
  });

  afterEach(() => {
    while (clients.length > 0) clients.pop()?.clear();
    setApiForTests(null);
  });

  it("menampilkan ukuran dari workshop settings, helper sinkronisasi, dan menyimpan perubahan 58/80 ke API", async () => {
    await setSession("owner");
    const adapter = createMockAdapter({
      now: () => new Date("2026-12-27T07:55:00.000Z"),
      settings: { receipt_paper_size: "58mm" },
    });
    const updateSpy = jest.spyOn(adapter, "updateSettings");
    setApiForTests(adapter);

    const screen = renderScreen(adapter);
    await waitFor(() => expect(screen.getByText(/58 mm — 32 karakter per baris/)).toBeTruthy());
    await waitFor(() => expect(screen.getByLabelText("80 mm").props.accessibilityState.disabled).toBe(false));
    expect(
      screen.getByText(
        "Perubahan ukuran kertas tersinkronisasi otomatis antara web dan aplikasi mobile untuk seluruh perangkat bengkel.",
      ),
    ).toBeTruthy();

    fireEvent.press(screen.getByLabelText("80 mm"));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith({ receipt_paper_size: "80mm" }));
    await waitFor(async () => expect((await adapter.getSettings()).receipt_paper_size).toBe("80mm"));
    expect(screen.getByText(/80 mm — 46 karakter per baris/)).toBeTruthy();
  });

  it("double-tap ubah ukuran kertas dalam tick yang sama hanya memanggil PATCH settings sekali", async () => {
    await setSession("owner");
    const adapter = createMockAdapter({
      now: () => new Date("2026-12-27T07:55:00.000Z"),
      settings: { receipt_paper_size: "58mm" },
    });
    const storedSettings = await adapter.getSettings();
    let resolveUpdate: (value: typeof storedSettings) => void = () => {};
    const pending = new Promise<typeof storedSettings>((resolve) => {
      resolveUpdate = resolve;
    });
    const updateSpy = jest.spyOn(adapter, "updateSettings").mockImplementation(() => pending);
    setApiForTests(adapter);

    const screen = renderScreen(adapter);
    await waitFor(() => expect(screen.getByText(/58 mm — 32 karakter per baris/)).toBeTruthy());
    const option80 = screen.getByLabelText("80 mm");
    await waitFor(() => expect(option80.props.accessibilityState.disabled).toBe(false));

    fireEvent.press(option80);
    fireEvent.press(option80);
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));

    resolveUpdate({ ...storedSettings, receipt_paper_size: "80mm" });
    await waitFor(() => expect(screen.getByText(/80 mm — 46 karakter per baris/)).toBeTruthy());
  });

  it("Kasir melihat kontrol ukuran kertas read-only dan tidak memanggil PATCH settings", async () => {
    await setSession("kasir");
    const adapter = createMockAdapter({
      now: () => new Date("2026-12-27T07:55:00.000Z"),
      settings: { receipt_paper_size: "58mm" },
    });
    const updateSpy = jest.spyOn(adapter, "updateSettings");
    setApiForTests(adapter);

    const screen = renderScreen(adapter);
    await waitFor(() => expect(screen.getByTestId("paper-size-readonly-note")).toBeTruthy());
    expect(screen.getByTestId("paper-size-readonly-note")).toHaveTextContent(/Hanya Owner/);
    expect(screen.getByLabelText("80 mm").props.accessibilityState.disabled).toBe(true);
    fireEvent.press(screen.getByLabelText("80 mm"));
    await waitFor(() => expect(updateSpy).not.toHaveBeenCalled());
    expect(printerController.getSnapshot().paperSize).toBe(58);
  });
});
