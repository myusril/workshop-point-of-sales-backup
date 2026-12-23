"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, X } from "lucide-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api/client";
import type { Category, CategoryType } from "@/lib/api/types";

interface CategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
}

const TYPE_LABEL: Record<CategoryType, string> = {
  service: "Jasa",
  part: "Sparepart",
  both: "Jasa & Sparepart",
};

export function CategoryDialog({ open, onOpenChange, categories }: CategoryDialogProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [type, setType] = useState<CategoryType>("service");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setType("service");
    setEditingId(null);
    setError(null);
  }, [open]);

  const createMutation = useMutation({
    mutationFn: () => {
      if (!name.trim()) throw new Error("Nama kategori wajib diisi.");
      return api.createCategory({ name, type, sort_order: categories.length + 1 });
    },
    onSuccess: () => {
      toast.success("Kategori berhasil ditambahkan.");
      setName("");
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Gagal menambah kategori."),
  });

  const updateMutation = useMutation({
    mutationFn: (id: string) => {
      if (!editingName.trim()) throw new Error("Nama kategori wajib diisi.");
      return api.updateCategory(id, { name: editingName });
    },
    onSuccess: () => {
      toast.success("Nama kategori diperbarui.");
      setEditingId(null);
      setEditingName("");
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Gagal mengubah kategori."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Kelola Kategori</DialogTitle>
          <DialogDescription>Tambah atau ubah nama kategori jasa & sparepart.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 px-5 py-5">
          <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {categories.length === 0 ? (
              <p className="text-[13px] text-[var(--text-muted)]">Belum ada kategori.</p>
            ) : (
              categories.map((category) => (
                <div
                  key={category.id}
                  className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] px-3 py-2"
                >
                  {editingId === category.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <Input
                        value={editingName}
                        onChange={(event) => setEditingName(event.target.value)}
                        aria-label={`Nama baru kategori ${category.name}`}
                        className="h-8"
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => updateMutation.mutate(category.id)}
                        aria-label="Simpan nama kategori"
                        loading={updateMutation.isPending}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setEditingId(null)}
                        aria-label="Batal ubah kategori"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="text-[13.5px] font-medium">{category.name}</p>
                        <p className="text-[11.5px] text-[var(--text-muted)]">{TYPE_LABEL[category.type]}</p>
                      </div>
                      <Button
                        variant="table"
                        size="sm"
                        onClick={() => {
                          setEditingId(category.id);
                          setEditingName(category.name);
                          setError(null);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Ubah
                      </Button>
                    </>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="space-y-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
            <p className="text-[13px] font-medium">Tambah Kategori Baru</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_150px]">
              <div className="space-y-1.5">
                <Label htmlFor="category-name">Nama Kategori</Label>
                <Input
                  id="category-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="contoh: Oli & Cairan"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="category-type">Tipe</Label>
                <Select value={type} onValueChange={(value) => setType(value as CategoryType)}>
                  <SelectTrigger id="category-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="service">Jasa</SelectItem>
                    <SelectItem value="part">Sparepart</SelectItem>
                    <SelectItem value="both">Keduanya</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setError(null);
                createMutation.mutate();
              }}
              loading={createMutation.isPending}
              disabled={!name.trim()}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah Kategori
            </Button>
          </div>

          {error ? (
            <p role="alert" className="rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2 text-[12.5px] text-[var(--danger)]">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Selesai
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
