"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Pencil, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useUsers } from "@/lib/api/queries";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { UserDialog } from "@/components/user-dialog";
import { ActiveBadge, RoleBadge } from "@/components/badges";
import { RowActionsMenu, type RowActionEntry } from "@/components/row-actions-menu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { User } from "@/lib/api/types";
import { formatDateTime, initials } from "@/lib/utils";

export default function UsersPage() {
  const queryClient = useQueryClient();
  const { user: currentUser, can } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const { data, isLoading, error, refetch } = useUsers({ page: 1, limit: 50 });

  const toggleMutation = useMutation({
    mutationFn: (user: User) => api.updateUser(user.id, { is_active: !user.is_active }),
    onSuccess: (result) => {
      toast.success(result.is_active ? "Akun diaktifkan kembali." : "Akun dinonaktifkan dan tidak dapat login.");
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Gagal mengubah status akun."),
  });

  const columns: DataTableColumn<User>[] = [
    {
      key: "name",
      header: "Nama",
      cell: (user) => (
        <div className="flex items-center gap-3">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[11.5px] font-semibold text-[var(--text-muted)]">
            {initials(user.name)}
          </span>
          <div>
            <p className="font-medium">{user.name}</p>
            <p className="text-[12px] text-[var(--text-muted)]">{user.notes ?? "—"}</p>
          </div>
        </div>
      ),
    },
    {
      key: "username",
      header: "Username",
      cell: (user) => <span className="font-mono text-[12.5px] text-[var(--text-muted)]">{user.username}</span>,
    },
    {
      key: "role",
      header: "Peran",
      cell: (user) => <RoleBadge role={user.role} roleName={user.role_name} roleCode={user.role_code} />,
    },
    { key: "status", header: "Status", cell: (user) => <ActiveBadge active={user.is_active} /> },
    {
      key: "lastLogin",
      header: "Terakhir Masuk",
      cell: (user) => (
        <span className="whitespace-nowrap text-[13px]">
          {user.last_login_at ? formatDateTime(user.last_login_at) : "Belum pernah"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      headerClassName: "text-right",
      className: "text-right",
      cell: (user) => {
        const isSelf = user.id === currentUser?.id;
        const canUpdate = can("users", "update");
        const actions: RowActionEntry[] = [];
        if (canUpdate) {
          actions.push(
            {
              key: "edit",
              label: "Edit",
              icon: <Pencil className="h-4 w-4" aria-hidden="true" />,
              onSelect: () => {
                setEditing(user);
                setDialogOpen(true);
              },
            },
            { type: "separator" },
          );
        }
        actions.push({
          key: "toggle",
          label: user.is_active ? "Nonaktifkan" : "Aktifkan",
          icon: user.is_active ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          ),
          destructive: user.is_active,
          disabled: isSelf || !canUpdate,
          title: isSelf ? "Akun sendiri tidak dapat dinonaktifkan" : undefined,
          loading: toggleMutation.isPending && toggleMutation.variables?.id === user.id,
          onSelect: () => toggleMutation.mutate(user),
        });
        return <RowActionsMenu actions={actions} />;
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Akun Pengguna"
        description="Kelola pengguna back-office dan kasir sesuai role bawaan maupun role custom."
        actions={
          can("users", "create") ? (
            <Button
              variant="primary"
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Tambah Pengguna
            </Button>
          ) : null
        }
      />

      <Card className="overflow-hidden">
        <DataTable
          columns={columns}
          data={data?.data ?? []}
          getRowKey={(user) => user.id}
          loading={isLoading}
          error={error ? (error instanceof Error ? error.message : "Gagal memuat akun.") : null}
          onRetry={() => void refetch()}
          emptyTitle="Belum ada akun pengguna"
          emptyDescription="Tambahkan akun pengguna dengan role yang sesuai untuk mulai menggunakan AutoPOS."
          footerNote="Akun sendiri tidak dapat dinonaktifkan atau diubah perannya. Hak akses mengikuti matriks role masing-masing."
          testId="users-table"
          mobileCard={(user) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-2)] text-[11.5px] font-semibold text-[var(--text-muted)]">
                    {initials(user.name)}
                  </span>
                  <div>
                    <p className="font-medium">{user.name}</p>
                    <p className="font-mono text-[12px] text-[var(--text-muted)]">{user.username}</p>
                  </div>
                </div>
                <ActiveBadge active={user.is_active} />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--text-muted)]">
                <RoleBadge role={user.role} roleName={user.role_name} roleCode={user.role_code} />
                <span>
                  Terakhir masuk: {user.last_login_at ? formatDateTime(user.last_login_at) : "Belum pernah"}
                </span>
              </div>
              <div className="flex gap-1">
                {can("users", "update") ? (
                  <Button
                    variant="table"
                    size="sm"
                    onClick={() => {
                      setEditing(user);
                      setDialogOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                ) : null}
                <Button
                  variant={user.is_active ? "table-danger" : "table"}
                  size="sm"
                  disabled={user.id === currentUser?.id || !can("users", "update")}
                  onClick={() => toggleMutation.mutate(user)}
                >
                  {user.is_active ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {user.is_active ? "Nonaktifkan" : "Aktifkan"}
                </Button>
              </div>
            </div>
          )}
        />
      </Card>

      <UserDialog open={dialogOpen} onOpenChange={setDialogOpen} user={editing} />
    </div>
  );
}
