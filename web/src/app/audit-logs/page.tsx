"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, RotateCcw, Search } from "lucide-react";
import type { AuditLogItem } from "@/lib/api/types";
import { useAuditLogOptions, useAuditLogs } from "@/lib/api/queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { AUDIT_MODULES, auditActionLabel, auditModuleLabel, buildAuditDetail } from "@/lib/audit";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { AuditActorCombobox } from "@/components/audit-actor-combobox";
import { AuditLogDetailDialog } from "@/components/audit-log-detail-dialog";
import { RoleBadge } from "@/components/badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDateTime } from "@/lib/utils";

const PAGE_LIMIT = 10;

export default function AuditLogsPage() {
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [actorId, setActorId] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  const { data: options, isLoading: optionsLoading } = useAuditLogOptions();
  const moduleOptions = options?.modules?.length ? options.modules : AUDIT_MODULES;
  const actors = options?.actors ?? [];

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, from, to, actorId, moduleFilter]);

  const params = useMemo(
    () => ({
      q: debouncedSearch.trim() || undefined,
      from: from || undefined,
      to: to || undefined,
      actor_id: actorId ?? undefined,
      module: moduleFilter === "all" ? undefined : moduleFilter,
      page,
      limit: PAGE_LIMIT,
    }),
    [debouncedSearch, from, to, actorId, moduleFilter, page],
  );

  const { data, isLoading, error, refetch } = useAuditLogs(params);

  const hasActiveFilters = Boolean(search.trim() || from || to || actorId || moduleFilter !== "all");

  function resetFilters() {
    setSearch("");
    setFrom("");
    setTo("");
    setActorId(null);
    setModuleFilter("all");
    setPage(1);
  }

  const actorLabel = (log: AuditLogItem) => {
    if (log.actor_name) return log.actor_name;
    if (log.actor_id) return "Pengguna tidak tersedia";
    return "Sistem";
  };

  const columns: DataTableColumn<AuditLogItem>[] = [
    {
      key: "waktu",
      header: "Waktu",
      cell: (log) => (
        <span className="whitespace-nowrap text-[13px] tabular-nums">{formatDateTime(log.created_at)}</span>
      ),
    },
    {
      key: "pengguna",
      header: "Pengguna",
      cell: (log) => (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="max-w-[150px] truncate text-[13px] font-medium">{actorLabel(log)}</span>
          {log.actor_name || log.actor_role ? (
            <RoleBadge roleName={log.actor_role} roleCode={log.actor_role_code} />
          ) : null}
        </div>
      ),
    },
    {
      key: "modul",
      header: "Modul",
      cell: (log) => (
        <Badge variant={log.module === "transactions" ? "info" : "muted"}>
          {auditModuleLabel(log.module, moduleOptions)}
        </Badge>
      ),
    },
    {
      key: "aktivitas",
      header: "Aktivitas",
      cell: (log) => (
        <span className="whitespace-nowrap text-[13px] font-medium">{auditActionLabel(log)}</span>
      ),
    },
    {
      key: "ringkasan",
      header: "Ringkasan",
      cell: (log) => (
        <p
          className="max-w-[320px] truncate text-[13px] text-[var(--text-muted)]"
          title={log.summary || undefined}
        >
          {log.summary || "—"}
        </p>
      ),
    },
    {
      key: "aksi",
      header: "Aksi",
      headerClassName: "text-right",
      className: "text-right",
      cell: (log) => (
        <Button
          variant="table"
          size="sm"
          onClick={() => setSelectedLog(log)}
          aria-label={`Detail aktivitas ${auditActionLabel(log)}`}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Detail
        </Button>
      ),
    },
  ];

  return (
    <div data-testid="audit-logs-page">
      <PageHeader
        title="Log Aktivitas"
        description="Catatan aktivitas pengguna: siapa, kapan, dan apa yang berubah di bengkel Anda."
      />

      <Card className="overflow-hidden [&_th]:px-3 [&_td]:px-3">
        <div className="flex flex-wrap items-end gap-3 border-b border-[var(--border)] px-5 py-4">
          <div className="min-w-[230px] flex-1 space-y-1.5 sm:max-w-[320px]">
            <Label htmlFor="audit-search" className="text-[12px]">
              Cari Aktivitas
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <Input
                id="audit-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari aktivitas, nota, atau item..."
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="audit-from" className="text-[12px]">
              Dari
            </Label>
            <Input
              id="audit-from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              className="tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="audit-to" className="text-[12px]">
              Sampai
            </Label>
            <Input
              id="audit-to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="tabular-nums"
            />
          </div>
          <div className="min-w-[190px] space-y-1.5">
            <Label htmlFor="audit-actor" className="text-[12px]">
              Pengguna
            </Label>
            <AuditActorCombobox
              id="audit-actor"
              value={actorId}
              onChange={setActorId}
              actors={actors}
              loading={optionsLoading}
            />
          </div>
          <div className="min-w-[190px] space-y-1.5">
            <Label htmlFor="audit-module" className="text-[12px]">
              Modul / Kategori
            </Label>
            <Select value={moduleFilter} onValueChange={setModuleFilter}>
              <SelectTrigger id="audit-module" aria-label="Pilih modul atau kategori aktivitas">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Modul</SelectItem>
                {moduleOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {hasActiveFilters ? (
            <Button type="button" variant="ghost" onClick={resetFilters} className="mb-0.5">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Atur Ulang
            </Button>
          ) : null}
        </div>

        <DataTable
          columns={columns}
          data={data?.data ?? []}
          getRowKey={(log) => log.id}
          loading={isLoading}
          error={error ? (error instanceof Error ? error.message : "Gagal memuat log aktivitas.") : null}
          onRetry={() => void refetch()}
          emptyTitle={hasActiveFilters ? "Tidak ada aktivitas yang cocok" : "Belum ada aktivitas tercatat"}
          emptyDescription={
            hasActiveFilters
              ? "Coba ubah rentang tanggal, pengguna, modul, atau kata kunci pencarian."
              : "Aktivitas pengguna akan muncul di sini setelah ada perubahan data di AutoPOS."
          }
          emptyAction={
            hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Tampilkan Semua Aktivitas
              </Button>
            ) : undefined
          }
          page={page}
          totalPages={data?.meta.total_pages}
          total={data?.meta.total}
          limit={PAGE_LIMIT}
          onPageChange={setPage}
          footerNote="Log aktivitas hanya dapat dilihat dan tidak dapat diubah"
          testId="audit-logs-table"
          mobileCard={(log) => {
            const detail = buildAuditDetail(log);
            return (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium">{auditActionLabel(log)}</p>
                    <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">{formatDateTime(log.created_at)}</p>
                  </div>
                  <Badge variant={log.module === "transactions" ? "info" : "muted"} className="shrink-0">
                    {auditModuleLabel(log.module, moduleOptions)}
                  </Badge>
                </div>
                <p className="text-[13px] text-[var(--text-muted)]">
                  {log.summary || (detail.changes.length > 0 ? `${detail.changes.length} perubahan tercatat` : "—")}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                  <span>{actorLabel(log)}</span>
                  {log.actor_name || log.actor_role ? (
                    <RoleBadge roleName={log.actor_role} roleCode={log.actor_role_code} />
                  ) : null}
                </div>
                <div>
                  <Button variant="table" size="sm" onClick={() => setSelectedLog(log)}>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Detail
                  </Button>
                </div>
              </div>
            );
          }}
        />
      </Card>

      <AuditLogDetailDialog
        open={selectedLog !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
        log={selectedLog}
      />
    </div>
  );
}
