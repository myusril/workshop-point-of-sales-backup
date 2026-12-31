"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Car,
  Check,
  CircleAlert,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { ApiError, api, getReferenceDate } from "@/lib/api/client";
import { useCatalog, useCategories, useCustomer, useInfiniteCatalog, useSettings, useVehicle } from "@/lib/api/queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useAuth } from "@/lib/auth/auth-context";
import { roleHomePath } from "@/lib/auth/rbac";
import type { CatalogItem, PaymentMethod, TransactionDetail, Vehicle } from "@/lib/api/types";
import {
  addCartLine,
  cartItemCount,
  cartSubtotal,
  clampDiscount,
  isStockAvailable,
  quantityInCart,
  removeCartLine,
  setCartQuantity,
  type PosCartLine,
} from "@/lib/pos-cart";
import { cn, formatCurrency, formatDateLong, formatNumber } from "@/lib/utils";
import { calculateRoundingAdjustment, payableAmount } from "@/lib/rounding";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyIllustration } from "@/components/empty-state";
import { CustomerFormDialog } from "@/components/customer-form-dialog";
import { VehicleFormDialog } from "@/components/vehicle-form-dialog";
import { CustomerCombobox } from "@/components/pos/customer-combobox";
import { VehicleCombobox } from "@/components/pos/vehicle-combobox";

type CatalogTypeFilter = "all" | "service" | "part";

const PAYMENT_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "cash", label: "Tunai" },
  { value: "qris", label: "QRIS" },
  { value: "transfer", label: "Transfer" },
  { value: "card", label: "Kartu" },
];

function paymentLabel(method: PaymentMethod): string {
  return PAYMENT_METHODS.find((item) => item.value === method)?.label ?? method;
}

function makeIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID();
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

interface PosWorkspaceProps {
  initialCustomerId?: string | null;
  initialVehicleId?: string | null;
}

