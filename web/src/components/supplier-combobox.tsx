"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { useSuppliers } from "@/lib/api/queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface SupplierComboboxProps {
  id?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}

const NONE_LABEL = "Tanpa Supplier";

export function SupplierCombobox({ id, value, onChange, disabled = false }: SupplierComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 250);

  const { data, isFetching } = useSuppliers(
    {
      active: true,
      search: debouncedSearch.trim() || undefined,
      page: 1,
      limit: 50,
    },
    open,
  );
  const suppliers = useMemo(() => data?.data ?? [], [data]);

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
    if (!value) {
      setSelectedName(null);
      return;
    }
    const found = suppliers.find((supplier) => supplier.id === value);
    if (found) setSelectedName(found.name);
  }, [value, suppliers]);

  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      const term = search.trim().toLowerCase();
      if (!term) {
        setOpen(false);
        return;
      }
      const first = suppliers.find(
        (supplier) =>
          supplier.name.toLowerCase().includes(term) ||
          (supplier.phone ?? "").toLowerCase().includes(term) ||
          (supplier.address ?? "").toLowerCase().includes(term),
      );
      if (first) {
        select(first.id, first.name);
      } else {
        setOpen(false);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  function select(nextValue: string | null, label: string | null) {
    onChange(nextValue);
    setSelectedName(label);
    setOpen(false);
    setSearch("");
  }

  const triggerLabel = value ? selectedName ?? "Supplier terpilih" : NONE_LABEL;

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
        <div className="absolute z-[60] mt-1 w-full overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] shadow-dialog animate-fade-in">
          <div className="border-b border-[var(--border)] p-2">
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
                placeholder="Cari supplier aktif…"
                aria-label="Cari supplier aktif"
                className="pl-9"
              />
            </div>
          </div>
          <ul id={listboxId} role="listbox" aria-label="Pilihan supplier" className="max-h-60 overflow-y-auto p-1">
            <li role="option" aria-selected={value === null}>
              <button
                type="button"
                onClick={() => select(null, null)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-[var(--surface-2)] focus-ring"
              >
                <span>
                  {NONE_LABEL}
                  <span className="block text-[12px] text-[var(--text-muted)]">Tanpa keterkaitan ke master supplier</span>
                </span>
                {value === null ? <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" /> : null}
              </button>
            </li>

            {suppliers.map((supplier) => (
              <li key={supplier.id} role="option" aria-selected={value === supplier.id}>
                <button
                  type="button"
                  onClick={() => select(supplier.id, supplier.name)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-[var(--surface-2)] focus-ring"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{supplier.name}</span>
                    {supplier.phone ? (
                      <span className="block text-[12px] tabular-nums text-[var(--text-muted)]">{supplier.phone}</span>
                    ) : null}
                  </span>
                  {value === supplier.id ? (
                    <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                  ) : null}
                </button>
              </li>
            ))}

            {isFetching && suppliers.length === 0 ? (
              <li className="px-2 py-2 text-[12.5px] text-[var(--text-muted)]">Memuat supplier…</li>
            ) : null}
            {!isFetching && suppliers.length === 0 ? (
              <li className="px-2 py-2 text-[12.5px] text-[var(--text-muted)]">
                {debouncedSearch.trim() ? "Tidak ada supplier aktif yang cocok." : "Belum ada supplier aktif."}
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
