import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CircleAlert,
  History,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { fonts } from "../theme/tokens";
import { useAuth } from "../auth/AuthContext";
import {
  queryKeys,
  useCatalogItems,
  useCreateCustomer,
  useCreateTransaction,
  useCreateVehicle,
  useSettings,
  useVehicles,
} from "../api/queries";
import { getApi } from "../api/adapter";
import type { CatalogItem, Vehicle } from "../api/types";
import { usePrinter } from "../printer/PrinterProvider";
import { AppText } from "../components/ui/Text";
import { Spinner } from "../components/ui/Spinner";
import { AppModal } from "../components/ui/AppModal";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { IconButton, Input } from "../components/ui/Input";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { Topbar } from "../components/ui/Topbar";
import { useToast } from "../components/ui/Toast";
import { CustomerPicker } from "../components/kasir/CustomerPicker";
import {
  addToCart,
  cartItemCount,
  cartSubtotal,
  cartTax,
  cartTotal,
  clampDiscount,
  isStockAvailable,
  quantityInCart,
  removeLine,
  setLineQuantity,
  type CartLine,
} from "../lib/cart";
import {
  digitsOnly,
  errorMessage,
  formatDateShort,
  formatPlate,
  formatRupiahInput,
  parseRupiahInput,
  paymentMethodLabel,
  rupiah,
  type PaymentMethod,
} from "../lib/format";
import type { RootStackParamList } from "../navigation/types";
import { userCan } from "../lib/permissions";
import { calculateRoundingAdjustment, payableAmount } from "../lib/rounding";
import { createIdempotencyController } from "../lib/idempotency";

type Props = NativeStackScreenProps<RootStackParamList, "Kasir">;
type CatalogTypeFilter = "all" | "service" | "part";

