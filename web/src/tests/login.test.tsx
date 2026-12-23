import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn(), back: vi.fn() }),
  usePathname: () => "/login",
}));

import LoginPage from "@/app/login/page";
import { Providers } from "@/app/providers";
import { resetMockDb } from "@/lib/api/mock-adapter";

describe("LoginPage", () => {
  beforeEach(() => {
    resetMockDb();
    replaceMock.mockReset();
    window.localStorage.clear();
  });

  it("menampilkan validasi client, error kredensial, dan redirect sesuai peran", async () => {
    render(
      <Providers>
        <LoginPage />
      </Providers>,
    );

    expect(screen.queryByRole("checkbox", { name: "Ingat saya" })).toBeNull();
    expect(
      screen.getByText(/Kasir dapat mengakses Pelanggan & Kendaraan serta Riwayat Transaksi/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Username dan kata sandi wajib diisi.");

    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "andi.owner" } });
    fireEvent.change(screen.getByLabelText("Kata Sandi"), { target: { value: "salah" } });
    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Username atau kata sandi salah."));
    expect(replaceMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Kata Sandi"), { target: { value: "owner2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/"));
  });

  it("mengarahkan kasir ke /customers setelah login", async () => {
    render(
      <Providers>
        <LoginPage />
      </Providers>,
    );
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "rina.kasir" } });
    fireEvent.change(screen.getByLabelText("Kata Sandi"), { target: { value: "kasir2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Masuk" }));
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/customers"));
  });
});
