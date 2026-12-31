"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Lock, RefreshCw, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useRolePermissions } from "@/lib/api/queries";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import {
  PERMISSION_ACTIONS,
  PERMISSION_ACTION_LABELS,
  PERMISSION_MODULE_KEYS,
  emptyPermissionMatrix,
  hasPermission,
  permissionsMatrixForUser,
} from "@/lib/auth/permissions";
import { formatAccountCount } from "@/lib/role-utils";
import type {
  PermissionAction,
  PermissionEntry,
  PermissionMatrix,
  PermissionModuleKey,
  RoleDto,
  RoleModulePermission,
} from "@/lib/api/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface RolePermissionsPanelProps {
  roles: RoleDto[];
  roleId: string;
  onRoleChange: (roleId: string) => void;
}

function matrixFromModules(modules: RoleModulePermission[]): PermissionMatrix {
  const matrix = emptyPermissionMatrix();
  for (const item of modules) {
    if (!PERMISSION_MODULE_KEYS.includes(item.module)) continue;
    matrix[item.module] = { ...item.permissions };
    if (item.module === "audit_logs") {
      matrix.audit_logs = { view: item.permissions.view, create: false, update: false, delete: false };
    }
  }
  // Dashboard berbagi enforcement dengan modul Laporan Penjualan (reports.view).
  matrix.dashboard = { ...matrix.reports };
  return matrix;
}

function entriesFromMatrix(matrix: PermissionMatrix): PermissionEntry[] {
  return PERMISSION_MODULE_KEYS.map((moduleKey) => ({
    module: moduleKey,
    view: matrix[moduleKey].view,
    create: matrix[moduleKey].create,
    update: matrix[moduleKey].update,
    delete: matrix[moduleKey].delete,
  }));
}

function matricesEqual(a: PermissionMatrix, b: PermissionMatrix): boolean {
  for (const moduleKey of PERMISSION_MODULE_KEYS) {
    for (const action of PERMISSION_ACTIONS) {
      if (a[moduleKey][action] !== b[moduleKey][action]) return false;
    }
  }
  return true;
}

