import React, { useEffect, useRef } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ArrowLeft, CircleAlert, Clock, Gauge, Pencil, Plus } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { radius } from "../theme/tokens";
import { useVehicleHistory } from "../api/queries";
import { AppText } from "../components/ui/Text";
import { Spinner } from "../components/ui/Spinner";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Avatar } from "../components/ui/Avatar";
import { Plate } from "../components/ui/Plate";
import { Button } from "../components/ui/Button";
import { IconButton } from "../components/ui/Input";
import { Topbar } from "../components/ui/Topbar";
import { EmptyState } from "../components/ui/EmptyState";
import {
  errorMessage,
  formatDateShort,
  formatDateTimeWib,
  formatKm,
  paymentMethodLabel,
  rupiah,
  statusLabel,
  vehicleLabel,
} from "../lib/format";
import type { RootStackParamList } from "../navigation/types";
import type { VehicleHistoryTransaction } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { userCan } from "../lib/permissions";

type Props = NativeStackScreenProps<RootStackParamList, "VehicleDetail">;

export function VehicleDetailScreen({ route, navigation }: Props) {
  const { vehicleId } = route.params;
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const canCreateTransaction = userCan(user, "transactions", "create");
  const canUpdateCustomer = userCan(user, "customers", "update");
  const inFlightRef = useRef(false);
  const history = useVehicleHistory(vehicleId);

  useEffect(() => {
    inFlightRef.current = false;
  }, [vehicleId]);

  const data = history.data?.pages[0];
  const transactions = history.data?.pages.flatMap((page) => page.transactions) ?? [];
  const totalRecords = data?.meta.total ?? transactions.length;

  const loadNextPage = () => {
    if (
      !history.hasNextPage ||
      history.isFetchingNextPage ||
      history.isFetchNextPageError ||
      inFlightRef.current
    ) {
      return;
    }
    inFlightRef.current = true;
    void history.fetchNextPage().finally(() => {
      inFlightRef.current = false;
    });
  };

  const retryNextPage = () => {
    if (history.isFetchingNextPage || inFlightRef.current) return;
    inFlightRef.current = true;
    void history.fetchNextPage().finally(() => {
      inFlightRef.current = false;
    });
  };

  const header = data ? (
    <>
      <View
        style={[
          styles.hero,
          { backgroundColor: colors.surface, borderColor: colors.border },
          !isDark ? styles.shadow : null,
        ]}
      >
        <View style={styles.heroTop}>
          <Plate plate={data.vehicle.plate_number} variant="hero" />
          <Badge tone="info" dot label={`${data.summary.total_visits} Kunjungan`} />
        </View>
        <AppText variant="h1" style={{ marginTop: 11, fontSize: 18 }}>
          {vehicleLabel(data.vehicle.brand, data.vehicle.model, data.vehicle.year)}
        </AppText>
        <View style={styles.metaRow}>
          {data.vehicle.color ? (
            <View style={styles.metaItem}>
              <View style={[styles.colorDot, { backgroundColor: colors.surface3, borderColor: colors.borderStrong }]} />
              <AppText variant="caption" color={colors.textMuted}>
                {data.vehicle.color}
              </AppText>
            </View>
          ) : null}
          <View style={styles.metaItem}>
            <Gauge size={13} color={colors.textMuted} />
            <AppText variant="caption" color={colors.textMuted}>
              {`${formatKm(data.vehicle.last_odometer_km)} terakhir`}
            </AppText>
          </View>
          {data.summary.last_visit_at ? (
            <View style={styles.metaItem}>
              <Clock size={13} color={colors.textMuted} />
              <AppText variant="caption" color={colors.textMuted}>
                {`Terakhir ${formatDateShort(data.summary.last_visit_at)}`}
              </AppText>
            </View>
          ) : null}
        </View>

        {data.vehicle.customer ? (
          <View style={[styles.ownerRow, { borderTopColor: colors.border }]}>
            <Avatar name={data.vehicle.customer.name} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="bodyMedium" weight="600" numberOfLines={1}>
                {data.vehicle.customer.name}
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {data.vehicle.customer.phone ?? "Tanpa no. HP"}
              </AppText>
            </View>
            {canUpdateCustomer ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => navigation.navigate("CustomerForm", { customerId: data.vehicle.customer?.id })}
              >
                <AppText variant="caption" weight="600" color={colors.accent}>
                  Ubah
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.statGrid}>
        <Card style={{ flex: 1 }}>
          <AppText style={{ fontSize: 11, color: colors.textMuted }}>Kunjungan Selesai</AppText>
          <AppText numeric weight="700" style={{ marginTop: 2, fontSize: 15 }}>
            {`${data.summary.total_visits} dari ${totalRecords} catatan`}
          </AppText>
        </Card>
        <Card style={{ flex: 1 }}>
          <AppText style={{ fontSize: 11, color: colors.textMuted }}>Total Belanja</AppText>
          <AppText numeric weight="700" style={{ marginTop: 2, fontSize: 15 }}>
            {rupiah(data.summary.total_spent)}
          </AppText>
        </Card>
      </View>

      {canCreateTransaction ? (
        <Button
          label="Transaksi Baru untuk Kendaraan Ini"
          fullWidth
          size="lg"
          icon={<Plus size={18} color={colors.accentContrast} />}
          onPress={() =>
            navigation.navigate("Kasir", {
              vehicleId: data.vehicle.id,
              customerId: data.vehicle.customer?.id,
            })
          }
        />
      ) : null}

      <View style={styles.sectionHead}>
        <AppText variant="bodyMedium" weight="700">
          Riwayat Pengerjaan
        </AppText>
        <AppText variant="caption" color={colors.textMuted}>
          Terbaru di atas
        </AppText>
      </View>
    </>
  ) : null;

  const footer =
    transactions.length > 0 ? (
      <View style={{ alignItems: "center", gap: 6, marginTop: 4 }}>
        <AppText variant="caption" color={colors.textMuted}>
          {`Menampilkan ${transactions.length} dari ${totalRecords} catatan`}
        </AppText>
        {history.isFetchingNextPage ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : null}
        {history.isFetchNextPageError ? (
          <Button label="Coba Lagi" variant="secondary" size="sm" onPress={retryNextPage} />
        ) : null}
        {!history.hasNextPage &&
        !history.isFetchingNextPage &&
        !history.isFetchNextPageError ? (
          <AppText variant="caption" color={colors.textMuted}>
            Semua riwayat telah ditampilkan
          </AppText>
        ) : null}
      </View>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Topbar
        title="Pelanggan & Kendaraan"
        subtitle="Detail kendaraan & riwayat pengerjaan"
        left={
          <IconButton
            accessibilityLabel="Kembali"
            onPress={() => navigation.goBack()}
            icon={<ArrowLeft size={19} color={colors.text} />}
          />
        }
        right={
          data && canUpdateCustomer ? (
            <IconButton
              accessibilityLabel="Ubah data kendaraan"
              onPress={() =>
                navigation.navigate("VehicleForm", {
                  vehicleId: data.vehicle.id,
                  customerId: data.vehicle.customer?.id,
                })
              }
              icon={<Pencil size={17} color={colors.textMuted} />}
            />
          ) : null
        }
      />
      {history.isLoading ? (
        <View style={styles.centerBox}>
          <Spinner color={colors.accent} />
        </View>
      ) : history.isError && history.data === undefined ? (
        <View style={{ padding: 16 }}>
          <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerSoft }}>
            <AppText color={colors.danger} weight="600">
              {errorMessage(history.error)}
            </AppText>
            <Button label="Muat Ulang" variant="secondary" size="sm" onPress={() => void history.refetch()} style={{ marginTop: 10, alignSelf: "flex-start" }} />
          </Card>
        </View>
      ) : !data ? (
        <View style={styles.centerBox}>
          <Spinner color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.content}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <EmptyState
              icon={<Gauge size={26} color={colors.accent} />}
              title="Belum ada riwayat transaksi"
              description="Kendaraan ini belum memiliki riwayat transaksi."
            />
          }
          ListFooterComponent={footer}
          onEndReached={loadNextPage}
          onEndReachedThreshold={0.4}
          renderItem={({ item: trx }) => (
            <Pressable
              onPress={() => navigation.navigate("TransactionDetail", { transactionId: trx.id })}
              style={({ pressed }) => [
                styles.histCard,
                {
                  backgroundColor: trx.status === "voided" ? colors.surface2 : colors.surface,
                  borderColor: colors.border,
                  borderStyle: trx.status === "voided" ? "dashed" : "solid",
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                <View style={{ minWidth: 0, flex: 1 }}>
                  <AppText variant="bodyMedium" weight="700">
                    {formatDateTimeWib(trx.transacted_at)}
                  </AppText>
                  <AppText mono style={{ fontSize: 10.5, color: colors.textMuted, marginTop: 1 }}>
                    {trx.invoice_number}
                  </AppText>
                </View>
                <View style={{ alignItems: "flex-end", gap: 2 }}>
                  <Badge tone={trx.status === "voided" ? "danger" : "success"} label={statusLabel(trx.status)} />
                  <AppText
                    numeric
                    weight="700"
                    style={{
                      fontSize: 12.5,
                      marginTop: 2,
                      color: trx.status === "voided" ? colors.textMuted : colors.text,
                      textDecorationLine: trx.status === "voided" ? "line-through" : "none",
                    }}
                  >
                    {rupiah(trx.total_amount)}
                  </AppText>
                </View>
              </View>
              <View style={styles.histMeta}>
                {trx.odometer_km !== null ? (
                  <AppText style={[styles.histMetaText, { color: colors.textMuted }]}>{`${formatKm(trx.odometer_km)}`}</AppText>
                ) : null}
                {trx.cashier_name ? (
                  <AppText style={[styles.histMetaText, { color: colors.textMuted }]}>{trx.cashier_name}</AppText>
                ) : null}
                <AppText style={[styles.histMetaText, { color: colors.textMuted }]}>
                  {paymentMethodLabel(trx.payment_method)}
                </AppText>
              </View>
              <HistoryItems trx={trx} />
              {trx.status === "voided" && trx.void_reason ? (
                <View style={[styles.voidBox, { backgroundColor: colors.dangerSoft }]}>
                  <CircleAlert size={12} color={colors.danger} />
                  <AppText style={{ fontSize: 10.5, color: colors.danger, flex: 1 }}>{`Alasan pembatalan: ${trx.void_reason}`}</AppText>
                </View>
              ) : null}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

function HistoryItems({ trx }: { trx: VehicleHistoryTransaction }) {
  const { colors } = useTheme();
  const services = trx.items.filter((item) => item.item_type === "service");
  const parts = trx.items.filter((item) => item.item_type === "part");
  if (trx.items.length === 0) return null;
  return (
    <View style={[styles.itemsBox, { borderTopColor: colors.border }]}>
      {services.length > 0 ? (
        <View style={styles.typeRow}>
          <View style={[styles.typeTag, { backgroundColor: colors.accentSoft }]}>
            <AppText style={{ fontSize: 9, fontWeight: "700", color: colors.accent }}>JASA</AppText>
          </View>
          <AppText style={{ fontSize: 11, flex: 1, color: trx.status === "voided" ? colors.textMuted : colors.text }}>
            {services.map((item) => item.item_name).join(" · ")}
          </AppText>
        </View>
      ) : null}
      {parts.length > 0 ? (
        <View style={styles.typeRow}>
          <View style={[styles.typeTag, { backgroundColor: colors.surface2 }]}>
            <AppText style={{ fontSize: 9, fontWeight: "700", color: colors.textMuted }}>SPAREPART</AppText>
          </View>
          <AppText style={{ fontSize: 11, flex: 1, color: trx.status === "voided" ? colors.textMuted : colors.text }}>
            {parts.map((item) => `${item.item_name} ×${item.quantity}`).join(" · ")}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  centerBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 10, paddingBottom: 28 },
  hero: { borderRadius: 16, borderWidth: 1, padding: 14 },
  shadow: { shadowColor: "#0C1613", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  heroTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10, flexWrap: "wrap" },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  colorDot: { width: 9, height: 9, borderRadius: 999, borderWidth: 1 },
  ownerRow: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 11, paddingTop: 10, borderTopWidth: 1 },
  statGrid: { flexDirection: "row", gap: 9 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4, paddingHorizontal: 2 },
  histCard: { borderRadius: radius.lg, borderWidth: 1, padding: 11, gap: 0 },
  histMeta: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 5 },
  histMetaText: { fontSize: 10.5 },
  itemsBox: { marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderStyle: "dashed", gap: 4 },
  typeRow: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  typeTag: { paddingHorizontal: 4, borderRadius: 4, minWidth: 44, alignItems: "center", justifyContent: "center", paddingVertical: 1 },
  voidBox: { marginTop: 6, flexDirection: "row", alignItems: "flex-start", gap: 5, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 5 },
});
