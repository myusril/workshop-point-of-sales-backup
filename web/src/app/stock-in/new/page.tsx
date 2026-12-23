"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, Info } from "lucide-react";
import { toast } from "sonner";
import { useCatalog, useStockIns } from "@/lib/api/queries";
import { api, getReferenceDate } from "@/lib/api/client";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import type { StockInEntry } from "@/lib/api/types";
import { formatCurrency, formatCurrencyInput, formatDate, formatNumber, parseCurrencyInput } from "@/lib/utils";

function StockInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const referenceDate = getReferenceDate();

  const { data: partsPage, isLoading: partsLoading } = useCatalog({
    type: "part",
    is_active: true,
    limit: 100,
    page: 1,
  });
  const parts = useMemo(() => partsPage?.data ?? [], [partsPage]);
  const recentQuery = useStockIns({ page: 1, limit: 5 });

  const [itemId, setItemId] = useState<string>("");
  const [quantity, setQuantity] = useState("10");
  const [unitCost, setUnitCost] = useState("");
  const [updateCost, setUpdateCost] = useState(false);
  const [supplier, setSupplier] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [receivedDate, setReceivedDate] = useState(referenceDate);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const preset = searchParams.get("itemId");
    if (preset && parts.some((part) => part.id === preset)) {
      setItemId(preset);
    }
  }, [searchParams, parts]);

  const selectedPart = parts.find((part) => part.id === itemId) ?? null;
  const qtyNumber = Number(quantity || "0");
  const costNumber = unitCost.trim() ? parseCurrencyInput(unitCost) : null;
  const qtyValid = Number.isInteger(qtyNumber) && qtyNumber > 0;
  const finalStock = selectedPart ? (selectedPart.stock_qty ?? 0) + (qtyValid ? qtyNumber : 0) : null;
  const purchaseValue = qtyValid && costNumber !== null ? qtyNumber * costNumber : null;

  const mutation = useMutation({
    mutationFn: async () => {
      if (!itemId) throw new Error("Pilih sparepart terlebih dahulu.");
      if (!qtyValid) throw new Error("Jumlah masuk harus bilangan bulat lebih dari 0.");
      if (!receivedDate) throw new Error("Tanggal masuk wajib diisi.");
      return api.createStockIn({
        catalog_item_id: itemId,
        quantity: qtyNumber,
        unit_cost: costNumber,
        update_cost_price: updateCost && costNumber !== null,
        supplier_name: supplier.trim() || null,
        reference_no: referenceNo.trim() || null,
        notes: notes.trim() || null,
        received_at: `${receivedDate}T09:00:00+07:00`,
      });
    },
    onSuccess: (result) => {
      toast.success(
        `Stok masuk tersimpan. Stok ${result.entry.item_name} menjadi ${result.updated_stock_qty}.`,
      );
      void queryClient.invalidateQueries({ queryKey: ["stock-ins"] });
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push("/stock-in");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Gagal menyimpan stok masuk."),
  });

  const recentColumns: DataTableColumn<StockInEntry>[] = [
    { key: "date", header: "Tanggal", cell: (entry) => formatDate(entry.received_at) },
    { key: "item", header: "Sparepart", cell: (entry) => <span className="font-medium">{entry.item_name}</span> },
    { key: "qty", header: "Jumlah", align: "right", cell: (entry) => <span className="font-semibold">+{entry.quantity}</span> },
    { key: "cost", header: "Harga Modal", align: "right", cell: (entry) => formatCurrency(entry.unit_cost) },
    { key: "supplier", header: "Supplier", cell: (entry) => entry.supplier_name ?? "—" },
    { key: "by", header: "Petugas", cell: (entry) => entry.created_by_name },
  ];

  return (
    <div>
      <PageHeader
        backHref="/stock-in"
        backLabel="Kembali ke stok masuk"
        title="Catat Stok Masuk"
        description="Catat penambahan stok sparepart dari supplier."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setError(null);
              mutation.mutate();
            }}
          >
            <CardHeader>
              <CardTitle>Detail Penerimaan</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="stock-part">Sparepart</Label>
                  {partsLoading ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (
                    <Select value={itemId} onValueChange={(value) => setItemId(value)}>
                      <SelectTrigger id="stock-part">
                        <SelectValue placeholder="Pilih sparepart…" />
                      </SelectTrigger>
                      <SelectContent>
                        {parts.map((part) => (
                          <SelectItem key={part.id} value={part.id}>
                            {part.name} — stok saat ini {part.stock_qty ?? 0} {part.unit}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="stock-qty">Jumlah Masuk</Label>
                  <Input
                    id="stock-qty"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    className="tabular-nums"
                  />
                  {selectedPart && qtyValid ? (
                    <p className="text-[12px] text-[var(--text-muted)]">
                      Stok akhir setelah simpan: {formatNumber(finalStock ?? 0)} {selectedPart.unit}.
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="stock-cost">
                    Harga Modal Satuan <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                  </Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[var(--text-muted)]">Rp</span>
                    <Input
                      id="stock-cost"
                      inputMode="numeric"
                      value={formatCurrencyInput(unitCost)}
                      onChange={(event) => setUnitCost(parseCurrencyInput(event.target.value).toString())}
                      placeholder="0"
                      className="pl-9 tabular-nums"
                    />
                  </div>
                  <p className="text-[12px] text-[var(--text-muted)]">Dipakai untuk estimasi laba kotor.</p>
                  <label className="mt-1 flex items-start gap-2 text-[12.5px]">
                    <Checkbox
                      checked={updateCost}
                      onCheckedChange={(value) => setUpdateCost(value === true)}
                      disabled={!unitCost.trim()}
                      aria-label="Perbarui harga modal default di katalog"
                      className="mt-0.5"
                    />
                    <span>Perbarui harga modal default di katalog</span>
                  </label>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="stock-date">Tanggal Masuk</Label>
                  <Input
                    id="stock-date"
                    type="date"
                    value={receivedDate}
                    onChange={(event) => setReceivedDate(event.target.value)}
                    className="tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="stock-supplier">
                    Supplier <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                  </Label>
                  <Input
                    id="stock-supplier"
                    value={supplier}
                    onChange={(event) => setSupplier(event.target.value)}
                    placeholder="contoh: PT Sumber Sparepart"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="stock-ref">
                    No. Referensi / Faktur <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                  </Label>
                  <Input
                    id="stock-ref"
                    value={referenceNo}
                    onChange={(event) => setReferenceNo(event.target.value)}
                    placeholder="contoh: SJ-2026-1102"
                    className="font-mono text-[13px]"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="stock-note">
                    Catatan <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                  </Label>
                  <Textarea
                    id="stock-note"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    rows={3}
                    placeholder="Catatan penerimaan barang"
                  />
                </div>

                {error ? (
                  <p
                    role="alert"
                    className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)] sm:col-span-2"
                  >
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {error}
                  </p>
                ) : null}
              </div>
            </CardContent>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-4">
              <Button asChild variant="secondary">
                <Link href="/stock-in">Batal</Link>
              </Button>
              <Button type="submit" variant="primary" loading={mutation.isPending}>
                {!mutation.isPending ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                Simpan Stok Masuk
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Ringkasan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-[13px]">
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Sparepart</span>
                <span className="text-right font-medium">{selectedPart?.name ?? "—"}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Stok saat ini</span>
                <span className="tabular-nums">{selectedPart ? (selectedPart.stock_qty ?? 0) : "—"}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Masuk</span>
                <span className="tabular-nums">{qtyValid ? `+${qtyNumber}` : "—"}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Stok akhir</span>
                <span className="font-semibold tabular-nums">{selectedPart && qtyValid ? formatNumber(finalStock ?? 0) : "—"}</span>
              </div>
              <div className="flex justify-between gap-3 border-t border-[var(--border)] pt-2.5">
                <span className="text-[var(--text-muted)]">Nilai pembelian</span>
                <span className="font-semibold tabular-nums">{purchaseValue !== null ? formatCurrency(purchaseValue) : "—"}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <div className="flex items-start gap-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--warn-soft)] text-[var(--warn)]" aria-hidden="true">
                  <Info className="h-4 w-4" />
                </span>
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  Stok masuk tidak mengubah harga jual. Ubah harga jual di menu Katalog bila diperlukan.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="mt-4 overflow-hidden">
        <CardHeader>
          <CardTitle>Riwayat Stok Masuk Terbaru</CardTitle>
          <Link
            href="/stock-in"
            className="focus-ring rounded-lg px-2 py-1 text-[12.5px] font-medium text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            Lihat semua
          </Link>
        </CardHeader>
        <DataTable
          columns={recentColumns}
          data={recentQuery.data?.data ?? []}
          getRowKey={(entry) => entry.id}
          loading={recentQuery.isLoading}
          emptyTitle="Belum ada riwayat stok masuk"
          emptyDescription="Catatan penerimaan pertama akan muncul di sini setelah disimpan."
        />
      </Card>
    </div>
  );
}

export default function NewStockInPage() {
  return (
    <Suspense fallback={null}>
      <StockInForm />
    </Suspense>
  );
}
