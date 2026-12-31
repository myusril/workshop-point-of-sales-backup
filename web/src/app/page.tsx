"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, ReceiptText, TrendingUp, TriangleAlert, Wallet } from "lucide-react";
import { useCatalog, useDashboard } from "@/lib/api/queries";
import { getReferenceDate } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/stat-card";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentMethodBadge, TransactionStatusBadge } from "@/components/badges";
import { formatCurrency, formatDateLong, formatTime } from "@/lib/utils";
import type { DashboardData } from "@/lib/api/types";

type RecentTransaction = DashboardData["recent_transactions"][number];

const recentColumns: DataTableColumn<RecentTransaction>[] = [
  {
    key: "invoice",
    header: "Nota",
    cell: (trx) => (
      <Link href={`/transactions/${trx.id}`} className="font-mono text-[12px] text-[var(--text-muted)] underline-offset-2 hover:text-[var(--accent)] hover:underline">
        {trx.invoice_number}
      </Link>
    ),
  },
  {
    key: "customer",
    header: "Pelanggan",
    cell: (trx) => <span className="font-medium">{trx.customer_name ?? "Tanpa Pelanggan"}</span>,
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
    key: "method",
    header: "Metode",
    cell: (trx) => <PaymentMethodBadge method={trx.payment_method} />,
  },
  {
    key: "total",
    header: "Total",
    cell: (trx) => (
      <span className={trx.status === "voided" ? "text-[var(--text-muted)] line-through" : "font-semibold"}>
        {formatCurrency(trx.total_amount)}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    cell: (trx) => <TransactionStatusBadge status={trx.status} />,
  },
];

export default function DashboardPage() {
  const { can } = useAuth();
  const date = getReferenceDate();
  const { data, isLoading, error, refetch } = useDashboard(date);
  const partsQuery = useCatalog({ type: "part", is_active: true, page: 1, limit: 100 });
  const outOfStock = (partsQuery.data?.data ?? []).filter((item) => (item.stock_qty ?? 0) === 0);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`Ringkasan operasional bengkel · ${formatDateLong(`${date}T12:00:00+07:00`)}`}
        actions={
          can("reports", "view") ? (
            <Button asChild variant="primary">
              <Link href="/reports">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
                Lihat Laporan
              </Link>
            </Button>
          ) : null
        }
      />

      {error ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-[13px] text-[var(--danger)]">
          <span>{error instanceof Error ? error.message : "Gagal memuat dashboard."}</span>
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            Muat ulang
          </Button>
        </div>
      ) : null}

      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading || !data ? (
          Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="mt-3 h-8 w-36" />
              <Skeleton className="mt-2 h-3 w-24" />
            </div>
          ))
        ) : (
          <>
            <StatCard
              label="Penjualan Hari Ini"
              value={formatCurrency(data.today_revenue)}
              hint={`${data.today_transactions_count} transaksi lunas · sejak 00:00`}
              icon={<Wallet className="h-4 w-4" />}
              tone="accent"
            />
            <StatCard
              label="Transaksi Selesai"
              value={data.today_transactions_count}
              hint="Hanya transaksi berstatus lunas"
              icon={<ReceiptText className="h-4 w-4" />}
            />
            <StatCard
              label="Estimasi Laba Kotor"
              value={formatCurrency(data.today_estimated_gross_profit)}
              hint="Dari item yang memiliki harga modal"
              icon={<TrendingUp className="h-4 w-4" />}
            />
            <StatCard
              label="Sparepart Stok Menipis"
              value={data.low_stock_count}
              hint="Stok sparepart ≤ batas minimum item"
              icon={<TriangleAlert className="h-4 w-4" />}
              tone="warn"
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <CardHeader>
            <CardTitle>Transaksi Terbaru</CardTitle>
            <Link
              href="/transactions"
              className="focus-ring inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12.5px] font-medium text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              Lihat semua
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardHeader>
          <DataTable
            columns={recentColumns}
            data={data?.recent_transactions ?? []}
            getRowKey={(trx) => trx.id}
            loading={isLoading}
            emptyTitle="Belum ada transaksi hari ini"
            emptyDescription="Transaksi yang tersimpan dari kasir akan muncul di sini."
            mobileCard={(trx) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/transactions/${trx.id}`} className="font-mono text-[12px] text-[var(--accent)]">
                    {trx.invoice_number}
                  </Link>
                  <TransactionStatusBadge status={trx.status} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[13.5px] font-medium">{trx.customer_name ?? "Tanpa Pelanggan"}</p>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {trx.plate_number ?? "—"} · {formatTime(trx.transacted_at)}
                    </p>
                  </div>
                  <p className="tabular-nums text-[14px] font-semibold">{formatCurrency(trx.total_amount)}</p>
                </div>
              </div>
            )}
          />
        </Card>

        <Card className="flex flex-col overflow-hidden">
          <CardHeader>
            <CardTitle>Stok Menipis</CardTitle>
            <Badge variant="warn">{data ? `${data.low_stock_count} item` : "—"}</Badge>
          </CardHeader>

          {isLoading || !data ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="flex items-center justify-between gap-3">
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
              ))}
            </div>
          ) : data.low_stock_items.length === 0 ? (
            <div className="px-5 py-8 text-center text-[13px] text-[var(--text-muted)]">
              Semua stok sparepart aman.
            </div>
          ) : (
            <div className="flex-1 px-5">
              {data.low_stock_items.map((item, index) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 py-3 ${
                    index === data.low_stock_items.length - 1 ? "" : "border-b border-[var(--border)]"
                  }`}
                >
                  <div>
                    <p className="text-[13.5px] font-medium">{item.name}</p>
                    <p className="text-[11.5px] text-[var(--text-muted)]">
                      Sparepart · stok ≤ {item.min_stock} {item.unit}
                    </p>
                  </div>
                  <Link href={`/stock-in/new?itemId=${item.id}`} aria-label={`Tambah stok ${item.name}`} className="focus-ring rounded-lg">
                    <Badge variant="warn">Sisa {item.stock_qty}</Badge>
                  </Link>
                </div>
              ))}
            </div>
          )}

          <div className="p-5 pt-3">
            <Button asChild variant="secondary" className="w-full">
              <Link href="/stock-in/new">
                <span className="inline-flex items-center gap-2">
                  <span className="sr-only">Catat stok masuk</span>
                  Catat Stok Masuk
                </span>
              </Link>
            </Button>
          </div>

          {outOfStock.length > 0 ? (
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-3">
              <span className="text-[12px] text-[var(--text-muted)]">
                {outOfStock.map((item) => `${item.name} habis`).join(" · ")}
              </span>
              <Link
                href="/catalog?low_stock=true"
                className="focus-ring inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
              >
                Lihat katalog
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
