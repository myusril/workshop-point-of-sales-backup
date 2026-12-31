import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "../theme/ThemeProvider";
import { AkunScreen } from "../screens/AkunScreen";
import { ChangePasswordScreen } from "../screens/ChangePasswordScreen";
import { setApiForTests } from "../api/adapter";
import { createMockAdapter, restoreMockUser } from "../api/mock-adapter";
import { canChangeOwnPassword } from "../lib/permissions";
import type { User } from "../api/types";

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockShowToast = jest.fn();
const mockAuthState: { current: { status: "authenticated"; user: User; logout: jest.Mock } } = {
  current: {
    status: "authenticated",
    user: {
      id: "usr-kasir",
      name: "Rina Marlina",
      username: "rina.kasir",
      role: "kasir" as const,
      role_code: "cashier",
      role_name: "Kasir",
      permissions: [
        { module: "users" as const, view: false, create: false, update: false, delete: false },
        { module: "customers" as const, view: true, create: true, update: true, delete: false },
      ],
    },
    logout: jest.fn(async () => undefined),
  },
};

jest.mock("../auth/AuthContext", () => ({
  useAuth: () => mockAuthState.current,
}));

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

jest.mock("../printer/PrinterProvider", () => ({
  usePrinter: () => ({ state: { device: null, connected: false, paperSize: 80 } }),
}));

