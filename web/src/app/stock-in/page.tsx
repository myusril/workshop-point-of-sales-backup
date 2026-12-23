"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PackagePlus, Search } from "lucide-react";
import { useStockIns } from "@/lib/api/queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StockInEntry } from "@/lib/api/types";
import { formatCurrency, formatDate } from "@/lib/utils";

export default function StockInPage() {
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 250);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, from, to]);

  const params = useMemo(
    () => ({
      q: debouncedSearch.trim() || undefined,
      from: from || undefined,
      to: to || undefined,
      page,
      limit: 10,
    }),
    [debouncedSearch, from, to, page],
  );

  const { data, isLoading, error, refetch } = useStockIns(params);

  const columns: DataTableColumn<StockInEntry>[] = [
    {
      key: "date",
      header: "Tanggal Masuk",
      cell: (entry) => <span className="whitespace-nowrap">{formatDate(entry.received_at)}</span>,
    },
    {
      key: "item",
      header: "Sparepart",
      cell: (entry) => (
        <div>
          <p className="font-medium">{entry.item_name}</p>
          <p className="font-mono text-[11.5px] text-[var(--text-muted)]">{entry.item_sku ?? "Tanpa SKU"}</p>
        </div>
      ),
    },
    {
      key: "qty",
      header: "Qty Masuk",
      align: "right",
      cell: (entry) => <span className="font-semibold">+{entry.quantity}</span>,
    },
    {
      key: "cost",
      header: "Harga Modal Satuan",
      align: "right",
      cell: (entry) => formatCurrency(entry.unit_cost),
    },
    {
      key: "supplier",
      header: "Supplier / Referensi",
      cell: (entry) => (
        <div>
          <p className="text-[13px]">{entry.supplier_name ?? "—"}</p>
          {entry.reference_no ? (
            <p className="font-mono text-[11.5px] text-[var(--text-muted)]">{entry.reference_no}</p>
          ) : null}
        </div>
      ),
    },
    { key: "by", header: "Dicatat Oleh", cell: (entry) => <span className="text-[13px]">{entry.created_by_name}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Stok Masuk"
        description="Riwayat penambahan stok sparepart dari supplier."
        actions={
          <Button asChild variant="primary">
            <Link href="/stock-in/new">
              <PackagePlus className="h-4 w-4" aria-hidden="true" />
              Catat Stok Masuk
            </Link>
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="relative min-w-[220px] flex-1 sm:max-w-[320px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari sparepart, supplier, atau referensi…"
              aria-label="Cari stok masuk"
              className="pl-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="stockin-from">Dari</Label>
            <Input id="stockin-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="tabular-nums" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="stockin-to">Sampai</Label>
            <Input id="stockin-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="tabular-nums" />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={data?.data ?? []}
          getRowKey={(entry) => entry.id}
          loading={isLoading}
          error={error ? (error instanceof Error ? error.message : "Gagal memuat stok masuk.") : null}
          onRetry={() => void refetch()}
          emptyTitle="Belum ada catatan stok masuk"
          emptyDescription="Catat penerimaan barang dari supplier agar stok sparepart selalu akurat."
          emptyAction={
            <Button asChild variant="primary">
              <Link href="/stock-in/new">
                <PackagePlus className="h-4 w-4" aria-hidden="true" />
                Catat Stok Masuk
              </Link>
            </Button>
          }
          page={page}
          totalPages={data?.meta.total_pages}
          total={data?.meta.total}
          limit={10}
          onPageChange={setPage}
          testId="stock-in-table"
          mobileCard={(entry) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{entry.item_name}</p>
                  <p className="text-[12px] text-[var(--text-muted)]">{formatDate(entry.received_at)} · {entry.created_by_name}</p>
                </div>
                <span className="font-semibold tabular-nums">+{entry.quantity}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                <span className="text-[var(--text-muted)]">{entry.supplier_name ?? "Tanpa supplier"}</span>
                <span className="tabular-nums">{formatCurrency(entry.unit_cost)}</span>
              </div>
            </div>
          )}
        />
      </Card>
    </div>
  );
}
