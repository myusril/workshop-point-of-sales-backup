"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { CircleAlert, Gauge, Printer, RefreshCw, User, XCircle } from "lucide-react";
import { useTransaction } from "@/lib/api/queries";
import { useAuth } from "@/lib/auth/auth-context";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { VoidDialog } from "@/components/void-dialog";
import { Receipt } from "@/components/receipt-view";
import { ItemTypeBadge, PaymentMethodBadge, TransactionStatusBadge } from "@/components/badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { TransactionDetail, TransactionItem } from "@/lib/api/types";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/utils";

const PAYMENT_LABEL: Record<TransactionDetail["payment_method"], string> = {
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer",
  card: "Kartu",
};

function TransactionDetailContent() {
  const { can } = useAuth();
  const canVoid = can("transactions", "delete");
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { data: transaction, isLoading, error, refetch } = useTransaction(params.id);
  const [voidOpen, setVoidOpen] = useState(false);
  const autoPrinted = useRef(false);

  useEffect(() => {
    if (searchParams.get("print") !== "1" || !transaction || autoPrinted.current) return;
    autoPrinted.current = true;
    const timer = setTimeout(() => window.print(), 300);
    return () => clearTimeout(timer);
  }, [searchParams, transaction]);

  if (isLoading) {
    return (
      <div>
        <Skeleton className="mb-2 h-7 w-64" />
        <Skeleton className="mb-6 h-4 w-80" />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Skeleton className="h-72 xl:col-span-2" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (error || !transaction) {
    return (
      <div>
        <PageHeader title="Detail Transaksi" backHref="/transactions" />
        <div className="flex flex-col items-center gap-3 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-8 text-center">
          <p className="text-[13px] text-[var(--danger)]">
            {error instanceof Error ? error.message : "Transaksi tidak ditemukan."}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Muat ulang
          </Button>
        </div>
      </div>
    );
  }

  const itemColumns: DataTableColumn<TransactionItem>[] = [
    {
      key: "item",
      header: "Item",
      cell: (item) => (
        <div className="flex items-start gap-2">
          <ItemTypeBadge type={item.item_type} />
          <div>
            <p className="font-medium">{item.item_name}</p>
            {item.notes ? <p className="text-[12px] text-[var(--text-muted)]">{item.notes}</p> : null}
          </div>
        </div>
      ),
    },
    { key: "qty", header: "Qty", align: "right", cell: (item) => `${item.quantity} ${item.item_unit}` },
    { key: "price", header: "Harga Satuan", align: "right", cell: (item) => formatCurrency(item.unit_price) },
    {
      key: "total",
      header: "Subtotal",
      align: "right",
      cell: (item) => <span className="font-semibold">{formatCurrency(item.line_total)}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        backHref="/transactions"
        backLabel="Kembali ke riwayat transaksi"
        title={transaction.invoice_number}
        description={
          <span>
            {formatDateTime(transaction.transacted_at)} · Kasir: {transaction.cashier?.name ?? "—"}
          </span>
        }
        actions={
          <>
            <TransactionStatusBadge status={transaction.status} />
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              Cetak Nota
            </Button>
            {transaction.status === "completed" && canVoid ? (
              <Button variant="danger" onClick={() => setVoidOpen(true)}>
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Batalkan Transaksi
              </Button>
            ) : null}
          </>
        }
      />

      {transaction.status === "voided" ? (
        <div className="mb-4 flex items-start gap-3 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3.5">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
          <div className="text-[13px] text-[var(--danger)]">
            <p className="font-semibold">Transaksi Dibatalkan (Void)</p>
            <p className="mt-0.5">
              Alasan: {transaction.void_reason ?? "—"} · {transaction.voided_at ? formatDateTime(transaction.voided_at) : "—"}
              {transaction.voided_by_name ? ` · oleh ${transaction.voided_by_name}` : ""}
            </p>
            <p className="mt-0.5">Stok sparepart telah dikembalikan. Transaksi ini tidak dihitung dalam omzet dan laba.</p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Pelanggan &amp; Kendaraan</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[12px] text-[var(--text-muted)]">Pelanggan</p>
                {transaction.customer ? (
                  <Link
                    href={`/customers/${transaction.customer.id}`}
                    className="focus-ring mt-1 inline-flex items-center gap-2 rounded font-medium text-[var(--accent)] underline-offset-2 hover:underline"
                  >
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                    {transaction.customer.name}
                  </Link>
                ) : (
                  <p className="mt-1 font-medium">Walk-in</p>
                )}
                <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)] tabular-nums">
                  {transaction.customer?.phone ?? "Tanpa no. HP"}
                </p>
              </div>
              <div>
                <p className="text-[12px] text-[var(--text-muted)]">Kendaraan</p>
                {transaction.vehicle ? (
                  <>
                    <p className="mt-1">
                      <span className="inline-flex rounded-full bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11.5px] font-semibold tracking-[0.02em]">
                        {transaction.vehicle.plate_number}
                      </span>
                    </p>
                    <p className="mt-1 text-[13px]">
                      {transaction.vehicle.brand} {transaction.vehicle.model} {transaction.vehicle.year ?? ""}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 font-medium">Walk-in</p>
                )}
              </div>
              <div>
                <p className="text-[12px] text-[var(--text-muted)]">KM Saat Servis</p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-[13.5px] font-medium tabular-nums">
                  <Gauge className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                  {transaction.odometer_km !== null ? `${formatNumber(transaction.odometer_km)} km` : "—"}
                </p>
              </div>
              <div>
                <p className="text-[12px] text-[var(--text-muted)]">Catatan Pengerjaan</p>
                <p className="mt-1 text-[13.5px]">{transaction.notes ?? "Tidak ada catatan."}</p>
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Rincian Jasa &amp; Sparepart</CardTitle>
              <span className="text-[12px] text-[var(--text-muted)]">{transaction.items.length} baris item</span>
            </CardHeader>
            <DataTable
              columns={itemColumns}
              data={transaction.items}
              getRowKey={(item) => item.id ?? `${item.item_name}-${item.unit_price}`}
              emptyTitle="Tidak ada item"
            />
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Ringkasan Pembayaran</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-[13px]">
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Subtotal</span>
                <span className="tabular-nums">{formatCurrency(transaction.subtotal)}</span>
              </div>
              {transaction.discount_amount > 0 ? (
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Diskon</span>
                  <span className="tabular-nums">−{formatCurrency(transaction.discount_amount)}</span>
                </div>
              ) : null}
              {transaction.tax_amount > 0 ? (
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Pajak</span>
                  <span className="tabular-nums">{formatCurrency(transaction.tax_amount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between gap-3 border-t border-[var(--border)] pt-2.5 text-[15px] font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(transaction.total_amount)}</span>
              </div>
              {transaction.payment_method === "cash" && transaction.rounding_adjustment !== 0 ? (
                <>
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--text-muted)]">Pembulatan Tunai</span>
                    <span className="tabular-nums">
                      {transaction.rounding_adjustment > 0 ? "+" : "−"}
                      {formatCurrency(Math.abs(transaction.rounding_adjustment))}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 text-[15px] font-semibold">
                    <span>Total Bayar</span>
                    <span className="tabular-nums">
                      {formatCurrency(transaction.total_amount + transaction.rounding_adjustment)}
                    </span>
                  </div>
                </>
              ) : null}
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-muted)]">Metode</span>
                <PaymentMethodBadge method={transaction.payment_method} />
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Dibayar ({PAYMENT_LABEL[transaction.payment_method]})</span>
                <span className="tabular-nums">{formatCurrency(transaction.paid_amount)}</span>
              </div>
              {transaction.payment_method === "cash" ? (
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Kembalian</span>
                  <span className="font-medium tabular-nums">{formatCurrency(transaction.change_amount)}</span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Nota</CardTitle>
              <span className="text-[12px] text-[var(--text-muted)]">Pratinjau cetak</span>
            </CardHeader>
            <CardContent>
              <Receipt transaction={transaction} />
              <Button variant="secondary" className="mt-4 w-full" onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                Cetak Nota
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <VoidDialog
        open={voidOpen}
        onOpenChange={setVoidOpen}
        transaction={{
          id: transaction.id,
          invoice_number: transaction.invoice_number,
          total_amount: transaction.total_amount,
          status: transaction.status,
        }}
      />
    </div>
  );
}

export default function TransactionDetailPage() {
  return (
    <Suspense fallback={null}>
      <TransactionDetailContent />
    </Suspense>
  );
}