export function RolePermissionsPanel({ roles, roleId, onRoleChange }: RolePermissionsPanelProps) {
  const queryClient = useQueryClient();
  const { user, can, roleCode } = useAuth();
  const { data, isLoading, isFetching, error, refetch } = useRolePermissions(roleId || null, Boolean(roleId));
  const [matrix, setMatrix] = useState<PermissionMatrix>(() => emptyPermissionMatrix());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const serverMatrix = useMemo(
    () => (data ? matrixFromModules(data.modules) : emptyPermissionMatrix()),
    [data],
  );

  useEffect(() => {
    if (!data) return;
    setMatrix(matrixFromModules(data.modules));
    setErrorMessage(null);
  }, [data]);

  const dirty = Boolean(data) && !matricesEqual(matrix, serverMatrix);
  const selectedRole = data?.role ?? roles.find((role) => role.id === roleId) ?? null;
  const isOwnerRole = selectedRole?.code === "owner";
  const isSelfRole = Boolean(
    selectedRole && (selectedRole.id === user?.role_id || selectedRole.code === roleCode),
  );
  const selfLocked = isSelfRole && roleCode !== "owner" && !isOwnerRole;
  const canEdit = Boolean(can("access", "update")) && !isOwnerRole && !selfLocked;
  const actorMatrix = permissionsMatrixForUser(user);

  const readonlyReason = !can("access", "update")
    ? "Peran Anda hanya dapat melihat matriks hak akses."
    : isOwnerRole
      ? "Owner selalu memiliki akses penuh ke seluruh modul. Matriks Hak Akses Owner tidak dapat diubah."
      : selfLocked
        ? "Anda tidak dapat mengubah hak akses peran Anda sendiri."
        : null;

  const mutation = useMutation({
    mutationFn: () => {
      if (!selectedRole) throw new Error("Role belum dipilih.");
      return api.updateRolePermissions(selectedRole.id, { permissions: entriesFromMatrix(matrix) });
    },
    onSuccess: (result) => {
      toast.success(`Hak akses role ${result.role.name} berhasil disimpan.`);
      queryClient.setQueryData(["role-permissions", result.role.id], result);
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
      void queryClient.invalidateQueries({ queryKey: ["role-permissions", result.role.id] });
      setErrorMessage(null);
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : "Gagal menyimpan hak akses role.";
      setErrorMessage(message);
      toast.error(message);
    },
  });

  function toggle(moduleKey: PermissionModuleKey, action: PermissionAction, checked: boolean) {
    setErrorMessage(null);
    setMatrix((prev) => {
      const next = {
        ...prev,
        [moduleKey]: { ...prev[moduleKey], [action]: checked },
      };
      if (moduleKey === "reports") {
        next.dashboard = { ...next.reports };
      }
      return next;
    });
  }

  const selectedOptionLabel = selectedRole?.name ?? roles.find((role) => role.id === roleId)?.name ?? "";

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
        <div className="w-full space-y-1.5 sm:w-[260px]">
          <Label htmlFor="permission-role">Pilih Role</Label>
          <Select value={roleId || undefined} onValueChange={onRoleChange}>
            <SelectTrigger id="permission-role" aria-label="Pilih role untuk hak akses">
              <SelectValue placeholder={selectedOptionLabel || "Pilih role"} />
            </SelectTrigger>
            <SelectContent>
              {roles.map((role) => (
                <SelectItem key={role.id} value={role.id}>
                  {role.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selectedRole ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={selectedRole.is_builtin ? "outline" : "default"}>
              {selectedRole.is_builtin ? <Lock className="h-3 w-3" aria-hidden="true" /> : null}
              {selectedRole.is_builtin ? "Role bawaan" : "Role custom"}
            </Badge>
            <Badge variant={selectedRole.users_count > 0 ? "info" : "muted"}>
              {formatAccountCount(selectedRole.users_count)}
            </Badge>
          </div>
        ) : null}
      </div>

      {readonlyReason ? (
        <div className="flex items-start gap-2 border-b border-[var(--border)] bg-[var(--surface-2)] px-5 py-3 text-[12.5px] text-[var(--text-muted)]">
          {isOwnerRole ? (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          ) : (
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <p>{readonlyReason}</p>
        </div>
      ) : null}

      {error ? (
        <div className="px-5 py-8">
          <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-5 text-center">
            <CircleAlert className="h-5 w-5 text-[var(--danger)]" aria-hidden="true" />
            <p className="text-[13px] text-[var(--danger)]">
              {error instanceof Error ? error.message : "Gagal memuat hak akses role."}
            </p>
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Coba lagi
            </Button>
          </div>
        </div>
      ) : isLoading ? (
        <div className="divide-y divide-[var(--border)]" aria-busy="true" aria-label="Memuat hak akses">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="flex items-center gap-4 px-5 py-3.5">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="ml-auto h-4 w-12" />
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </div>
      ) : data ? (
        <>
          <div className="overflow-x-auto">
            <Table data-testid="role-permissions-table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Modul</TableHead>
                  {PERMISSION_ACTIONS.map((action) => (
                    <TableHead key={action} className="w-[92px] text-center">
                      {PERMISSION_ACTION_LABELS[action]}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.modules
                  .filter((item) => item.module !== "dashboard")
                  .map((item) => {
                  const rowLocked = item.locked || !canEdit;
                  return (
                    <TableRow key={item.module}>
                      <TableCell>
                        <div>
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            {item.label}
                            {item.locked && !isOwnerRole ? (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                            ) : null}
                          </span>
                          {item.module === "access" && !isOwnerRole ? (
                            <span className="block text-[12px] text-[var(--text-muted)]">
                              {item.locked
                                ? "Terkunci permanen — hanya role Admin yang dapat diberi akses Hak Akses."
                                : "Satu-satunya role non-Owner yang dapat diberi akses Hak Akses."}
                            </span>
                          ) : null}
                          {item.module === "reports" ? (
                            <span className="block text-[12px] text-[var(--text-muted)]">
                              Mengatur akses Dashboard dan Laporan Penjualan.
                            </span>
                          ) : null}
                          {item.module === "audit_logs" ? (
                            <span className="block text-[12px] text-[var(--text-muted)]">
                              Hanya membutuhkan akses lihat; log aktivitas tidak dapat diubah.
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      {PERMISSION_ACTIONS.map((action) => {
                        if (item.module === "audit_logs" && action !== "view") {
                          return (
                            <TableCell key={action} className="text-center">
                              <span className="text-[13px] text-[var(--text-muted)]" aria-hidden="true">
                                —
                              </span>
                            </TableCell>
                          );
                        }
                        const actorCanGrant = roleCode === "owner" || hasPermission(actorMatrix, item.module!, action);
                        const disabled = rowLocked || !actorCanGrant;
                        return (
                          <TableCell key={action} className="text-center">
                            <div className="flex justify-center">
                              <Checkbox
                                checked={matrix[item.module!][action]}
                                disabled={disabled}
                                onCheckedChange={(checked) => toggle(item.module!, action, checked === true)}
                                aria-label={`${item.label} ${PERMISSION_ACTION_LABELS[action]}`}
                                className={cn(item.locked && "opacity-60")}
                              />
                            </div>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {errorMessage ? (
            <div className="border-t border-[var(--border)] px-5 py-3">
              <p
                role="alert"
                className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]"
              >
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {errorMessage}
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-4">
            <p className="text-[12px] text-[var(--text-muted)]">
              {dirty
                ? "Ada perubahan yang belum disimpan."
                : "Perubahan matriks berlaku pada permintaan berikutnya tanpa perlu login ulang."}
            </p>
            {canEdit ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!dirty || mutation.isPending}
                  onClick={() => {
                    setMatrix(serverMatrix);
                    setErrorMessage(null);
                  }}
                >
                  Atur Ulang
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  loading={mutation.isPending || isFetching}
                  disabled={!dirty || mutation.isPending}
                  onClick={() => mutation.mutate()}
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Simpan Hak Akses
                </Button>
              </div>
            ) : null}
          </div>
        </>
      ) : (
        <div className="px-5 py-8 text-center text-[13px] text-[var(--text-muted)]">
          Pilih role untuk melihat matriks hak akses.
        </div>
      )}
    </Card>
  );
}