export function PosWorkspace({ initialCustomerId = null, initialVehicleId = null }: PosWorkspaceProps) {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const referenceDate = getReferenceDate();

  const [customerId, setCustomerId] = useState<string | null>(initialCustomerId);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const prefillDone = useRef(false);
  const { data: presetVehicle, isError: presetVehicleError } = useVehicle(initialVehicleId);
  const { data: selectedCustomer } = useCustomer(customerId ?? "");

  useEffect(() => {
    if (prefillDone.current) return;
    if (initialVehicleId) {
      if (!presetVehicle && !presetVehicleError) return;
      if (presetVehicle) {
        setVehicle(presetVehicle);
        setCustomerId(presetVehicle.customer_id);
      }
      prefillDone.current = true;
      return;
    }
    prefillDone.current = true;
  }, [initialVehicleId, presetVehicle, presetVehicleError]);

  const [catalogSearch, setCatalogSearch] = useState("");
  const debouncedCatalogSearch = useDebouncedValue(catalogSearch, 250);
  const [typeFilter, setTypeFilter] = useState<CatalogTypeFilter>("all");
  const [categoryId, setCategoryId] = useState<string | null>(null);

  const catalogBaseFilters = useMemo(
    () => ({
      q: debouncedCatalogSearch.trim() || undefined,
      is_active: true,
      category_id: categoryId ?? undefined,
    }),
    [debouncedCatalogSearch, categoryId],
  );
  const catalogQuery = useInfiniteCatalog({
    ...catalogBaseFilters,
    type: typeFilter === "all" ? undefined : typeFilter,
    limit: 24,
  });
  const catalogItems = useMemo(
    () => catalogQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [catalogQuery.data],
  );
  const catalogTotal = catalogQuery.data?.pages[0]?.meta.total ?? 0;
  const categoriesQuery = useCategories();

  const allCountQuery = useCatalog({ ...catalogBaseFilters, page: 1, limit: 1 });
  const serviceCountQuery = useCatalog({ ...catalogBaseFilters, type: "service", page: 1, limit: 1 });
  const partCountQuery = useCatalog({ ...catalogBaseFilters, type: "part", page: 1, limit: 1 });
  const catalogCounts = {
    all: allCountQuery.data?.meta.total ?? 0,
    service: serviceCountQuery.data?.meta.total ?? 0,
    part: partCountQuery.data?.meta.total ?? 0,
  };

  const categories = useMemo(() => {
    const active = (categoriesQuery.data ?? []).filter((category) => category.is_active);
    if (typeFilter === "all") return active;
    return active.filter((category) => category.type === typeFilter || category.type === "both");
  }, [categoriesQuery.data, typeFilter]);

  const [step, setStep] = useState<"cart" | "payment">("cart");
  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [discount, setDiscount] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [odometerInput, setOdometerInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [paid, setPaid] = useState<number | null>(null);
  const [reference, setReference] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const idempotencyRef = useRef(makeIdempotencyKey());

  const backHref = roleHomePath(user?.role ?? "kasir");
  const [clearOpen, setClearOpen] = useState(false);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [successTrx, setSuccessTrx] = useState<TransactionDetail | null>(null);
  const pendingHrefRef = useRef<string | null>(null);
  const backIntentRef = useRef(false);
  const allowNavigationRef = useRef(false);
  const exitingRef = useRef(false);

  const { data: settings } = useSettings();
  const taxRatePercent = settings?.tax_rate_percent ?? 0;
  const roundingConfig = {
    enabled: settings?.cash_rounding_enabled ?? true,
    unit: settings?.cash_rounding_unit ?? 100,
    mode: settings?.cash_rounding_mode ?? "nearest",
  };

  const itemCount = cartItemCount(cart);
  const subtotal = cartSubtotal(cart);
  const discountAmount = clampDiscount(discount ?? 0, subtotal);
  const taxAmount = Math.round(((subtotal - discountAmount) * taxRatePercent) / 100);
  const total = subtotal - discountAmount + taxAmount;
  const roundingAdjustment = calculateRoundingAdjustment(total, paymentMethod, roundingConfig);
  const payableTotal = payableAmount(total, roundingAdjustment);
  const showRounding = paymentMethod === "cash" && roundingConfig.enabled && cart.length > 0;
  const paidAmount = paid ?? 0;
  const changeAmount = paymentMethod === "cash" && paidAmount > payableTotal ? paidAmount - payableTotal : 0;
  const cashInsufficient = paymentMethod === "cash" && paidAmount < payableTotal;
  const showInsufficient = paymentMethod === "cash" && cart.length > 0 && paid !== null && cashInsufficient;

  useEffect(() => {
    setDiscount((current) => {
      if (current === null) return current;
      const clamped = clampDiscount(current, subtotal);
      return clamped === current ? current : clamped;
    });
  }, [subtotal]);

  const suggestions = useMemo(() => {
    const values = new Set<number>();
    if (payableTotal > 0) {
      values.add(payableTotal);
      const rounded50 = Math.ceil(payableTotal / 50000) * 50000;
      const rounded100 = Math.ceil(payableTotal / 100000) * 100000;
      if (rounded50 > payableTotal) values.add(rounded50);
      if (rounded100 > payableTotal) values.add(rounded100);
    }
    return Array.from(values).slice(0, 3);
  }, [payableTotal]);

  const canSubmit = cart.length > 0 && !(paymentMethod === "cash" && cashInsufficient) && !catalogQuery.isPending;
  const hasUnsavedCart = cart.length > 0;

  function resetCheckout() {
    setStep("cart");
    setCart([]);
    setDiscount(null);
    setNotes("");
    setPaid(null);
    setReference("");
    setOdometerInput("");
    setSubmitError(null);
    idempotencyRef.current = makeIdempotencyKey();
  }

  useEffect(() => {
    if (cart.length === 0 && step !== "cart") setStep("cart");
  }, [cart.length, step]);

  useEffect(() => {
    if (!hasUnsavedCart) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedCart]);

  useEffect(() => {
    if (!hasUnsavedCart) {
      allowNavigationRef.current = false;
      backIntentRef.current = false;
      pendingHrefRef.current = null;
      exitingRef.current = false;
      return;
    }
    exitingRef.current = false;
    const sentinelState = { __posLeaveGuard: true };
    window.history.pushState(sentinelState, "", window.location.href);
    const onPopState = () => {
      if (allowNavigationRef.current) return;
      window.history.pushState(sentinelState, "", window.location.href);
      pendingHrefRef.current = null;
      backIntentRef.current = true;
      setLeaveDialogOpen(true);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      const state = window.history.state as { __posLeaveGuard?: boolean } | null;
      if (!exitingRef.current && state?.__posLeaveGuard) {
        window.history.back();
      }
    };
  }, [hasUnsavedCart]);

  function handleGuardedLinkClick(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (!hasUnsavedCart) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    pendingHrefRef.current = href;
    backIntentRef.current = false;
    setLeaveDialogOpen(true);
  }

  function handleLeaveCancel() {
    pendingHrefRef.current = null;
    backIntentRef.current = false;
    setLeaveDialogOpen(false);
  }

  function handleLeaveConfirm() {
    const href = pendingHrefRef.current;
    const backIntent = backIntentRef.current;
    pendingHrefRef.current = null;
    backIntentRef.current = false;
    setLeaveDialogOpen(false);
    allowNavigationRef.current = true;
    exitingRef.current = true;
    if (href) {
      router.replace(href);
      return;
    }
    if (backIntent) {
      if (window.history.length > 2) {
        window.history.go(-2);
      } else {
        router.replace(backHref);
      }
    }
  }

  function handleTypeFilter(value: string) {
    setTypeFilter(value as CatalogTypeFilter);
    setCategoryId(null);
  }

  function handleCustomerChange(nextId: string | null) {
    setCustomerId(nextId);
    setSubmitError(null);
    if (!nextId) {
      setVehicle(null);
      return;
    }
    setVehicle((current) => (current && current.customer_id === nextId ? current : null));
  }

  function handleVehicleChange(nextVehicle: Vehicle | null) {
    setVehicle(nextVehicle);
    setSubmitError(null);
    if (nextVehicle?.customer_id && nextVehicle.customer_id !== customerId) {
      setCustomerId(nextVehicle.customer_id);
    }
    if (!nextVehicle) setOdometerInput("");
  }

  function handleAddItem(item: CatalogItem) {
    if (!isStockAvailable(item)) {
      toast.error(`Stok ${item.name} habis.`);
      return;
    }
    const inCart = quantityInCart(cart, item.id);
    if (item.type === "part" && item.stock_qty !== null && inCart >= item.stock_qty) {
      toast.error(`Stok ${item.name} tidak mencukupi.`);
      return;
    }
    setCart((prev) => addCartLine(prev, item));
    setSubmitError(null);
  }

  function handleSetQuantity(id: string, quantity: number) {
    setCart((prev) => setCartQuantity(prev, id, quantity));
    setSubmitError(null);
  }

  function handleRemoveLine(id: string) {
    setCart((prev) => removeCartLine(prev, id));
    setSubmitError(null);
  }

  function handleClearConfirm() {
    resetCheckout();
    setClearOpen(false);
    toast.info("Keranjang dikosongkan.");
  }

  const mutation = useMutation({
    mutationFn: async () => {
      if (cart.length === 0) {
        throw new Error("Keranjang masih kosong. Tambahkan jasa atau sparepart terlebih dahulu.");
      }
      if (paymentMethod === "cash" && cashInsufficient) {
        throw new Error("Nominal uang diterima kurang dari total tagihan.");
      }
      if (paymentMethod === "cash" && paidAmount < payableTotal) {
        throw new Error("Nominal uang diterima kurang dari total tagihan.");
      }
      const noteParts: string[] = [];
      if (notes.trim()) noteParts.push(notes.trim());
      if (paymentMethod !== "cash" && reference.trim()) noteParts.push(`Ref: ${reference.trim()}`);
      const odometer = vehicle && odometerInput.trim() ? Number(odometerInput) : null;
      return api.createTransaction({
        customer_id: customerId,
        vehicle_id: vehicle?.id ?? null,
        odometer_km: odometer,
        discount_amount: discountAmount,
        payment_method: paymentMethod,
        paid_amount: paymentMethod === "cash" ? paidAmount : total,
        notes: noteParts.length > 0 ? noteParts.join("\n") : null,
        items: cart.map((line) => ({ catalog_item_id: line.catalogItemId, quantity: line.quantity })),
        idempotency_key: idempotencyRef.current,
      });
    },
    onSuccess: (result) => {
      setSubmitError(null);
      resetCheckout();
      setCustomerId(null);
      setVehicle(null);
      setSuccessTrx(result);
      toast.success(`Transaksi ${result.invoice_number} berhasil disimpan.`);
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["customer"] });
      void queryClient.invalidateQueries({ queryKey: ["vehicles"] });
      void queryClient.invalidateQueries({ queryKey: ["vehicle-history"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["transaction", result.id] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["report"] });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === "INSUFFICIENT_STOCK") {
        void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      }
      setSubmitError(err instanceof Error ? err.message : "Gagal menyimpan transaksi.");
    },
  });

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      <header className="flex h-16 flex-none items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={backHref}
            aria-label="Kembali"
            onClick={(event) => handleGuardedLinkClick(event, backHref)}
            className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-[20px] font-semibold leading-6 tracking-[-0.02em]">Kasir</h1>
            <p className="truncate text-[12px] text-[var(--text-muted)]">
              {user?.name ?? "Kasir"} · {formatDateLong(referenceDate)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="secondary" size="sm" className="hidden sm:inline-flex">
            <Link href="/transactions" onClick={(event) => handleGuardedLinkClick(event, "/transactions")}>
              <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
              Riwayat Transaksi
            </Link>
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:grid lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-4 lg:overflow-hidden">
        <section
          aria-label="Katalog jasa dan sparepart"
          className="min-w-0 lg:flex lg:min-h-0 lg:flex-col lg:overflow-hidden"
        >
          <div className="flex-none space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={catalogSearch}
                  onChange={(event) => setCatalogSearch(event.target.value)}
                  placeholder="Cari jasa atau sparepart…"
                  aria-label="Cari item katalog"
                  className="pl-9"
                />
              </div>
              <Select
                value={categoryId ?? "all"}
                onValueChange={(value) => setCategoryId(value === "all" ? null : value)}
              >
                <SelectTrigger aria-label="Filter kategori" className="sm:w-[210px]">
                  <SelectValue placeholder="Semua Kategori" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Kategori</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Tabs value={typeFilter} onValueChange={handleTypeFilter}>
              <TabsList aria-label="Filter jenis item">
                <TabsTrigger value="all">
                  Semua
                  <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{catalogCounts.all}</span>
                </TabsTrigger>
                <TabsTrigger value="service">
                  Jasa Servis
                  <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{catalogCounts.service}</span>
                </TabsTrigger>
                <TabsTrigger value="part">
                  Sparepart
                  <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{catalogCounts.part}</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="mt-3 min-h-0 flex-1 px-1 pt-1.5 pb-2 lg:overflow-y-auto lg:pr-2">
            {catalogQuery.isLoading ? (
              <div
                className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-4"
                aria-busy="true"
                aria-label="Memuat katalog"
              >
                {Array.from({ length: 8 }).map((_, index) => (
                  <Skeleton key={index} className="h-[126px] w-full" />
                ))}
              </div>
            ) : catalogQuery.isError && catalogQuery.data === undefined ? (
              <div
                role="alert"
                className="flex flex-col items-center gap-3 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-8 text-center"
              >
                <EmptyIllustration name="no-access-error" className="w-24" />
                <p className="flex items-start gap-2 text-[13px] text-[var(--danger)]">
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {catalogQuery.error instanceof Error ? catalogQuery.error.message : "Gagal memuat katalog."}
                </p>
                <Button variant="secondary" size="sm" onClick={() => void catalogQuery.refetch()}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Coba Lagi
                </Button>
              </div>
            ) : catalogItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-2)] px-4 py-8 text-center">
                <EmptyIllustration name="empty-data" className="w-24" />
                <p className="mt-2 text-[13px] font-medium">
                  {catalogSearch.trim() ? "Tidak ada item yang cocok" : "Belum ada item katalog aktif"}
                </p>
                <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                  {catalogSearch.trim()
                    ? "Coba kata kunci lain atau reset filter."
                    : "Tambahkan item di halaman Katalog terlebih dahulu."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-4">
                {catalogItems.map((item) => {
                  const qty = quantityInCart(cart, item.id);
                  const outOfStock = !isStockAvailable(item);
                  const atStockLimit =
                    item.type === "part" && item.stock_qty !== null && qty >= item.stock_qty;
                  return (
                    <article
                      key={item.id}
                      className={cn(
                        "flex min-h-[132px] flex-col rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-card transition-[border-color,box-shadow,transform,background] duration-150 hover:-translate-y-px hover:border-[var(--accent)] hover:shadow-card-hover active:scale-[0.995]",
                        qty > 0 && "border-[var(--accent)] shadow-[inset_0_0_0_1px_var(--accent),var(--shadow-card)]",
                        outOfStock &&
                          "cursor-not-allowed opacity-[0.62] hover:translate-y-0 hover:border-[var(--border)] hover:shadow-card",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "text-[10.5px] font-semibold uppercase tracking-[0.04em]",
                            item.type === "service" ? "text-[var(--accent)]" : "text-[var(--text-muted)]",
                          )}
                        >
                          {item.type === "service" ? "Jasa" : "Sparepart"}
                        </span>
                        {item.type === "part" ? (
                          outOfStock ? (
                            <Badge variant="danger">Stok Habis</Badge>
                          ) : item.is_low_stock ? (
                            <Badge variant="warn">Stok Menipis · {item.stock_qty ?? 0}</Badge>
                          ) : (
                            <span className="text-[11px] text-[var(--text-muted)]">Stok {item.stock_qty ?? 0}</span>
                          )
                        ) : item.category_name ? (
                          <span className="truncate text-[11px] text-[var(--text-muted)]">{item.category_name}</span>
                        ) : null}
                      </div>

                      <p className="mt-2 line-clamp-2 flex-1 text-[13.5px] font-semibold leading-5">{item.name}</p>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-bold tabular-nums">
                          {formatCurrency(item.sell_price)}
                        </span>
                        {qty > 0 ? (
                          <div className="flex h-9 items-center overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
                            <button
                              type="button"
                              aria-label={`Kurangi ${item.name}`}
                              disabled={qty <= 1}
                              onClick={() => handleSetQuantity(item.id, qty - 1)}
                              className="focus-ring inline-flex h-9 w-8 items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-2)] disabled:opacity-40"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="min-w-[26px] text-center text-[12.5px] font-bold tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Tambah ${item.name}`}
                              disabled={atStockLimit}
                              onClick={() => handleAddItem(item)}
                              className="focus-ring inline-flex h-9 w-8 items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-2)] disabled:opacity-40"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Tambah ${item.name} ke keranjang`}
                            title={outOfStock ? "Stok Habis" : `Tambah ${item.name}`}
                            disabled={outOfStock}
                            onClick={() => handleAddItem(item)}
                            className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-transparent bg-[var(--accent-soft)] text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] disabled:cursor-not-allowed disabled:bg-[var(--surface-2)] disabled:text-[var(--text-muted)] disabled:opacity-45"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
            {catalogItems.length > 0 ? (
              <div className="mt-3 flex flex-col items-center gap-2">
                <p className="text-[11.5px] text-[var(--text-muted)]">
                  Menampilkan {formatNumber(catalogItems.length)} dari {formatNumber(catalogTotal)} item
                </p>
                {catalogQuery.isFetchNextPageError ? (
                  <>
                    <p role="alert" className="text-[12px] text-[var(--danger)]">
                      {catalogQuery.error instanceof Error
                        ? catalogQuery.error.message
                        : "Gagal memuat halaman katalog berikutnya."}
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={catalogQuery.isFetchingNextPage}
                      onClick={() => void catalogQuery.fetchNextPage()}
                    >
                      {!catalogQuery.isFetchingNextPage ? <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                      Coba Lagi
                    </Button>
                  </>
                ) : catalogQuery.hasNextPage ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={catalogQuery.isFetchingNextPage}
                    onClick={() => void catalogQuery.fetchNextPage()}
                  >
                    {!catalogQuery.isFetchingNextPage ? <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    Muat Lebih Banyak
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        <aside aria-label="Keranjang transaksi" className="mt-4 min-w-0 lg:mt-0 lg:flex lg:min-h-0 lg:flex-col">
          <Card className="flex flex-col overflow-hidden lg:min-h-0 lg:flex-1">
            {step === "cart" ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex flex-none items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Keranjang</h2>
                    <span className="inline-flex h-[22px] items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 text-[11px] font-semibold text-[var(--text-muted)]">
                      {formatNumber(itemCount)} item
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="table-danger"
                    size="sm"
                    disabled={cart.length === 0}
                    onClick={() => setClearOpen(true)}
                    aria-label="Kosongkan keranjang"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Kosongkan
                  </Button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  <div className="space-y-3 border-b border-[var(--border)] px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                        Pelanggan &amp; Kendaraan
                      </p>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="secondary" size="sm" aria-label="Tambah Pelanggan atau Kendaraan">
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            Pelanggan / Kendaraan
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setCustomerDialogOpen(true)}>
                            <UserPlus aria-hidden="true" />
                            Tambah Pelanggan Baru
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={!customerId}
                            onSelect={() => {
                              if (customerId) setVehicleDialogOpen(true);
                            }}
                          >
                            <Car aria-hidden="true" />
                            Tambah Kendaraan Baru
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="pos-customer">Pelanggan</Label>
                      <CustomerCombobox id="pos-customer" value={customerId} onChange={handleCustomerChange} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pos-vehicle">Kendaraan (Plat Nomor)</Label>
                      <VehicleCombobox
                        id="pos-vehicle"
                        customerId={customerId}
                        value={vehicle}
                        onChange={handleVehicleChange}
                      />
                    </div>
                    {!customerId ? (
                      <p className="text-[11.5px] text-[var(--text-muted)]">
                        Boleh cari plat nomor langsung; pelanggan terisi otomatis saat kendaraan dipilih.
                      </p>
                    ) : null}
                    {vehicle ? (
                      <div className="space-y-1">
                        <Label htmlFor="pos-odometer" className="text-[12px] font-normal text-[var(--text-muted)]">
                          KM Saat Servis <span className="font-normal">(opsional)</span>
                        </Label>
                        <Input
                          id="pos-odometer"
                          inputMode="numeric"
                          value={odometerInput}
                          onChange={(event) => setOdometerInput(event.target.value.replace(/[^\d]/g, ""))}
                          placeholder="mis. 68400"
                          className="tabular-nums"
                        />
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-2.5 px-4 py-3">
                    {cart.length === 0 ? (
                      <div className="flex flex-col items-center justify-center px-4 pb-7 pt-6 text-center">
                        <EmptyIllustration name="empty-cart" className="w-28" />
                        <p className="mt-2.5 text-[13px] font-medium">Keranjang masih kosong</p>
                        <p className="mt-1 max-w-[250px] text-[12px] text-[var(--text-muted)]">
                          Pilih jasa atau sparepart dari katalog untuk mulai transaksi.
                        </p>
                      </div>
                    ) : (
                      cart.map((line) => {
                        const atStockLimit =
                          line.itemType === "part" && line.stockQty !== null && line.quantity >= line.stockQty;
                        return (
                          <div
                            key={line.catalogItemId}
                            className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3 transition-colors hover:border-[var(--border-strong)]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[13px] font-semibold leading-5">{line.name}</p>
                                <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                                  {line.itemType === "service" ? "Jasa" : "Sparepart"} · {formatCurrency(line.unitPrice)}
                                </p>
                              </div>
                              <p className="shrink-0 text-[13px] font-semibold tabular-nums">
                                {formatCurrency(line.unitPrice * line.quantity)}
                              </p>
                            </div>
                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <div className="flex h-9 items-center overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
                                <button
                                  type="button"
                                  aria-label={`Kurangi ${line.name}`}
                                  disabled={line.quantity <= 1}
                                  onClick={() => handleSetQuantity(line.catalogItemId, line.quantity - 1)}
                                  className="focus-ring inline-flex h-9 w-8 items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-2)] disabled:opacity-40"
                                >
                                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <span className="min-w-[26px] text-center text-[12.5px] font-bold tabular-nums">
                                  {line.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Tambah ${line.name}`}
                                  disabled={atStockLimit}
                                  onClick={() => handleSetQuantity(line.catalogItemId, line.quantity + 1)}
                                  className="focus-ring inline-flex h-9 w-8 items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-2)] disabled:opacity-40"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                              <Button
                                type="button"
                                variant="table-danger"
                                size="sm"
                                onClick={() => handleRemoveLine(line.catalogItemId)}
                                aria-label={`Hapus ${line.name} dari keranjang`}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Hapus
                              </Button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="flex-none space-y-2.5 border-t border-[var(--border)] px-4 py-3 pb-3.5">
                  <div className="flex items-center justify-between gap-2 text-left">
                    <p className="text-[12.5px] text-[var(--text-muted)]">Subtotal</p>
                    <p className="text-[13px] font-semibold tabular-nums">{formatCurrency(subtotal)}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-left">
                    <p className="text-[13px] font-semibold">Total Tagihan</p>
                    <p className="text-[22px] font-bold leading-tight tracking-[-0.02em] tabular-nums">
                      {formatCurrency(total)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={cart.length === 0}
                    onClick={() => {
                      setSubmitError(null);
                      setStep("payment");
                    }}
                  >
                    Lanjut Bayar
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex flex-none items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setStep("cart")}
                      aria-label="Kembali ke keranjang"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Kembali
                    </Button>
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Pembayaran</h2>
                    <span className="inline-flex h-[22px] items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 text-[11px] font-semibold text-[var(--text-muted)]">
                      {formatNumber(itemCount)} item
                    </span>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  <div className="space-y-3 border-b border-[var(--border)] px-4 py-3">
                    <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold">
                          {selectedCustomer?.name ?? "Tanpa Pelanggan"}
                        </p>
                        <p className="mt-0.5 truncate text-[11.5px] text-[var(--text-muted)]">
                          {vehicle ? (
                            <>
                              <span className="font-mono">{vehicle.plate_number}</span> · {vehicle.brand} {vehicle.model}
                              {vehicle.year ? ` ${vehicle.year}` : ""}
                            </>
                          ) : (
                            "Tanpa Kendaraan"
                          )}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[11.5px] text-[var(--text-muted)]">Total Tagihan</p>
                        <p className="text-[15px] font-bold tabular-nums">{formatCurrency(total)}</p>
                      </div>
                    </div>
                    {discountAmount > 0 || taxAmount > 0 ? (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-left">
                          <p className="text-[12px] text-[var(--text-muted)]">Subtotal</p>
                          <p className="text-[12.5px] font-medium tabular-nums">{formatCurrency(subtotal)}</p>
                        </div>
                        {discountAmount > 0 ? (
                          <div className="flex items-center justify-between gap-2 text-left">
                            <p className="text-[12px] text-[var(--text-muted)]">Diskon</p>
                            <p className="text-[12.5px] font-medium tabular-nums">−{formatCurrency(discountAmount)}</p>
                          </div>
                        ) : null}
                        {taxAmount > 0 ? (
                          <div className="flex items-center justify-between gap-2 text-left">
                            <p className="text-[12px] text-[var(--text-muted)]">Pajak ({taxRatePercent}%)</p>
                            <p className="text-[12.5px] font-medium tabular-nums">{formatCurrency(taxAmount)}</p>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-2.5 border-b border-[var(--border)] px-4 py-3">
                    <div className="space-y-1">
                      <Label htmlFor="pos-discount" className="text-[12px] font-medium text-[var(--text-muted)]">
                        Diskon <span className="font-normal">(opsional)</span>
                      </Label>
                      <CurrencyInput
                        id="pos-discount"
                        aria-label="Diskon nominal rupiah"
                        value={discountAmount > 0 ? discountAmount : null}
                        onValueChange={(value) => setDiscount(value === null ? null : clampDiscount(value, subtotal))}
                        disabled={cart.length === 0}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="pos-notes" className="text-[12px] font-medium text-[var(--text-muted)]">
                        Catatan Pengerjaan <span className="font-normal">(opsional)</span>
                      </Label>
                      <Textarea
                        id="pos-notes"
                        rows={2}
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
                        placeholder="Mis. servis rutin 10.000 km…"
                        className="min-h-[58px]"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5 border-b border-[var(--border)] px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                      Metode Pembayaran
                    </p>
                    <div
                      role="tablist"
                      aria-label="Metode pembayaran"
                      className="grid grid-cols-4 gap-1 rounded-[11px] border border-[var(--border)] bg-[var(--surface-2)] p-[3px]"
                    >
                      {PAYMENT_METHODS.map((method) => {
                        const active = method.value === paymentMethod;
                        return (
                          <button
                            key={method.value}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                              setPaymentMethod(method.value);
                              setSubmitError(null);
                            }}
                            className={cn(
                              "focus-ring h-[38px] rounded-lg px-2 text-[12.5px] font-semibold transition-colors",
                              active
                                ? "bg-[var(--surface)] text-[var(--accent)] shadow-[0_1px_2px_rgba(15,23,42,0.1)]"
                                : "text-[var(--text-muted)] hover:text-[var(--text)]",
                            )}
                          >
                            {method.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {paymentMethod === "cash" ? (
                    <div className="space-y-2.5 border-b border-[var(--border)] px-4 py-3">
                      <div className="space-y-1">
                        <Label htmlFor="pos-paid">Uang Diterima</Label>
                        <CurrencyInput
                          id="pos-paid"
                          aria-label="Uang Diterima"
                          value={paid}
                          onValueChange={(value) => {
                            setPaid(value);
                            setSubmitError(null);
                          }}
                          aria-invalid={showInsufficient || undefined}
                        />
                        {showInsufficient ? (
                          <p role="alert" className="text-[12px] text-[var(--danger)]">
                            Kurang {formatCurrency(payableTotal - paidAmount)}
                          </p>
                        ) : null}
                      </div>
                      {suggestions.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {suggestions.map((value, index) => (
                            <button
                              key={value}
                              type="button"
                              onClick={() => {
                                setPaid(value);
                                setSubmitError(null);
                              }}
                              className="focus-ring h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11.5px] font-semibold tabular-nums text-[var(--text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                            >
                              {index === 0 ? "Uang Pas" : formatCurrency(value)}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {showRounding ? (
                        <>
                          <div className="flex items-center justify-between gap-2 text-left">
                            <p className="text-[12px] text-[var(--text-muted)]">Pembulatan Tunai</p>
                            <p className="text-[12.5px] font-semibold tabular-nums">
                              {roundingAdjustment > 0 ? "+" : roundingAdjustment < 0 ? "−" : ""}
                              {formatCurrency(Math.abs(roundingAdjustment))}
                            </p>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-left">
                            <p className="text-[12px] text-[var(--text-muted)]">Total Bayar Tunai</p>
                            <p className="text-[12.5px] font-semibold tabular-nums">{formatCurrency(payableTotal)}</p>
                          </div>
                        </>
                      ) : null}
                      <div
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-[10px] px-3 py-2.5",
                          showInsufficient ? "bg-[var(--danger-soft)]" : "bg-[var(--accent-soft)]",
                        )}
                      >
                        <span
                          className={cn(
                            "text-[12px] font-semibold",
                            showInsufficient ? "text-[var(--danger)]" : "text-[var(--accent)]",
                          )}
                        >
                          Kembalian
                        </span>
                        <span
                          className={cn(
                            "text-[18px] font-bold leading-none tracking-[-0.01em] tabular-nums",
                            showInsufficient ? "text-[var(--danger)]" : "text-[var(--accent)]",
                          )}
                        >
                          {formatCurrency(changeAmount)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5 border-b border-[var(--border)] px-4 py-3">
                      <Label htmlFor="pos-reference">Referensi Pembayaran</Label>
                      <Input
                        id="pos-reference"
                        value={reference}
                        onChange={(event) => setReference(event.target.value)}
                        placeholder={
                          paymentMethod === "card" ? "4 digit terakhir kartu…" : "Nomor referensi transfer…"
                        }
                      />
                      <p className="text-[12px] text-[var(--text-muted)]">(opsional)</p>
                    </div>
                  )}

                  {submitError ? (
                    <div className="px-4 py-3">
                      <p
                        role="alert"
                        className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]"
                      >
                        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        {submitError}
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="flex-none space-y-2 border-t border-[var(--border)] px-4 py-3 pb-3.5">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    loading={mutation.isPending}
                    disabled={!canSubmit}
                    onClick={() => {
                      setSubmitError(null);
                      mutation.mutate();
                    }}
                  >
                    {!mutation.isPending ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                    Bayar &amp; Simpan
                  </Button>
                  <p className="text-center text-[11.5px] text-[var(--text-muted)]">
                    Nota dicetak setelah pembayaran tersimpan.
                  </p>
                </div>
              </div>
            )}
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title="Kosongkan Keranjang?"
        description="Semua item, diskon, catatan pengerjaan, dan nominal pembayaran akan dihapus."
        confirmLabel="Ya, Kosongkan"
        cancelLabel="Batal"
        variant="danger"
        onConfirm={handleClearConfirm}
      />

      <AlertDialog
        open={leaveDialogOpen}
        onOpenChange={(open) => {
          if (!open) handleLeaveCancel();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tinggalkan Halaman Kasir?</AlertDialogTitle>
            <AlertDialogDescription>
              Keranjang masih berisi {formatNumber(itemCount)} item yang belum disimpan. Yakin ingin keluar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleLeaveCancel}>Tetap di Kasir</AlertDialogCancel>
            <AlertDialogAction variant="danger" onClick={handleLeaveConfirm}>
              Keluar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CustomerFormDialog
        open={customerDialogOpen}
        onOpenChange={setCustomerDialogOpen}
        onSaved={(created) => {
          setCustomerId(created.id);
          setVehicle(created.vehicles[0] ?? null);
        }}
      />
      {customerId ? (
        <VehicleFormDialog
          open={vehicleDialogOpen}
          onOpenChange={setVehicleDialogOpen}
          customerId={customerId}
          onSaved={(created) => setVehicle(created)}
        />
      ) : null}

      <Dialog
        open={successTrx !== null}
        onOpenChange={(open) => {
          if (!open) setSuccessTrx(null);
        }}
      >
        {successTrx ? (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Transaksi Berhasil</DialogTitle>
              <DialogDescription>
                Nota {successTrx.invoice_number} tersimpan dan stok sudah diperbarui.
              </DialogDescription>
            </DialogHeader>
            <div className="px-5 py-4">
              <div className="grid grid-cols-2 gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] p-3 text-[13px]">
                <div className="space-y-0.5 text-left">
                  <p className="text-[12px] text-[var(--text-muted)]">Total Tagihan</p>
                  <p className="font-semibold tabular-nums">{formatCurrency(successTrx.total_amount)}</p>
                </div>
                <div className="space-y-0.5 text-left">
                  <p className="text-[12px] text-[var(--text-muted)]">Metode Pembayaran</p>
                  <p className="font-medium">{paymentLabel(successTrx.payment_method)}</p>
                </div>
                {successTrx.payment_method === "cash" && successTrx.rounding_adjustment !== 0 ? (
                  <>
                    <div className="space-y-0.5 text-left">
                      <p className="text-[12px] text-[var(--text-muted)]">Pembulatan Tunai</p>
                      <p className="font-medium tabular-nums">
                        {successTrx.rounding_adjustment > 0 ? "+" : "−"}
                        {formatCurrency(Math.abs(successTrx.rounding_adjustment))}
                      </p>
                    </div>
                    <div className="space-y-0.5 text-left">
                      <p className="text-[12px] text-[var(--text-muted)]">Total Bayar</p>
                      <p className="font-semibold tabular-nums">
                        {formatCurrency(successTrx.total_amount + successTrx.rounding_adjustment)}
                      </p>
                    </div>
                  </>
                ) : null}
                <div className="space-y-0.5 text-left">
                  <p className="text-[12px] text-[var(--text-muted)]">Dibayar</p>
                  <p className="font-medium tabular-nums">{formatCurrency(successTrx.paid_amount)}</p>
                </div>
                {successTrx.payment_method === "cash" ? (
                  <div className="space-y-0.5 text-left">
                    <p className="text-[12px] text-[var(--text-muted)]">Kembalian</p>
                    <p className="font-medium tabular-nums">{formatCurrency(successTrx.change_amount)}</p>
                  </div>
                ) : null}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setSuccessTrx(null)}>
                Transaksi Baru
              </Button>
              <Button asChild variant="primary">
                <Link href={`/transactions/${successTrx.id}?print=1`}>
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  Cetak Nota
                </Link>
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
