import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const replaceMock = vi.fn();
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
const toastSuccess = toastMock.success;
const toastError = toastMock.error;
const toastInfo = toastMock.info;
const authState = vi.hoisted(() => {
  const logout = vi.fn(async () => undefined);
  return {
    logout,
    current: {
      user: {

        id: "usr-kasir",
        name: "Rina Marlina",
        username: "rina.kasir",
        role: "kasir" as "owner" | "kasir",
        role_code: "cashier",
        role_name: "Kasir",
        permissions: [
          { module: "users" as const, view: false, create: false, update: false, delete: false },
          { module: "customers" as const, view: true, create: true, update: true, delete: false },
        ],
      },
      status: "authenticated" as const,
      logout,
    },
  };
});
const logoutMock = authState.logout;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn(), back: vi.fn() }),
  usePathname: () => "/change-password",
}));

vi.mock("sonner", () => ({
  toast: toastMock,
}));

vi.mock("@/lib/auth/auth-context", () => ({
  useAuth: () => authState.current,
}));

import ChangePasswordPage from "@/app/change-password/page";
import { mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ChangePasswordPage />
    </QueryClientProvider>,
  );
}

describe("Halaman Ubah Kata Sandi (web)", () => {
  beforeEach(async () => {
    resetMockDb();
    replaceMock.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
    toastInfo.mockReset();
    logoutMock.mockClear();
    authState.current = {
      user: {
        id: "usr-kasir",
        name: "Rina Marlina",
        username: "rina.kasir",
        role: "kasir",
        role_code: "cashier",
        role_name: "Kasir",
        permissions: [
          { module: "users", view: false, create: false, update: false, delete: false },
          { module: "customers", view: true, create: true, update: true, delete: false },
        ],
      },
      status: "authenticated",
      logout: logoutMock,
    };
    await mockAdapter.login("rina.kasir", "kasir2026");
  });

  it("menampilkan 3 field full-width, toggle lihat/sembunyikan, dan validasi Bahasa Indonesia", async () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "Ubah Kata Sandi" })).toBeInTheDocument();
    const current = screen.getByLabelText("Kata Sandi Saat Ini");
    const next = screen.getByLabelText("Kata Sandi Baru");
    const confirm = screen.getByLabelText("Konfirmasi Kata Sandi Baru");
    expect(current).toHaveAttribute("type", "password");
    expect(next).toHaveClass("w-full");
    expect(confirm).toHaveClass("w-full");

    const grid = screen.getByTestId("new-password-grid");
    expect(grid).toHaveClass("grid");
    expect(grid).toHaveClass("grid-cols-1");
    expect(grid).toHaveClass("md:grid-cols-2");
    expect(grid).toContainElement(next);
    expect(grid).toContainElement(confirm);
    expect(grid).not.toContainElement(current);
    expect(screen.getByText("Kata Sandi Akun").closest(".max-w-\[560px\]")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Tampilkan kata sandi saat ini" }));
    expect(current).toHaveAttribute("type", "text");

    fireEvent.click(screen.getByRole("button", { name: "Simpan Kata Sandi" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Kata sandi saat ini wajib diisi.");
    expect(toastError).toHaveBeenCalled();

    fireEvent.change(current, { target: { value: "kasir2026" } });
    fireEvent.change(next, { target: { value: "pendek" } });
    fireEvent.change(confirm, { target: { value: "PasswordLain123" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Kata Sandi" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Kata sandi baru minimal 8 karakter."));
  });

  it("menampilkan error kata sandi lama salah dan sukses mengubah lalu keluar ke halaman login", async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText("Kata Sandi Saat Ini"), { target: { value: "salah" } });
    fireEvent.change(screen.getByLabelText("Kata Sandi Baru"), { target: { value: "PasswordBaru123" } });
    fireEvent.change(screen.getByLabelText("Konfirmasi Kata Sandi Baru"), { target: { value: "PasswordBaru123" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Kata Sandi" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Kata sandi saat ini tidak sesuai."),
    );

    fireEvent.change(screen.getByLabelText("Kata Sandi Saat Ini"), { target: { value: "kasir2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Kata Sandi" }));
    await waitFor(() => expect(logoutMock).toHaveBeenCalledTimes(1));
    expect(replaceMock).toHaveBeenCalledWith("/login");
    expect(toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/masuk kembali/i));
    await expect(mockAdapter.login("rina.kasir", "PasswordBaru123")).resolves.toMatchObject({
      user: { username: "rina.kasir" },
    });
  });

  it("Owner/Admin dengan akses Akun Pengguna dialihkan ramah ke /users", async () => {
    authState.current = {
      ...authState.current,
      user: {
        id: "usr-owner",
        name: "Andi Wijaya",
        username: "andi.owner",
        role: "owner",
        role_code: "owner",
        role_name: "Owner",
        permissions: [{ module: "users", view: true, create: true, update: true, delete: true }],
      },
    };
    renderPage();
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/users"));
    expect(screen.queryByLabelText("Kata Sandi Saat Ini")).toBeNull();
  });
});
