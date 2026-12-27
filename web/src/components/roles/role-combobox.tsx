"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { useRoles } from "@/lib/api/queries";
import { formatAccountCount, roleKindLabel } from "@/lib/role-utils";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface RoleComboboxProps {
  id?: string;
  value: string | null;
  onChange: (roleId: string) => void;
  disabled?: boolean;
  fallbackLabel?: string;
}

const PLACEHOLDER = "Pilih role";

export function RoleCombobox({ id, value, onChange, disabled = false, fallbackLabel }: RoleComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { data: roles = [], isFetching } = useRoles();

  const selectedRole = useMemo(() => roles.find((role) => role.id === value) ?? null, [roles, value]);

  const filteredRoles = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return roles;
    return roles.filter(
      (role) =>
        role.name.toLowerCase().includes(term) ||
        role.code.toLowerCase().includes(term) ||
        (role.description ?? "").toLowerCase().includes(term),
    );
  }, [roles, search]);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    const timer = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  function select(roleId: string) {
    onChange(roleId);
    setOpen(false);
    setSearch("");
  }

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      const term = search.trim().toLowerCase();
      if (!term) {
        setOpen(false);
        return;
      }
      const first = filteredRoles[0];
      if (first) select(first.id);
      else setOpen(false);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  const triggerLabel = selectedRole?.name ?? (value ? fallbackLabel ?? "Role terpilih" : PLACEHOLDER);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "focus-ring flex h-10 w-full items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3 text-left text-sm text-[var(--text)] hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:bg-[var(--surface-2)] disabled:opacity-70",
          open && "border-[var(--accent)]",
        )}
      >
        <span className={cn("truncate", !value && "text-[var(--text-muted)]")}>{triggerLabel}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
      </button>

      {open ? (
        <div className="absolute z-[60] mt-1 flex w-full flex-col overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] shadow-dialog animate-fade-in">
          <div className="shrink-0 border-b border-[var(--border)] bg-[var(--surface)] p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <Input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Cari role..."
                aria-label="Cari role"
                className="pl-9"
              />
            </div>
          </div>
          <ul id={listboxId} role="listbox" aria-label="Pilihan role" className="max-h-60 overflow-y-auto p-1">
            {filteredRoles.map((role) => (
              <li key={role.id} role="option" aria-selected={value === role.id}>
                <button
                  type="button"
                  onClick={() => select(role.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-[var(--surface-2)] focus-ring"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{role.name}</span>
                    <span className="block truncate text-[12px] text-[var(--text-muted)]">
                      {roleKindLabel(role.is_builtin)} · <span className="font-mono">{role.code}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Badge variant={role.users_count > 0 ? "info" : "muted"}>
                      {formatAccountCount(role.users_count)}
                    </Badge>
                    {value === role.id ? (
                      <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    ) : null}
                  </span>
                </button>
              </li>
            ))}

            {isFetching && roles.length === 0 ? (
              <li className="px-2 py-2 text-[12.5px] text-[var(--text-muted)]">Memuat role…</li>
            ) : null}
            {!isFetching && filteredRoles.length === 0 ? (
              <li className="px-2 py-2 text-[12.5px] text-[var(--text-muted)]">
                {search.trim() ? "Role tidak ditemukan." : "Belum ada role."}
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
