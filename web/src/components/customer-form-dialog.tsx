"use client";

import { useEffect, useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/client";
import type { Customer, CustomerDetail } from "@/lib/api/types";

interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer?: Customer | null;
  onSaved?: (customer: CustomerDetail) => void;
}

interface FormState {
  name: string;
  phone: string;
  notes: string;
  withVehicle: boolean;
  plate: string;
  brand: string;
  model: string;
  year: string;
  color: string;
  odometer: string;
}

const EMPTY: FormState = {
  name: "",
  phone: "",
  notes: "",
  withVehicle: false,
  plate: "",
  brand: "",
  model: "",
  year: "",
  color: "",
  odometer: "",
};

export function CustomerFormDialog({ open, onOpenChange, customer, onSaved }: CustomerFormDialogProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (customer) {
      setForm({
        ...EMPTY,
        name: customer.name,
        phone: customer.phone ?? "",
        notes: customer.notes ?? "",
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, customer]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Nama pelanggan wajib diisi.");
      if (customer) {
        return api.updateCustomer(customer.id, {
          name: form.name,
          phone: form.phone || null,
          notes: form.notes || null,
        });
      }
      return api.createCustomer({
        name: form.name,
        phone: form.phone || null,
        notes: form.notes || null,
        initial_vehicle: form.withVehicle
          ? {
              plate_number: form.plate,
              brand: form.brand,
              model: form.model,
              year: form.year ? Number(form.year) : null,
              color: form.color || null,
              last_odometer_km: form.odometer ? Number(form.odometer) : null,
            }
          : undefined,
      });
    },
    onSuccess: (result) => {
      toast.success(customer ? "Data pelanggan diperbarui." : "Pelanggan baru berhasil ditambahkan.");
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["customer", result.id] });
      void queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      onSaved?.(result);
      onOpenChange(false);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Gagal menyimpan pelanggan.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{customer ? "Ubah Pelanggan" : "Tambah Pelanggan"}</DialogTitle>
          <DialogDescription>
            {customer
              ? "Perbarui identitas dan kontak pelanggan."
              : "Isi identitas pelanggan. Kendaraan pertama dapat ditambahkan sekaligus."}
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
              <Label htmlFor="customer-name">Nama Pelanggan</Label>
              <Input
                id="customer-name"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder="contoh: Budi Santoso"
                autoComplete="name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="customer-phone">No. HP</Label>
              <Input
                id="customer-phone"
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
                placeholder="0812-0000-0000"
                inputMode="tel"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="customer-notes">Catatan</Label>
              <Textarea
                id="customer-notes"
                value={form.notes}
                onChange={(event) => update("notes", event.target.value)}
                placeholder="Catatan opsional tentang pelanggan"
                rows={2}
              />
            </div>

            {!customer ? (
              <>
                <div className="sm:col-span-2">
                  <label className="flex items-center gap-2 text-[13px] font-medium">
                    <Checkbox
                      checked={form.withVehicle}
                      onCheckedChange={(value) => update("withVehicle", value === true)}
                      aria-label="Sekaligus tambahkan kendaraan pertama"
                    />
                    Sekaligus tambahkan kendaraan pertama
                  </label>
                </div>
                {form.withVehicle ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="customer-plate">Plat Nomor</Label>
                      <Input
                        id="customer-plate"
                        value={form.plate}
                        onChange={(event) => update("plate", event.target.value)}
                        placeholder="B 1234 ABC"
                        className="font-mono uppercase"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="customer-brand">Merk</Label>
                      <Input
                        id="customer-brand"
                        value={form.brand}
                        onChange={(event) => update("brand", event.target.value)}
                        placeholder="Toyota"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="customer-model">Model</Label>
                      <Input
                        id="customer-model"
                        value={form.model}
                        onChange={(event) => update("model", event.target.value)}
                        placeholder="Avanza"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="customer-year">Tahun</Label>
                        <Input
                          id="customer-year"
                          type="number"
                          inputMode="numeric"
                          value={form.year}
                          onChange={(event) => update("year", event.target.value)}
                          placeholder="2019"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="customer-color">Warna</Label>
                        <Input
                          id="customer-color"
                          value={form.color}
                          onChange={(event) => update("color", event.target.value)}
                          placeholder="Hitam"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="customer-odo">KM Terakhir</Label>
                      <Input
                        id="customer-odo"
                        type="number"
                        inputMode="numeric"
                        value={form.odometer}
                        onChange={(event) => update("odometer", event.target.value)}
                        placeholder="45000"
                      />
                    </div>
                  </>
                ) : null}
              </>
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
              {customer ? "Simpan Perubahan" : "Tambah Pelanggan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
