"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, Printer, Search, XCircle } from "lucide-react";
import { useTransactions } from "@/lib/api/queries";
import { getReferenceDate } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { VoidDialog } from "@/components/void-dialog";
import { PaymentMethodBadge, TransactionStatusBadge } from "@/components/badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { PaymentMethod, TransactionStatus, TransactionSummary } from "@/lib/api/types";
import { cn, formatCurrency, formatDate, formatTime } from "@/lib/utils";

function TransactionsContent() {
  const { can } = useAuth();
  const canVoid = can("transactions", "delete");
  const searchParams = useSearchParams();
  const referenceDate = getReferenceDate();

  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const [from, setFrom] = useState(searchParams.get("from") ?? referenceDate);
  const [to, setTo] = useState(searchParams.get("to") ?? referenceDate);
  const [method, setMethod] = useState<PaymentMethod | "all">("all");
  const [status, setStatus] = useState<TransactionStatus | "all">("all");
  const [page, setPage] = useState(1);
  const [voidTarget, setVoidTarget] = useState<TransactionSummary | null>(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, from, to, method, status]);

  const params = useMemo(
    () => ({
      q: debouncedSearch.trim() || undefined,
      from: from || undefined,
      to: to || undefined,
      payment_method: method === "all" ? undefined : method,
      status: status === "all" ? undefined : status,
      page,
      limit: 10,
    }),
    [debouncedSearch, from, to, method, status, page],
  );

  const { data, isLoading, error, refetch } = useTransactions(params);

  const columns: DataTableColumn<TransactionSummary>[] = [
    {
      key: "invoice",
      header: "Nota",
      cell: (trx) => (
        <Link
          href={`/transactions/${trx.id}`}
          className="focus-ring rounded font-mono text-[12px] text-[var(--accent)] underline-offset-2 hover:underline"
        >
          {trx.invoice_number}
        </Link>
      ),
    },
    {
      key: "time",
      header: "Waktu",
      cell: (trx) => (
        <div className="whitespace-nowrap">
          <p className="text-[13px]">{formatDate(trx.transacted_at)}</p>
          <p className="text-[11.5px] text-[var(--text-muted)] tabular-nums">{formatTime(trx.transacted_at)}</p>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Pelanggan",
      cell: (trx) => <span className="font-medium">{trx.customer_name ?? "Walk-in"}</span>,
    },
    {
      key: "vehicle",
      header: "Kendaraan",
      cell: (trx) =>
        trx.plate_number ? (
          <span className="inline-flex rounded-full bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11.5px] font-semibold tracking-[0.02em]">
            {trx.plate_number}
          </span>
        ) : (
          <span className="text-[var(--text-muted)]">—</span>
        ),
    },
    {
      key: "items",
      header: "Item",
      align: "right",
      cell: (trx) => <span className="text-[13px]">{trx.item_count} item</span>,
    },
    { key: "method", header: "Metode", cell: (trx) => <PaymentMethodBadge method={trx.payment_method} /> },
    {
      key: "total",
      header: "Total",
      align: "right",
      cell: (trx) => (
        <span className="inline-flex flex-col items-end">
          <span className={cn("font-semibold", trx.status === "voided" && "text-[var(--text-muted)] line-through")}>
            {formatCurrency(trx.total_amount)}
          </span>
          {(trx.rounding_adjustment ?? 0) !== 0 ? (
            <span className="text-[11px] text-[var(--text-muted)]">
              Bayar {formatCurrency(trx.total_amount + (trx.rounding_adjustment ?? 0))}
            </span>
          ) : null}
        </span>
      ),
    },
    { key: "status", header: "Status", cell: (trx) => <TransactionStatusBadge status={trx.status} /> },
    {
      key: "actions",
      header: "Aksi",
      headerClassName: "text-right",
      className: "text-right",
      cell: (trx) => (
        <div className="flex justify-end gap-1">
          <Button asChild variant="table" size="sm">
            <Link href={`/transactions/${trx.id}`}>
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Detail
            </Link>
          </Button>
          <Button asChild variant="table" size="sm" disabled={trx.status === "voided"}>
            <Link href={`/transactions/${trx.id}?print=1`} aria-disabled={trx.status === "voided" ? true : undefined}>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Cetak
            </Link>
          </Button>
          {canVoid ? (
            <Button
              variant="table-danger"
              size="sm"
              disabled={trx.status === "voided"}
              onClick={() => setVoidTarget(trx)}
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Batalkan
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Riwayat Transaksi"
        description="Semua transaksi kasir beserta status pembayaran dan nota."
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="relative min-w-[220px] flex-1 sm:max-w-[300px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nota, nama, atau plat…"
              aria-label="Cari transaksi"
              className="pl-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trx-from" className="text-[12px]">Dari</Label>
            <Input id="trx-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="tabular-nums" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trx-to" className="text-[12px]">Sampai</Label>
            <Input id="trx-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="tabular-nums" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trx-method" className="text-[12px]">Metode</Label>
            <Select value={method} onValueChange={(value) => setMethod(value as PaymentMethod | "all")}>
              <SelectTrigger id="trx-method" className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua metode</SelectItem>
                <SelectItem value="cash">Tunai</SelectItem>
                <SelectItem value="qris">QRIS</SelectItem>
                <SelectItem value="transfer">Transfer</SelectItem>
                <SelectItem value="card">Kartu</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trx-status" className="text-[12px]">Status</Label>
            <Select value={status} onValueChange={(value) => setStatus(value as TransactionStatus | "all")}>
              <SelectTrigger id="trx-status" className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua status</SelectItem>
                <SelectItem value="completed">Lunas</SelectItem>
                <SelectItem value="voided">Void</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="table"
            size="sm"
            onClick={() => {
              setFrom("");
              setTo("");
            }}
          >
            Semua tanggal
          </Button>
        </div>

        <DataTable
          columns={columns}
          data={data?.data ?? []}
          getRowKey={(trx) => trx.id}
          loading={isLoading}
          error={error ? (error instanceof Error ? error.message : "Gagal memuat transaksi.") : null}
          onRetry={() => void refetch()}
          emptyTitle="Tidak ada transaksi pada filter ini"
          emptyDescription="Ubah rentang tanggal, metode, status, atau kata kunci pencarian."
          page={page}
          totalPages={data?.meta.total_pages}
          total={data?.meta.total}
          limit={10}
          onPageChange={setPage}
          footerNote="Transaksi void tidak dihitung dalam omzet dan laporan laba"
          testId="transactions-table"
          rowClassName={(trx) => (trx.status === "voided" ? "opacity-80" : "")}
          mobileCard={(trx) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link href={`/transactions/${trx.id}`} className="font-mono text-[12px] text-[var(--accent)]">
                    {trx.invoice_number}
                  </Link>
                  <p className="mt-1 text-[13.5px] font-medium">{trx.customer_name ?? "Walk-in"}</p>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    {trx.plate_number ?? "Tanpa kendaraan"} · {formatDate(trx.transacted_at)} {formatTime(trx.transacted_at)}
                  </p>
                </div>
                <div className="text-right">
                  <p className={cn("text-[14px] font-semibold tabular-nums", trx.status === "voided" && "text-[var(--text-muted)] line-through")}>
                    {formatCurrency(trx.total_amount)}
                  </p>
                  {(trx.rounding_adjustment ?? 0) !== 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Bayar {formatCurrency(trx.total_amount + (trx.rounding_adjustment ?? 0))}
                    </p>
                  ) : null}
                  <div className="mt-1">
                    <TransactionStatusBadge status={trx.status} />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--text-muted)]">
                <PaymentMethodBadge method={trx.payment_method} />
                <span>{trx.item_count} item</span>
                <span>Kasir: {trx.cashier_name}</span>
              </div>
              <div className="flex gap-1">
                <Button asChild variant="table" size="sm">
                  <Link href={`/transactions/${trx.id}`}>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Detail
                  </Link>
                </Button>
                <Button asChild variant="table" size="sm" disabled={trx.status === "voided"}>
                  <Link href={`/transactions/${trx.id}?print=1`}>
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    Cetak
                  </Link>
                </Button>
                {canVoid ? (
                  <Button variant="table-danger" size="sm" disabled={trx.status === "voided"} onClick={() => setVoidTarget(trx)}>
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Batalkan
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        />
      </Card>

      <p className="mt-3 text-[12px] text-[var(--text-muted)]">
        Pembatalan transaksi wajib mengisi alasan dan mengembalikan stok sparepart. Transaksi void tetap tercatat di
        laporan dengan nilai 0.
      </p>

      <VoidDialog open={Boolean(voidTarget)} onOpenChange={(open) => !open && setVoidTarget(null)} transaction={voidTarget} />
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <Suspense fallback={null}>
      <TransactionsContent />
    </Suspense>
  );
}