jest.mock("../components/ui/Toast", () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

const now = () => new Date("2026-12-27T07:55:00.000Z");

function setAuthUser(user: User) {
  const logout = jest.fn(async () => undefined);
  mockAuthState.current = { status: "authenticated", user, logout };
  return logout;
}

const ownerUser: User = {
  id: "usr-owner",
  name: "Andi Wijaya",
  username: "andi.owner",
  role: "owner" as const,
  role_code: "owner",
  role_name: "Owner",
  permissions: [{ module: "users" as const, view: true, create: true, update: true, delete: true }],
};

const kasirUser: User = {
  id: "usr-kasir",
  name: "Rina Marlina",
  username: "rina.kasir",
  role: "kasir" as const,
  role_code: "cashier",
  role_name: "Kasir",
  permissions: [
    { module: "users" as const, view: false, create: false, update: false, delete: false },
    { module: "customers" as const, view: true, create: true, update: true, delete: false },
  ],
};

describe("Ubah Kata Sandi — mobile", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setAuthUser(kasirUser);
    setApiForTests(createMockAdapter({ now }));
  });

  it("aturan visibilitas: hanya non-Owner tanpa akses Akun Pengguna", () => {
    expect(canChangeOwnPassword(kasirUser)).toBe(true);
    expect(canChangeOwnPassword(ownerUser)).toBe(false);
    expect(
      canChangeOwnPassword({
        ...kasirUser,
        role_code: "admin",
        permissions: [{ module: "users", view: true, create: false, update: false, delete: false }],
      }),
    ).toBe(false);
    expect(canChangeOwnPassword(null)).toBe(false);
  });

  it("mock adapter memvalidasi dan mengubah kata sandi lalu mengakhiri sesi", async () => {
    const api = createMockAdapter({ now });
    await api.login("rina.kasir", "kasir2026", "Jest");
    await expect(
      api.changePassword({
        current_password: "salah",
        new_password: "PasswordBaru123",
        confirm_password: "PasswordBaru123",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", message: "Kata sandi saat ini tidak sesuai." });

    await expect(
      api.changePassword({
        current_password: "kasir2026",
        new_password: "PasswordBaru123",
        confirm_password: "PasswordLain123",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", message: "Konfirmasi kata sandi baru tidak sesuai." });

    await expect(
      api.changePassword({
        current_password: "kasir2026",
        new_password: "PasswordBaru123",
        confirm_password: "PasswordBaru123",
      }),
    ).resolves.toEqual({ changed: true });

    await expect(api.me()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(api.login("rina.kasir", "kasir2026", "Jest")).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(api.login("rina.kasir", "PasswordBaru123", "Jest")).resolves.toMatchObject({
      user: { username: "rina.kasir" },
    });
  });


  it("cold reload: restoreMockUser memulihkan currentUser sehingga submit Ubah Kata Sandi tidak 401", async () => {
    setAuthUser(kasirUser);
    const api = createMockAdapter({ now });
    setApiForTests(api);
    expect(restoreMockUser("usr-kasir")).toBe(true);
    await expect(api.me()).resolves.toMatchObject({ id: "usr-kasir", username: "rina.kasir" });
    await expect(
      api.changePassword({
        current_password: "kasir2026",
        new_password: "PasswordBaru123",
        confirm_password: "PasswordBaru123",
      }),
    ).resolves.toEqual({ changed: true });
    await expect(api.me()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(restoreMockUser("usr-tidak-ada")).toBe(false);
  });

  it("menu Akun tampil untuk Kasir dan tersembunyi untuk Owner", () => {
    const kasirScreen = render(
      <ThemeProvider>
        <AkunScreen onOpenTab={jest.fn()} />
      </ThemeProvider>,
    );
    fireEvent.press(kasirScreen.getByLabelText("Ubah Kata Sandi"));
    expect(mockNavigate).toHaveBeenCalledWith("ChangePassword");
    expect(kasirScreen.getByText("Ubah Kata Sandi")).toBeTruthy();

    setAuthUser(ownerUser);
    const ownerScreen = render(
      <ThemeProvider>
        <AkunScreen onOpenTab={jest.fn()} />
      </ThemeProvider>,
    );
    expect(ownerScreen.queryByText("Ubah Kata Sandi")).toBeNull();
  });

  it("layar form: guard Owner, validasi, error kata sandi lama, dan sukses logout", async () => {
    const navigation = { goBack: mockGoBack, navigate: mockNavigate } as never;
    const route = { key: "ChangePassword", name: "ChangePassword", params: undefined } as never;

    setAuthUser(ownerUser);
    const ownerScreen = render(
      <ThemeProvider>
        <ChangePasswordScreen navigation={navigation} route={route} />
      </ThemeProvider>,
    );
    expect(ownerScreen.getByText("Kelola lewat Akun Pengguna")).toBeTruthy();
    expect(ownerScreen.queryByLabelText("Kata Sandi Saat Ini")).toBeNull();

    const logout = setAuthUser(kasirUser);
    const api = createMockAdapter({ now });
    setApiForTests(api);
    await api.login("rina.kasir", "kasir2026", "Jest");

    const screen = render(
      <ThemeProvider>
        <ChangePasswordScreen navigation={navigation} route={route} />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByTestId("change-password-submit"));
    expect((await screen.findAllByText("Kata sandi saat ini wajib diisi.")).length).toBeGreaterThan(0);

    fireEvent.changeText(screen.getByTestId("change-current-password"), "salah");
    fireEvent.changeText(screen.getByTestId("change-new-password"), "PasswordBaru123");
    fireEvent.changeText(screen.getByTestId("change-confirm-password"), "PasswordBaru123");
    fireEvent.press(screen.getByTestId("change-password-submit"));
    expect(await screen.findByText("Kata sandi saat ini tidak sesuai.")).toBeTruthy();
    expect(screen.getByTestId("change-password-error")).toBeTruthy();
    expect(mockShowToast).toHaveBeenCalledWith("Kata sandi saat ini tidak sesuai.", "error");

    fireEvent.changeText(screen.getByTestId("change-current-password"), "kasir2026");
    fireEvent.press(screen.getByTestId("change-password-submit"));
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
    expect(mockShowToast).toHaveBeenCalledWith(expect.stringContaining("Silakan masuk kembali"), "success");
    await expect(api.login("rina.kasir", "PasswordBaru123", "Jest")).resolves.toMatchObject({
      user: { username: "rina.kasir" },
    });
  });
});
