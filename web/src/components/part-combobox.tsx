"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, ChevronDown, RefreshCw, Search } from "lucide-react";
import { useCatalogItem, useInfiniteCatalog } from "@/lib/api/queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { Input } from "@/components/ui/input";
import type { CatalogItem } from "@/lib/api/types";
import { cn, formatNumber } from "@/lib/utils";

interface PartComboboxProps {
  id?: string;
  value: string;
  onChange: (item: CatalogItem | null) => void;
  disabledIds?: Set<string>;
  disabled?: boolean;
}

export function PartCombobox({ id, value, onChange, disabledIds, disabled = false }: PartComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const debouncedSearch = useDebouncedValue(search, 250);

  const params = useMemo(
    () => ({
      type: "part" as const,
      is_active: true,
      q: debouncedSearch.trim() || undefined,
      limit: 20,
    }),
    [debouncedSearch],
  );
  const { data, isFetching, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteCatalog(params, open);
  const parts = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data]);
  const total = data?.pages[0]?.meta.total ?? 0;
  const { data: fetchedSelected } = useCatalogItem(value || null);
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const currentSelected = selected?.id === value ? selected : fetchedSelected ?? null;

  const availableParts = useMemo(
    () => parts.filter((part) => part.id === value || !disabledIds?.has(part.id)),
    [parts, value, disabledIds],
  );
  const totalOptions = availableParts.length;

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
  }, [search, debouncedSearch]);

  useEffect(() => {
    if (activeIndex < 0) return;
    const option = document.getElementById(`${listboxId}-opt-${activeIndex}`);
    if (option && typeof option.scrollIntoView === "function") {
      option.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, listboxId]);

  function selectPart(part: CatalogItem) {
    setSelected(part);
    onChange(part);
    setOpen(false);
    setSearch("");
    setActiveIndex(-1);
  }

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, Math.max(totalOptions - 1, 0)));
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
        selectPart(availableParts[activeIndex]);
        return;
      }
      if (
        availableParts[0] &&
        search.trim() === debouncedSearch.trim() &&
        !isFetching
      ) {
        selectPart(availableParts[0]);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  const triggerLabel = value ? currentSelected?.name ?? "Memuat sparepart…" : "Pilih sparepart…";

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
                placeholder="Cari nama atau SKU sparepart…"
                aria-label="Cari sparepart aktif"
                aria-activedescendant={activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
                className="pl-9"
              />
            </div>
          </div>
          <ul id={listboxId} role="listbox" aria-label="Pilihan sparepart" className="max-h-64 overflow-y-auto p-1">
            {isFetching && parts.length === 0 ? (
              <li className="px-2 py-3 text-center text-[12.5px] text-[var(--text-muted)]">Memuat sparepart…</li>
            ) : availableParts.length === 0 ? (
              <li className="px-2 py-3 text-center text-[12.5px] text-[var(--text-muted)]">
                Tidak ada sparepart yang cocok.
              </li>
            ) : (
              availableParts.map((part, index) => (
                <li key={part.id} role="presentation">
                  <button
                    id={`${listboxId}-opt-${index}`}
                    type="button"
                    role="option"
                    aria-selected={value === part.id}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectPart(part)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-[var(--surface-2)] focus-ring",
                      activeIndex === index && "bg-[var(--surface-2)]",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{part.name}</span>
                      <span className="block text-[12px] text-[var(--text-muted)]">
                        {part.sku ? `${part.sku} · ` : ""}Stok {formatNumber(part.stock_qty ?? 0)} {part.unit}
                      </span>
                    </span>
                    {value === part.id ? (
                      <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
              ))
            )}
          </ul>
          {hasNextPage ? (
            <div className="border-t border-[var(--border)] p-2">
              <button
                type="button"
                onClick={() => void fetchNextPage()}
                disabled={isFetchingNextPage}
                className="focus-ring flex w-full items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[12.5px] font-medium text-[var(--accent)] hover:bg-[var(--surface-2)] disabled:opacity-60"
              >
                {isFetchingNextPage ? <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                Muat Lebih Banyak ({formatNumber(parts.length)}/{formatNumber(total)})
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
