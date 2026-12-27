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
import { RoleCombobox } from "@/components/roles/role-combobox";
import { useRoles } from "@/lib/api/queries";
import { api, apiMode } from "@/lib/api/client";
import type { User } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/auth-context";

interface UserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user?: User | null;
}

interface FormState {
  name: string;
  username: string;
  password: string;
  roleId: string;
  notes: string;
  isActive: boolean;
}

const EMPTY: FormState = {
  name: "",
  username: "",
  password: "",
  roleId: "",
  notes: "",
  isActive: true,
};

export function UserDialog({ open, onOpenChange, user }: UserDialogProps) {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { data: roles = [] } = useRoles(open);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const editing = Boolean(user);
  const isSelf = Boolean(user && currentUser && user.id === currentUser.id);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (user) {
      setForm({
        name: user.name,
        username: user.username,
        password: "",
        roleId: user.role_id ?? "",
        notes: user.notes ?? "",
        isActive: user.is_active,
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, user]);

  useEffect(() => {
    if (!open || roles.length === 0) return;
    setForm((prev) => {
      if (roles.some((role) => role.id === prev.roleId)) return prev;
      if (user) {
        const code = user.role_code ?? (user.role === "owner" ? "owner" : "cashier");
        const match = roles.find((role) => role.code === code) ?? roles[0];
        return { ...prev, roleId: match.id };
      }
      const fallback = roles.find((role) => role.code === "cashier") ?? roles[0];
      return { ...prev, roleId: fallback.id };
    });
  }, [open, roles, user]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Nama pengguna wajib diisi.");
      if (!form.roleId) throw new Error("Peran wajib dipilih.");
      if (!editing) {
        if (!form.username.trim()) throw new Error("Username wajib diisi.");
        if (form.password.length < 8) throw new Error("Kata sandi minimal 8 karakter.");
        return api.createUser({
          name: form.name,
          username: form.username,
          password: form.password,
          role_id: form.roleId,
          ...(apiMode === "mock" ? { notes: form.notes || null } : {}),
        });
      }
      if (!user) throw new Error("Akun tidak ditemukan.");
      if (form.password && form.password.length < 8) {
        throw new Error("Kata sandi minimal 8 karakter.");
      }
      return api.updateUser(user.id, {
        name: form.name,
        role_id: form.roleId,
        is_active: form.isActive,
        ...(apiMode === "mock" ? { notes: form.notes || null } : {}),
        ...(form.password ? { password: form.password } : {}),
      });
    },
    onSuccess: () => {
      toast.success(editing ? "Data akun diperbarui." : "Akun baru berhasil dibuat.");
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
      onOpenChange(false);
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Gagal menyimpan akun."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Ubah Akun" : "Tambah Pengguna"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Perbarui data akun. Kosongkan kata sandi bila tidak ingin meresetnya."
              : "Pilih role bawaan atau custom untuk akses back-office dan mobile POS."}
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
              <Label htmlFor="user-name">Nama Lengkap</Label>
              <Input
                id="user-name"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder="contoh: Siti Rahma"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="user-username">Username</Label>
              <Input
                id="user-username"
                value={form.username}
                onChange={(event) => update("username", event.target.value)}
                placeholder="contoh: siti.kasir"
                disabled={editing}
                className="font-mono text-[13px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="user-role">Peran</Label>
              <RoleCombobox
                id="user-role"
                value={form.roleId || null}
                onChange={(roleId) => update("roleId", roleId)}
                disabled={isSelf}
                fallbackLabel={user?.role_name}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="user-password">
                {editing ? "Reset Kata Sandi" : "Kata Sandi"}{" "}
                {editing ? <span className="font-normal text-[var(--text-muted)]">(opsional)</span> : null}
              </Label>
              <Input
                id="user-password"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={(event) => update("password", event.target.value)}
                placeholder={editing ? "Biarkan kosong bila tetap" : "Minimal 8 karakter"}
              />
            </div>
            {apiMode === "mock" ? (
              <div className="space-y-1.5">
                <Label htmlFor="user-notes">
                  Catatan <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                </Label>
                <Input
                  id="user-notes"
                  value={form.notes}
                  onChange={(event) => update("notes", event.target.value)}
                  placeholder="contoh: Kasir shift pagi"
                />
              </div>
            ) : null}

            {editing ? (
              <label className="flex items-center gap-2 text-[13px] font-medium sm:col-span-2">
                <Checkbox
                  checked={form.isActive}
                  onCheckedChange={(value) => update("isActive", value === true)}
                  disabled={isSelf}
                  aria-label="Akun aktif"
                />
                Akun aktif
                {isSelf ? (
                  <span className="font-normal text-[var(--text-muted)]">· akun sendiri selalu aktif</span>
                ) : null}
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
              {editing ? "Simpan Perubahan" : "Tambah Pengguna"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
