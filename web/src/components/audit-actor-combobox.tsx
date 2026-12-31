"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import type { AuditActorOption } from "@/lib/api/types";
import { RoleBadge } from "@/components/badges";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface AuditActorComboboxProps {
  id?: string;
  value: string | null;
  onChange: (actorId: string | null) => void;
  actors: AuditActorOption[];
  loading?: boolean;
  disabled?: boolean;
}

const ALL_LABEL = "Semua Pengguna";

export function AuditActorCombobox({
  id,
  value,
  onChange,
  actors,
  loading = false,
  disabled = false,
}: AuditActorComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selected = useMemo(() => actors.find((actor) => actor.id === value) ?? null, [actors, value]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return actors;
    return actors.filter(
      (actor) =>
        actor.name.toLowerCase().includes(term) ||
        actor.username.toLowerCase().includes(term) ||
        (actor.role_name ?? "").toLowerCase().includes(term) ||
        (actor.role_code ?? "").toLowerCase().includes(term),
    );
  }, [actors, search]);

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

  function select(actorId: string | null) {
    onChange(actorId);
    setOpen(false);
    setSearch("");
  }

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      const term = search.trim().toLowerCase();
      if (!term) {
        select(null);
        return;
      }
      const first = filtered[0];
      if (first) select(first.id);
      else setOpen(false);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  const triggerLabel = selected ? selected.name : ALL_LABEL;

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
        <div className="absolute z-[60] mt-1 flex w-full min-w-[260px] flex-col overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] shadow-dialog animate-fade-in">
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
                placeholder="Cari pengguna..."
                aria-label="Cari pengguna"
                className="pl-9"
              />
            </div>
          </div>
          <ul id={listboxId} role="listbox" aria-label="Pilihan pengguna" className="max-h-60 overflow-y-auto p-1">
            <li role="option" aria-selected={value === null}>
              <button
                type="button"
                onClick={() => select(null)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-[var(--surface-2)] focus-ring"
              >
                <span>
                  {ALL_LABEL}
                  <span className="block text-[12px] text-[var(--text-muted)]">Tampilkan semua pengguna</span>
                </span>
                {value === null ? <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" /> : null}
              </button>
            </li>

            {filtered.map((actor) => (
              <li key={actor.id} role="option" aria-selected={value === actor.id}>
                <button
                  type="button"
                  onClick={() => select(actor.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-[var(--surface-2)] focus-ring"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{actor.name}</span>
                    <span className="block truncate text-[12px] text-[var(--text-muted)]">@{actor.username}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <RoleBadge roleName={actor.role_name} roleCode={actor.role_code} />
                    {value === actor.id ? (
                      <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    ) : null}
                  </span>
                </button>
              </li>
            ))}

            {loading && actors.length === 0 ? (
              <li className="px-2 py-2 text-[12.5px] text-[var(--text-muted)]">Memuat pengguna…</li>
            ) : null}
            {!loading && filtered.length === 0 ? (
              <li className="px-2 py-2 text-[12.5px] text-[var(--text-muted)]">
                {search.trim() ? "Pengguna tidak ditemukan." : "Belum ada pengguna dengan aktivitas."}
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