export function KasirScreen({ route, navigation }: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const canCreateTransaction = userCan(user, "transactions", "create");
  const canCreateCustomer = userCan(user, "customers", "create");
  const { showToast } = useToast();
  const { state: printerState } = usePrinter();
  const queryClient = useQueryClient();

  const [customerSearch, setCustomerSearch] = useState("");
  const vehiclesQuery = useVehicles("");
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);

  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogType, setCatalogType] = useState<CatalogTypeFilter>("all");
  const catalogQuery = useCatalogItems(catalogSearch, catalogType === "all" ? undefined : catalogType);
  const allCatalogQuery = useCatalogItems("", undefined);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountInput, setDiscountInput] = useState("");
  const [notes, setNotes] = useState("");
  const [kmInput, setKmInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [paidInput, setPaidInput] = useState("");
  const [reference, setReference] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const idempotencyRef = useRef(createIdempotencyController());
  const submitInFlightRef = useRef(false);
  const quickSaveInFlightRef = useRef(false);

  const createTransaction = useCreateTransaction();
  const createCustomer = useCreateCustomer();
  const createVehicle = useCreateVehicle();

  const [quickAdd, setQuickAdd] = useState<"customer" | "vehicle" | null>(null);
  const [qName, setQName] = useState("");
  const [qPhone, setQPhone] = useState("");
  const [qPlate, setQPlate] = useState("");
  const [qBrand, setQBrand] = useState("");
  const [qModel, setQModel] = useState("");
  const [qYear, setQYear] = useState("");
  const [qColor, setQColor] = useState("");
  const [qKm, setQKm] = useState("");
  const [qError, setQError] = useState<string | null>(null);

  const routeVehicleId = route.params?.vehicleId;
  const routeCustomerId = route.params?.customerId;

  useEffect(() => {
    if (!routeVehicleId || selectedVehicle) return;
    const found = vehiclesQuery.data?.find((vehicle) => vehicle.id === routeVehicleId);
    if (found) setSelectedVehicle(found);
  }, [routeVehicleId, selectedVehicle, vehiclesQuery.data]);

  useEffect(() => {
    if (!routeVehicleId && routeCustomerId && !selectedVehicle && vehiclesQuery.data) {
      const found = vehiclesQuery.data.find((vehicle) => vehicle.customer_id === routeCustomerId);
      if (found) setSelectedVehicle(found);
    }
  }, [routeCustomerId, routeVehicleId, selectedVehicle, vehiclesQuery.data]);

  const settingsQuery = useSettings();
  const taxRatePercent = settingsQuery.data?.tax_rate_percent ?? 0;
  const roundingConfig = {
    enabled: settingsQuery.data?.cash_rounding_enabled ?? true,
    unit: settingsQuery.data?.cash_rounding_unit ?? 100,
    mode: settingsQuery.data?.cash_rounding_mode ?? "nearest",
  };
  const subtotal = cartSubtotal(cart);
  const discount = clampDiscount(parseIntSafe(discountInput), subtotal);
  const taxAmount = cartTax(cart, discount, taxRatePercent);
  const total = cartTotal(cart, discount, taxRatePercent);
  const roundingAdjustment = calculateRoundingAdjustment(total, paymentMethod, roundingConfig);
  const payableTotal = payableAmount(total, roundingAdjustment);
  const showRounding = paymentMethod === "cash" && roundingConfig.enabled && cart.length > 0;
  const itemCount = cartItemCount(cart);
  const paidAmount = parseIntSafe(paidInput);
  const cashInsufficient = paymentMethod === "cash" && paidAmount < payableTotal;
  const changeAmount = paymentMethod === "cash" && paidAmount > payableTotal ? paidAmount - payableTotal : 0;
  const canSubmit = cart.length > 0 && !cashInsufficient && !createTransaction.isPending && canCreateTransaction;

  const catalogCounts = useMemo(() => {
    const items = allCatalogQuery.data ?? [];
    return {
      all: items.length,
      service: items.filter((item) => item.type === "service").length,
      part: items.filter((item) => item.type === "part").length,
    };
  }, [allCatalogQuery.data]);

  const visibleItems = catalogQuery.data ?? [];

  const handleAddItem = (item: CatalogItem) => {
    if (!isStockAvailable(item)) return;
    const inCart = quantityInCart(cart, item.id);
    if (item.type === "part" && item.stock_qty !== null && inCart >= item.stock_qty) {
      showToast(`Stok ${item.name} tidak mencukupi.`, "error");
      return;
    }
    setCart((prev) =>
      addToCart(prev, {
        catalog_item_id: item.id,
        name: item.name,
        type: item.type,
        unit: item.unit,
        unit_price: item.sell_price,
        quantity: 1,
        stock_qty: item.stock_qty,
      }),
    );
    showToast(`${item.name} ditambahkan ke keranjang.`);
  };

  const handleClear = () => {
    setCart([]);
    setDiscountInput("");
    setNotes("");
    setPaidInput("");
    setReference("");
    setSubmitError(null);
    idempotencyRef.current.reset();
    showToast("Keranjang dikosongkan.", "info");
  };

  const handleRemoveLine = (line: CartLine) => {
    setCart((prev) => removeLine(prev, line.catalog_item_id));
    showToast(`${line.name} dihapus dari keranjang.`, "info");
  };

  const handleSubmit = async () => {
    if (submitInFlightRef.current || createTransaction.isPending) return;
    if (!canCreateTransaction) {
      setSubmitError("Anda tidak memiliki izin membuat transaksi.");
      return;
    }
    if (!cart.length) {
      setSubmitError("Keranjang masih kosong. Tambahkan jasa atau sparepart terlebih dahulu.");
      return;
    }
    if (cashInsufficient) {
      setSubmitError("Nominal uang diterima kurang dari total tagihan.");
      return;
    }
    setSubmitError(null);
    const noteParts: string[] = [];
    if (notes.trim()) noteParts.push(notes.trim());
    if (reference.trim()) noteParts.push(`Ref: ${reference.trim()}`);
    const odometer = selectedVehicle && kmInput.trim() ? parseIntSafe(kmInput) : null;
    const input = {
      customer_id: selectedVehicle?.customer_id ?? null,
      vehicle_id: selectedVehicle?.id ?? null,
      odometer_km: odometer,
      discount_amount: discount,
      payment_method: paymentMethod,
      paid_amount: paymentMethod === "cash" ? paidAmount : total,
      notes: noteParts.length ? noteParts.join("\n") : null,
      items: cart.map((line) => ({ catalog_item_id: line.catalog_item_id, quantity: line.quantity })),
    };
    submitInFlightRef.current = true;
    try {
      const result = await createTransaction.mutateAsync({
        input,
        idempotencyKey: idempotencyRef.current.keyFor(input),
      });
      setCart([]);
      setDiscountInput("");
      setNotes("");
      setKmInput("");
      setPaidInput("");
      setReference("");
      idempotencyRef.current.reset();
      showToast(`Pembayaran berhasil · ${result.invoice_number}`);
      navigation.navigate("Receipt", {
        transactionId: result.id,
        autoPrint: printerState.autoPrint && printerState.connected,
      });
    } catch (err) {
      setSubmitError(errorMessage(err));
    } finally {
      submitInFlightRef.current = false;
    }
  };

  const openQuickAdd = (mode: "customer" | "vehicle") => {
    if (mode === "customer" && !canCreateCustomer) return;
    if (mode === "vehicle" && !canCreateCustomer) return;
    setQuickAdd(mode);
    setQError(null);
    setQName("");
    setQPhone("");
    setQPlate(mode === "customer" && customerSearch.trim() ? customerSearch.trim().toUpperCase() : "");
    setQBrand("");
    setQModel("");
    setQYear("");
    setQColor("");
    setQKm("");
  };

  const handleQuickSave = async () => {
    if (quickSaveInFlightRef.current || createCustomer.isPending || createVehicle.isPending) return;
    setQError(null);
    quickSaveInFlightRef.current = true;
    try {
      if (quickAdd === "customer") {
        if (qName.trim().length < 2) {
          setQError("Nama pelanggan wajib diisi.");
          return;
        }
        if (qPlate.trim() && (!qBrand.trim() || !qModel.trim())) {
          setQError("Merk dan model wajib diisi jika plat nomor diisi.");
          return;
        }
        const created = await createCustomer.mutateAsync({
          name: qName.trim(),
          phone: qPhone.trim() || null,
          notes: null,
          initial_vehicle: qPlate.trim()
            ? {
                plate_number: qPlate.trim(),
                brand: qBrand.trim() || "-",
                model: qModel.trim() || "-",
                year: qYear.trim() ? Number.parseInt(qYear, 10) : null,
                color: qColor.trim() || null,
                last_odometer_km: qKm.trim() ? parseIntSafe(qKm) : null,
              }
            : null,
        });
        const createdVehicle = created.vehicles[0];
        if (createdVehicle) {
          const refreshed = await queryClient.fetchQuery({
            queryKey: queryKeys.vehicles(""),
            queryFn: () => getApi().getVehicles(),
          });
          const full = refreshed.find((vehicle) => vehicle.id === createdVehicle.id);
          setSelectedVehicle(full ?? null);
          showToast(`Pelanggan ${created.name} · ${formatPlate(createdVehicle.plate_number)} dipilih.`);
        } else {
          showToast("Pelanggan tersimpan. Tambahkan kendaraan untuk mengaitkan transaksi.", "info");
        }
        setCustomerSearch("");
        setQuickAdd(null);
        return;
      }

      if (quickAdd === "vehicle") {
        if (!selectedVehicle?.customer_id) {
          setQError("Pilih pelanggan terlebih dahulu.");
          return;
        }
        if (qPlate.trim().length < 4) {
          setQError("Plat nomor wajib diisi dengan benar.");
          return;
        }
        if (!qBrand.trim() || !qModel.trim()) {
          setQError("Merk dan model kendaraan wajib diisi.");
          return;
        }
        const createdVehicle = await createVehicle.mutateAsync({
          customer_id: selectedVehicle.customer_id,
          plate_number: qPlate.trim(),
          brand: qBrand.trim(),
          model: qModel.trim(),
          year: qYear.trim() ? Number.parseInt(qYear, 10) : null,
          color: qColor.trim() || null,
          last_odometer_km: qKm.trim() ? parseIntSafe(qKm) : null,
        });
        setSelectedVehicle({
          ...createdVehicle,
          customer_name: selectedVehicle.customer_name ?? createdVehicle.customer_name,
          customer_phone: selectedVehicle.customer_phone ?? createdVehicle.customer_phone,
        });
        showToast(`Kendaraan ${createdVehicle.plate_number} ditambahkan & dipilih.`);
        setQuickAdd(null);
      }
    } catch (err) {
      setQError(errorMessage(err));
    } finally {
      quickSaveInFlightRef.current = false;
    }
  };

  const quickSaving = createCustomer.isPending || createVehicle.isPending;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Topbar
        title="Kasir"
        subtitle={`${user?.name ?? "Kasir"} · ${formatDateShort(new Date())}`}
        left={
          <IconButton
            accessibilityLabel="Kembali ke Beranda"
            size={38}
            onPress={() => navigation.goBack()}
            icon={<ArrowLeft size={19} color={colors.text} />}
            testID="kasir-back"
          />
        }
        right={
          <>
            <View style={[styles.printerPill, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <View style={[styles.dot, { backgroundColor: printerState.connected ? colors.success : colors.warn }]} />
              <Printer size={15} color={colors.accent} />
              <AppText style={{ fontSize: 11.5, fontWeight: "600", color: colors.textMuted }}>
                {printerState.connected ? "Printer Terhubung" : "Printer Off"}
              </AppText>
            </View>
            <IconButton
              accessibilityLabel="Lihat riwayat transaksi"
              size={38}
              onPress={() => navigation.navigate("Main", { tab: "riwayat" })}
              icon={<History size={18} color={colors.textMuted} />}
            />
          </>
        }
      />

      <View style={{ flex: 1 }}>
        {isWideScreen(width) ? (
          <View style={styles.wideBody}>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.catalogPane} keyboardShouldPersistTaps="handled">
              <CatalogArea
                vehicles={vehiclesQuery.data ?? []}
                vehiclesLoading={vehiclesQuery.isLoading}
                selectedVehicle={selectedVehicle}
                customerSearch={customerSearch}
                onCustomerSearch={setCustomerSearch}
                onSelectVehicle={setSelectedVehicle}
                onAddCustomer={() => openQuickAdd("customer")}
                onAddVehicle={() => openQuickAdd("vehicle")}
                allowAddCustomer={canCreateCustomer}
                allowAddVehicle={canCreateCustomer}
                catalogSearch={catalogSearch}
                onCatalogSearch={setCatalogSearch}
                catalogType={catalogType}
                onCatalogType={setCatalogType}
                counts={catalogCounts}
                items={visibleItems}
                loading={catalogQuery.isLoading}
                error={catalogQuery.error ? errorMessage(catalogQuery.error) : null}
                onRetry={() => void catalogQuery.refetch()}
                cart={cart}
                onAdd={handleAddItem}
                onSetQty={(id, qty) => setCart((prev) => setLineQuantity(prev, id, qty))}
                itemBasis="31%"
              />
            </ScrollView>
            <KeyboardAvoidingView style={[styles.cartPaneWide, { borderLeftColor: colors.border }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <ScrollView contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
                <CartPanel
                  cart={cart}
                  itemCount={itemCount}
                  subtotal={subtotal}
                  taxAmount={taxAmount}
                  roundingAdjustment={roundingAdjustment}
                  payableTotal={payableTotal}
                  showRounding={showRounding}
                  discountInput={discountInput}
                  onDiscountChange={(text) => {
                    const value = clampDiscount(parseRupiahInput(text), subtotal);
                    setDiscountInput(value ? formatRupiahInput(value) : "");
                  }}
                  total={total}
                  notes={notes}
                  onNotes={setNotes}
                  kmInput={kmInput}
                  onKm={setKmInput}
                  hasVehicle={Boolean(selectedVehicle)}
                  paymentMethod={paymentMethod}
                  onPaymentMethod={setPaymentMethod}
                  paidInput={paidInput}
                  onPaidChange={(text) => {
                    const digits = digitsOnly(text);
                    setPaidInput(digits ? formatRupiahInput(Number.parseInt(digits, 10)) : "");
                  }}
                  paidAmount={paidAmount}
                  changeAmount={changeAmount}
                  cashInsufficient={cashInsufficient}
                  reference={reference}
                  onReference={setReference}
                  onClear={handleClear}
                  onRemove={handleRemoveLine}
                  onSetQty={(id, qty) => setCart((prev) => setLineQuantity(prev, id, qty))}
                  onSubmit={handleSubmit}
                  submitting={createTransaction.isPending}
                  canSubmit={canSubmit}
                  error={submitError}
                  onQuickPaid={(value) => setPaidInput(formatRupiahInput(value))}
                />
              </ScrollView>
            </KeyboardAvoidingView>
          </View>
        ) : (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <ScrollView contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
              <CatalogArea
                vehicles={vehiclesQuery.data ?? []}
                vehiclesLoading={vehiclesQuery.isLoading}
                selectedVehicle={selectedVehicle}
                customerSearch={customerSearch}
                onCustomerSearch={setCustomerSearch}
                onSelectVehicle={setSelectedVehicle}
                onAddCustomer={() => openQuickAdd("customer")}
                onAddVehicle={() => openQuickAdd("vehicle")}
                allowAddCustomer={canCreateCustomer}
                allowAddVehicle={canCreateCustomer}
                catalogSearch={catalogSearch}
                onCatalogSearch={setCatalogSearch}
                catalogType={catalogType}
                onCatalogType={setCatalogType}
                counts={catalogCounts}
                items={visibleItems}
                loading={catalogQuery.isLoading}
                error={catalogQuery.error ? errorMessage(catalogQuery.error) : null}
                onRetry={() => void catalogQuery.refetch()}
                cart={cart}
                onAdd={handleAddItem}
                onSetQty={(id, qty) => setCart((prev) => setLineQuantity(prev, id, qty))}
                itemBasis="47%"
              />
              <CartPanel
                cart={cart}
                itemCount={itemCount}
                subtotal={subtotal}
                taxAmount={taxAmount}
                roundingAdjustment={roundingAdjustment}
                payableTotal={payableTotal}
                showRounding={showRounding}
                discountInput={discountInput}
                onDiscountChange={(text) => {
                  const value = clampDiscount(parseRupiahInput(text), subtotal);
                  setDiscountInput(value ? formatRupiahInput(value) : "");
                }}
                total={total}
                notes={notes}
                onNotes={setNotes}
                kmInput={kmInput}
                onKm={setKmInput}
                hasVehicle={Boolean(selectedVehicle)}
                paymentMethod={paymentMethod}
                onPaymentMethod={setPaymentMethod}
                paidInput={paidInput}
                onPaidChange={(text) => {
                  const digits = digitsOnly(text);
                  setPaidInput(digits ? formatRupiahInput(Number.parseInt(digits, 10)) : "");
                }}
                paidAmount={paidAmount}
                changeAmount={changeAmount}
                cashInsufficient={cashInsufficient}
                reference={reference}
                onReference={setReference}
                onClear={handleClear}
                onRemove={handleRemoveLine}
                onSetQty={(id, qty) => setCart((prev) => setLineQuantity(prev, id, qty))}
                onSubmit={handleSubmit}
                submitting={createTransaction.isPending}
                canSubmit={canSubmit}
                error={submitError}
                onQuickPaid={(value) => setPaidInput(formatRupiahInput(value))}
              />
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </View>

      <AppModal visible={quickAdd !== null} onClose={() => setQuickAdd(null)} maxWidth={460}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ width: "100%", maxWidth: 460 }}>
              <AppText variant="h2" weight="700">
                {quickAdd === "customer" ? "Tambah Pelanggan Baru" : "Tambah Kendaraan Baru"}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 2, marginBottom: 10 }}>
                {quickAdd === "customer"
                  ? "Data pelanggan bisa dilengkapi kendaraan sekaligus."
                  : `Untuk pelanggan ${selectedVehicle?.customer_name ?? "terpilih"}.`}
              </AppText>
              {qError ? (
                <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
                  <CircleAlert size={14} color={colors.danger} />
                  <AppText variant="caption" color={colors.danger} weight="600" style={{ flex: 1 }}>
                    {qError}
                  </AppText>
                </View>
              ) : null}
              <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
                <View style={{ gap: 12, paddingTop: 6 }}>
                  {quickAdd === "customer" ? (
                    <>
                      <Input label="Nama Pelanggan" value={qName} onChangeText={setQName} placeholder="mis. Andi Pratama" autoCapitalize="words" />
                      <Input label="No. HP" value={qPhone} onChangeText={setQPhone} placeholder="Opsional" keyboardType="phone-pad" />
                    </>
                  ) : null}
                  <Input
                    label="Plat Nomor"
                    value={qPlate}
                    onChangeText={(value) => setQPlate(value.toUpperCase())}
                    placeholder="mis. B 1234 KJT"
                    autoCapitalize="characters"
                  />
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Input label="Merk" value={qBrand} onChangeText={setQBrand} placeholder="Toyota" autoCapitalize="words" style={{ flex: 1 }} />
                    <Input label="Model" value={qModel} onChangeText={setQModel} placeholder="Avanza" autoCapitalize="words" style={{ flex: 1 }} />
                  </View>
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Input
                      label="Tahun"
                      value={qYear}
                      onChangeText={(value) => setQYear(value.replace(/[^0-9]/g, "").slice(0, 4))}
                      placeholder="2019"
                      keyboardType="number-pad"
                      style={{ flex: 1 }}
                    />
                    <Input label="Warna" value={qColor} onChangeText={setQColor} placeholder="Silver" autoCapitalize="words" style={{ flex: 1 }} />
                  </View>
                  <Input
                    label="KM Terakhir"
                    value={qKm}
                    onChangeText={(value) => setQKm(value.replace(/[^0-9]/g, ""))}
                    placeholder="Opsional"
                    keyboardType="number-pad"
                  />
                </View>
              </ScrollView>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
                <Button label="Batal" variant="secondary" onPress={() => setQuickAdd(null)} disabled={quickSaving} style={{ flex: 1 }} />
                <Button label="Simpan" onPress={() => void handleQuickSave()} loading={quickSaving} disabled={quickSaving} style={{ flex: 1 }} />
              </View>
            </KeyboardAvoidingView>
      </AppModal>
    </View>
  );
}

