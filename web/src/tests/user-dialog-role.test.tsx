import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { UserDialog } from "@/components/user-dialog";
import { mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";

vi.mock("@/lib/auth/auth-context", () => ({
  useAuth: () => ({
    user: {
      id: "usr-owner",
      name: "Andi Wijaya",
      username: "andi.owner",
      role: "owner",
      role_id: "role-owner",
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

describe("UserDialog — Peran combobox searchable", () => {
  beforeEach(async () => {
    resetMockDb();
    vi.restoreAllMocks();
    await mockAdapter.login("andi.owner", "owner2026");
  });

  it("memilih role custom lewat pencarian Cari role... dan mengirim role_id", async () => {
    await mockAdapter.createRole({ name: "Kepala Mekanik" });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const onOpenChange = vi.fn();

    render(
      <QueryClientProvider client={client}>
        <UserDialog open onOpenChange={onOpenChange} />
      </QueryClientProvider>,
    );

    const roleTrigger = await screen.findByRole("combobox");
    await waitFor(() => expect(roleTrigger).toHaveTextContent("Kasir"));

    fireEvent.click(roleTrigger);
    const search = await screen.findByLabelText("Cari role");
    fireEvent.change(search, { target: { value: "kepala" } });
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
    fireEvent.keyDown(search, { key: "Enter" });
    await waitFor(() => expect(roleTrigger).toHaveTextContent("Kepala Mekanik"));

    fireEvent.change(screen.getByLabelText("Nama Lengkap"), { target: { value: "Joko Mekanik" } });
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "joko.mekanik" } });
    fireEvent.change(screen.getByLabelText("Kata Sandi"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("button", { name: "Tambah Pengguna" }));

    await waitFor(async () => {
      const users = await mockAdapter.listUsers();
      const created = users.data.find((user) => user.username === "joko.mekanik");
      expect(created).toMatchObject({ role_code: "kepala_mekanik", role_name: "Kepala Mekanik" });
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
