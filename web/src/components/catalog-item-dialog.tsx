"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/client";
import type { CatalogItem, CatalogItemType, Category } from "@/lib/api/types";
import { formatCurrency, formatCurrencyInput, parseCurrencyInput } from "@/lib/utils";

interface CatalogItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: CatalogItem | null;
  categories: Category[];
}

interface FormState {
  type: CatalogItemType;
  name: string;
  sku: string;
  categoryId: string;
  unit: string;
  sellPrice: string;
  costPrice: string;
  minStock: string;
  description: string;
  isActive: boolean;
}

const EMPTY: FormState = {
  type: "service",
  name: "",
  sku: "",
  categoryId: "none",
  unit: "",
  sellPrice: "",
  costPrice: "",
  minStock: "5",
  description: "",
  isActive: true,
};

export function CatalogItemDialog({ open, onOpenChange, item, categories }: CatalogItemDialogProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const editing = Boolean(item);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (item) {
      setForm({
        type: item.type,
        name: item.name,
        sku: item.sku ?? "",
        categoryId: item.category_id ?? "none",
        unit: item.unit,
        sellPrice: String(item.sell_price),
        costPrice: item.cost_price !== null ? String(item.cost_price) : "",
        minStock: item.min_stock !== null ? String(item.min_stock) : "",
        description: item.description ?? "",
        isActive: item.is_active,
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, item]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: async () => {
      const name = form.name.trim();
      if (!name) throw new Error("Nama item wajib diisi.");
      const sellPrice = parseCurrencyInput(form.sellPrice);
      if (!form.sellPrice.trim() || sellPrice < 0) throw new Error("Harga jual wajib diisi.");
      const isService = form.type === "service";
      const costPrice = isService && form.costPrice.trim() ? parseCurrencyInput(form.costPrice) : null;
      const categoryId = form.categoryId === "none" ? null : form.categoryId;
      const minStock = form.type === "part" && form.minStock.trim() ? Number(form.minStock) : null;
      if (minStock !== null && (!Number.isInteger(minStock) || minStock < 0)) {
        throw new Error("Batas stok menipis harus bilangan bulat ≥ 0.");
      }
      if (item) {
        const patch: Parameters<typeof api.updateCatalogItem>[1] = {
          name,
          sku: form.sku.trim() || null,
          category_id: categoryId,
          unit: form.unit.trim() || (form.type === "service" ? "jasa" : "pcs"),
          sell_price: sellPrice,
          min_stock: minStock,
          description: form.description.trim() || null,
          is_active: form.isActive,
        };
        if (isService) {
          patch.cost_price = costPrice;
        }
        return api.updateCatalogItem(item.id, patch);
      }
      return api.createCatalogItem({
        name,
        sku: form.sku.trim() || null,
        category_id: categoryId,
        type: form.type,
        unit: form.unit.trim() || undefined,
        sell_price: sellPrice,
        ...(isService ? { cost_price: costPrice } : { min_stock: minStock }),
        description: form.description.trim() || null,
        is_active: true,
      });
    },
    onSuccess: () => {
      toast.success(editing ? "Item katalog diperbarui." : "Item katalog berhasil ditambahkan.");
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      onOpenChange(false);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Gagal menyimpan item katalog.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Ubah Item Katalog" : "Tambah Item Katalog"}</DialogTitle>
          <DialogDescription>
            Jasa tidak memiliki stok. Stok awal dan harga modal sparepart dicatat lewat menu Stok Masuk.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            mutation.mutate();
          }}
        >
          <div className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="item-type">Jenis Item</Label>
              <Select
                value={form.type}
                onValueChange={(value) => update("type", value as CatalogItemType)}
                disabled={editing}
              >
                <SelectTrigger id="item-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="service">Jasa</SelectItem>
                  <SelectItem value="part">Sparepart</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-sku">SKU</Label>
              <Input
                id="item-sku"
                value={form.sku}
                onChange={(event) => update("sku", event.target.value)}
                placeholder="contoh: OLI-10W40-1L"
                className="font-mono text-[13px]"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="item-name">Nama Item</Label>
              <Input
                id="item-name"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder={form.type === "service" ? "contoh: Ganti Oli Mesin" : "contoh: Oli Mesin 10W-40 1L"}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-category">Kategori</Label>
              <Select value={form.categoryId} onValueChange={(value) => update("categoryId", value)}>
                <SelectTrigger id="item-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Tanpa kategori</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-unit">Satuan</Label>
              <Input
                id="item-unit"
                value={form.unit}
                onChange={(event) => update("unit", event.target.value)}
                placeholder={form.type === "service" ? "jasa" : "pcs"}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-sell">Harga Jual</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[var(--text-muted)]">Rp</span>
                <Input
                  id="item-sell"
                  inputMode="numeric"
                  value={formatCurrencyInput(form.sellPrice)}
                  onChange={(event) => update("sellPrice", parseCurrencyInput(event.target.value).toString())}
                  placeholder="0"
                  className="pl-9 tabular-nums"
                />
              </div>
            </div>
            {form.type === "service" ? (
              <div className="space-y-1.5">
                <Label htmlFor="item-cost">
                  Harga Modal <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                </Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[var(--text-muted)]">Rp</span>
                  <Input
                    id="item-cost"
                    inputMode="numeric"
                    value={formatCurrencyInput(form.costPrice)}
                    onChange={(event) => update("costPrice", parseCurrencyInput(event.target.value).toString())}
                    placeholder="Kosongkan bila belum diketahui"
                    className="pl-9 tabular-nums"
                  />
                </div>
                <p className="text-[12px] text-[var(--text-muted)]">Dipakai untuk estimasi laba kotor.</p>
              </div>
            ) : null}

            {form.type === "part" ? (
              <>
                {editing ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="item-stock-readonly">Stok Saat Ini</Label>
                      <Input
                        id="item-stock-readonly"
                        value={String(item?.stock_qty ?? 0)}
                        readOnly
                        aria-readonly="true"
                        className="border-[var(--border)] bg-[var(--surface-2)] tabular-nums text-[var(--text-muted)]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="item-cost-readonly">Harga Modal</Label>
                      <Input
                        id="item-cost-readonly"
                        value={item?.cost_price !== null && item?.cost_price !== undefined ? formatCurrency(item.cost_price) : "—"}
                        readOnly
                        aria-readonly="true"
                        className="border-[var(--border)] bg-[var(--surface-2)] tabular-nums text-[var(--text-muted)]"
                      />
                      <p className="text-[12px] text-[var(--text-muted)]">
                        Dihitung otomatis dari rata-rata Stok Masuk.
                      </p>
                    </div>
                  </>
                ) : null}
                <div className="space-y-1.5">
                  <Label htmlFor="item-min-stock">Batas Stok Menipis</Label>
                  <Input
                    id="item-min-stock"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={form.minStock}
                    onChange={(event) => update("minStock", event.target.value)}
                    placeholder="contoh: 5"
                    className="tabular-nums"
                  />
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Opsional. Tandai menipis bila stok ≤ nilai ini.
                  </p>
                </div>
                {!editing ? (
                  <div className="space-y-1.5 sm:col-span-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3 text-[12.5px] text-[var(--text-muted)]">
                    Stok awal <span className="font-medium text-[var(--text)]">0</span> dan Harga Modal kosong. Stok awal dan
                    harga modal sparepart dicatat lewat menu{" "}
                    <Link href="/stock-in/new" className="font-medium text-[var(--accent)] hover:underline">
                      Stok Masuk
                    </Link>
                    .
                  </div>
                ) : null}
              </>
            ) : null}

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="item-description">Deskripsi</Label>
              <Textarea
                id="item-description"
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                rows={2}
                placeholder="Deskripsi singkat item (opsional)"
              />
            </div>

            {editing ? (
              <label className="flex items-center gap-2 text-[13px] font-medium sm:col-span-2">
                <Checkbox
                  checked={form.isActive}
                  onCheckedChange={(value) => update("isActive", value === true)}
                  aria-label="Item aktif"
                />
                Item aktif (tampil di pilihan transaksi)
              </label>
            ) : null}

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
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={mutation.isPending}>
              {editing ? "Simpan Perubahan" : "Tambah Item"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
