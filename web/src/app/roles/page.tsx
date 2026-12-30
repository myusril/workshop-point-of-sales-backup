"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Lock, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useRoles } from "@/lib/api/queries";
import { api, ApiError } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { formatAccountCount } from "@/lib/role-utils";
import type { RoleDto } from "@/lib/api/types";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { RowActionsMenu, type RowActionEntry } from "@/components/row-actions-menu";
import { RoleDialog } from "@/components/roles/role-dialog";
import { RolePermissionsPanel } from "@/components/roles/role-permissions-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type TabValue = "role" | "hak-akses";

export default function RolesPage() {
  const queryClient = useQueryClient();
  const { can } = useAuth();
  const { data: roles = [], isLoading, error, refetch } = useRoles();
  const [tab, setTab] = useState<TabValue>("role");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDto | null>(null);
  const [deletingRole, setDeletingRole] = useState<RoleDto | null>(null);
  const [inUseRole, setInUseRole] = useState<RoleDto | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");

  const canCreate = can("access", "create");
  const canUpdate = can("access", "update");
  const canDelete = can("access", "delete");

  useEffect(() => {
    if (roles.length === 0) return;
    if (!roles.some((role) => role.id === selectedRoleId)) {
      setSelectedRoleId(roles[0].id);
    }
  }, [roles, selectedRoleId]);

  const deleteMutation = useMutation({
    mutationFn: (role: RoleDto) => api.deleteRole(role.id),
    onSuccess: (result, role) => {
      toast.success(`Role ${role.name} berhasil dihapus.`);
      setDeletingRole(null);
      if (selectedRoleId === result.id) {
        const remaining = roles.filter((item) => item.id !== result.id);
        setSelectedRoleId(remaining[0]?.id ?? "");
      }
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
      queryClient.removeQueries({ queryKey: ["role-permissions", result.id] });
    },
    onError: (err, role) => {
      if (err instanceof ApiError && err.code === "ROLE_IN_USE") {
        setDeletingRole(null);
        setInUseRole(role);
        void queryClient.invalidateQueries({ queryKey: ["roles"] });
        return;
      }
      toast.error(err instanceof Error ? err.message : "Gagal menghapus role.");
    },
  });

  function openCreate() {
    setEditingRole(null);
    setDialogOpen(true);
  }

  function openEdit(role: RoleDto) {
    setEditingRole(role);
    setDialogOpen(true);
  }

  function openDelete(role: RoleDto) {
    if (role.is_builtin) return;
    if (role.users_count > 0) {
      setInUseRole(role);
      return;
    }
    setDeletingRole(role);
  }

  function openPermissions(role: RoleDto) {
    setSelectedRoleId(role.id);
    setTab("hak-akses");
  }

  const columns: DataTableColumn<RoleDto>[] = [
    {
      key: "name",
      header: "Nama Role",
      cell: (role) => (
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-medium">
            {role.is_builtin ? (
              <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            ) : null}
            <span>{role.name}</span>
          </p>
          <p className="text-[12px] text-[var(--text-muted)]">
            {role.description ?? <span className="italic">Belum ada deskripsi</span>}
          </p>
        </div>
      ),
    },
    {
      key: "code",
      header: "Kode",
      cell: (role) => (
        <span className="font-mono text-[12.5px] text-[var(--text-muted)]">{role.code}</span>
      ),
    },
    {
      key: "type",
      header: "Jenis",
      cell: (role) => (
        <Badge variant={role.is_builtin ? "outline" : "default"}>
          {role.is_builtin ? "Bawaan" : "Custom"}
        </Badge>
      ),
    },
    {
      key: "users",
      header: "Jumlah Akun",
      cell: (role) => (
        <Badge variant={role.users_count > 0 ? "info" : "muted"}>
          {formatAccountCount(role.users_count)}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      headerClassName: "text-right",
      className: "text-right",
      cell: (role) => {
        if (role.is_builtin) {
          return (
            <div className="flex flex-wrap items-center justify-end gap-1">
              <Button variant="table" size="sm" onClick={() => openPermissions(role)}>
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                Hak Akses
              </Button>
              <span className="inline-flex items-center gap-1 px-2 text-[12px] font-medium text-[var(--text-muted)]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Terkunci
              </span>
            </div>
          );
        }
        const actions: RowActionEntry[] = [
          {
            key: "permissions",
            label: "Hak Akses",
            icon: <KeyRound className="h-4 w-4" aria-hidden="true" />,
            onSelect: () => openPermissions(role),
          },
        ];
        if (canUpdate) {
          actions.push({
            key: "edit",
            label: "Ubah",
            icon: <Pencil className="h-4 w-4" aria-hidden="true" />,
            onSelect: () => openEdit(role),
          });
        }
        if (canDelete) {
          actions.push(
            { type: "separator" },
            {
              key: "delete",
              label: "Hapus",
              icon: <Trash2 className="h-4 w-4" aria-hidden="true" />,
              destructive: true,
              onSelect: () => openDelete(role),
            },
          );
        }
        return <RowActionsMenu actions={actions} />;
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Role & Hak Akses"
        description="Kelola role bawaan dan custom beserta matriks hak akses setiap modul AutoPOS."
        actions={
          canCreate ? (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Role
            </Button>
          ) : null
        }
      />

      <Tabs value={tab} onValueChange={(value) => setTab(value as TabValue)}>
        <TabsList>
          <TabsTrigger value="role">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Role
          </TabsTrigger>
          <TabsTrigger value="hak-akses">
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            Hak Akses
          </TabsTrigger>
        </TabsList>

        <TabsContent value="role">
          <Card className="overflow-hidden">
            <DataTable
              columns={columns}
              data={roles}
              getRowKey={(role) => role.id}
              loading={isLoading}
              error={error ? (error instanceof Error ? error.message : "Gagal memuat role.") : null}
              onRetry={() => void refetch()}
              emptyTitle="Belum ada role"
              emptyDescription="Tambahkan role custom untuk membagi tugas tim bengkel."
              emptyAction={
                canCreate ? (
                  <Button variant="primary" onClick={openCreate}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Tambah Role
                  </Button>
                ) : undefined
              }
              footerNote="Role bawaan (Owner, Admin, Kasir) terkunci dan tidak dapat dihapus. Role custom hanya dapat dihapus bila tidak dipakai akun."
              testId="roles-table"
              mobileCard={(role) => (
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 font-medium">
                        {role.is_builtin ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                        ) : null}
                        <span>{role.name}</span>
                      </p>
                      <p className="font-mono text-[12px] text-[var(--text-muted)]">{role.code}</p>
                    </div>
                    <Badge variant={role.users_count > 0 ? "info" : "muted"}>
                      {formatAccountCount(role.users_count)}
                    </Badge>
                  </div>
                  <p className="text-[12.5px] text-[var(--text-muted)]">
                    {role.description ?? "Belum ada deskripsi"}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={role.is_builtin ? "outline" : "default"}>
                      {role.is_builtin ? "Bawaan" : "Custom"}
                    </Badge>
                    {role.is_builtin ? (
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--text-muted)]">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Terkunci
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button variant="table" size="sm" onClick={() => openPermissions(role)}>
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      Hak Akses
                    </Button>
                    {!role.is_builtin && canUpdate ? (
                      <Button variant="table" size="sm" onClick={() => openEdit(role)}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Ubah
                      </Button>
                    ) : null}
                    {!role.is_builtin && canDelete ? (
                      <Button variant="table-danger" size="sm" onClick={() => openDelete(role)}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Hapus
                      </Button>
                    ) : null}
                  </div>
                </div>
              )}
            />
          </Card>
        </TabsContent>

        <TabsContent value="hak-akses">
          <RolePermissionsPanel
            roles={roles}
            roleId={selectedRoleId}
            onRoleChange={setSelectedRoleId}
          />
        </TabsContent>
      </Tabs>

      <RoleDialog open={dialogOpen} onOpenChange={setDialogOpen} role={editingRole} />

      <ConfirmDialog
        open={deletingRole !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingRole(null);
        }}
        title="Hapus Role"
        description={
          deletingRole
            ? `Role "${deletingRole.name}" akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`
            : ""
        }
        confirmLabel="Hapus Role"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deletingRole) deleteMutation.mutate(deletingRole);
        }}
      />

      <Dialog
        open={inUseRole !== null}
        onOpenChange={(open) => {
          if (!open) setInUseRole(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Role Masih Digunakan</DialogTitle>
            <DialogDescription>
              {inUseRole
                ? `Role "${inUseRole.name}" masih dipakai oleh ${formatAccountCount(inUseRole.users_count)}. Pindahkan akun tersebut ke role lain sebelum menghapus role ini.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 px-5 py-4 text-[13px] text-[var(--text-muted)]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>Role yang masih terhubung dengan akun tidak dapat dihapus.</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="primary" onClick={() => setInUseRole(null)}>
              Mengerti
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
