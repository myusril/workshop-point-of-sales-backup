"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface RowActionItem {
  key?: string;
  label: string;
  icon?: React.ReactNode;
  href?: string;
  onSelect?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  loading?: boolean;
  title?: string;
}

export type RowActionEntry = RowActionItem | { type: "separator" };

interface RowActionsMenuProps {
  actions: RowActionEntry[];
  label?: string;
  className?: string;
}

function isSeparator(entry: RowActionEntry): entry is { type: "separator" } {
  return "type" in entry;
}

function normalizeActions(actions: RowActionEntry[]): RowActionEntry[] {
  const result: RowActionEntry[] = [];
  for (const entry of actions) {
    if (isSeparator(entry)) {
      if (result.length === 0) continue;
      const last = result[result.length - 1];
      if (isSeparator(last)) continue;
    }
    result.push(entry);
  }
  while (result.length > 0 && isSeparator(result[result.length - 1])) {
    result.pop();
  }
  return result;
}

export function RowActionsMenu({ actions, label = "Buka menu aksi", className }: RowActionsMenuProps) {
  const entries = React.useMemo(() => normalizeActions(actions), [actions]);
  const hasItem = entries.some((entry) => !isSeparator(entry));
  if (!hasItem) return null;

  return (
    <div className={cn("flex justify-end", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="table"
            size="icon-sm"
            aria-label={label}
            className="h-8 w-8 rounded-lg p-0"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {entries.map((entry, index) => {
            if (isSeparator(entry)) {
              return <DropdownMenuSeparator key={`separator-${index}`} />;
            }

            const key = entry.key ?? `${entry.label}-${index}`;
            const itemClassName = cn(entry.destructive && "text-[var(--danger)] focus:bg-[var(--danger-soft)] focus:text-[var(--danger)] data-[highlighted]:bg-[var(--danger-soft)] data-[highlighted]:text-[var(--danger)]");
            const content = (
              <>
                {entry.loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : entry.icon ? (
                  entry.icon
                ) : null}
                <span>{entry.label}</span>
              </>
            );

            if (entry.href && !entry.disabled) {
              return (
                <DropdownMenuItem key={key} asChild className={itemClassName} onSelect={entry.onSelect}>
                  <Link href={entry.href}>{content}</Link>
                </DropdownMenuItem>
              );
            }

            return (
              <DropdownMenuItem
                key={key}
                className={itemClassName}
                disabled={entry.disabled || entry.loading}
                title={entry.title}
                onSelect={() => {
                  if (entry.disabled || entry.loading) return;
                  entry.onSelect?.();
                }}
              >
                {content}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
