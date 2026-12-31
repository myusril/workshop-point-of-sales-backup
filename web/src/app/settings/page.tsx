"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, Info } from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "@/lib/api/queries";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { ReceiptPaperSize, Settings } from "@/lib/api/types";
import { cn } from "@/lib/utils";

interface SettingsForm {
  workshop_name: string;
  workshop_address: string;
  workshop_phone: string;
  receipt_header: string;
  receipt_footer: string;
  receipt_paper_size: ReceiptPaperSize;
  tax_rate_percent: string;
  cash_rounding_enabled: boolean;
  cash_rounding_unit: "100" | "500" | "1000";
  cash_rounding_mode: "nearest" | "down" | "up";
}

function toForm(settings: Settings): SettingsForm {
  return {
    workshop_name: settings.workshop_name,
    workshop_address: settings.workshop_address,
    workshop_phone: settings.workshop_phone,
    receipt_header: settings.receipt_header,
    receipt_footer: settings.receipt_footer,
    receipt_paper_size: settings.receipt_paper_size ?? "80mm",
    tax_rate_percent: String(settings.tax_rate_percent),
    cash_rounding_enabled: settings.cash_rounding_enabled,
    cash_rounding_unit: String(settings.cash_rounding_unit) as "100" | "500" | "1000",
    cash_rounding_mode: settings.cash_rounding_mode,
  };
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { can } = useAuth();
  const canUpdate = can("settings", "update");
  const { data: settings, isLoading, error, refetch } = useSettings();
  const [form, setForm] = useState<SettingsForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (settings) setForm(toForm(settings));
  }, [settings]);

  function update<K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  const mutation = useMutation({
    mutationFn: async () => {
      if (!form) throw new Error("Pengaturan belum dimuat.");
      if (!form.workshop_name.trim()) throw new Error("Nama bengkel wajib diisi.");
      const tax = Number(form.tax_rate_percent);
      if (!Number.isFinite(tax) || !Number.isInteger(tax) || tax < 0 || tax > 100) {
        throw new Error("Tarif pajak harus bilangan bulat 0–100%.");
      }
      return api.updateSettings({
        workshop_name: form.workshop_name,
        workshop_address: form.workshop_address,
        workshop_phone: form.workshop_phone,
        receipt_header: form.receipt_header,
        receipt_footer: form.receipt_footer,
        receipt_paper_size: form.receipt_paper_size,
        tax_rate_percent: tax,
        cash_rounding_enabled: form.cash_rounding_enabled,
        cash_rounding_unit: Number(form.cash_rounding_unit) as 100 | 500 | 1000,
        cash_rounding_mode: form.cash_rounding_mode,
      });
    },
    onSuccess: (updated) => {
      setForm(toForm(updated));
      setFormError(null);
      toast.success("Pengaturan bengkel tersimpan.");
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["transaction"] });
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : "Gagal menyimpan pengaturan."),
  });

  if (isLoading || !form) {
    return (
      <div>
        <PageHeader title="Pengaturan Bengkel" description="Informasi identitas bengkel, header/footer nota, dan tarif pajak." />
        {error ? (
          <div className="flex flex-col items-center gap-3 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-8 text-center">
            <p className="text-[13px] text-[var(--danger)]">
              {error instanceof Error ? error.message : "Gagal memuat pengaturan."}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              Muat ulang
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Skeleton className="h-96 xl:col-span-2" />
            <Skeleton className="h-64" />
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Pengaturan Bengkel"
        description="Informasi identitas bengkel, header/footer nota, dan tarif pajak."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setFormError(null);
              mutation.mutate();
            }}
          >
            <CardHeader>
              <CardTitle>Identitas Bengkel &amp; Nota</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="set-name">Nama Bengkel</Label>
                  <Input id="set-name" value={form.workshop_name} onChange={(event) => update("workshop_name", event.target.value)} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="set-address">Alamat</Label>
                  <Input id="set-address" value={form.workshop_address} onChange={(event) => update("workshop_address", event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-phone">Telepon</Label>
                  <Input id="set-phone" value={form.workshop_phone} onChange={(event) => update("workshop_phone", event.target.value)} className="tabular-nums" />
                </div>
                <div className="space-y-1.5">
                  <Label>Ambang Stok Menipis</Label>
                  <p className="flex min-h-10 items-center rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-[12.5px] text-[var(--text-muted)]">
                    Diatur per item di Katalog (batas stok minimum)
                  </p>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="set-header">Header Nota</Label>
                  <Input id="set-header" value={form.receipt_header} onChange={(event) => update("receipt_header", event.target.value)} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="set-footer">Footer Nota</Label>
                  <Textarea
                    id="set-footer"
                    value={form.receipt_footer}
                    onChange={(event) => update("receipt_footer", event.target.value)}
                    rows={2}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="set-paper-size">Ukuran Kertas Struk</Label>
                  <Select
                    value={form.receipt_paper_size}
                    onValueChange={(value) => update("receipt_paper_size", value as ReceiptPaperSize)}
                  >
                    <SelectTrigger id="set-paper-size" aria-label="Ukuran Kertas Struk">
                      <SelectValue placeholder="Pilih ukuran kertas struk" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="58mm">58 mm (Struk Kecil)</SelectItem>
                      <SelectItem value="80mm">80 mm (Standar)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Perubahan ukuran kertas tersinkronisasi otomatis antara web dan aplikasi mobile untuk seluruh perangkat bengkel.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-tax">Tarif Pajak (%)</Label>
                  <Input
                    id="set-tax"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={form.tax_rate_percent}
                    onChange={(event) => update("tax_rate_percent", event.target.value.replace(/[^0-9]/g, ""))}
                    className="tabular-nums"
                  />
                  <p className="text-[12px] text-[var(--text-muted)]">Default 0%. Bilangan bulat 0–100. Pajak dihitung dari subtotal setelah diskon.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-currency">Mata Uang</Label>
                  <Input id="set-currency" value="IDR — Rupiah Indonesia" disabled />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-rounding">Pembulatan Tunai</Label>
                  <Select
                    value={form.cash_rounding_enabled ? form.cash_rounding_unit : "off"}
                    onValueChange={(value) => {
                      if (value === "off") {
                        update("cash_rounding_enabled", false);
                      } else {
                        setForm((prev) =>
                          prev
                            ? {
                                ...prev,
                                cash_rounding_enabled: true,
                                cash_rounding_unit: value as "100" | "500" | "1000",
                              }
                            : prev,
                        );
                      }
                    }}
                  >
                    <SelectTrigger id="set-rounding" aria-label="Pembulatan Tunai">
                      <SelectValue placeholder="Pilih pembulatan" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="off">Nonaktif</SelectItem>
                      <SelectItem value="100">Rp100</SelectItem>
                      <SelectItem value="500">Rp500</SelectItem>
                      <SelectItem value="1000">Rp1.000</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[12px] text-[var(--text-muted)]">Hanya berlaku untuk pembayaran tunai. Non-tunai tetap eksak Rp1.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-rounding-mode">Mode Pembulatan</Label>
                  <Select
                    value={form.cash_rounding_mode}
                    onValueChange={(value) =>
                      update("cash_rounding_mode", value as "nearest" | "down" | "up")
                    }
                  >
                    <SelectTrigger id="set-rounding-mode" aria-label="Mode Pembulatan" disabled={!form.cash_rounding_enabled}>
                      <SelectValue placeholder="Pilih mode" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="nearest">Terdekat</SelectItem>
                      <SelectItem value="down">Ke Bawah</SelectItem>
                      <SelectItem value="up">Ke Atas</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[12px] text-[var(--text-muted)]">Terdekat memakai pembulatan setengah ke atas (half-up).</p>
                </div>
              </div>

              {formError ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]"
                >
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {formError}
                </p>
              ) : null}
            </CardContent>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-4">
              {canUpdate ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={mutation.isPending || !settings}
                    onClick={() => {
                      if (settings) setForm(toForm(settings));
                      setFormError(null);
                    }}
                  >
                    Batal
                  </Button>
                  <Button type="submit" variant="primary" loading={mutation.isPending}>
                    {!mutation.isPending ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                    Simpan Pengaturan
                  </Button>
                </>
              ) : (
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  Anda hanya dapat melihat pengaturan bengkel.
                </p>
              )}
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Pratinjau Nota</CardTitle>
            </CardHeader>
            <CardContent>
              <div
                data-testid="settings-receipt-preview"
                data-paper-size={form.receipt_paper_size}
                className={cn(
                  "mx-auto rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-2)] text-center font-mono leading-relaxed",
                  form.receipt_paper_size === "58mm"
                    ? "w-full max-w-[58mm] px-[5mm] py-3 text-[9.5px]"
                    : "w-full max-w-[80mm] px-[4mm] py-4 text-[11px]",
                )}
              >
                <p
                  className={cn(
                    "break-words font-semibold uppercase",
                    form.receipt_paper_size === "58mm" ? "text-[11px]" : "text-[12.5px]",
                  )}
                >
                  {form.workshop_name || "Nama Bengkel"}
                </p>
                <p className="break-words">{form.workshop_address || "Alamat bengkel"}</p>
                <p className="break-words">Telp. {form.workshop_phone || "—"}</p>
                {form.receipt_header ? <p className="mt-1.5 break-words">{form.receipt_header}</p> : null}
                <div className="my-2.5 border-t border-dashed border-[var(--border-strong)]" />
                <p>— Isi transaksi —</p>
                <div className="my-2.5 border-t border-dashed border-[var(--border-strong)]" />
                <p className="break-words">{form.receipt_footer || "Terima kasih."}</p>
              </div>
              <p className="mt-3 text-[12px] text-[var(--text-muted)]">
                Pratinjau ukuran {form.receipt_paper_size === "58mm" ? "58 mm (area cetak efektif ±48 mm)" : "80 mm"}. Perubahan
                identitas bengkel berlaku untuk nota berikutnya.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <div className="flex items-start gap-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text-muted)]" aria-hidden="true">
                  <Info className="h-4 w-4" />
                </span>
                <div className="text-[12.5px] text-[var(--text-muted)]">
                  <p className="font-medium text-[var(--text)]">Nomor Nota</p>
                  <p className="mt-1">
                    Format <span className="font-mono">INV-YYYYMMDD-XXXX</span> dibuat otomatis per hari oleh
                    backend/mock adapter dan tidak diubah manual.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
