"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, FileSpreadsheet, FileText, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useSalesReport } from "@/lib/api/queries";
import { exportSalesReport, getReferenceDate } from "@/lib/api/client";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/stat-card";
import { SalesTrendChart } from "@/components/charts/sales-trend-chart";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PaymentMethod, SalesReport, SalesReportExportFormat } from "@/lib/api/types";
import { addDays, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

type Preset = "today" | "7d" | "month" | "custom";

const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer",
  card: "Kartu",
};

function presetRange(preset: Exclude<Preset, "custom">, referenceDate: string): { from: string; to: string } {
  if (preset === "today") return { from: referenceDate, to: referenceDate };
  if (preset === "7d") return { from: addDays(referenceDate, -6), to: referenceDate };
  return { from: `${referenceDate.slice(0, 8)}01`, to: referenceDate };
}

type TopItem = SalesReport["top_services"][number];

const topColumns: DataTableColumn<TopItem>[] = [
  {
    key: "name",
    header: "Nama Item",
    cell: (item) => <span className="font-medium">{item.name}</span>,
  },
  {
    key: "qty",
    header: "Qty Terjual",
    align: "right",
    cell: (item) => <span className="font-medium">{formatNumber(item.quantity_sold)}</span>,
  },
  {
    key: "revenue",
    header: "Penjualan",
    align: "right",
    cell: (item) => <span className="font-semibold">{formatCurrency(item.revenue)}</span>,
  },
];

