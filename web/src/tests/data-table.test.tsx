import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DataTable, type DataTableColumn } from "@/components/data-table";

interface Row {
  id: string;
  name: string;
  total: number;
}

const rows: Row[] = [
  { id: "1", name: "Budi Santoso", total: 295000 },
  { id: "2", name: "Siti Rahma", total: 420000 },
];

const columns: DataTableColumn<Row>[] = [
  { key: "name", header: "Nama", cell: (row) => row.name },
  { key: "total", header: "Total", align: "right", cell: (row) => String(row.total) },
];

describe("DataTable", () => {
  it("merender baris data dan header", () => {
    render(<DataTable columns={columns} data={rows} getRowKey={(row) => row.id} emptyTitle="Kosong" />);
    expect(screen.getAllByText("Budi Santoso").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Siti Rahma").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Nama").length).toBeGreaterThan(0);
  });

  it("menampilkan empty state saat data kosong", () => {
    render(<DataTable columns={columns} data={[]} getRowKey={(row) => row.id} emptyTitle="Belum ada data" emptyDescription="Tambahkan data baru." />);
    expect(screen.getByText("Belum ada data")).toBeInTheDocument();
    expect(screen.getByText("Tambahkan data baru.")).toBeInTheDocument();
  });

  it("menampilkan skeleton saat loading", () => {
    const { container } = render(
      <DataTable columns={columns} data={[]} getRowKey={(row) => row.id} emptyTitle="Kosong" loading />,
    );
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it("menampilkan error dan memanggil onRetry", () => {
    const onRetry = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={[]}
        getRowKey={(row) => row.id}
        emptyTitle="Kosong"
        error="Gagal memuat data"
        onRetry={onRetry}
      />,
    );
    expect(screen.getByText("Gagal memuat data")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /coba lagi/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("menampilkan footer paginasi dan navigasi halaman", () => {
    const onPageChange = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={rows}
        getRowKey={(row) => row.id}
        emptyTitle="Kosong"
        page={1}
        totalPages={3}
        total={42}
        limit={20}
        onPageChange={onPageChange}
      />,
    );
    expect(screen.getByText("Menampilkan 1–2 dari 42 data")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sebelumnya" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