function isWideScreen(width: number): boolean {
  return width >= 900;
}

function parseIntSafe(text: string): number {
  const digits = digitsOnly(text);
  if (!digits) return 0;
  const value = Number.parseInt(digits, 10);
  return Number.isFinite(value) ? value : 0;
}

function CatalogArea({
  vehicles,
  vehiclesLoading,
  selectedVehicle,
  customerSearch,
  onCustomerSearch,
  onSelectVehicle,
  onAddCustomer,
  onAddVehicle,
  allowAddCustomer,
  allowAddVehicle,
  catalogSearch,
  onCatalogSearch,
  catalogType,
  onCatalogType,
  counts,
  items,
  loading,
  error,
  onRetry,
  cart,
  onAdd,
  onSetQty,
  itemBasis,
}: {
  vehicles: Vehicle[];
  vehiclesLoading: boolean;
  selectedVehicle: Vehicle | null;
  customerSearch: string;
  onCustomerSearch: (value: string) => void;
  onSelectVehicle: (vehicle: Vehicle | null) => void;
  onAddCustomer: () => void;
  onAddVehicle: () => void;
  allowAddCustomer: boolean;
  allowAddVehicle: boolean;
  catalogSearch: string;
  onCatalogSearch: (value: string) => void;
  catalogType: CatalogTypeFilter;
  onCatalogType: (value: CatalogTypeFilter) => void;
  counts: { all: number; service: number; part: number };
  items: CatalogItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  cart: CartLine[];
  onAdd: (item: CatalogItem) => void;
  onSetQty: (id: string, qty: number) => void;
  itemBasis: `${number}%`;
}) {
  const { colors, mode } = useTheme();
  return (
    <View style={{ gap: 12 }}>
      <CustomerPicker
        vehicles={vehicles}
        loading={vehiclesLoading}
        selectedVehicle={selectedVehicle}
        search={customerSearch}
        onSearchChange={onCustomerSearch}
        onSelectVehicle={onSelectVehicle}
        onAddCustomer={onAddCustomer}
        onAddVehicle={onAddVehicle}
        allowAddCustomer={allowAddCustomer}
        allowAddVehicle={allowAddVehicle}
      />

      <View style={{ gap: 10 }}>
        <Input
          value={catalogSearch}
          onChangeText={onCatalogSearch}
          placeholder="Cari jasa atau sparepart…"
          icon={<Search size={16} color={colors.textMuted} />}
          accessibilityLabel="Cari item katalog"
          testID="catalog-search"
        />
        <SegmentedControl<CatalogTypeFilter>
          value={catalogType}
          onChange={onCatalogType}
          options={[
            { label: "Semua", value: "all", count: counts.all },
            { label: "Jasa", value: "service", count: counts.service },
            { label: "Sparepart", value: "part", count: counts.part },
          ]}
        />
      </View>

      {loading ? (
        <View style={{ paddingVertical: 28, alignItems: "center" }}>
          <Spinner color={colors.accent} />
        </View>
      ) : error ? (
        <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerSoft }}>
          <AppText color={colors.danger} weight="600" variant="bodyMedium">
            {error}
          </AppText>
          <Button label="Coba Lagi" variant="secondary" size="sm" onPress={onRetry} style={{ marginTop: 8, alignSelf: "flex-start" }} />
        </Card>
      ) : items.length === 0 ? (
        <View style={[styles.emptyCatalog, { borderColor: colors.borderStrong, backgroundColor: colors.surface2 }]}>
          <AppText variant="bodyMedium" color={colors.textMuted} align="center">
            Tidak ada item yang cocok dengan pencarian.
          </AppText>
        </View>
      ) : (
        <View style={styles.itemGrid}>
          {items.map((item) => {
            const qty = quantityInCart(cart, item.id);
            const outOfStock = !isStockAvailable(item);
            const lowStock = item.type === "part" && item.is_low_stock;
            return (
              <View
                key={item.id}
                style={[
                  styles.itemCard,
                  {
                    flexBasis: itemBasis,
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: outOfStock ? 0.65 : 1,
                  },
                  mode === "light" ? styles.itemShadow : null,
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, minHeight: 22 }}>
                  <AppText style={{ fontSize: 10.5, fontWeight: "700", letterSpacing: 0.4, color: item.type === "service" ? colors.accent : colors.textMuted }}>
                    {item.type === "service" ? "JASA" : "SPAREPART"}
                  </AppText>
                  {outOfStock ? (
                    <Badge tone="danger" label="Stok Habis" />
                  ) : lowStock ? (
                    <Badge tone="warn" label={`Stok Menipis · ${item.stock_qty}`} />
                  ) : item.type === "part" ? (
                    <AppText style={{ fontSize: 10.5, color: colors.textMuted }}>{`Stok ${item.stock_qty ?? 0}`}</AppText>
                  ) : item.description ? (
                    <AppText style={{ fontSize: 10.5, color: colors.textMuted }} numberOfLines={1}>
                      {"Jasa"}
                    </AppText>
                  ) : null}
                </View>
                <AppText variant="bodyMedium" weight="600" numberOfLines={2} style={{ marginTop: 6, flex: 1 }}>
                  {item.name}
                </AppText>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 9 }}>
                  <AppText numeric weight="700" style={{ fontSize: 13.5 }}>
                    {rupiah(item.sell_price)}
                  </AppText>
                  {qty > 0 ? (
                    <View style={[styles.stepper, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Kurangi ${item.name}`}
                        onPress={() => (qty <= 1 ? null : onSetQty(item.id, qty - 1))}
                        style={styles.stepBtn}
                      >
                        <Minus size={13} color={colors.textMuted} />
                      </Pressable>
                      <AppText numeric weight="700" style={{ minWidth: 22, textAlign: "center", fontSize: 12 }}>
                        {qty}
                      </AppText>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Tambah ${item.name}`}
                        onPress={() => onAdd(item)}
                        style={styles.stepBtn}
                      >
                        <Plus size={13} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Tambah ${item.name} ke keranjang`}
                      disabled={outOfStock}
                      onPress={() => onAdd(item)}
                      style={[
                        styles.addBtn,
                        {
                          backgroundColor: outOfStock ? colors.surface2 : colors.accentSoft,
                          borderColor: colors.border,
                          opacity: outOfStock ? 0.5 : 1,
                        },
                      ]}
                    >
                      <Plus size={17} color={outOfStock ? colors.textMuted : colors.accent} strokeWidth={2.2} />
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function CartPanel({
  cart,
  itemCount,
  subtotal,
  taxAmount,
  roundingAdjustment,
  payableTotal,
  showRounding,
  discountInput,
  onDiscountChange,
  total,
  notes,
  onNotes,
  kmInput,
  onKm,
  hasVehicle,
  paymentMethod,
  onPaymentMethod,
  paidInput,
  onPaidChange,
  paidAmount,
  changeAmount,
  cashInsufficient,
  reference,
  onReference,
  onClear,
  onRemove,
  onSetQty,
  onSubmit,
  submitting,
  canSubmit,
  error,
  onQuickPaid,
}: {
  cart: CartLine[];
  itemCount: number;
  subtotal: number;
  taxAmount: number;
  roundingAdjustment: number;
  payableTotal: number;
  showRounding: boolean;
  discountInput: string;
  onDiscountChange: (text: string) => void;
  total: number;
  notes: string;
  onNotes: (text: string) => void;
  kmInput: string;
  onKm: (text: string) => void;
  hasVehicle: boolean;
  paymentMethod: PaymentMethod;
  onPaymentMethod: (method: PaymentMethod) => void;
  paidInput: string;
  onPaidChange: (text: string) => void;
  paidAmount: number;
  changeAmount: number;
  cashInsufficient: boolean;
  reference: string;
  onReference: (text: string) => void;
  onClear: () => void;
  onRemove: (line: CartLine) => void;
  onSetQty: (id: string, qty: number) => void;
  onSubmit: () => void;
  submitting: boolean;
  canSubmit: boolean;
  error: string | null;
  onQuickPaid: (value: number) => void;
}) {
  const { colors } = useTheme();
  const methods: PaymentMethod[] = ["cash", "qris", "transfer", "card"];
  const suggestions = useMemo(() => {
    const set = new Set<number>();
    if (payableTotal > 0) {
      set.add(payableTotal);
      const rounded50 = Math.ceil(payableTotal / 50000) * 50000;
      const rounded100 = Math.ceil(payableTotal / 100000) * 100000;
      if (rounded50 > payableTotal) set.add(rounded50);
      if (rounded100 > payableTotal) set.add(rounded100);
    }
    return Array.from(set).slice(0, 3);
  }, [payableTotal]);

  return (
    <Card padded={false} style={{ overflow: "hidden" }}>
      <CardHeader
        title="Keranjang"
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={[styles.countPill, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
              <AppText style={{ fontSize: 11, fontWeight: "600", color: colors.textMuted }}>{`${itemCount} item`}</AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kosongkan keranjang"
              onPress={onClear}
              style={{ flexDirection: "row", alignItems: "center", gap: 4, padding: 6 }}
            >
              <Trash2 size={14} color={colors.danger} />
              <AppText style={{ fontSize: 11.5, fontWeight: "600", color: colors.danger }}>Kosongkan</AppText>
            </Pressable>
          </View>
        }
      />

      <View style={[styles.cartCols, { borderBottomColor: colors.border }]}>
        <AppText style={[styles.cartColText, { color: colors.textMuted }]}>ITEM</AppText>
        <AppText style={[styles.cartColText, { color: colors.textMuted, width: 86, textAlign: "right" }]}>QTY</AppText>
        <AppText style={[styles.cartColText, { color: colors.textMuted, width: 86, textAlign: "right" }]}>SUBTOTAL</AppText>
      </View>

      {cart.length === 0 ? (
        <View style={{ alignItems: "center", justifyContent: "center", paddingVertical: 22, paddingHorizontal: 14, gap: 6 }}>
          <ShoppingCart size={26} color={colors.borderStrong} />
          <AppText variant="caption" color={colors.textMuted} align="center">
            Keranjang kosong. Tambahkan jasa atau sparepart dari katalog.
          </AppText>
        </View>
      ) : (
        <View style={{ paddingHorizontal: 14 }}>
          {cart.map((line, index) => (
            <View key={line.catalog_item_id} style={[styles.cartLine, index > 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : null]}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="bodyMedium" weight="600" numberOfLines={2}>
                    {line.name}
                  </AppText>
                  <AppText style={{ fontSize: 10.5, color: colors.textMuted, marginTop: 2 }}>
                    {`${line.type === "service" ? "Jasa" : "Sparepart"} · ${rupiah(line.unit_price)}`}
                  </AppText>
                </View>
                <AppText numeric weight="700" style={{ fontSize: 12.5 }}>
                  {rupiah(line.unit_price * line.quantity)}
                </AppText>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
                <View style={[styles.stepper, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Kurangi ${line.name}`}
                    onPress={() => onSetQty(line.catalog_item_id, Math.max(1, line.quantity - 1))}
                    style={styles.stepBtn}
                  >
                    <Minus size={13} color={colors.textMuted} />
                  </Pressable>
                  <AppText numeric weight="700" style={{ width: 30, textAlign: "center", fontSize: 12.5 }}>
                    {line.quantity}
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Tambah ${line.name}`}
                    onPress={() => onSetQty(line.catalog_item_id, line.quantity + 1)}
                    style={styles.stepBtn}
                  >
                    <Plus size={13} color={colors.textMuted} />
                  </Pressable>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Hapus ${line.name} dari keranjang`}
                  onPress={() => onRemove(line)}
                  style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, paddingVertical: 5 }}
                >
                  <Trash2 size={13} color={colors.danger} />
                  <AppText style={{ fontSize: 11, fontWeight: "600", color: colors.danger }}>Hapus</AppText>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={{ paddingHorizontal: 14, paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.border, gap: 10 }}>
        {hasVehicle ? (
          <Input
            label="KM Saat Servis"
            value={kmInput}
            onChangeText={(text) => onKm(digitsOnly(text))}
            placeholder="Opsional"
            keyboardType="number-pad"
            style={{ marginTop: 2 }}
          />
        ) : null}
        <Input
          label="Catatan Pengerjaan"
          value={notes}
          onChangeText={onNotes}
          placeholder="Mis. servis rutin 10.000 km…"
          multiline
          helper="Opsional"
          style={{ marginTop: 2 }}
        />
      </View>

      <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border, gap: 6 }}>
        <View style={styles.sumRow}>
          <AppText variant="bodyMedium" color={colors.textMuted}>
            Subtotal
          </AppText>
          <AppText variant="bodyMedium" weight="600" numeric>
            {rupiah(subtotal)}
          </AppText>
        </View>
        <View style={styles.sumRow}>
          <AppText variant="bodyMedium" color={colors.textMuted}>
            Diskon
          </AppText>
          <View style={[styles.discountBox, { borderColor: colors.border, backgroundColor: colors.surface2 }]}>
            <AppText style={{ fontSize: 11, fontWeight: "600", color: colors.textMuted }}>Rp</AppText>
            <TextInput
              value={discountInput}
              onChangeText={onDiscountChange}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              accessibilityLabel="Diskon nominal rupiah"
              style={[styles.discountInput, { color: colors.text, fontFamily: fonts.sans, textAlign: "left" }]}
            />
          </View>
        </View>
        {taxAmount > 0 ? (
          <View style={styles.sumRow}>
            <AppText variant="bodyMedium" color={colors.textMuted}>
              Pajak
            </AppText>
            <AppText variant="bodyMedium" weight="600" numeric>
              {rupiah(taxAmount)}
            </AppText>
          </View>
        ) : null}
        <View style={[styles.sumRow, { borderTopWidth: 1, borderStyle: "dashed", borderTopColor: colors.borderStrong, paddingTop: 8, marginTop: 2 }]}>
          <AppText variant="h2" weight="700">
            Total Tagihan
          </AppText>
          <AppText numeric weight="700" style={{ fontSize: 20, letterSpacing: -0.5 }}>
            {rupiah(total)}
          </AppText>
        </View>
        {showRounding ? (
          <>
            <View style={styles.sumRow}>
              <AppText variant="bodyMedium" color={colors.textMuted}>
                Pembulatan Tunai
              </AppText>
              <AppText variant="bodyMedium" weight="600" numeric>
                {`${roundingAdjustment > 0 ? "+" : roundingAdjustment < 0 ? "-" : ""}${rupiah(Math.abs(roundingAdjustment))}`}
              </AppText>
            </View>
            <View style={styles.sumRow}>
              <AppText variant="bodyMedium" weight="700">
                Total Bayar
              </AppText>
              <AppText variant="bodyMedium" weight="700" numeric>
                {rupiah(payableTotal)}
              </AppText>
            </View>
          </>
        ) : null}
      </View>

      <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 }}>
        <AppText variant="bodyMedium" weight="600">
          Metode Pembayaran
        </AppText>
        <View style={[styles.paySeg, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
          {methods.map((method) => {
            const active = method === paymentMethod;
            return (
              <Pressable
                key={method}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={paymentMethodLabel(method)}
                onPress={() => onPaymentMethod(method)}
                style={[styles.payOpt, active ? { backgroundColor: colors.surface } : null]}
              >
                <AppText style={{ fontSize: 11.5, fontWeight: "600", color: active ? colors.text : colors.textMuted }}>
                  {paymentMethodLabel(method)}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {paymentMethod === "cash" ? (
          <>
            <Input
              label="Uang Diterima"
              value={paidInput}
              onChangeText={onPaidChange}
              placeholder="0"
              keyboardType="number-pad"
              icon={<AppText style={{ fontSize: 13, fontWeight: "600", color: colors.textMuted }}>Rp</AppText>}
              error={paidInput.length > 0 && cashInsufficient ? `Kurang ${rupiah(payableTotal - paidAmount)}` : null}
              testID="paid-input"
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {suggestions.map((value, index) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  onPress={() => onQuickPaid(value)}
                  style={[styles.quickPay, { borderColor: colors.border, backgroundColor: colors.surface }]}
                >
                  <AppText style={{ fontSize: 11, fontWeight: "600", color: colors.text }}>
                    {index === 0 ? "Uang Pas" : rupiah(value)}
                  </AppText>
                </Pressable>
              ))}
            </View>
            <View style={styles.sumRow}>
              <AppText variant="bodyMedium" color={colors.textMuted}>
                Kembalian
              </AppText>
              <AppText numeric weight="700" color={changeAmount > 0 ? colors.success : colors.text}>
                {rupiah(changeAmount)}
              </AppText>
            </View>
          </>
        ) : (
          <Input
            label="Referensi Pembayaran"
            value={reference}
            onChangeText={onReference}
            placeholder={paymentMethod === "card" ? "4 digit terakhir kartu…" : "Nomor referensi transfer…"}
            helper="Opsional"
          />
        )}

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
            <CircleAlert size={15} color={colors.danger} />
            <AppText variant="caption" color={colors.danger} weight="600" style={{ flex: 1 }}>
              {error}
            </AppText>
          </View>
        ) : null}

        <Button
          label="Bayar & Cetak Nota"
          size="lg"
          fullWidth
          icon={<ReceiptText size={18} color={colors.accentContrast} />}
          onPress={onSubmit}
          disabled={!canSubmit}
          loading={submitting}
          testID="checkout-submit"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  printerPill: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1 },
  dot: { width: 6, height: 6, borderRadius: 999 },
  wideBody: { flex: 1, flexDirection: "row" },
  catalogPane: { padding: 16, paddingBottom: 28 },
  cartPaneWide: { width: 400, borderLeftWidth: 1 },
  itemGrid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  itemCard: { flexGrow: 1, minWidth: 140, minHeight: 104, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 11 },
  itemShadow: { shadowColor: "#0C1613", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  addBtn: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  stepper: { flexDirection: "row", alignItems: "center", height: 30, borderWidth: 1, borderRadius: 9, overflow: "hidden" },
  stepBtn: { width: 30, height: 28, alignItems: "center", justifyContent: "center" },
  emptyCatalog: { borderWidth: 1, borderStyle: "dashed", borderRadius: 13, paddingVertical: 26, paddingHorizontal: 16 },
  cartCols: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 7, borderBottomWidth: 1 },
  cartColText: { fontSize: 10, fontWeight: "700", letterSpacing: 0.7, flex: 1 },
  cartLine: { paddingVertical: 9 },
  countPill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  sumRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  discountBox: { flexDirection: "row", alignItems: "center", gap: 5, height: 32, paddingHorizontal: 8, borderWidth: 1, borderRadius: 8, width: 128 },
  discountInput: { flex: 1, fontSize: 12, fontWeight: "600", paddingVertical: 0, minWidth: 0, textAlign: "left" },
  paySeg: { flexDirection: "row", gap: 4, padding: 3, borderRadius: 10, borderWidth: 1 },
  payOpt: { flex: 1, height: 34, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  quickPay: { height: 32, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  modalBackdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  modalCard: { width: "100%", borderRadius: 16, borderWidth: 1, padding: 18 },
  modalShadow: { shadowColor: "#0C1613", shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 10 },
});
