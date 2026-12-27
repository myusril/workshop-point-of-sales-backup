"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FileText, Plus, Search } from "lucide-react";
import { useStockIns, useSuppliers } from "@/lib/api/queries";
import { useAuth } from "@/lib/auth/auth-context";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { StockInDetailDialog } from "@/components/stock-in-detail-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { StockInReceipt } from "@/lib/api/types";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";

function itemPreview(receipt: StockInReceipt): string {
  const names = receipt.items.map((item) => item.item_name);
  if (names.length === 0) return "—";
  const shown = names.slice(0, 2).join(", ");
  return names.length > 2 ? `${shown} +${names.length - 2} lainnya` : shown;
}

export default function StockInPage() {
  const { can } = useAuth();
  const canCreate = can("stock_in", "create");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, from, to, supplierFilter]);

  const params = useMemo(
    () => ({
      q: debouncedSearch.trim() || undefined,
      from: from || undefined,
      to: to || undefined,
      supplier_id: supplierFilter === "all" ? undefined : supplierFilter,
      page,
      limit: 10,
    }),
    [debouncedSearch, from, to, supplierFilter, page],
  );

  const { data, isLoading, error, refetch } = useStockIns(params);
  const { data: suppliersPage } = useSuppliers({ page: 1, limit: 100 });
  const suppliers = suppliersPage?.data ?? [];

  function supplierLabel(receipt: StockInReceipt): string {
    return receipt.supplier_name ?? "Tanpa Supplier";
  }

  const columns: DataTableColumn<StockInReceipt>[] = [
    {
      key: "date",
      header: "Tanggal Masuk",
      cell: (receipt) => <span className="whitespace-nowrap">{formatDate(receipt.received_at)}</span>,
    },
    {
      key: "receipt",
      header: "No. Nota",
      cell: (receipt) => (
        <span className="whitespace-nowrap font-mono text-[12px] font-medium">{receipt.receipt_number}</span>
      ),
    },
    {
      key: "supplier",
      header: "Supplier & No. Referensi",
      cell: (receipt) => (
        <div>
          <p className="text-[13px]">{supplierLabel(receipt)}</p>
          {receipt.reference_no ? (
            <p className="font-mono text-[11.5px] text-[var(--text-muted)]">{receipt.reference_no}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "items",
      header: "Ringkasan Sparepart",
      cell: (receipt) => (
        <div className="max-w-[260px]">
          <p className="text-[13px] font-medium tabular-nums">
            {formatNumber(receipt.items_count)} jenis · {formatNumber(receipt.total_quantity)} qty
          </p>
          <p className="truncate text-[11.5px] text-[var(--text-muted)]" title={receipt.items.map((item) => item.item_name).join(", ")}>
            {itemPreview(receipt)}
          </p>
        </div>
      ),
    },
    {
      key: "total",
      header: "Total Nilai Pembelian",
      align: "right",
      headerClassName: "whitespace-nowrap",
      className: "whitespace-nowrap",
      cell: (receipt) => <span className="font-semibold tabular-nums">{formatCurrency(receipt.total_cost)}</span>,
    },
    {
      key: "by",
      header: "Dicatat Oleh",
      cell: (receipt) => <span className="whitespace-nowrap text-[13px]">{receipt.created_by_name}</span>,
    },
    {
      key: "actions",
      header: "Aksi",
      headerClassName: "text-right",
      className: "text-right",
      cell: (receipt) => (
        <div className="flex justify-end">
          <Button variant="table" size="sm" onClick={() => setDetailId(receipt.id)}>
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Detail
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Stok Masuk"
        description="Riwayat nota penerimaan sparepart dari supplier beserta nilai pembeliannya."
        actions={
          canCreate ? (
            <Button asChild variant="primary">
              <Link href="/stock-in/new">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Catat Stok Masuk
              </Link>
            </Button>
          ) : null
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="min-w-[220px] flex-1 space-y-1.5 sm:max-w-[320px]">
            <Label htmlFor="stockin-search" className="block h-[18px] leading-[18px]">
              Cari
            </Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
              <Input
                id="stockin-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="No. nota, supplier, atau barang…"
                aria-label="Cari stok masuk"
                className="pl-9"
              />
            </div>
          </div>
          <div className="w-[156px] space-y-1.5">
            <Label htmlFor="stockin-from" className="block h-[18px] leading-[18px]">
              Dari
            </Label>
            <DateInput id="stockin-from" value={from} onChange={(event) => setFrom(event.target.value)} />
          </div>
          <div className="w-[156px] space-y-1.5">
            <Label htmlFor="stockin-to" className="block h-[18px] leading-[18px]">
              Sampai
            </Label>
            <DateInput id="stockin-to" value={to} onChange={(event) => setTo(event.target.value)} />
          </div>
          <div className="w-[196px] space-y-1.5">
            <Label htmlFor="stockin-supplier" className="block h-[18px] leading-[18px]">
              Supplier
            </Label>
            <Select value={supplierFilter} onValueChange={setSupplierFilter}>
              <SelectTrigger id="stockin-supplier" aria-label="Filter supplier stok masuk">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua supplier</SelectItem>
                {suppliers.map((supplier) => (
                  <SelectItem key={supplier.id} value={supplier.id}>
                    {supplier.name}
                    {supplier.is_active ? "" : " (nonaktif)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={data?.data ?? []}
          getRowKey={(receipt) => receipt.id}
          loading={isLoading}
          error={error ? (error instanceof Error ? error.message : "Gagal memuat stok masuk.") : null}
          onRetry={() => void refetch()}
          emptyTitle="Belum ada catatan stok masuk"
          emptyDescription="Catat penerimaan barang dari supplier agar stok dan harga modal sparepart selalu akurat."
          emptyAction={
            canCreate ? (
              <Button asChild variant="primary">
                <Link href="/stock-in/new">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Catat Stok Masuk
                </Link>
              </Button>
            ) : undefined
          }
          page={page}
          totalPages={data?.meta.total_pages}
          total={data?.meta.total}
          limit={10}
          onPageChange={setPage}
          testId="stock-in-table"
          mobileCard={(receipt) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[12px] font-medium">{receipt.receipt_number}</p>
                  <p className="text-[12px] text-[var(--text-muted)]">{formatDate(receipt.received_at)} · {receipt.created_by_name}</p>
                </div>
                <span className="font-semibold tabular-nums">{formatCurrency(receipt.total_cost)}</span>
              </div>
              <div className="space-y-0.5 text-[12.5px]">
                <p className="font-medium">
                  {formatNumber(receipt.items_count)} jenis · {formatNumber(receipt.total_quantity)} qty
                </p>
                <p className="text-[var(--text-muted)]">{itemPreview(receipt)}</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                <span className="text-[var(--text-muted)]">
                  {supplierLabel(receipt)}
                  {receipt.reference_no ? ` · ${receipt.reference_no}` : ""}
                </span>
                <Button variant="table" size="sm" onClick={() => setDetailId(receipt.id)}>
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Detail
                </Button>
              </div>
            </div>
          )}
        />
      </Card>

      <StockInDetailDialog open={detailId !== null} onOpenChange={(open) => { if (!open) setDetailId(null); }} receiptId={detailId} />
    </div>
  );
}
