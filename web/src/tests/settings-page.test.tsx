import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/lib/auth/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "usr-owner",
      name: "Andi Wijaya",
      username: "andi.owner",
      role: "owner",
      role_code: "owner",
      role_name: "Owner",
    },
    status: "authenticated",
    isOwner: true,
    roleCode: "owner",
    roleName: "Owner",
    permissions: {},
    can: () => true,
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

import SettingsPage from "@/app/settings/page";
import { mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SettingsPage />
    </QueryClientProvider>,
  );
}

describe("Pengaturan Bengkel — Ukuran Kertas Struk", () => {
  beforeEach(async () => {
    resetMockDb();
    vi.restoreAllMocks();
    await mockAdapter.login("andi.owner", "owner2026");
  });

  it("menampilkan field, helper sinkronisasi, dan menyimpan receipt_paper_size ke API", async () => {
    renderPage();

    const trigger = await screen.findByRole("combobox", { name: "Ukuran Kertas Struk" });
    expect(trigger).toHaveTextContent("80 mm (Standar)");
    expect(
      screen.getByText(
        "Perubahan ukuran kertas tersinkronisasi otomatis antara web dan aplikasi mobile untuk seluruh perangkat bengkel.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("settings-receipt-preview")).toHaveAttribute("data-paper-size", "80mm");

    fireEvent.click(trigger);
    const option = await screen.findByRole("option", { name: "58 mm (Struk Kecil)" });
    fireEvent.click(option);

    await waitFor(() =>
      expect(screen.getByTestId("settings-receipt-preview")).toHaveAttribute("data-paper-size", "58mm"),
    );
    expect(screen.getByTestId("settings-receipt-preview").className).toContain("max-w-[58mm]");

    fireEvent.click(screen.getByRole("button", { name: /Simpan Pengaturan/i }));
    await waitFor(async () => {
      expect((await mockAdapter.getSettings()).receipt_paper_size).toBe("58mm");
    });
  });
});
