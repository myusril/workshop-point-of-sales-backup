import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { RoleCombobox } from "@/components/roles/role-combobox";
import { mockAdapter, resetMockDb } from "@/lib/api/mock-adapter";

function Harness({ onSubmit, onChange }: { onSubmit: () => void; onChange?: (roleId: string) => void }) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <RoleCombobox
        id="role"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
      <button type="submit">Simpan</button>
    </form>
  );
}

function renderHarness(onSubmit: () => void, onChange?: (roleId: string) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Harness onSubmit={onSubmit} onChange={onChange} />
    </QueryClientProvider>,
  );
}

describe("RoleCombobox", () => {
  beforeEach(() => {
    resetMockDb();
    vi.restoreAllMocks();
  });

  it("menampilkan header pencarian Cari role... di atas daftar opsi yang dapat di-scroll", async () => {
    await mockAdapter.login("andi.owner", "owner2026");
    renderHarness(vi.fn());

    fireEvent.click(screen.getByRole("combobox"));
    const search = await screen.findByLabelText("Cari role");
    expect(search).toHaveAttribute("placeholder", "Cari role...");
    const listbox = screen.getByRole("listbox");
    expect(listbox).not.toContainElement(search);
    expect(search.closest("ul")).toBeNull();
    expect(listbox.className).toContain("overflow-y-auto");
    // Header pencarian muncul sebelum daftar opsi dalam urutan DOM.
    expect(search.compareDocumentPosition(listbox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(listbox.className).toContain("max-h-60");
  });

  it("setiap opsi role hanya menampilkan satu badge jumlah akun berlabel dan tanpa angka telanjang", async () => {
    await mockAdapter.login("andi.owner", "owner2026");
    renderHarness(vi.fn());

    fireEvent.click(screen.getByRole("combobox"));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(3));

    const options = screen.getAllByRole("option");
    expect(within(options[0]).getByText("1 akun")).toBeInTheDocument();
    expect(within(options[0]).getAllByText(/akun$/)).toHaveLength(1);
    expect(within(options[0]).queryByText(/^1$/)).toBeNull();

    expect(within(options[1]).getByText("0 akun")).toBeInTheDocument();
    expect(within(options[1]).getAllByText(/akun$/)).toHaveLength(1);
    expect(within(options[1]).queryByText(/^0$/)).toBeNull();

    expect(within(options[2]).getByText("2 akun")).toBeInTheDocument();
    expect(within(options[2]).queryByText(/^2$/)).toBeNull();
  });

  it("pencarian menyaring opsi, Enter memilih hasil pertama tanpa submit form, dan Escape menutup daftar", async () => {
    await mockAdapter.login("andi.owner", "owner2026");
    await mockAdapter.createRole({ name: "Kepala Mekanik", description: "Memimpin mekanik" });
    const onSubmit = vi.fn();
    const onChange = vi.fn();
    renderHarness(onSubmit, onChange);

    fireEvent.click(screen.getByRole("combobox"));
    const search = await screen.findByLabelText("Cari role");
    fireEvent.change(search, { target: { value: "kepala" } });

    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(1));
    const option = screen.getByRole("option", { name: /Kepala Mekanik/i });
    expect(within(option).getByText("0 akun")).toBeInTheDocument();

    fireEvent.keyDown(search, { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("combobox")).toHaveTextContent("Kepala Mekanik");
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.click(screen.getByRole("combobox"));
    const reopened = await screen.findByLabelText("Cari role");
    fireEvent.keyDown(reopened, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
