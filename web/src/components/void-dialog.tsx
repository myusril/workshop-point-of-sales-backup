"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, TriangleAlert } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/client";
import type { TransactionStatus } from "@/lib/api/types";
import { formatCurrency } from "@/lib/utils";

interface VoidDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: {
    id: string;
    invoice_number: string;
    total_amount: number;
    status: TransactionStatus;
  } | null;
  onVoided?: () => void;
}

export function VoidDialog({ open, onOpenChange, transaction, onVoided }: VoidDialogProps) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason("");
      setError(null);
    }
  }, [open]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!transaction) throw new Error("Transaksi tidak ditemukan.");
      if (reason.trim().length < 3) throw new Error("Alasan pembatalan minimal 3 karakter.");
      return api.voidTransaction(transaction.id, reason);
    },
    onSuccess: (result) => {
      toast.success(
        `Transaksi ${result.invoice_number} dibatalkan. ${result.restocked_items_count} item sparepart dikembalikan ke stok.`,
      );
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["transaction", result.id] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["report"] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["customer"] });
      void queryClient.invalidateQueries({ queryKey: ["vehicle-history"] });
      onOpenChange(false);
      onVoided?.();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Gagal membatalkan transaksi.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Batalkan Transaksi</DialogTitle>
          <DialogDescription>
            Tindakan ini tidak dapat diurungkan. Stok sparepart pada transaksi akan dikembalikan otomatis.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 px-5 py-5">
          <div className="flex items-start gap-3 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3.5 py-3">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
            <div className="text-[12.5px] text-[var(--danger)]">
              <p className="font-semibold">{transaction?.invoice_number}</p>
              <p>Total transaksi {formatCurrency(transaction?.total_amount)} akan dikeluarkan dari omzet dan laporan laba.</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="void-reason">Alasan Pembatalan</Label>
            <Textarea
              id="void-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="contoh: Salah input jumlah liter oli, dibuatkan nota pengganti"
              rows={3}
              aria-invalid={Boolean(error) || undefined}
            />
            <p className="text-[12px] text-[var(--text-muted)]">Minimal 3 karakter. Alasan tercatat untuk jejak audit.</p>
          </div>

          {error ? (
            <p role="alert" className="flex items-start gap-2 text-[12.5px] text-[var(--danger)]">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            variant="danger"
            loading={mutation.isPending}
            onClick={() => {
              setError(null);
              mutation.mutate();
            }}
          >
            Ya, Batalkan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
