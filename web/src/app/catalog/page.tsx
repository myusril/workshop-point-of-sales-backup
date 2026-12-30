"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, FolderCog, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { useCatalog, useCategories } from "@/lib/api/queries";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { CatalogItemDialog } from "@/components/catalog-item-dialog";
import { CategoryDialog } from "@/components/category-dialog";
import { ActiveBadge, ItemTypeBadge, StockBadge } from "@/components/badges";
import { RowActionsMenu, type RowActionEntry } from "@/components/row-actions-menu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CatalogItem, CatalogItemType } from "@/lib/api/types";
import { formatCurrency } from "@/lib/utils";

type TypeFilter = "all" | CatalogItemType;
type StatusFilter = "all" | "active" | "inactive";

function CatalogPageContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { can } = useAuth();
  const canCreate = can("catalog", "create");
  const canUpdate = can("catalog", "update");

  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [lowStock, setLowStock] = useState(searchParams.get("low_stock") === "true");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 250);

  useEffect(() => {
    setLowStock(searchParams.get("low_stock") === "true");
  }, [searchParams]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, typeFilter, statusFilter, lowStock]);

  const { data: categories = [] } = useCategories();

  const baseFilters = useMemo(
    () => ({
      q: debouncedSearch.trim() || undefined,
      is_active: statusFilter === "all" ? undefined : statusFilter === "active",
      low_stock: lowStock || undefined,
    }),
    [debouncedSearch, statusFilter, lowStock],
  );

  const allCountQuery = useCatalog({ ...baseFilters, page: 1, limit: 1 });
  const serviceCountQuery = useCatalog({ ...baseFilters, type: "service", page: 1, limit: 1 });
  const partCountQuery = useCatalog({ ...baseFilters, type: "part", page: 1, limit: 1 });
  const listQuery = useCatalog({
    ...baseFilters,
    type: typeFilter === "all" ? undefined : typeFilter,
    page,
    limit: 10,
  });

  const counts = {
    all: allCountQuery.data?.meta.total ?? 0,
    service: serviceCountQuery.data?.meta.total ?? 0,
    part: partCountQuery.data?.meta.total ?? 0,
  };

  const toggleMutation = useMutation({
    mutationFn: (item: CatalogItem) => api.updateCatalogItemStatus(item.id, !item.is_active),
    onSuccess: (result) => {
      toast.success(result.is_active ? "Item diaktifkan kembali." : "Item dinonaktifkan dari pilihan transaksi.");
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Gagal mengubah status item."),
  });

  const columns: DataTableColumn<CatalogItem>[] = [
    {
      key: "name",
      header: "Nama & SKU",
      cell: (item) => (
        <div>
          <p className="font-medium">{item.name}</p>
          <p className="text-[12px] text-[var(--text-muted)]">
            <span className="font-mono">{item.sku ?? "Tanpa SKU"}</span>
            {item.description ? ` · ${item.description}` : ""}
          </p>
        </div>
      ),
    },
    { key: "type", header: "Jenis", cell: (item) => <ItemTypeBadge type={item.type} /> },
    {
      key: "category",
      header: "Kategori",
      cell: (item) => <span className="text-[13px]">{item.category_name ?? "—"}</span>,
    },
    {
      key: "sell",
      header: "Harga Jual",
      headerClassName: "whitespace-nowrap",
      className: "whitespace-nowrap",
      cell: (item) => <span className="whitespace-nowrap font-semibold">{formatCurrency(item.sell_price)}</span>,
    },
    {
      key: "cost",
      header: "Harga Modal",
      headerClassName: "whitespace-nowrap",
      className: "whitespace-nowrap",
      cell: (item) =>
        item.type === "service" || item.cost_price === null ? (
          <span className="whitespace-nowrap text-[var(--text-muted)]">—</span>
        ) : (
          <span className="whitespace-nowrap text-[var(--text-muted)]">{formatCurrency(item.cost_price)}</span>
        ),
    },
    { key: "stock", header: "Stok", cell: (item) => <StockBadge item={item} /> },
    { key: "status", header: "Status", cell: (item) => <ActiveBadge active={item.is_active} /> },
    {
      key: "actions",
      header: "Aksi",
      headerClassName: "text-right",
      className: "text-right",
      cell: (item) => {
        if (!canUpdate) return <span className="text-[12px] text-[var(--text-muted)]">Hanya lihat</span>;
        const actions: RowActionEntry[] = [
          {
            key: "edit",
            label: "Edit",
            icon: <Pencil className="h-4 w-4" aria-hidden="true" />,
            onSelect: () => {
              setEditing(item);
              setDialogOpen(true);
            },
          },
          { type: "separator" },
          {
            key: "toggle",
            label: item.is_active ? "Nonaktifkan" : "Aktifkan",
            icon: item.is_active ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            ),
            destructive: item.is_active,
            loading: toggleMutation.isPending && toggleMutation.variables?.id === item.id,
            onSelect: () => toggleMutation.mutate(item),
          },
        ];
        return <RowActionsMenu actions={actions} />;
      },
    },
  ];

  function resetFilters() {
    setTypeFilter("all");
    setStatusFilter("all");
    setLowStock(false);
    setSearch("");
  }

  const hasFilter = Boolean(debouncedSearch) || typeFilter !== "all" || statusFilter !== "all" || lowStock;

  return (
    <div>
      <PageHeader
        title="Katalog Jasa & Sparepart"
        description="Kelola harga jual, harga modal, stok sparepart, dan status aktif item."
        actions={
          canCreate ? (
            <>
              <Button variant="secondary" onClick={() => setCategoryDialogOpen(true)}>
                <FolderCog className="h-4 w-4" aria-hidden="true" />
                Kelola Kategori
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setEditing(null);
                  setDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah Item
              </Button>
            </>
          ) : null
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--border)] px-5 py-4">
          <Tabs value={typeFilter} onValueChange={(value) => setTypeFilter(value as TypeFilter)}>
            <TabsList aria-label="Filter jenis item">
              <TabsTrigger value="all">
                Semua
                <span className="rounded-full bg-[var(--surface-2)] px-1.5 text-[11px] tabular-nums">{counts.all}</span>
              </TabsTrigger>
              <TabsTrigger value="service">
                Jasa
                <span className="rounded-full bg-[var(--surface-2)] px-1.5 text-[11px] tabular-nums">{counts.service}</span>
              </TabsTrigger>
              <TabsTrigger value="part">
                Sparepart
                <span className="rounded-full bg-[var(--surface-2)] px-1.5 text-[11px] tabular-nums">{counts.part}</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="relative min-w-[200px] flex-1 sm:max-w-[280px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama item atau SKU…"
              aria-label="Cari item katalog"
              className="pl-9"
            />
          </div>

          <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as StatusFilter)}>
            <SelectTrigger className="w-[150px]" aria-label="Filter status item">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua status</SelectItem>
              <SelectItem value="active">Aktif</SelectItem>
              <SelectItem value="inactive">Nonaktif</SelectItem>
            </SelectContent>
          </Select>

          <label className="flex items-center gap-2 text-[13px]">
            <Checkbox
              checked={lowStock}
              onCheckedChange={(value) => setLowStock(value === true)}
              aria-label="Filter stok menipis"
            />
            Stok menipis
          </label>
        </div>

        <DataTable
          columns={columns}
          data={listQuery.data?.data ?? []}
          getRowKey={(item) => item.id}
          loading={listQuery.isLoading}
          error={listQuery.error ? (listQuery.error instanceof Error ? listQuery.error.message : "Gagal memuat katalog.") : null}
          onRetry={() => void listQuery.refetch()}
          emptyTitle={hasFilter ? "Tidak ada item yang cocok" : "Belum ada item katalog"}
          emptyDescription={
            hasFilter
              ? "Ubah filter atau kata kunci pencarian untuk melihat item lainnya."
              : "Tambahkan jasa dan sparepart agar kasir dapat memilihnya saat transaksi."
          }
          emptyAction={
            hasFilter ? (
              <Button variant="secondary" onClick={resetFilters}>
                Reset Filter
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={() => {
                  setEditing(null);
                  setDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah Item
              </Button>
            )
          }
          page={page}
          totalPages={listQuery.data?.meta.total_pages}
          total={listQuery.data?.meta.total}
          limit={10}
          onPageChange={setPage}
          footerNote="Stok otomatis berkurang saat transaksi sparepart tersimpan"
          testId="catalog-table"
          rowClassName={(item) => (item.is_active ? "" : "opacity-70")}
          mobileCard={(item) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{item.name}</p>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    <span className="font-mono">{item.sku ?? "Tanpa SKU"}</span>
                    {item.category_name ? ` · ${item.category_name}` : ""}
                  </p>
                </div>
                <ActiveBadge active={item.is_active} />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                <ItemTypeBadge type={item.type} />
                <span className="font-semibold tabular-nums">{formatCurrency(item.sell_price)}</span>
                {item.type === "part" && item.cost_price !== null ? (
                  <span className="text-[var(--text-muted)]">modal {formatCurrency(item.cost_price)}</span>
                ) : null}
                <span className="ml-auto">
                  <StockBadge item={item} />
                </span>
              </div>
              {canUpdate ? (
                <div className="flex gap-1">
                  <Button
                    variant="table"
                    size="sm"
                    onClick={() => {
                      setEditing(item);
                      setDialogOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                  <Button
                    variant={item.is_active ? "table-danger" : "table"}
                    size="sm"
                    onClick={() => toggleMutation.mutate(item)}
                  >
                    {item.is_active ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {item.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        />
      </Card>

      <CatalogItemDialog open={dialogOpen} onOpenChange={setDialogOpen} item={editing} categories={categories} />
      <CategoryDialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen} categories={categories} />
    </div>
  );
}

export default function CatalogPage() {
  return (
    <Suspense fallback={null}>
      <CatalogPageContent />
    </Suspense>
  );
}
