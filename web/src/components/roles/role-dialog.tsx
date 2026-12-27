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
import type { RoleDto } from "@/lib/api/types";

interface RoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role?: RoleDto | null;
}

interface FormState {
  name: string;
  description: string;
}

const EMPTY: FormState = { name: "", description: "" };

export function RoleDialog({ open, onOpenChange, role }: RoleDialogProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const editing = Boolean(role);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (role) {
      setForm({ name: role.name, description: role.description ?? "" });
    } else {
      setForm(EMPTY);
    }
  }, [open, role]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: async () => {
      const name = form.name.trim();
      if (!name) throw new Error("Nama role wajib diisi.");
      if (name.length > 120) throw new Error("Nama role maksimal 120 karakter.");
      const description = form.description.trim();
      if (description.length > 500) throw new Error("Deskripsi role maksimal 500 karakter.");
      const payload = { name, description: description || null };
      if (role) {
        return api.updateRole(role.id, payload);
      }
      return api.createRole(payload);
    },
    onSuccess: (result) => {
      toast.success(editing ? "Data role diperbarui." : "Role custom berhasil ditambahkan.");
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
      void queryClient.invalidateQueries({ queryKey: ["role-permissions", result.id] });
      onOpenChange(false);
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Gagal menyimpan role."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Ubah Role" : "Tambah Role"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Perbarui nama dan deskripsi role custom. Hak akses diatur di tab Hak Akses."
              : "Buat role custom baru. Atur matriks hak aksesnya setelah role tersimpan."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            mutation.mutate();
          }}
        >
          <div className="grid grid-cols-1 gap-4 px-5 py-5">
            <div className="space-y-1.5">
              <Label htmlFor="role-name">Nama Role</Label>
              <Input
                id="role-name"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder="contoh: Kepala Mekanik"
                maxLength={120}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="role-description">
                Deskripsi <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
              </Label>
              <Textarea
                id="role-description"
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                rows={2}
                maxLength={500}
                placeholder="Ringkasan tugas role ini"
              />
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
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={mutation.isPending}>
              {editing ? "Simpan Perubahan" : "Tambah Role"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
