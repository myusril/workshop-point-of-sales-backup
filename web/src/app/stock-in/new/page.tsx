"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, Info, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useCatalog } from "@/lib/api/queries";
import { api, getReferenceDate } from "@/lib/api/client";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SupplierCombobox } from "@/components/supplier-combobox";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { CatalogItem } from "@/lib/api/types";
import { formatCurrency, formatCurrencyInput, formatNumber, parseCurrencyInput } from "@/lib/utils";

interface StockRow {
  key: string;
  catalogItemId: string;
  quantity: string;
  unitCost: string;
}

function rowQuantity(row: StockRow): number | null {
  const raw = row.quantity.trim();
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : null;
}

function rowUnitCost(row: StockRow): number | null {
  if (!row.unitCost.trim()) return null;
  return parseCurrencyInput(row.unitCost);
}

function rowLineTotal(row: StockRow): number | null {
  const quantity = rowQuantity(row);
  const unitCost = rowUnitCost(row);
  if (quantity === null || unitCost === null) return null;
  return quantity * unitCost;
}

function StockInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const referenceDate = getReferenceDate();
  const rowKeyRef = useRef(2);
  const prefillDone = useRef(false);

  const { data: partsPage, isLoading: partsLoading } = useCatalog({
    type: "part",
    is_active: true,
    limit: 100,
    page: 1,
  });
  const parts = useMemo(() => partsPage?.data ?? [], [partsPage]);

  const [supplierId, setSupplierId] = useState<string | null>(null);
  const [referenceNo, setReferenceNo] = useState("");
  const [receivedDate, setReceivedDate] = useState(referenceDate);
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<StockRow[]>([
    { key: "row-1", catalogItemId: "", quantity: "", unitCost: "" },
  ]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (prefillDone.current || partsLoading) return;
    const preset = searchParams.get("itemId");
    if (preset && parts.some((part) => part.id === preset)) {
      setRows((prev) =>
        prev.map((row, index) =>
          index === 0 && !row.catalogItemId ? { ...row, catalogItemId: preset } : row,
        ),
      );
    }
    prefillDone.current = true;
  }, [searchParams, parts, partsLoading]);

  function addRow() {
    const key = `row-${rowKeyRef.current}`;
    rowKeyRef.current += 1;
    setRows((prev) => [...prev, { key, catalogItemId: "", quantity: "", unitCost: "" }]);
  }

  function removeRow(key: string) {
    setRows((prev) => (prev.length > 1 ? prev.filter((row) => row.key !== key) : prev));
  }

  function updateRow<K extends keyof Omit<StockRow, "key">>(key: string, field: K, value: StockRow[K]) {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
  }

  const selectedIds = useMemo(
    () => new Set(rows.map((row) => row.catalogItemId).filter(Boolean)),
    [rows],
  );

  const summary = useMemo(() => {
    const selectedRows = rows.filter((row) => row.catalogItemId);
    const itemCount = selectedRows.length;
    const totalQuantity = selectedRows.reduce((sum, row) => sum + (rowQuantity(row) ?? 0), 0);
    const totalCost = selectedRows.reduce((sum, row) => sum + (rowLineTotal(row) ?? 0), 0);
    return { itemCount, totalQuantity, totalCost };
  }, [rows]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!receivedDate) throw new Error("Tanggal masuk wajib diisi.");
      const seen = new Set<string>();
      const items: Array<{ catalog_item_id: string; quantity: number; unit_cost: number | null }> = [];
      rows.forEach((row, index) => {
        if (!row.catalogItemId) throw new Error(`Baris ${index + 1}: pilih sparepart terlebih dahulu.`);
        if (seen.has(row.catalogItemId)) {
          throw new Error(`Baris ${index + 1}: sparepart yang sama sudah dipilih di baris lain.`);
        }
        seen.add(row.catalogItemId);
        const quantity = rowQuantity(row);
        if (quantity === null) {
          throw new Error(`Baris ${index + 1}: jumlah masuk harus bilangan bulat lebih dari 0.`);
        }
        if (row.unitCost.trim() && rowUnitCost(row) === null) {
          throw new Error(`Baris ${index + 1}: harga beli satuan harus bilangan bulat ≥ 0.`);
        }
        items.push({
          catalog_item_id: row.catalogItemId,
          quantity,
          unit_cost: rowUnitCost(row),
        });
      });
      return api.createStockIn({
        supplier_id: supplierId,
        reference_no: referenceNo.trim() || null,
        notes: notes.trim() || null,
        received_at: `${receivedDate}T09:00:00+07:00`,
        items,
      });
    },
    onSuccess: (result) => {
      toast.success(
        `Stok masuk ${result.receipt_number} tersimpan (${result.items_count} jenis, ${result.total_quantity} qty).`,
      );
      void queryClient.invalidateQueries({ queryKey: ["stock-ins"] });
      void queryClient.invalidateQueries({ queryKey: ["stock-in"] });
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push("/stock-in");
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Gagal menyimpan stok masuk."),
  });

  function renderPartHelper(part: CatalogItem | undefined) {
    if (part) {
      return (
        <p className="text-[12px] text-[var(--text-muted)]">
          Stok saat ini {formatNumber(part.stock_qty ?? 0)} {part.unit} · HPP {formatCurrency(part.cost_price)}
        </p>
      );
    }
    return (
      <p className="text-[12px] text-[var(--text-muted)]">
        Hanya sparepart aktif. Sparepart yang sudah dipilih di baris lain tidak dapat dipilih lagi.
      </p>
    );
  }

  return (
    <div>
      <PageHeader
        backHref="/stock-in"
        backLabel="Kembali ke stok masuk"
        title="Catat Stok Masuk"
        description="Catat satu nota penerimaan supplier untuk satu atau beberapa sparepart sekaligus."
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
              <CardTitle>Header Nota</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="stock-supplier">
                    Supplier <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                  </Label>
                  <SupplierCombobox id="stock-supplier" value={supplierId} onChange={setSupplierId} />
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Ketik untuk mencari supplier aktif. Default Tanpa Supplier.
                  </p>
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
                  <Label htmlFor="stock-date">Tanggal Masuk</Label>
                  <DateInput
                    id="stock-date"
                    value={receivedDate}
                    onChange={(event) => setReceivedDate(event.target.value)}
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
                    rows={2}
                    placeholder="Catatan penerimaan barang"
                  />
                </div>
              </div>
            </CardContent>

            <CardHeader className="border-t">
              <div>
                <CardTitle>Daftar Baris Sparepart</CardTitle>
                <CardDescription>Minimal 1 baris. Setiap baris dicatat untuk satu sparepart.</CardDescription>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={addRow}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Tambah Baris Sparepart
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {partsLoading ? (
                <div className="space-y-3" aria-busy="true" aria-label="Memuat sparepart">
                  <Skeleton className="h-[164px] w-full" />
                  <Skeleton className="h-[164px] w-full" />
                </div>
              ) : (
                rows.map((row, index) => {
                  const selectedPart = parts.find((part) => part.id === row.catalogItemId);
                  const lineTotal = rowLineTotal(row);
                  return (
                    <div key={row.key} className="rounded-[10px] border border-[var(--border)] p-4">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                          Baris {index + 1}
                        </p>
                        <Button
                          type="button"
                          variant="table-danger"
                          size="sm"
                          disabled={rows.length === 1}
                          onClick={() => removeRow(row.key)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus Baris
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,1.85fr)_minmax(0,0.75fr)_minmax(0,1.45fr)_minmax(0,0.95fr)]">
                        <div className="space-y-1.5">
                          <Label
                            htmlFor={`stock-part-${row.key}`}
                            className="flex h-[18px] items-center whitespace-nowrap leading-[18px]"
                          >
                            Sparepart
                          </Label>
                          <Select
                            value={row.catalogItemId}
                            onValueChange={(value) => updateRow(row.key, "catalogItemId", value)}
                          >
                            <SelectTrigger id={`stock-part-${row.key}`} aria-label={`Sparepart baris ${index + 1}`}>
                              <SelectValue placeholder="Pilih sparepart…" />
                            </SelectTrigger>
                            <SelectContent>
                              {parts.map((part) => (
                                <SelectItem
                                  key={part.id}
                                  value={part.id}
                                  disabled={part.id !== row.catalogItemId && selectedIds.has(part.id)}
                                >
                                  {part.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {renderPartHelper(selectedPart)}
                        </div>

                        <div className="space-y-1.5">
                          <Label
                            htmlFor={`stock-qty-${row.key}`}
                            className="flex h-[18px] items-center whitespace-nowrap leading-[18px]"
                          >
                            Jumlah Masuk
                          </Label>
                          <Input
                            id={`stock-qty-${row.key}`}
                            type="number"
                            min={1}
                            step={1}
                            inputMode="numeric"
                            value={row.quantity}
                            onChange={(event) => updateRow(row.key, "quantity", event.target.value)}
                            placeholder="0"
                            className="tabular-nums"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label
                            htmlFor={`stock-cost-${row.key}`}
                            className="flex h-[18px] items-center whitespace-nowrap leading-[18px]"
                          >
                            Harga Beli Satuan
                          </Label>
                          <div className="relative">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[var(--text-muted)]">Rp</span>
                            <Input
                              id={`stock-cost-${row.key}`}
                              inputMode="numeric"
                              value={formatCurrencyInput(row.unitCost)}
                              onChange={(event) => {
                                const digits = event.target.value.replace(/[^\d]/g, "");
                                updateRow(row.key, "unitCost", digits ? String(parseCurrencyInput(digits)) : "");
                              }}
                              placeholder="0"
                              className="pl-9 tabular-nums"
                            />
                          </div>
                          <p className="text-[12px] text-[var(--text-muted)]">Opsional — boleh kosong.</p>
                        </div>

                        <div className="space-y-1.5">
                          <p className="flex h-[18px] items-center whitespace-nowrap text-[13px] font-medium leading-[18px]">
                            Subtotal Baris
                          </p>
                          <div className="flex h-10 items-center justify-start whitespace-nowrap rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-left text-[13px] font-semibold tabular-nums">
                            {lineTotal !== null ? formatCurrency(lineTotal) : "—"}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              <div className="flex items-start gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)]" aria-hidden="true">
                  <Info className="h-4 w-4" />
                </span>
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  Harga Modal (HPP) katalog diperbarui otomatis menggunakan rata-rata tertimbang (
                  <em>moving weighted average</em>) untuk setiap baris yang mencantumkan Harga Beli. Baris tanpa
                  Harga Beli tidak mengubah HPP.
                </p>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]"
                >
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {error}
                </p>
              ) : null}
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
            <CardContent className="space-y-3 text-[13px]">
              <div className="space-y-0.5 text-left">
                <p className="text-[12px] text-[var(--text-muted)]">Jumlah jenis item</p>
                <p className="text-left font-medium tabular-nums">{formatNumber(summary.itemCount)}</p>
              </div>
              <div className="space-y-0.5 text-left">
                <p className="text-[12px] text-[var(--text-muted)]">Total qty masuk</p>
                <p className="text-left font-medium tabular-nums">{formatNumber(summary.totalQuantity)}</p>
              </div>
              <div className="space-y-0.5 border-t border-[var(--border)] pt-2.5 text-left">
                <p className="text-[12px] text-[var(--text-muted)]">Total Nilai Pembelian</p>
                <p className="text-left text-[15px] font-semibold tabular-nums">{formatCurrency(summary.totalCost)}</p>
              </div>
              <p className="text-[12px] text-[var(--text-muted)]">
                Total = Σ(qty × harga beli). Baris tanpa Harga Beli dihitung Rp 0 dalam total dan tetap tampil — pada
                subtotal barisnya.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <div className="flex items-start gap-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--warn-soft)] text-[var(--warn)]" aria-hidden="true">
                  <Info className="h-4 w-4" />
                </span>
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  Stok masuk tidak mengubah harga jual. Seluruh baris disimpan atomik: jika satu baris tidak valid,
                  tidak ada stok yang berubah.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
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
