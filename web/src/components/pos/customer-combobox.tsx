"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { useCustomer, useCustomers } from "@/lib/api/queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { Input } from "@/components/ui/input";
import { cn, formatPlate, initials } from "@/lib/utils";

interface CustomerComboboxProps {
  id?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}

const NO_CUSTOMER_LABEL = "Tanpa Pelanggan";

export function CustomerCombobox({ id, value, onChange, disabled = false }: CustomerComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const debouncedSearch = useDebouncedValue(search, 250);

  const { data, isFetching } = useCustomers(
    {
      is_active: true,
      q: debouncedSearch.trim() || undefined,
      page: 1,
      limit: 30,
    },
    open,
  );
  const customers = useMemo(() => data?.data ?? [], [data]);
  const { data: selectedCustomer } = useCustomer(value ?? "");
  const totalOptions = 1 + customers.length;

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
    if (!open) {
      setSearch("");
      setActiveIndex(-1);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [search]);

  useEffect(() => {
    if (activeIndex < 0) return;
    const option = document.getElementById(`${listboxId}-opt-${activeIndex}`);
    if (option && typeof option.scrollIntoView === "function") {
      option.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, listboxId]);

  function selectCustomer(nextId: string | null) {
    onChange(nextId);
    setOpen(false);
    setSearch("");
    setActiveIndex(-1);
  }

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, totalOptions - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (activeIndex >= 0 && activeIndex < totalOptions) {
        if (activeIndex === 0) selectCustomer(null);
        else selectCustomer(customers[activeIndex - 1].id);
        return;
      }
      const term = search.trim().toLowerCase();
      if (!term) {
        setOpen(false);
        return;
      }
      const first = customers.find(
        (customer) =>
          customer.name.toLowerCase().includes(term) ||
          (customer.phone ?? "").toLowerCase().includes(term) ||
          customer.vehicles.some((vehicle) => vehicle.plate_number.toLowerCase().includes(term)),
      );
      if (first) {
        selectCustomer(first.id);
      } else {
        setOpen(false);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  const triggerLabel = value ? selectedCustomer?.name ?? "Memuat pelanggan…" : NO_CUSTOMER_LABEL;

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
        <div className="absolute z-[70] mt-1 w-full overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] shadow-dialog animate-fade-in">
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
                placeholder="Cari nama, no. HP, atau plat nomor…"
                aria-label="Cari pelanggan"
                aria-activedescendant={activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
                className="pl-9"
              />
            </div>
          </div>
          <ul id={listboxId} role="listbox" aria-label="Pilihan pelanggan" className="max-h-64 overflow-y-auto p-1">
            <li role="presentation">
              <button
                id={`${listboxId}-opt-0`}
                type="button"
                role="option"
                aria-selected={value === null}
                onMouseEnter={() => setActiveIndex(0)}
                onClick={() => selectCustomer(null)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-[var(--surface-2)] focus-ring",
                  activeIndex === 0 && "bg-[var(--surface-2)]",
                )}
              >
                <span>
                  {NO_CUSTOMER_LABEL}
                  <span className="block text-[12px] text-[var(--text-muted)]">Transaksi tanpa data pelanggan</span>
                </span>
                {value === null ? <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" /> : null}
              </button>
            </li>

            {customers.map((customer, index) => {
              const optionIndex = index + 1;
              return (
                <li key={customer.id} role="presentation">
                  <button
                    id={`${listboxId}-opt-${optionIndex}`}
                    type="button"
                    role="option"
                    aria-selected={value === customer.id}
                    onMouseEnter={() => setActiveIndex(optionIndex)}
                    onClick={() => selectCustomer(customer.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-[var(--surface-2)] focus-ring",
                      activeIndex === optionIndex && "bg-[var(--surface-2)]",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent)]">
                        {initials(customer.name)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{customer.name}</span>
                        <span className="block truncate text-[12px] text-[var(--text-muted)]">
                          {customer.phone ?? "Tanpa no. HP"}
                          {customer.vehicles.length > 0
                            ? ` · ${customer.vehicles.map((vehicle) => formatPlate(vehicle.plate_number)).join(", ")}`
                            : ""}
                        </span>
                      </span>
                    </span>
                    {value === customer.id ? (
                      <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
              );
            })}

            {isFetching && customers.length === 0 ? (
              <li className="px-2 py-2 text-[12.5px] text-[var(--text-muted)]">Memuat pelanggan…</li>
            ) : null}
            {!isFetching && customers.length === 0 ? (
              <li className="px-2 py-2 text-[12.5px] text-[var(--text-muted)]">
                {debouncedSearch.trim() ? "Pelanggan tidak ditemukan." : "Belum ada pelanggan aktif."}
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
