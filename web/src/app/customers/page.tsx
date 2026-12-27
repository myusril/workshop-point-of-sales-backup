"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Eye, Pencil, Search, UserPlus } from "lucide-react";
import { useCustomers } from "@/lib/api/queries";
import { useAuth } from "@/lib/auth/auth-context";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { CustomerFormDialog } from "@/components/customer-form-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Customer } from "@/lib/api/types";
import { formatCurrency, formatDate, initials } from "@/lib/utils";

export default function CustomersPage() {
  const { can } = useAuth();
  const canCreate = can("customers", "create");
  const canUpdate = can("customers", "update");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const params = useMemo(
    () => ({ q: debouncedSearch.trim() || undefined, page, limit: 10 }),
    [debouncedSearch, page],
  );
  const { data, isLoading, isFetching, error, refetch } = useCustomers(params);

  const columns: DataTableColumn<Customer>[] = [
    {
      key: "customer",
      header: "Pelanggan",
      cell: (customer) => (
        <div className="flex items-center gap-3">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[11.5px] font-semibold text-[var(--text-muted)]">
            {initials(customer.name)}
          </span>
          <div>
            <p className="font-medium">{customer.name}</p>
            <p className="tabular-nums text-[12px] text-[var(--text-muted)]">{customer.phone ?? "Tanpa no. HP"}</p>
          </div>
        </div>
      ),
    },
    {
      key: "vehicles",
      header: "Kendaraan",
      cell: (customer) =>
        customer.vehicles.length === 0 ? (
          <span className="text-[12.5px] text-[var(--text-muted)]">Belum ada kendaraan</span>
        ) : (
          <div className="flex flex-col items-start gap-1">
            <div className="flex flex-wrap gap-1">
              {customer.vehicles.slice(0, 2).map((vehicle) => (
                <span
                  key={vehicle.id}
                  className="inline-flex rounded-full bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11.5px] font-semibold tracking-[0.02em]"
                >
                  {vehicle.plate_number}
                </span>
              ))}
            </div>
            <span className="text-[12px] text-[var(--text-muted)]">
              {customer.vehicles[0].brand} {customer.vehicles[0].model}
              {customer.vehicles.length > 1 ? ` · ${customer.vehicles.length} kendaraan` : ""}
            </span>
          </div>
        ),
    },
    {
      key: "last",
      header: "Pekerjaan Terakhir",
      cell: (customer) =>
        customer.last_transaction_at ? (
          <span className="text-[13px]">
            {formatDate(customer.last_transaction_at)}{" "}
            <span className="text-[var(--text-muted)]">· {customer.last_service ?? "Transaksi"}</span>
          </span>
        ) : (
          <span className="text-[12.5px] text-[var(--text-muted)]">Belum ada transaksi</span>
        ),
    },
    {
      key: "visits",
      header: "Kunjungan",
      align: "right",
      cell: (customer) => <span className="tabular-nums">{customer.transaction_count}×</span>,
    },
    {
      key: "total",
      header: "Total Belanja",
      align: "right",
      cell: (customer) => <span className="font-semibold">{formatCurrency(customer.total_spent ?? 0)}</span>,
    },
    {
      key: "actions",
      header: "Aksi",
      headerClassName: "text-right",
      className: "text-right",
      cell: (customer) => (
        <div className="flex justify-end gap-1">
          <Button asChild variant="table" size="sm">
            <Link href={`/customers/${customer.id}`}>
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Detail
            </Link>
          </Button>
          {canUpdate ? (
            <Button
              variant="table"
              size="sm"
              onClick={() => {
                setEditing(customer);
                setDialogOpen(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }

  return (
    <div>
      <PageHeader
        title="Pelanggan & Kendaraan"
        description={
          data
            ? `${data.meta.total} pelanggan ditemukan${debouncedSearch ? ` untuk “${debouncedSearch}”` : ""} · riwayat belanja & pengerjaan per kendaraan`
            : "Cari cepat lewat plat nomor, nama pelanggan, atau no. HP."
        }
        actions={
          canCreate ? (
            <Button variant="primary" onClick={openCreate}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Tambah Pelanggan
            </Button>
          ) : null
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="relative w-full max-w-[420px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari plat nomor, nama, atau no. HP…"
              aria-label="Cari pelanggan atau kendaraan"
              className="pl-9"
            />
          </div>
          <p className="ml-auto text-[12px] text-[var(--text-muted)]">
            Pencarian mencakup plat nomor, nama, dan nomor HP
          </p>
        </div>

        <DataTable
          columns={columns}
          data={data?.data ?? []}
          getRowKey={(customer) => customer.id}
          loading={isLoading || (isFetching && !data)}
          error={error ? (error instanceof Error ? error.message : "Gagal memuat pelanggan.") : null}
          onRetry={() => void refetch()}
          emptyTitle={debouncedSearch ? "Plat/pelanggan tidak ditemukan" : "Belum ada pelanggan terdaftar"}
          emptyDescription={
            debouncedSearch
              ? `Tidak ada hasil untuk “${debouncedSearch}”. Coba kata kunci lain atau tambahkan pelanggan baru.`
              : "Tambahkan pelanggan pertama beserta kendaraannya untuk mulai mencatat riwayat servis."
          }
          emptyAction={
            canCreate ? (
              <Button variant="primary" onClick={openCreate}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Tambah Pelanggan
              </Button>
            ) : undefined
          }
          page={page}
          totalPages={data?.meta.total_pages}
          total={data?.meta.total}
          limit={10}
          onPageChange={setPage}
          testId="customers-table"
          mobileCard={(customer) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-2)] text-[11.5px] font-semibold text-[var(--text-muted)]">
                    {initials(customer.name)}
                  </span>
                  <div>
                    <p className="font-medium">{customer.name}</p>
                    <p className="text-[12px] text-[var(--text-muted)]">{customer.phone ?? "Tanpa no. HP"}</p>
                  </div>
                </div>
                <span className="text-[13px] font-semibold tabular-nums">{formatCurrency(customer.total_spent ?? 0)}</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {customer.vehicles.map((vehicle) => (
                  <span key={vehicle.id} className="inline-flex rounded-full bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11.5px] font-semibold">
                    {vehicle.plate_number}
                  </span>
                ))}
                {customer.vehicles.length === 0 ? (
                  <span className="text-[12px] text-[var(--text-muted)]">Belum ada kendaraan</span>
                ) : null}
              </div>
              <p className="text-[12px] text-[var(--text-muted)]">
                {customer.last_transaction_at
                  ? `${formatDate(customer.last_transaction_at)} · ${customer.last_service ?? "Transaksi"}`
                  : "Belum ada transaksi"}{" "}
                · {customer.transaction_count} kunjungan
              </p>
              <div className="flex gap-1">
                <Button asChild variant="table" size="sm">
                  <Link href={`/customers/${customer.id}`}>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Detail
                  </Link>
                </Button>
                <Button
                  variant="table"
                  size="sm"
                  onClick={() => {
                    setEditing(customer);
                    setDialogOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </Button>
              </div>
            </div>
          )}
        />
      </Card>

      <CustomerFormDialog open={dialogOpen} onOpenChange={setDialogOpen} customer={editing} />
    </div>
  );
}
