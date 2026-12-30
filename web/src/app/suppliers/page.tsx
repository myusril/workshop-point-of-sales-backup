"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useSuppliers } from "@/lib/api/queries";
import { useAuth } from "@/lib/auth/auth-context";
import { api } from "@/lib/api/client";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { SupplierDialog } from "@/components/supplier-dialog";
import { ActiveBadge } from "@/components/badges";
import { RowActionsMenu, type RowActionEntry } from "@/components/row-actions-menu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Supplier } from "@/lib/api/types";

type StatusFilter = "all" | "active" | "inactive";

export default function SuppliersPage() {
  const queryClient = useQueryClient();
  const { can } = useAuth();
  const canCreate = can("suppliers", "create");
  const canUpdate = can("suppliers", "update");
  const canDelete = can("suppliers", "delete");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [deleting, setDeleting] = useState<Supplier | null>(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter]);

  const params = useMemo(
    () => ({
      search: debouncedSearch.trim() || undefined,
      active: statusFilter === "all" ? undefined : statusFilter === "active",
      page,
      limit: 10,
    }),
    [debouncedSearch, statusFilter, page],
  );
  const { data, isLoading, error, refetch } = useSuppliers(params);

  const toggleMutation = useMutation({
    mutationFn: (supplier: Supplier) => api.updateSupplier(supplier.id, { is_active: !supplier.is_active }),
    onSuccess: (result) => {
      toast.success(result.is_active ? "Supplier diaktifkan kembali." : "Supplier dinonaktifkan.");
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Gagal mengubah status supplier."),
  });

  const deleteMutation = useMutation({
    mutationFn: (supplier: Supplier) => api.deleteSupplier(supplier.id),
    onSuccess: (result) => {
      toast.success(
        result.action === "deactivated"
          ? "Supplier sudah dipakai nota, sehingga dinonaktifkan."
          : "Supplier berhasil dihapus.",
      );
      setDeleting(null);
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Gagal menghapus supplier."),
  });

  const columns: DataTableColumn<Supplier>[] = [
    {
      key: "name",
      header: "Nama Supplier",
      cell: (supplier) => <span className="font-medium">{supplier.name}</span>,
    },
    {
      key: "phone",
      header: "No. HP",
      cell: (supplier) => (
        <span className="whitespace-nowrap tabular-nums text-[13px]">
          {supplier.phone ?? <span className="text-[var(--text-muted)]">—</span>}
        </span>
      ),
    },
    {
      key: "address",
      header: "Alamat",
      cell: (supplier) => (
        <span className="text-[13px]">{supplier.address ?? <span className="text-[var(--text-muted)]">—</span>}</span>
      ),
    },
    {
      key: "notes",
      header: "Catatan",
      cell: (supplier) => (
        <span className="text-[13px] text-[var(--text-muted)]">
          {supplier.notes ?? "—"}
        </span>
      ),
    },
    { key: "status", header: "Status", cell: (supplier) => <ActiveBadge active={supplier.is_active} /> },
    {
      key: "receipts",
      header: "Jumlah Nota",
      cell: (supplier) => <span className="tabular-nums">{supplier.receipts_count}</span>,
    },
    {
      key: "actions",
      header: "Aksi",
      headerClassName: "text-right",
      className: "text-right",
      cell: (supplier) => {
        const actions: RowActionEntry[] = [];
        if (canUpdate) {
          actions.push(
            {
              key: "edit",
              label: "Ubah",
              icon: <Pencil className="h-4 w-4" aria-hidden="true" />,
              onSelect: () => {
                setEditing(supplier);
                setDialogOpen(true);
              },
            },
            {
              key: "toggle",
              label: supplier.is_active ? "Nonaktifkan" : "Aktifkan",
              icon: supplier.is_active ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              ),
              destructive: supplier.is_active,
              loading: toggleMutation.isPending && toggleMutation.variables?.id === supplier.id,
              onSelect: () => toggleMutation.mutate(supplier),
            },
          );
        }
        if (canDelete) {
          if (canUpdate) actions.push({ type: "separator" });
          actions.push({
            key: "delete",
            label: "Hapus",
            icon: <Trash2 className="h-4 w-4" aria-hidden="true" />,
            destructive: true,
            onSelect: () => setDeleting(supplier),
          });
        }
        return <RowActionsMenu actions={actions} />;
      },
    },
  ];

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }

  const hasFilter = Boolean(debouncedSearch) || statusFilter !== "all";

  return (
    <div>
      <PageHeader
        title="Master Data Supplier"
        description="Kelola daftar supplier sparepart untuk pencatatan Stok Masuk."
        actions={
          canCreate ? (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Supplier
            </Button>
          ) : null
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="min-w-[220px] flex-1 space-y-1.5 sm:max-w-[340px]">
            <Label htmlFor="supplier-search" className="block h-[18px] leading-[18px]">
              Cari
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <Input
                id="supplier-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nama, no. HP, atau alamat…"
                aria-label="Cari supplier"
                className="pl-9"
              />
            </div>
          </div>
          <div className="w-[160px] space-y-1.5">
            <Label htmlFor="supplier-status" className="block h-[18px] leading-[18px]">
              Status
            </Label>
            <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as StatusFilter)}>
              <SelectTrigger id="supplier-status" aria-label="Filter status supplier">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="inactive">Nonaktif</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={data?.data ?? []}
          getRowKey={(supplier) => supplier.id}
          loading={isLoading}
          error={error ? (error instanceof Error ? error.message : "Gagal memuat supplier.") : null}
          onRetry={() => void refetch()}
          emptyTitle={hasFilter ? "Tidak ada supplier yang cocok" : "Belum ada supplier"}
          emptyDescription={
            hasFilter
              ? "Ubah filter atau kata kunci pencarian untuk melihat supplier lainnya."
              : "Tambahkan supplier agar dapat dipilih saat mencatat Stok Masuk."
          }
          emptyAction={
            hasFilter ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                }}
              >
                Reset Filter
              </Button>
            ) : canCreate ? (
              <Button variant="primary" onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah Supplier
              </Button>
            ) : undefined
          }
          page={page}
          totalPages={data?.meta.total_pages}
          total={data?.meta.total}
          limit={10}
          onPageChange={setPage}
          footerNote="Supplier nonaktif tidak muncul di pilihan Stok Masuk, namun riwayat nota tetap utuh."
          testId="suppliers-table"
          rowClassName={(supplier) => (supplier.is_active ? "" : "opacity-70")}
          mobileCard={(supplier) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{supplier.name}</p>
                  <p className="tabular-nums text-[12px] text-[var(--text-muted)]">{supplier.phone ?? "Tanpa no. HP"}</p>
                </div>
                <ActiveBadge active={supplier.is_active} />
              </div>
              <div className="space-y-0.5 text-[12.5px] text-[var(--text-muted)]">
                <p>{supplier.address ?? "Tanpa alamat"}</p>
                {supplier.notes ? <p>{supplier.notes}</p> : null}
                <p className="tabular-nums">{supplier.receipts_count} nota</p>
              </div>
              <div className="flex flex-wrap gap-1">
                {canUpdate ? (
                  <>
                    <Button
                      variant="table"
                      size="sm"
                      onClick={() => {
                        setEditing(supplier);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Ubah
                    </Button>
                    <Button
                      variant={supplier.is_active ? "table-danger" : "table"}
                      size="sm"
                      onClick={() => toggleMutation.mutate(supplier)}
                    >
                      {supplier.is_active ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {supplier.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </Button>
                  </>
                ) : null}
                {canDelete ? (
                  <Button variant="table-danger" size="sm" onClick={() => setDeleting(supplier)}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hapus
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        />
      </Card>

      <SupplierDialog open={dialogOpen} onOpenChange={setDialogOpen} supplier={editing} />

      <Dialog open={deleting !== null} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Supplier</DialogTitle>
            <DialogDescription>
              {deleting && deleting.receipts_count > 0
                ? `"${deleting.name}" sudah dipakai pada ${deleting.receipts_count} nota stok masuk. Supplier akan dinonaktifkan agar riwayat nota tetap utuh.`
                : `"${deleting?.name ?? ""}" belum pernah dipakai nota. Supplier akan dihapus permanen.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setDeleting(null)}>
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() => {
                if (deleting) deleteMutation.mutate(deleting);
              }}
            >
              {deleting && deleting.receipts_count > 0 ? "Nonaktifkan Supplier" : "Hapus Supplier"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
