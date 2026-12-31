"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarDays, CheckCircle2, Circle, Gauge, Pencil, Plus, ReceiptText, RefreshCw, ShoppingCart, Wrench } from "lucide-react";
import { useCustomer, useVehicleHistory } from "@/lib/api/queries";
import { useAuth } from "@/lib/auth/auth-context";
import { PageHeader } from "@/components/layout/page-header";
import { CustomerFormDialog } from "@/components/customer-form-dialog";
import { VehicleFormDialog } from "@/components/vehicle-form-dialog";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { ItemTypeBadge, PaymentMethodBadge, TransactionStatusBadge } from "@/components/badges";
import type { Vehicle } from "@/lib/api/types";
import { cn, formatCurrency, formatDate, formatDateTime, formatNumber } from "@/lib/utils";

export default function CustomerDetailPage() {
  const { can } = useAuth();
  const canCreate = can("customers", "create");
  const canUpdate = can("customers", "update");
  const canTransact = can("transactions", "create");
  const params = useParams<{ id: string }>();
  const customerId = params.id;
  const { data: customer, isLoading, error, refetch } = useCustomer(customerId);

  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [includeVoided, setIncludeVoided] = useState(true);
  const [historyPage, setHistoryPage] = useState(1);
  const [editCustomerOpen, setEditCustomerOpen] = useState(false);
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  useEffect(() => {
    if (!customer || customer.vehicles.length === 0) {
      setSelectedVehicleId(null);
      return;
    }
    setSelectedVehicleId((current) => {
      if (current && customer.vehicles.some((vehicle) => vehicle.id === current)) return current;
      return customer.vehicles[0].id;
    });
  }, [customer]);

  const selectedVehicle = useMemo(
    () => customer?.vehicles.find((vehicle) => vehicle.id === selectedVehicleId) ?? null,
    [customer, selectedVehicleId],
  );

  const HISTORY_PAGE_SIZE = 20;

  useEffect(() => {
    setHistoryPage(1);
  }, [selectedVehicleId, includeVoided]);

  const historyQuery = useVehicleHistory(
    selectedVehicleId ?? "",
    includeVoided,
    historyPage,
    HISTORY_PAGE_SIZE,
  );
  const historyTotal = historyQuery.data?.meta.total ?? 0;
  const historyTotalPages = historyQuery.data?.meta.total_pages ?? 0;

  if (isLoading) {
    return (
      <div>
        <Skeleton className="mb-2 h-7 w-56" />
        <Skeleton className="mb-6 h-4 w-80" />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Skeleton className="h-56 xl:col-span-2" />
          <Skeleton className="h-56" />
        </div>
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div>
        <PageHeader title="Detail Pelanggan" backHref="/customers" />
        <div className="flex flex-col items-center gap-3 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-8 text-center">
          <p className="text-[13px] text-[var(--danger)]">
            {error instanceof Error ? error.message : "Pelanggan tidak ditemukan."}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Muat ulang
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        backHref="/customers"
        backLabel="Kembali ke daftar pelanggan"
        title={customer.name}
        description={
          <span>
            Pelanggan sejak {formatDate(customer.created_at)} ·{" "}
            <span className="tabular-nums">{customer.phone ?? "Tanpa no. HP"}</span>
            {customer.notes ? ` · ${customer.notes}` : ""}
          </span>
        }
        actions={
          <>
            {selectedVehicle && canTransact ? (
              <Button asChild variant="primary">
                <Link href={`/pos?customerId=${customer.id}&vehicleId=${selectedVehicle.id}`}>
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  Transaksi Baru untuk Kendaraan Ini
                </Link>
              </Button>
            ) : null}
            {canUpdate ? (
              <Button variant="secondary" onClick={() => setEditCustomerOpen(true)}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit Pelanggan
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>
                Kendaraan <span className="font-normal text-[var(--text-muted)]">({customer.vehicles.length})</span>
              </CardTitle>
              {canCreate ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditingVehicle(null);
                    setVehicleDialogOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Tambah Kendaraan
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {customer.vehicles.length === 0 ? (
                <EmptyState
                  title="Belum ada kendaraan terdaftar"
                  description="Tambahkan kendaraan pelanggan untuk mulai mencatat riwayat belanja & pengerjaan."
                  action={
                    canCreate ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setEditingVehicle(null);
                          setVehicleDialogOpen(true);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Tambah Kendaraan
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {customer.vehicles.map((vehicle) => {
                    const selected = vehicle.id === selectedVehicleId;
                    return (
                      <div
                        key={vehicle.id}
                        className={cn(
                          "rounded-[14px] border p-4 transition-colors",
                          selected
                            ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                            : "border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)]",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedVehicleId(vehicle.id)}
                          aria-pressed={selected}
                          className="focus-ring block w-full rounded-lg text-left"
                        >
                          <span className="flex items-start justify-between gap-2">
                            <span className="inline-flex rounded-full bg-[var(--surface)] px-2 py-0.5 font-mono text-[11.5px] font-semibold tracking-[0.02em]">
                              {vehicle.plate_number}
                            </span>
                            {selected ? (
                              <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                            ) : (
                              <Circle className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                            )}
                          </span>
                          <span className="mt-2.5 block text-[14px] font-semibold">
                            {vehicle.brand} {vehicle.model} {vehicle.year ?? ""}
                          </span>
                          <span className="mt-0.5 block text-[12px] text-[var(--text-muted)]">
                            {vehicle.color ?? "Warna —"} ·{" "}
                            {vehicle.last_odometer_km !== null
                              ? `${formatNumber(vehicle.last_odometer_km)} km`
                              : "KM —"}
                          </span>
                        </button>
                        {canUpdate ? (
                          <div className="mt-2 flex justify-end">
                            <Button
                              variant="table"
                              size="sm"
                              onClick={() => {
                                setEditingVehicle(vehicle);
                                setVehicleDialogOpen(true);
                              }}
                              aria-label={`Ubah kendaraan ${vehicle.plate_number}`}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Ubah
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                Riwayat Belanja &amp; Pengerjaan
                {selectedVehicle ? (
                  <span className="inline-flex rounded-full bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11px] font-semibold tracking-[0.02em]">
                    {selectedVehicle.plate_number}
                  </span>
                ) : null}
              </CardTitle>
              <label className="flex items-center gap-2 text-[12.5px] text-[var(--text-muted)]">
                <Checkbox
                  checked={includeVoided}
                  onCheckedChange={(value) => setIncludeVoided(value === true)}
                  aria-label="Tampilkan transaksi dibatalkan"
                />
                Tampilkan transaksi dibatalkan
              </label>
            </CardHeader>

            {!selectedVehicle ? (
              <EmptyState
                title="Pilih atau tambahkan kendaraan"
                description="Riwayat pengerjaan ditampilkan per kendaraan."
              />
            ) : historyQuery.isLoading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 2 }).map((_, index) => (
                  <div key={index} className="rounded-[14px] border border-[var(--border)] p-4">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="mt-2 h-3 w-64" />
                    <Skeleton className="mt-3 h-3 w-full" />
                    <Skeleton className="mt-2 h-3 w-3/4" />
                  </div>
                ))}
              </div>
            ) : historyQuery.isError && historyQuery.data === undefined ? (
              <div className="flex flex-col items-center gap-3 p-8 text-center">
                <p className="text-[13px] text-[var(--danger)]">
                  {historyQuery.error instanceof Error ? historyQuery.error.message : "Gagal memuat riwayat."}
                </p>
                <Button variant="secondary" size="sm" onClick={() => void historyQuery.refetch()}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Muat ulang
                </Button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 border-b border-[var(--border)] px-5 py-4 sm:grid-cols-3">
                  <div>
                    <p className="text-[12px] text-[var(--text-muted)]">Total kunjungan</p>
                    <p className="mt-0.5 text-[16px] font-semibold tabular-nums">
                      {historyQuery.data?.summary.total_visits ?? 0}×
                    </p>
                  </div>
                  <div>
                    <p className="text-[12px] text-[var(--text-muted)]">Total belanja</p>
                    <p className="mt-0.5 text-[16px] font-semibold tabular-nums">
                      {formatCurrency(historyQuery.data?.summary.total_spent ?? 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[12px] text-[var(--text-muted)]">Kunjungan terakhir</p>
                    <p className="mt-0.5 text-[14px] font-medium">
                      {historyQuery.data?.summary.last_visit_at
                        ? formatDate(historyQuery.data.summary.last_visit_at)
                        : "Belum pernah"}
                    </p>
                  </div>
                </div>

                {(historyQuery.data?.data.length ?? 0) === 0 ? (
                  <EmptyState
                    title="Kendaraan ini belum memiliki riwayat transaksi."
                    description="Transaksi yang dilakukan melalui Mobile POS atau Kasir (POS) Web akan tercatat otomatis di sini."
                  />
                ) : (
                  <div className="space-y-3 p-5">
                    {historyQuery.data?.data.map((trx) => (
                      <div
                        key={trx.id}
                        className={cn(
                          "rounded-[14px] border p-4",
                          trx.status === "voided"
                            ? "border-[var(--danger)]/30 bg-[var(--danger-soft)]/40"
                            : "border-[var(--border)]",
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex flex-col gap-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <CalendarDays className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                              <span className="text-[13.5px] font-semibold">{formatDate(trx.transacted_at)}</span>
                              <span className="text-[12px] text-[var(--text-muted)]">{formatDateTime(trx.transacted_at).split("·")[1]}</span>
                              <Link
                                href={`/transactions/${trx.id}`}
                                className="focus-ring rounded font-mono text-[12px] text-[var(--accent)] underline-offset-2 hover:underline"
                              >
                                {trx.invoice_number}
                              </Link>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--text-muted)]">
                              <span className="inline-flex items-center gap-1.5">
                                <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                                {trx.odometer_km !== null ? `${formatNumber(trx.odometer_km)} km` : "KM —"}
                              </span>
                              <PaymentMethodBadge method={trx.payment_method} />
                              {trx.cashier_name ? <span>Kasir: {trx.cashier_name}</span> : null}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <p className={cn("text-[15px] font-semibold tabular-nums", trx.status === "voided" && "text-[var(--text-muted)] line-through")}>
                              {formatCurrency(trx.total_amount)}
                            </p>
                            <TransactionStatusBadge status={trx.status} />
                          </div>
                        </div>

                        {trx.status === "voided" && trx.void_reason ? (
                          <p className="mt-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger)]">
                            Dibatalkan: {trx.void_reason}
                          </p>
                        ) : null}

                        <ul className="mt-3 space-y-1.5 border-t border-[var(--border)] pt-3">
                          {trx.items.map((item, index) => (
                            <li key={`${trx.id}-${index}`} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                              <span className="flex items-center gap-2">
                                <ItemTypeBadge type={item.item_type} />
                                <span className="font-medium">{item.item_name}</span>
                                <span className="text-[12px] text-[var(--text-muted)]">
                                  {item.quantity} {item.item_unit} × {formatCurrency(item.unit_price)}
                                </span>
                              </span>
                              <span className="tabular-nums">{formatCurrency(item.line_total)}</span>
                            </li>
                          ))}
                        </ul>

                        {trx.notes ? (
                          <p className="mt-3 flex items-start gap-2 text-[12.5px] text-[var(--text-muted)]">
                            <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              <span className="font-medium text-[var(--text)]">Catatan pengerjaan:</span> {trx.notes}
                            </span>
                          </p>
                        ) : null}
                      </div>
                    ))}
                    {historyQuery.isError ? (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]"
                      >
                        <span>
                          {historyQuery.error instanceof Error
                            ? historyQuery.error.message
                            : "Gagal memuat riwayat kendaraan."}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={historyQuery.isFetching}
                          onClick={() => void historyQuery.refetch()}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Coba Lagi
                        </Button>
                      </div>
                    ) : null}
                    {historyTotalPages > 1 ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                        <p className="text-[12px] text-[var(--text-muted)]">
                          Halaman {historyPage} dari {historyTotalPages} · {formatNumber(historyTotal)} catatan
                        </p>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={historyPage <= 1 || historyQuery.isFetching}
                            onClick={() => setHistoryPage((current) => Math.max(1, current - 1))}
                          >
                            Sebelumnya
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={historyPage >= historyTotalPages || historyQuery.isFetching}
                            onClick={() => setHistoryPage((current) => current + 1)}
                          >
                            Berikutnya
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Ringkasan Pelanggan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-[13px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-muted)]">Total kunjungan</span>
                <span className="font-medium tabular-nums">{customer.transaction_count}×</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-muted)]">Total belanja</span>
                <span className="font-semibold tabular-nums">{formatCurrency(customer.total_spent ?? 0)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-muted)]">Jumlah kendaraan</span>
                <span className="font-medium tabular-nums">{customer.vehicles.length}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-muted)]">Transaksi terakhir</span>
                <span className="font-medium">
                  {customer.last_transaction_at ? formatDate(customer.last_transaction_at) : "—"}
                </span>
              </div>
              <div className="border-t border-[var(--border)] pt-3">
                <p className="text-[12px] text-[var(--text-muted)]">Catatan</p>
                <p className="mt-1">{customer.notes ?? "Tidak ada catatan."}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ReceiptText className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                Riwayat semua transaksi
              </CardTitle>
            </CardHeader>
            <CardContent className="text-[13px] text-[var(--text-muted)]">
              <p>
                Total {customer.transaction_count} transaksi selesai tercatat untuk pelanggan ini. Gunakan tab kendaraan
                untuk melihat rincian jasa dan sparepart per kendaraan.
              </p>
              <Button asChild variant="secondary" className="mt-4 w-full">
                <Link href={`/transactions?q=${encodeURIComponent(customer.name)}`}>
                  Buka Riwayat Transaksi
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <CustomerFormDialog open={editCustomerOpen} onOpenChange={setEditCustomerOpen} customer={customer} />
      <VehicleFormDialog
        open={vehicleDialogOpen}
        onOpenChange={setVehicleDialogOpen}
        customerId={customer.id}
        vehicle={editingVehicle}
      />
    </div>
  );
}
