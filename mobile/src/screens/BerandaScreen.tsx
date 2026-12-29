import React from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import {
  ArrowRight,
  Banknote,
  Car,
  ChevronRight,
  CreditCard,
  Landmark,
  Package,
  QrCode,
  ReceiptText,
  RefreshCw,
  ShoppingCart,
  TriangleAlert,
  UserPlus,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { radius } from "../theme/tokens";
import { useAuth } from "../auth/AuthContext";
import { useDashboard, useSettings } from "../api/queries";
import { usePrinter } from "../printer/PrinterProvider";
import { useToast } from "../components/ui/Toast";
import { AppText } from "../components/ui/Text";
import { Spinner } from "../components/ui/Spinner";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { IconButton } from "../components/ui/Input";
import { Topbar } from "../components/ui/Topbar";
import { GreetingCard } from "../components/GreetingCard";
import { Plate } from "../components/ui/Plate";
import type { RootStackParamList, MainTab } from "../navigation/types";
import { userCan } from "../lib/permissions";
import {
  errorMessage,
  formatTimeWib,
  paymentMethodLabel,
  rupiah,
  statusLabel,
} from "../lib/format";

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function BerandaScreen({ onOpenTab }: { onOpenTab: (tab: MainTab) => void }) {
  const { colors } = useTheme();
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { state: printerState } = usePrinter();
  const dashboard = useDashboard();
  const settings = useSettings();
  const { width } = useWindowDimensions();
  const stacked = width < 700;
  const workshopName = settings.data?.workshop_name ?? "Bengkel";

  const handleRefresh = async () => {
    await Promise.all([dashboard.refetch(), settings.refetch()]);
    showToast("Ringkasan berhasil dimuat ulang.");
  };

  const data = dashboard.data;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Topbar
        title="Beranda"
        subtitle={`Ringkasan operasional ${workshopName}`}
        right={
          <IconButton
            accessibilityLabel="Muat ulang ringkasan"
            onPress={handleRefresh}
            icon={<RefreshCw size={18} color={colors.textMuted} />}
          />
        }
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={dashboard.isRefetching} onRefresh={handleRefresh} tintColor={colors.accent} />}
      >
        <GreetingCard
          userName={user?.name ?? "Kasir"}
          workshopName={workshopName}
          printerConnected={printerState.connected}
        />

        {dashboard.isLoading ? (
          <View style={styles.loadingBox}>
            <Spinner color={colors.accent} />
            <AppText variant="caption" color={colors.textMuted}>
              Memuat ringkasan…
            </AppText>
          </View>
        ) : dashboard.isError ? (
          <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerSoft }}>
            <AppText variant="bodyMedium" weight="600" color={colors.danger}>
              {errorMessage(dashboard.error)}
            </AppText>
            <Button label="Coba Lagi" variant="secondary" size="sm" onPress={() => void dashboard.refetch()} style={{ marginTop: 10, alignSelf: "flex-start" }} />
          </Card>
        ) : data ? (
          <>
            <View style={[styles.kpiGrid, stacked ? styles.column : styles.row]}>
              <KpiCard
                label="Omzet Hari Ini"
                value={rupiah(data.today_revenue)}
                icon={Wallet}
                tone="accent"
                foot={`${data.today_completed_count} transaksi selesai · sejak 00:00`}
              />
              <KpiCard
                label="Transaksi Hari Ini"
                value={String(data.today_transactions_count)}
                icon={ReceiptText}
                tone="neutral"
                foot={`${data.today_completed_count} selesai · ${data.today_voided_count} dibatalkan`}
              />
              <KpiCard
                label="Stok Sparepart Menipis"
                value={`${data.low_stock_count}`}
                unit="item"
                icon={TriangleAlert}
                tone="warn"
                foot={data.low_stock_items.length ? data.low_stock_items.map((item) => item.name).join(" · ") : "Semua stok aman"}
              />
            </View>

            <View style={[styles.mainGrid, stacked ? styles.column : styles.row]}>
              <View style={styles.mainCol}>
                <Card padded={false}>
                  <CardHeader
                    title="Transaksi Terbaru"
                    right={
                      <Pressable accessibilityRole="button" onPress={() => onOpenTab("riwayat")}>
                        <AppText variant="caption" weight="600" color={colors.accent}>
                          Lihat Semua
                        </AppText>
                      </Pressable>
                    }
                  />
                  {data.recent_transactions.length === 0 ? (
                    <View style={styles.emptyBox}>
                      <AppText variant="caption" color={colors.textMuted}>
                        Belum ada transaksi hari ini.
                      </AppText>
                    </View>
                  ) : (
                    <RecentTable
                      rows={data.recent_transactions}
                      compact={width < 900}
                      onPressRow={(id) => navigation.navigate("TransactionDetail", { transactionId: id })}
                    />
                  )}
                </Card>

                <Card padded={false}>
                  <CardHeader
                    title="Metode Pembayaran Hari Ini"
                    right={
                      <AppText variant="caption" color={colors.textMuted}>
                        {`Total ${rupiah(data.today_revenue)}`}
                      </AppText>
                    }
                  />
                  <View style={styles.payGrid}>
                    {data.payment_breakdown.map((item) => (
                      <PaymentTile
                        key={item.method}
                        method={item.method}
                        amount={item.total_amount}
                        count={item.transactions}
                        compact={width < 700}
                      />
                    ))}
                  </View>
                </Card>
              </View>

              <View style={[styles.sideCol, stacked ? null : { width: 320 }]}>
                <Card>
                  <AppText variant="h2" weight="700" style={{ marginBottom: 10 }}>
                    Aksi Cepat
                  </AppText>
                  {userCan(user, "transactions", "create") ? (
                    <Button
                      label="Buka Kasir"
                      size="lg"
                      fullWidth
                      icon={<ShoppingCart size={18} color={colors.accentContrast} />}
                      iconRight={<ArrowRight size={17} color={colors.accentContrast} />}
                      onPress={() => navigation.navigate("Kasir")}
                    />
                  ) : null}
                  {userCan(user, "customers", "create") ? (
                    <QuickAction
                      icon={UserPlus}
                      label="Tambah Pelanggan Baru"
                      onPress={() => navigation.navigate("CustomerForm", {})}
                    />
                  ) : null}
                  {userCan(user, "customers", "view") ? (
                    <QuickAction icon={Car} label="Cari Kendaraan / Plat Nomor" onPress={() => onOpenTab("pelanggan")} />
                  ) : null}
                </Card>

                <Card padded={false}>
                  <CardHeader
                    title="Stok Perlu Restock"
                    right={
                      <AppText variant="caption" color={colors.textMuted}>
                        {`${data.low_stock_count} item`}
                      </AppText>
                    }
                  />
                  {data.low_stock_items.length === 0 ? (
                    <View style={styles.emptyBox}>
                      <AppText variant="caption" color={colors.textMuted}>
                        Semua stok sparepart aman.
                      </AppText>
                    </View>
                  ) : (
                    <View style={{ paddingHorizontal: 12, paddingBottom: 6 }}>
                      {data.low_stock_items.map((item, index) => (
                        <View
                          key={item.id}
                          style={[
                            styles.restockRow,
                            index < data.low_stock_items.length - 1 ? { borderBottomWidth: 1, borderBottomColor: colors.border } : null,
                          ]}
                        >
                          <View style={[styles.restockIcon, { backgroundColor: colors.surface2 }]}>
                            <Package size={15} color={colors.textMuted} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <AppText variant="bodyMedium" weight="600" numberOfLines={1}>
                              {item.name}
                            </AppText>
                            <AppText style={{ fontSize: 10.5, color: colors.textMuted }}>{`Sparepart · Stok tersisa ${item.stock_qty}`}</AppText>
                          </View>
                          <Badge tone="warn" label={`Sisa ${item.stock_qty}`} />
                        </View>
                      ))}
                    </View>
                  )}
                </Card>
              </View>
            </View>

            <AppText style={{ fontSize: 10.5, color: colors.textMuted }}>
              {`Data per ${formatTimeWib(new Date())} · Zona waktu Asia/Jakarta`}
            </AppText>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function KpiCard({
  label,
  value,
  unit,
  icon: Icon,
  tone,
  foot,
}: {
  label: string;
  value: string;
  unit?: string;
  icon: LucideIcon;
  tone: "accent" | "neutral" | "warn";
  foot: string;
}) {
  const { colors } = useTheme();
  const iconPalette = {
    accent: { bg: colors.accentSoft, fg: colors.accent },
    neutral: { bg: colors.surface2, fg: colors.textMuted },
    warn: { bg: colors.warnSoft, fg: colors.warn },
  }[tone];
  return (
    <Card style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <AppText style={{ fontSize: 12.5, fontWeight: "600", color: colors.textMuted, flex: 1 }} numberOfLines={2}>
          {label}
        </AppText>
        <View style={{ width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: iconPalette.bg }}>
          <Icon size={18} color={iconPalette.fg} />
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 5, marginTop: 7, flexWrap: "wrap" }}>
        <AppText numeric style={{ fontSize: 26, lineHeight: 31, fontWeight: "700", letterSpacing: -0.7 }}>
          {value}
        </AppText>
        {unit ? (
          <AppText style={{ fontSize: 12, fontWeight: "500", color: colors.textMuted }}>{unit}</AppText>
        ) : null}
      </View>
      <AppText style={{ marginTop: 6, fontSize: 11.5, color: colors.textMuted, lineHeight: 15 }} numberOfLines={2}>
        {foot}
      </AppText>
    </Card>
  );
}

