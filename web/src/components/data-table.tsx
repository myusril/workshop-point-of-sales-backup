"use client";

import * as React from "react";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { CircleAlert, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/empty-state";
import { cn } from "@/lib/utils";

export interface DataTableColumn<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  headerClassName?: string;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  getRowKey: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  emptyIcon?: React.ReactNode;
  page?: number;
  totalPages?: number;
  total?: number;
  limit?: number;
  onPageChange?: (page: number) => void;
  mobileCard?: (row: T) => React.ReactNode;
  footerNote?: React.ReactNode;
  rowClassName?: (row: T) => string;
  testId?: string;
}

export function DataTable<T>({
  columns,
  data,
  getRowKey,
  loading = false,
  error = null,
  onRetry,
  emptyTitle,
  emptyDescription,
  emptyAction,
  emptyIcon,
  page,
  totalPages,
  total,
  limit = 20,
  onPageChange,
  mobileCard,
  footerNote,
  rowClassName,
  testId,
}: DataTableProps<T>) {
  const columnDefs = React.useMemo<ColumnDef<T, unknown>[]>(
    () =>
      columns.map((column) => ({
        id: column.key,
        header: () => column.header,
        cell: ({ row }) => column.cell(row.original),
      })),
    [columns],
  );

  const table = useReactTable({
    data,
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => getRowKey(row),
  });

  const columnConfig = React.useMemo(() => {
    const map = new Map<string, DataTableColumn<T>>();
    for (const column of columns) map.set(column.key, column);
    return map;
  }, [columns]);

  if (error) {
    return (
      <div className="px-5 py-8">
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-5 text-center">
          <CircleAlert className="h-5 w-5 text-[var(--danger)]" aria-hidden="true" />
          <p className="text-[13px] text-[var(--danger)]">{error}</p>
          {onRetry ? (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Coba lagi
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="divide-y divide-[var(--border)]" aria-busy="true" aria-label="Memuat data">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 px-5 py-3.5">
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-4 w-1/5" />
            <Skeleton className="h-4 w-1/5" />
            <Skeleton className="ml-auto h-4 w-16" />
          </div>
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
        className={cn(emptyIcon && "gap-2")}
      />
    );
  }

  const currentPage = page ?? 1;
  const pages = totalPages ?? Math.max(1, Math.ceil((total ?? data.length) / limit));
  const start = total !== undefined ? (currentPage - 1) * limit + 1 : 1;
  const end = total !== undefined ? Math.min(total, start + data.length - 1) : data.length;

  return (
    <div data-testid={testId}>
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header) => {
                  const config = columnConfig.get(header.column.id);
                  return (
                    <TableHead
                      key={header.id}
                      className={cn(
                        config?.align === "right" && "text-right",
                        config?.align === "center" && "text-center",
                        config?.headerClassName,
                      )}
                    >
                      {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} className={rowClassName?.(row.original)}>
                {row.getVisibleCells().map((cell) => {
                  const config = columnConfig.get(cell.column.id);
                  return (
                    <TableCell
                      key={cell.id}
                      className={cn(
                        config?.align === "right" && "text-right tabular-nums",
                        config?.align === "center" && "text-center",
                        config?.className,
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="divide-y divide-[var(--border)] md:hidden">
        {table.getRowModel().rows.map((row) => (
          <div key={row.id} className={cn("px-4 py-3.5", rowClassName?.(row.original))}>
            {mobileCard ? (
              mobileCard(row.original)
            ) : (
              <dl className="grid grid-cols-1 gap-1.5">
                {columns.map((column) => (
                  <div key={column.key} className="flex items-start justify-between gap-3 text-[13px]">
                    <dt className="text-[var(--text-muted)]">{column.header}</dt>
                    <dd className="text-right">{column.cell(row.original)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ))}
      </div>

      {(total !== undefined || footerNote || onPageChange) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3 sm:px-5">
          <p className="text-[12px] text-[var(--text-muted)]">
            {total !== undefined
              ? `Menampilkan ${start}–${end} dari ${total} data`
              : footerNote}
          </p>
          {footerNote && total !== undefined ? (
            <p className="text-[12px] text-[var(--text-muted)]">{footerNote}</p>
          ) : null}
          {onPageChange && pages > 1 ? (
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => onPageChange(currentPage - 1)}
              >
                Sebelumnya
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={currentPage >= pages}
                onClick={() => onPageChange(currentPage + 1)}
              >
                Berikutnya
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
