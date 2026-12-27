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
import type { Vehicle } from "@/lib/api/types";

interface VehicleFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  vehicle?: Vehicle | null;
  onSaved?: (vehicle: Vehicle) => void;
}

interface FormState {
  plate: string;
  brand: string;
  model: string;
  year: string;
  color: string;
  odometer: string;
  notes: string;
}

const EMPTY: FormState = {
  plate: "",
  brand: "",
  model: "",
  year: "",
  color: "",
  odometer: "",
  notes: "",
};

export function VehicleFormDialog({ open, onOpenChange, customerId, vehicle, onSaved }: VehicleFormDialogProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      vehicle
        ? {
            plate: vehicle.plate_number,
            brand: vehicle.brand,
            model: vehicle.model,
            year: vehicle.year ? String(vehicle.year) : "",
            color: vehicle.color ?? "",
            odometer: vehicle.last_odometer_km !== null ? String(vehicle.last_odometer_km) : "",
            notes: vehicle.notes ?? "",
          }
        : EMPTY,
    );
  }, [open, vehicle]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: async () => {
      if (!form.plate.trim() || !form.brand.trim() || !form.model.trim()) {
        throw new Error("Plat nomor, merk, dan model wajib diisi.");
      }
      const payload = {
        plate_number: form.plate,
        brand: form.brand,
        model: form.model,
        year: form.year ? Number(form.year) : null,
        color: form.color || null,
        last_odometer_km: form.odometer ? Number(form.odometer) : null,
        notes: form.notes || null,
      };
      if (vehicle) return api.updateVehicle(vehicle.id, payload);
      return api.createVehicle({ ...payload, customer_id: customerId });
    },
    onSuccess: (result) => {
      toast.success(vehicle ? "Data kendaraan diperbarui." : "Kendaraan berhasil ditambahkan.");
      void queryClient.invalidateQueries({ queryKey: ["customer", customerId] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      void queryClient.invalidateQueries({ queryKey: ["vehicle-history", result.id] });
      onSaved?.(result);
      onOpenChange(false);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Gagal menyimpan kendaraan.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{vehicle ? "Ubah Kendaraan" : "Tambah Kendaraan"}</DialogTitle>
          <DialogDescription>Plat nomor dinormalisasi otomatis dan harus unik.</DialogDescription>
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
              <Label htmlFor="vehicle-plate">Plat Nomor</Label>
              <Input
                id="vehicle-plate"
                value={form.plate}
                onChange={(event) => update("plate", event.target.value)}
                placeholder="B 1234 ABC"
                className="font-mono uppercase"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vehicle-brand">Merk</Label>
              <Input
                id="vehicle-brand"
                value={form.brand}
                onChange={(event) => update("brand", event.target.value)}
                placeholder="Toyota"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vehicle-model">Model</Label>
              <Input
                id="vehicle-model"
                value={form.model}
                onChange={(event) => update("model", event.target.value)}
                placeholder="Avanza"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="vehicle-year">Tahun</Label>
                <Input
                  id="vehicle-year"
                  type="number"
                  inputMode="numeric"
                  value={form.year}
                  onChange={(event) => update("year", event.target.value)}
                  placeholder="2019"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="vehicle-color">Warna</Label>
                <Input
                  id="vehicle-color"
                  value={form.color}
                  onChange={(event) => update("color", event.target.value)}
                  placeholder="Silver"
                />
              </div>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="vehicle-odo">KM Terakhir</Label>
              <Input
                id="vehicle-odo"
                type="number"
                inputMode="numeric"
                value={form.odometer}
                onChange={(event) => update("odometer", event.target.value)}
                placeholder="68400"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="vehicle-notes">Catatan</Label>
              <Textarea
                id="vehicle-notes"
                value={form.notes}
                onChange={(event) => update("notes", event.target.value)}
                placeholder="Catatan pengerjaan atau kebiasaan servis kendaraan"
                rows={2}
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
              {vehicle ? "Simpan Perubahan" : "Tambah Kendaraan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
