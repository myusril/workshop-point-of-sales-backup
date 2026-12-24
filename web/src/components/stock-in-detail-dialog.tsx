"use client";

import { CircleAlert, RefreshCw } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useStockIn } from "@/lib/api/queries";
import type { StockInItemDetail } from "@/lib/api/types";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";

interface StockInDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receiptId: string | null;
}

export function StockInDetailDialog({ open, onOpenChange, receiptId }: StockInDetailDialogProps) {
  const { data, isLoading, error, refetch } = useStockIn(open ? receiptId : null);

  const columns: DataTableColumn<StockInItemDetail>[] = [
    {
      key: "item",
      header: "Sparepart",
      cell: (item) => (
        <div>
          <p className="font-medium">{item.item_name}</p>
          <p className="font-mono text-[11.5px] text-[var(--text-muted)]">{item.item_sku ?? "Tanpa SKU"}</p>
        </div>
      ),
    },
    {
      key: "qty",
      header: "Jumlah",
      align: "right",
      cell: (item) => (
        <span className="whitespace-nowrap font-semibold">
          +{formatNumber(item.quantity)} {item.item_unit}
        </span>
      ),
    },
    {
      key: "unit_cost",
      header: "Harga Beli",
      align: "right",
      cell: (item) => <span className="whitespace-nowrap">{formatCurrency(item.unit_cost)}</span>,
    },
    {
      key: "line_total",
      header: "Subtotal",
      align: "right",
      cell: (item) => <span className="whitespace-nowrap">{formatCurrency(item.line_total)}</span>,
    },
    {
      key: "stock",
      header: "Stok Sebelum → Sesudah",
      align: "right",
      cell: (item) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatNumber(item.previous_stock_qty)} → {formatNumber(item.new_stock_qty)} {item.item_unit}
        </span>
      ),
    },
    {
      key: "cost",
      header: "HPP Sebelum → Sesudah",
      align: "right",
      cell: (item) => (
        <span className="whitespace-nowrap tabular-nums text-[12.5px]">
          {formatCurrency(item.previous_cost_price)} → {formatCurrency(item.new_cost_price)}
        </span>
      ),
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="max-w-[900px]">
        <DialogHeader>
          <DialogTitle>Detail Stok Masuk</DialogTitle>
          <DialogDescription>
            {data ? `${data.receipt_number} · ${formatDate(data.received_at)}` : "Rincian nota penerimaan sparepart dari supplier."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 px-5 py-5">
          {isLoading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Memuat detail stok masuk">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-5 text-center">
              <CircleAlert className="h-5 w-5 text-[var(--danger)]" aria-hidden="true" />
              <p className="text-[13px] text-[var(--danger)]">
                {error instanceof Error ? error.message : "Gagal memuat detail stok masuk."}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void refetch()}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Coba lagi
              </Button>
            </div>
          ) : data ? (
            <>
              <dl className="grid grid-cols-1 gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] p-4 text-[13px] sm:grid-cols-3">
                <div>
                  <dt className="text-[12px] text-[var(--text-muted)]">Supplier</dt>
                  <dd className="mt-0.5 font-medium">{data.supplier_name ?? "Tanpa Supplier"}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[var(--text-muted)]">No. Referensi / Faktur</dt>
                  <dd className="mt-0.5 font-mono text-[12.5px]">{data.reference_no ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[var(--text-muted)]">Tanggal Masuk</dt>
                  <dd className="mt-0.5">{formatDate(data.received_at)}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[var(--text-muted)]">Dicatat Oleh</dt>
                  <dd className="mt-0.5">{data.created_by_name}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[var(--text-muted)]">Total Nilai Pembelian</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatCurrency(data.total_cost)}</dd>
                </div>
                <div>
                  <dt className="text-[12px] text-[var(--text-muted)]">Catatan</dt>
                  <dd className="mt-0.5">{data.notes ?? "—"}</dd>
                </div>
              </dl>

              <DataTable
                columns={columns}
                data={data.items}
                getRowKey={(item) => item.id}
                emptyTitle="Nota tidak memiliki baris item"
                footerNote={`${formatNumber(data.total_quantity)} qty dari ${formatNumber(data.items_count)} jenis item`}
                testId="stock-in-detail-table"
              />
            </>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
