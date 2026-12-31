import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RolesPage from "@/app/roles/page";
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

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <RolesPage />
    </QueryClientProvider>,
  );
}

function selectTab(name: string) {
  const tab = screen.getByRole("tab", { name });
  fireEvent.mouseDown(tab, { button: 0 });
  fireEvent.click(tab);
}

function desktopRow(label: string): HTMLElement {
  const cell = screen.getAllByText(label).find((element) => element.closest("tr"));
  if (!cell) throw new Error(`Baris tabel untuk ${label} tidak ditemukan`);
  return cell.closest("tr") as HTMLElement;
}

async function openRowMenu(row: HTMLElement) {
  const trigger = within(row).getByRole("button", { name: /Buka menu aksi/i });
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  return screen.findByRole("menu");
}

async function chooseMenuItem(row: HTMLElement, name: RegExp) {
  const menu = await openRowMenu(row);
  fireEvent.click(within(menu).getByRole("menuitem", { name }));
}

describe("Halaman Role & Hak Akses", () => {
  beforeEach(async () => {
    resetMockDb();
    vi.restoreAllMocks();
    await mockAdapter.login("andi.owner", "owner2026");
  });

  it("menampilkan satu badge berlabel per role dan mengunci role bawaan", async () => {
    renderPage();
    await screen.findAllByText("Owner");
    await screen.findAllByText("Admin");
    await screen.findAllByText("Kasir");

    const ownerRow = desktopRow("Owner");
    const adminRow = desktopRow("Admin");
    const kasirRow = desktopRow("Kasir");

    expect(within(ownerRow).getByText("1 akun")).toBeInTheDocument();
    expect(within(ownerRow).getAllByText(/akun$/)).toHaveLength(1);
    expect(within(ownerRow).queryByText(/^1$/)).toBeNull();
    expect(within(ownerRow).getAllByText("Terkunci").length).toBeGreaterThan(0);
    expect(within(ownerRow).queryByRole("button", { name: /Hapus/i })).toBeNull();

    expect(within(adminRow).getByText("0 akun")).toBeInTheDocument();
    expect(within(adminRow).getAllByText(/akun$/)).toHaveLength(1);
    expect(within(adminRow).queryByText(/^0$/)).toBeNull();
    expect(within(adminRow).queryByRole("button", { name: /Ubah/i })).toBeNull();

    expect(within(kasirRow).getByText("2 akun")).toBeInTheDocument();
    expect(within(kasirRow).getAllByText(/akun$/)).toHaveLength(1);
    expect(within(kasirRow).queryByText(/^2$/)).toBeNull();
  });

  it("menambah role custom lalu menghapusnya lewat ConfirmDialog danger", async () => {
    renderPage();
    await screen.findAllByText("Owner");

    fireEvent.click(screen.getByRole("button", { name: /Tambah Role/i }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Nama Role"), { target: { value: "Gudang" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /^Tambah Role$/ }));

    await waitFor(() => expect(screen.getAllByText("Gudang").length).toBeGreaterThan(0));
    const gudangRow = desktopRow("Gudang");
    expect(within(gudangRow).getByText("0 akun")).toBeInTheDocument();

    await chooseMenuItem(gudangRow, /Hapus/i);
    const confirmDialog = await screen.findByRole("dialog");
    expect(within(confirmDialog).getByRole("heading", { name: "Hapus Role" })).toBeInTheDocument();
    const confirmButton = within(confirmDialog).getByRole("button", { name: /^Hapus Role$/ });
    expect(confirmButton.className).toContain("bg-[var(--danger)]");
    fireEvent.click(confirmButton);

    await waitFor(() => expect(screen.queryAllByText("Gudang")).toHaveLength(0));
  });

  it("role custom yang masih dipakai akun menampilkan modal 409 ROLE_IN_USE, bukan dialog hapus", async () => {
    const role = await mockAdapter.createRole({ name: "Kepala Mekanik" });
    await mockAdapter.createUser({
      name: "Joko",
      username: "joko.mekanik",
      password: "password123",
      role_id: role.id,
    });

    renderPage();
    await screen.findAllByText("Kepala Mekanik");
    const row = desktopRow("Kepala Mekanik");
    expect(within(row).getByText("1 akun")).toBeInTheDocument();

    await chooseMenuItem(row, /Hapus/i);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Role Masih Digunakan")).toBeInTheDocument();
    expect(within(dialog).getByText(/masih dipakai oleh 1 akun/i)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /^Hapus Role$/ })).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "Mengerti" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("matriks Owner terkunci penuh; Admin dapat didelegasikan Hak Akses lalu disimpan", async () => {
    renderPage();
    await screen.findAllByText("Owner");

    fireEvent.click(within(desktopRow("Owner")).getByRole("button", { name: /Hak Akses/i }));
    await screen.findByText(/Owner selalu memiliki akses penuh ke seluruh modul/i);
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Hak Akses Lihat" })).toBeDisabled());
    expect(screen.queryByRole("button", { name: /Simpan Hak Akses/i })).toBeNull();

    selectTab("Role");
    await screen.findAllByText("Admin");
    fireEvent.click(within(desktopRow("Admin")).getByRole("button", { name: /Hak Akses/i }));

    const accessView = await screen.findByRole("checkbox", { name: "Hak Akses Lihat" });
    expect(accessView).not.toBeDisabled();
    // Dashboard tidak tampil sebagai baris toggle independen; ikut Laporan Penjualan.
    expect(screen.queryByRole("checkbox", { name: /^Dashboard / })).toBeNull();
    expect(screen.getByText(/Mengatur akses Dashboard dan Laporan Penjualan/i)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Lihat Log Aktivitas Lihat" })).toBeInTheDocument();
    expect(screen.getByText(/Hanya membutuhkan akses lihat/i)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /Lihat Log Aktivitas (Tambah|Ubah|Hapus)/ })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Lihat Log Aktivitas Lihat" }));
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: "Lihat Log Aktivitas Lihat" })).toBeChecked(),
    );
    fireEvent.click(accessView);
    await waitFor(() => expect(accessView).toBeChecked());

    // Mengubah izin Laporan Penjualan ikut menyinkronkan baris dashboard tersembunyi.
    const reportsDelete = screen.getByRole("checkbox", { name: "Laporan Penjualan Hapus" });
    expect(reportsDelete).toBeChecked();
    fireEvent.click(reportsDelete);
    await waitFor(() => expect(reportsDelete).not.toBeChecked());

    const saveButton = screen.getByRole("button", { name: /Simpan Hak Akses/i });
    expect(saveButton).not.toBeDisabled();
    fireEvent.click(saveButton);

    await waitFor(async () => {
      const result = await mockAdapter.getRolePermissions("role-admin");
      const accessRow = result.modules.find((item) => item.module === "access");
      const reportsRow = result.modules.find((item) => item.module === "reports");
      const dashboardRow = result.modules.find((item) => item.module === "dashboard");
      expect(accessRow?.permissions.view).toBe(true);
      expect(reportsRow?.permissions.delete).toBe(false);
      expect(dashboardRow?.permissions).toEqual(reportsRow?.permissions);
      expect(result.modules.find((item) => item.module === "audit_logs")?.permissions).toMatchObject({
        view: true,
        create: false,
        update: false,
        delete: false,
      });
    });
  });

  it("Kasir dan role custom tidak dapat diberi akses Hak Akses (baris terkunci)", async () => {
    const custom = await mockAdapter.createRole({ name: "Gudang" });
    renderPage();
    await screen.findAllByText("Kasir");

    fireEvent.click(within(desktopRow("Kasir")).getByRole("button", { name: /Hak Akses/i }));
    await screen.findByText(/Terkunci permanen/i);
    expect(await screen.findByRole("checkbox", { name: "Hak Akses Lihat" })).toBeDisabled();

    selectTab("Role");
    await screen.findAllByText("Gudang");
    await chooseMenuItem(desktopRow("Gudang"), /Hak Akses/i);
    await waitFor(() => {
      const checkbox = screen.getByRole("checkbox", { name: "Hak Akses Lihat" });
      expect(checkbox).toBeDisabled();
      expect(checkbox).not.toBeChecked();
    });
    expect(custom.is_builtin).toBe(false);
  });
});
