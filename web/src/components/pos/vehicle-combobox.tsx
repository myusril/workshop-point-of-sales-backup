"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { useVehicles } from "@/lib/api/queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { Input } from "@/components/ui/input";
import type { Vehicle } from "@/lib/api/types";
import { cn } from "@/lib/utils";

interface VehicleComboboxProps {
  id?: string;
  customerId: string | null;
  value: Vehicle | null;
  onChange: (vehicle: Vehicle | null) => void;
  disabled?: boolean;
}

const NO_VEHICLE_LABEL = "Tanpa Kendaraan";

export function VehicleCombobox({ id, customerId, value, onChange, disabled = false }: VehicleComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const debouncedSearch = useDebouncedValue(search, 250);

  const { data, isFetching } = useVehicles(
    {
      customer_id: customerId ?? undefined,
      q: debouncedSearch.trim() || undefined,
      page: 1,
      limit: 50,
    },
    open,
  );
  const vehicles = useMemo(() => data?.data ?? [], [data]);
  const totalOptions = 1 + vehicles.length;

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
    setActiveIndex(-1);
  }, [customerId]);

  useEffect(() => {
    setOpen(false);
  }, [customerId]);

  useEffect(() => {
    if (activeIndex < 0) return;
    const option = document.getElementById(`${listboxId}-opt-${activeIndex}`);
    if (option && typeof option.scrollIntoView === "function") {
      option.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, listboxId]);

  function selectVehicle(nextVehicle: Vehicle | null) {
    onChange(nextVehicle);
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
        if (activeIndex === 0) selectVehicle(null);
        else selectVehicle(vehicles[activeIndex - 1]);
        return;
      }
      const term = search.trim().toLowerCase();
      if (!term) {
        setOpen(false);
        return;
      }
      const first = vehicles.find(
        (vehicle) =>
          vehicle.plate_number.toLowerCase().includes(term) ||
          `${vehicle.brand} ${vehicle.model}`.toLowerCase().includes(term),
      );
      if (first) {
        selectVehicle(first);
      } else {
        setOpen(false);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  const triggerLabel = value
    ? `${value.plate_number} · ${value.brand} ${value.model}${value.year ? ` ${value.year}` : ""}`
    : NO_VEHICLE_LABEL;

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
        <span className={cn("truncate", !value && "text-[var(--text-muted)]", value && "font-medium")}>
          {triggerLabel}
        </span>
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
                placeholder="Cari plat nomor, merk, atau model…"
                aria-label="Cari kendaraan"
                aria-activedescendant={activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
                className="pl-9"
              />
            </div>
          </div>
          <ul id={listboxId} role="listbox" aria-label="Pilihan kendaraan" className="max-h-64 overflow-y-auto p-1">
            <li role="presentation">
              <button
                id={`${listboxId}-opt-0`}
                type="button"
                role="option"
                aria-selected={value === null}
                onMouseEnter={() => setActiveIndex(0)}
                onClick={() => selectVehicle(null)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-[var(--surface-2)] focus-ring",
                  activeIndex === 0 && "bg-[var(--surface-2)]",
                )}
              >
                <span>
                  {NO_VEHICLE_LABEL}
                  <span className="block text-[12px] text-[var(--text-muted)]">Transaksi tanpa data kendaraan</span>
                </span>
                {value === null ? <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" /> : null}
              </button>
            </li>

            {vehicles.map((vehicle, index) => {
              const optionIndex = index + 1;
              return (
                <li key={vehicle.id} role="presentation">
                  <button
                    id={`${listboxId}-opt-${optionIndex}`}
                    type="button"
                    role="option"
                    aria-selected={value?.id === vehicle.id}
                    onMouseEnter={() => setActiveIndex(optionIndex)}
                    onClick={() => selectVehicle(vehicle)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-[var(--surface-2)] focus-ring",
                      activeIndex === optionIndex && "bg-[var(--surface-2)]",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="inline-flex rounded-[6px] border border-[var(--plate-border)] bg-[var(--plate-bg)] px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-[0.04em] text-[var(--plate-text)]">
                        {vehicle.plate_number}
                      </span>
                      <span className="mt-1 block truncate text-[12.5px]">
                        {vehicle.brand} {vehicle.model}
                        {vehicle.year ? ` ${vehicle.year}` : ""}
                      </span>
                      <span className="block truncate text-[11.5px] text-[var(--text-muted)]">
                        {vehicle.customer_name ?? "Tanpa pelanggan"}
                        {vehicle.customer_phone ? ` · ${vehicle.customer_phone}` : ""}
                      </span>
                    </span>
                    {value?.id === vehicle.id ? (
                      <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
              );
            })}

            {isFetching && vehicles.length === 0 ? (
              <li className="px-2 py-2 text-[12.5px] text-[var(--text-muted)]">Memuat kendaraan…</li>
            ) : null}
            {!isFetching && vehicles.length === 0 ? (
              <li className="px-2 py-2 text-[12.5px] text-[var(--text-muted)]">
                {customerId
                  ? debouncedSearch.trim()
                    ? "Kendaraan tidak ditemukan untuk pelanggan ini."
                    : "Pelanggan ini belum memiliki kendaraan."
                  : debouncedSearch.trim()
                    ? "Kendaraan tidak ditemukan."
                    : "Belum ada kendaraan terdaftar."}
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