function RecentTable({
  rows,
  compact,
  onPressRow,
}: {
  rows: {
    id: string;
    invoice_number: string;
    plate_number: string | null;
    customer_name: string | null;
    vehicle_label?: string | null;
    total_amount: number;
    payment_method: "cash" | "qris" | "transfer" | "card";
    status: "completed" | "voided";
    transacted_at: string;
  }[];
  compact: boolean;
  onPressRow: (id: string) => void;
}) {
  const { colors } = useTheme();
  const headerStyle = { fontSize: 10.5, fontWeight: "700" as const, letterSpacing: 0.7, color: colors.textMuted, textTransform: "uppercase" as const };
  if (compact) {
    return (
      <View>
        <View style={[styles.compactHeader, { borderBottomColor: colors.border }]}>
          <AppText style={[headerStyle, { flex: 1 }]}>NOTA / PELANGGAN</AppText>
          <AppText style={[headerStyle, { width: 110, textAlign: "right" }]}>TOTAL</AppText>
          <AppText style={[headerStyle, { width: 72, textAlign: "right" }]}>STATUS</AppText>
        </View>
        {rows.map((row) => (
          <Pressable
            key={row.id}
            onPress={() => onPressRow(row.id)}
            style={({ pressed }) => [
              styles.compactRow,
              { borderBottomColor: colors.border, backgroundColor: pressed ? colors.surface2 : "transparent" },
            ]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText mono weight="600" style={{ fontSize: 11.5 }} numberOfLines={1}>
                {row.invoice_number}
              </AppText>
              <AppText variant="caption" weight="600" numberOfLines={1} style={{ marginTop: 1 }}>
                {row.customer_name ?? "Walk-in"}
              </AppText>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3, flexWrap: "wrap" }}>
                <AppText style={{ fontSize: 10.5, color: colors.textMuted }}>{formatTimeWib(row.transacted_at)}</AppText>
                {row.plate_number ? <Plate plate={row.plate_number} /> : null}
                <AppText style={{ fontSize: 10.5, color: colors.textMuted }}>{paymentMethodLabel(row.payment_method)}</AppText>
              </View>
            </View>
            <AppText numeric weight="700" style={{ width: 110, textAlign: "right", fontSize: 12.5 }}>
              {rupiah(row.total_amount)}
            </AppText>
            <View style={{ width: 72, alignItems: "flex-end" }}>
              <Badge tone={row.status === "voided" ? "danger" : "success"} label={statusLabel(row.status)} />
            </View>
          </Pressable>
        ))}
      </View>
    );
  }
  return (
    <View>
      <View style={[styles.tableHeader, { borderBottomColor: colors.border }]}>
        <AppText style={[headerStyle, { width: 132 }]}>NO. NOTA</AppText>
        <AppText style={[headerStyle, { flex: 1.2 }]}>PELANGGAN</AppText>
        <AppText style={[headerStyle, { flex: 1.6 }]}>KENDARAAN</AppText>
        <AppText style={[headerStyle, { width: 62 }]}>METODE</AppText>
        <AppText style={[headerStyle, { width: 104, textAlign: "right" }]}>TOTAL</AppText>
        <AppText style={[headerStyle, { width: 74, textAlign: "right" }]}>STATUS</AppText>
      </View>
      {rows.map((row) => (
        <Pressable
          key={row.id}
          onPress={() => onPressRow(row.id)}
          style={({ pressed }) => [styles.tableRow, { borderBottomColor: colors.border, backgroundColor: pressed ? colors.surface2 : "transparent" }]}
        >
          <View style={{ width: 132 }}>
            <AppText mono weight="600" style={{ fontSize: 11.5 }} numberOfLines={1}>
              {row.invoice_number}
            </AppText>
            <AppText style={{ fontSize: 10.5, color: colors.textMuted, marginTop: 1 }}>{formatTimeWib(row.transacted_at)}</AppText>
          </View>
          <AppText variant="bodyMedium" weight="600" numberOfLines={1} style={{ flex: 1.2 }}>
            {row.customer_name ?? "Walk-in"}
          </AppText>
          <View style={{ flex: 1.6, flexDirection: "row", alignItems: "center", gap: 7, minWidth: 0 }}>
            {row.plate_number ? <Plate plate={row.plate_number} /> : null}
            {row.vehicle_label ? (
              <AppText style={{ fontSize: 11, color: colors.textMuted, flexShrink: 1 }} numberOfLines={1}>
                {row.vehicle_label}
              </AppText>
            ) : null}
          </View>
          <AppText style={{ width: 62, fontSize: 12 }}>{paymentMethodLabel(row.payment_method)}</AppText>
          <AppText numeric weight="700" style={{ width: 104, textAlign: "right", fontSize: 12.5 }}>
            {rupiah(row.total_amount)}
          </AppText>
          <View style={{ width: 74, alignItems: "flex-end" }}>
            <Badge tone={row.status === "voided" ? "danger" : "success"} label={statusLabel(row.status)} />
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function PaymentTile({
  method,
  amount,
  count,
  compact,
}: {
  method: "cash" | "qris" | "transfer" | "card";
  amount: number;
  count: number;
  compact: boolean;
}) {
  const { colors } = useTheme();
  const icons: Record<string, LucideIcon> = { cash: Banknote, qris: QrCode, transfer: Landmark, card: CreditCard };
  const Icon = icons[method] ?? CreditCard;
  return (
    <View
      style={[
        styles.payTile,
        { backgroundColor: colors.surface2 },
        compact ? { width: "48%" } : { flex: 1 },
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon size={14} color={colors.textMuted} />
        <AppText style={{ fontSize: 11, fontWeight: "600", color: colors.textMuted }}>{paymentMethodLabel(method)}</AppText>
      </View>
      <AppText numeric weight="700" style={{ marginTop: 5, fontSize: 15, letterSpacing: -0.2 }}>
        {rupiah(amount)}
      </AppText>
      <AppText style={{ marginTop: 1, fontSize: 10.5, color: colors.textMuted }}>{`${count} transaksi`}</AppText>
    </View>
  );
}

function QuickAction({
  icon: Icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickBtn,
        { borderColor: pressed ? colors.borderStrong : colors.border, backgroundColor: pressed ? colors.surface2 : colors.surface },
      ]}
    >
      <Icon size={16} color={colors.textMuted} />
      <AppText style={{ flex: 1, fontSize: 12.5, fontWeight: "600" }}>{label}</AppText>
      <ChevronRight size={14} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 13, paddingBottom: 28 },
  row: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  column: { flexDirection: "column", gap: 14, alignItems: "stretch" },
  loadingBox: { alignItems: "center", justifyContent: "center", paddingVertical: 36, gap: 8 },
  kpiGrid: {},
  mainGrid: {},
  mainCol: { flex: 1, gap: 14, minWidth: 0, width: "100%" },
  sideCol: { gap: 14, minWidth: 0, width: "100%" },
  emptyBox: { padding: 22, alignItems: "center" },
  tableHeader: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 9, borderBottomWidth: 1 },
  tableRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1 },
  compactHeader: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 9, borderBottomWidth: 1 },
  compactRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1 },
  restockRow: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 8 },
  restockIcon: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  payGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, padding: 14 },
  payTile: { borderRadius: 11, paddingHorizontal: 11, paddingVertical: 9, minWidth: 0 },
  quickBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    height: 42,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderRadius: radius.md,
    marginTop: 8,
  },
});
