"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/client";
import type { Supplier } from "@/lib/api/types";

interface SupplierDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplier?: Supplier | null;
}

interface FormState {
  name: string;
  phone: string;
  address: string;
  notes: string;
}

const EMPTY: FormState = {
  name: "",
  phone: "",
  address: "",
  notes: "",
};

export function SupplierDialog({ open, onOpenChange, supplier }: SupplierDialogProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const editing = Boolean(supplier);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (supplier) {
      setForm({
        name: supplier.name,
        phone: supplier.phone ?? "",
        address: supplier.address ?? "",
        notes: supplier.notes ?? "",
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, supplier]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: async () => {
      const name = form.name.trim();
      if (!name) throw new Error("Nama supplier wajib diisi.");
      if (name.length > 120) throw new Error("Nama supplier maksimal 120 karakter.");
      if (form.phone.trim().length > 30) throw new Error("No. HP maksimal 30 karakter.");
      const payload = {
        name,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        notes: form.notes.trim() || null,
      };
      if (supplier) {
        return api.updateSupplier(supplier.id, payload);
      }
      return api.createSupplier(payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Data supplier diperbarui." : "Supplier baru berhasil ditambahkan.");
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      onOpenChange(false);
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Gagal menyimpan supplier."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Ubah Supplier" : "Tambah Supplier"}</DialogTitle>
          <DialogDescription>
            Master data supplier untuk nota stok masuk. Nama supplier harus unik.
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
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="supplier-name">Nama Supplier</Label>
              <Input
                id="supplier-name"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder="contoh: PT Sumber Sparepart"
                maxLength={120}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="supplier-phone">
                No. HP <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
              </Label>
              <Input
                id="supplier-phone"
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
                placeholder="contoh: 021-5551234"
                maxLength={30}
                className="tabular-nums"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="supplier-address">
                Alamat <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
              </Label>
              <Textarea
                id="supplier-address"
                value={form.address}
                onChange={(event) => update("address", event.target.value)}
                rows={2}
                placeholder="Alamat gudang atau kantor supplier"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="supplier-notes">
                Catatan <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
              </Label>
              <Textarea
                id="supplier-notes"
                value={form.notes}
                onChange={(event) => update("notes", event.target.value)}
                rows={2}
                placeholder="contoh: Pengiriman rutin setiap Selasa"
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
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={mutation.isPending}>
              {editing ? "Simpan Perubahan" : "Tambah Supplier"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
