"use client";

import { History } from "lucide-react";
import type { AuditLogItem } from "@/lib/api/types";
import {
  auditActionLabel,
  auditModuleLabel,
  buildAuditDetail,
  sanitizeAuditMetadataForDisplay,
} from "@/lib/audit";
import { RoleBadge } from "@/components/badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/utils";

interface AuditLogDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  log: AuditLogItem | null;
}

export function AuditLogDetailDialog({ open, onOpenChange, log }: AuditLogDetailDialogProps) {
  const detail = log ? buildAuditDetail(log) : { changes: [], details: [] };
  const technical = log ? sanitizeAuditMetadataForDisplay(log.metadata) : null;
  const technicalText = technical ? JSON.stringify(technical, null, 2) : "{}";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="max-w-[760px]">
        <DialogHeader>
          <DialogTitle>{log ? auditActionLabel(log) : "Detail Aktivitas"}</DialogTitle>
          <DialogDescription>
            {log?.summary ?? "Rincian aktivitas pengguna pada sistem."}
          </DialogDescription>
        </DialogHeader>

        {log ? (
          <div className="space-y-5 px-5 py-5">
            <dl className="grid grid-cols-1 gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] p-4 text-[13px] sm:grid-cols-2">
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">Waktu</dt>
                <dd className="mt-0.5 tabular-nums">{formatDateTime(log.created_at)}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">Pengguna</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {log.actor_name ?? (log.actor_id ? "Pengguna tidak tersedia" : "Sistem")}
                  </span>
                  {log.actor_name || log.actor_role ? (
                    <RoleBadge roleName={log.actor_role} roleCode={log.actor_role_code} />
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">Modul</dt>
                <dd className="mt-0.5">
                  <Badge variant={log.module === "transactions" ? "info" : "muted"}>
                    {auditModuleLabel(log.module)}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-muted)]">Aktivitas</dt>
                <dd className="mt-0.5 font-medium">{auditActionLabel(log)}</dd>
              </div>
            </dl>

            {detail.changes.length > 0 ? (
              <section aria-label="Perbandingan perubahan sebelum dan sesudah">
                <h3 className="mb-2 text-[13.5px] font-semibold">Perubahan (Sebelum → Sesudah)</h3>
                <div className="overflow-hidden rounded-[10px] border border-[var(--border)]">
                  <Table data-testid="audit-detail-changes">
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Field</TableHead>
                        <TableHead>Sebelum</TableHead>
                        <TableHead>Sesudah</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.changes.map((row) => (
                        <TableRow key={row.key}>
                          <TableCell className="font-medium">{row.label}</TableCell>
                          <TableCell className="text-[var(--text-muted)]">{row.before}</TableCell>
                          <TableCell className="font-medium">{row.after}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </section>
            ) : null}

            {detail.details.length > 0 ? (
              <section aria-label="Rincian aktivitas">
                <h3 className="mb-2 text-[13.5px] font-semibold">Rincian Aktivitas</h3>
                <div className="overflow-hidden rounded-[10px] border border-[var(--border)]">
                  <Table data-testid="audit-detail-info">
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Field</TableHead>
                        <TableHead>Nilai</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.details.map((row) => (
                        <TableRow key={row.key}>
                          <TableCell className="font-medium">{row.label}</TableCell>
                          <TableCell>{row.value}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </section>
            ) : null}

            {detail.changes.length === 0 && detail.details.length === 0 ? (
              <div className="flex items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-[13px] text-[var(--text-muted)]">
                <History className="h-4 w-4 shrink-0" aria-hidden="true" />
                Aktivitas ini tidak memiliki rincian perubahan tambahan.
              </div>
            ) : null}

            <details className="rounded-[10px] border border-[var(--border)]">
              <summary className="focus-ring cursor-pointer rounded-[10px] px-4 py-3 text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]">
                Detail Teknis
              </summary>
              <div className="border-t border-[var(--border)] px-4 py-3">
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-[8px] bg-[var(--surface-2)] p-3 font-mono text-[11.5px] leading-5 text-[var(--text-muted)]">
                  {technicalText}
                </pre>
              </div>
            </details>
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