export default function ReportsPage() {
  const referenceDate = getReferenceDate();
  const [preset, setPreset] = useState<Preset>("today");
  const initialRange = useMemo(() => presetRange("today", referenceDate), [referenceDate]);
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);

  useEffect(() => {
    if (preset === "custom") return;
    const range = presetRange(preset, referenceDate);
    setFrom(range.from);
    setTo(range.to);
  }, [preset, referenceDate]);

  const rangeValid = Boolean(from && to && from <= to);
  const { data, isLoading, error, refetch } = useSalesReport(from, to, rangeValid);
  const [exporting, setExporting] = useState<SalesReportExportFormat | null>(null);

  async function handleExport(format: SalesReportExportFormat) {
    if (!rangeValid || exporting) return;
    setExporting(format);
    try {
      await exportSalesReport(from, to, format);
      toast.success(format === "xlsx" ? "Laporan Excel berhasil diunduh." : "Laporan PDF berhasil diunduh.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengekspor laporan.");
    } finally {
      setExporting(null);
    }
  }

  const maxMethodTotal = Math.max(1, ...(data?.by_payment_method.map((row) => row.total_amount) ?? [1]));
  const revenueByMethod = useMemo(() => {
    return data?.by_payment_method ?? [];
  }, [data]);

  return (
    <div>
      <PageHeader
        title="Laporan"
        description="Penjualan dan estimasi laba kotor berdasarkan harga modal saat transaksi (zona waktu WIB)."
        actions={
          <>
            <Tabs value={preset} onValueChange={(value) => setPreset(value as Preset)}>
              <TabsList aria-label="Periode laporan">
                <TabsTrigger value="today">Hari Ini</TabsTrigger>
                <TabsTrigger value="7d">7 Hari</TabsTrigger>
                <TabsTrigger value="month">Bulan Ini</TabsTrigger>
                <TabsTrigger value="custom">Kustom</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button
              variant="secondary"
              disabled={!rangeValid || exporting !== null}
              loading={exporting === "xlsx"}
              onClick={() => void handleExport("xlsx")}
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Ekspor Excel
            </Button>
            <Button
              variant="secondary"
              disabled={!rangeValid || exporting !== null}
              loading={exporting === "pdf"}
              onClick={() => void handleExport("pdf")}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Ekspor PDF
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-5 py-4 shadow-card dark:shadow-none">
        <CalendarDays className="mb-2.5 h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
        <div className="space-y-1.5">
          <Label htmlFor="report-from" className="text-[12px]">Dari Tanggal</Label>
          <Input
            id="report-from"
            type="date"
            value={from}
            onChange={(event) => {
              setPreset("custom");
              setFrom(event.target.value);
            }}
            className="w-[160px] tabular-nums"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="report-to" className="text-[12px]">Sampai Tanggal</Label>
          <Input
            id="report-to"
            type="date"
            value={to}
            onChange={(event) => {
              setPreset("custom");
              setTo(event.target.value);
            }}
            className="w-[160px] tabular-nums"
          />
        </div>
        <p className="mb-2.5 text-[12px] text-[var(--text-muted)]">
          {rangeValid
            ? `Periode ${formatDate(`${from}T12:00:00+07:00`)} – ${formatDate(`${to}T12:00:00+07:00`)} · WIB`
            : "Tanggal mulai harus sebelum tanggal akhir."}
        </p>
      </div>

      {error ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-[13px] text-[var(--danger)]">
          <span>{error instanceof Error ? error.message : "Gagal memuat laporan."}</span>
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Coba lagi
          </Button>
        </div>
      ) : null}

      {isLoading || !data ? (
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="mt-3 h-8 w-36" />
              <Skeleton className="mt-2 h-3 w-24" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Penjualan"
              value={formatCurrency(data.summary.total_revenue)}
              hint={`${data.summary.completed_transactions} transaksi lunas`}
            />
            <StatCard
              label="Estimasi Laba Kotor"
              value={formatCurrency(data.summary.estimated_gross_profit)}
              hint={`${data.summary.items_without_cost_count} baris item tanpa harga modal dikeluarkan`}
            />
            <StatCard
              label="Jumlah Transaksi"
              value={data.summary.completed_transactions}
              hint={`${data.summary.voided_transactions} void tidak dihitung`}
            />
            <StatCard
              label="Rata-rata / Transaksi"
              value={formatCurrency(data.summary.average_ticket)}
              hint="Penjualan ÷ transaksi lunas"
            />
          </div>

          <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Tren Penjualan Harian</CardTitle>
                <span className="text-[12px] text-[var(--text-muted)]">Hanya transaksi lunas</span>
              </CardHeader>
              <CardContent>
                <SalesTrendChart data={data.daily_trend} highlightDate={to} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Metode Pembayaran</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {revenueByMethod.map((row) => (
                  <div key={row.method}>
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-medium">
                        {METHOD_LABEL[row.method]} <span className="text-[var(--text-muted)]">· {row.transactions} trx</span>
                      </span>
                      <span className="font-semibold tabular-nums">{formatCurrency(row.total_amount)}</span>
                    </div>
                    {row.rounding_adjustment !== 0 ? (
                      <p className="mb-1.5 text-[11.5px] text-[var(--text-muted)]">
                        Pembulatan tunai {formatCurrency(row.rounding_adjustment)}
                      </p>
                    ) : null}
                    <div className="h-1.5 rounded-full bg-[var(--surface-2)]">
                      <div
                        className="h-1.5 rounded-full bg-[var(--accent)]"
                        style={{ width: `${Math.round((row.total_amount / maxMethodTotal) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
                <div className="space-y-1.5 border-t border-[var(--border)] pt-3 text-[12.5px]">
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--text-muted)]">Total subtotal</span>
                    <span className="tabular-nums">{formatCurrency(data.summary.total_subtotal)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--text-muted)]">Total diskon</span>
                    <span className="tabular-nums">−{formatCurrency(data.summary.total_discount)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--text-muted)]">Total pajak</span>
                    <span className="tabular-nums">{formatCurrency(data.summary.total_tax)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--text-muted)]">Harga modal tercatat</span>
                    <span className="tabular-nums">{formatCurrency(data.summary.total_recorded_cogs)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--text-muted)]">Pembulatan tunai</span>
                    <span className="tabular-nums">{formatCurrency(data.summary.total_rounding_adjustment)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Top 5 Jasa</CardTitle>
                <span className="text-[12px] text-[var(--text-muted)]">
                  Total keseluruhan jasa {formatCurrency(data.total_service_revenue)}
                </span>
              </CardHeader>
              <DataTable
                columns={topColumns}
                data={data.top_services}
                getRowKey={(item) => item.catalog_item_id}
                emptyTitle="Belum ada jasa terjual pada periode ini"
              />
            </Card>
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Top 5 Sparepart</CardTitle>
                <span className="text-[12px] text-[var(--text-muted)]">
                  Total keseluruhan sparepart {formatCurrency(data.total_part_revenue)}
                </span>
              </CardHeader>
              <DataTable
                columns={topColumns}
                data={data.top_parts}
                getRowKey={(item) => item.catalog_item_id}
                emptyTitle="Belum ada sparepart terjual pada periode ini"
              />
            </Card>
          </div>

          <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-[12px] text-[var(--text-muted)]">
            Estimasi laba kotor = omzet bersih item yang memiliki harga modal − total harga modal tercatat. Item tanpa
            harga modal (termasuk semua jasa) dikeluarkan dari perhitungan laba kotor dan ditampilkan jumlahnya. Pajak
            tidak dihitung sebagai laba. Pembulatan tunai dicatat terpisah dan tidak mengubah omzet.
          </div>
        </>
      )}
    </div>
  );
}
