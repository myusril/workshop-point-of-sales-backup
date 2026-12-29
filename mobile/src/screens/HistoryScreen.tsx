import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { History as HistoryIcon, Search } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { useTransactionsInfinite } from "../api/queries";
import { AppText } from "../components/ui/Text";
import { Spinner } from "../components/ui/Spinner";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { Plate } from "../components/ui/Plate";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { Topbar } from "../components/ui/Topbar";
import {
  errorMessage,
  formatDateTimeWib,
  paymentMethodLabel,
  rupiah,
  statusLabel,
  todayWib,
} from "../lib/format";
import type { RootStackParamList, MainTab } from "../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Period = "all" | "today" | "week";

function dateOffsetWib(daysAgo: number): string {
  const now = new Date();
  const shifted = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  return todayWib(shifted);
}

export function HistoryScreen({ onOpenTab: _onOpenTab }: { onOpenTab: (tab: MainTab) => void }) {
  void _onOpenTab;
  const { colors } = useTheme();
  const navigation = useNavigation<Nav>();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [period, setPeriod] = useState<Period>("all");
  const inFlightRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useMemo(() => {
    const q = debouncedSearch;
    if (period === "today") return { from: todayWib(), to: todayWib(), q: q || undefined };
    if (period === "week") return { from: dateOffsetWib(6), to: todayWib(), q: q || undefined };
    return { q: q || undefined };
  }, [debouncedSearch, period]);

  useEffect(() => {
    inFlightRef.current = false;
  }, [query]);

  const transactions = useTransactionsInfinite(query);
  const items = useMemo(
    () => transactions.data?.pages.flatMap((page) => page.data) ?? [],
    [transactions.data],
  );
  const total = transactions.data?.pages[0]?.meta.total ?? items.length;

  const loadNextPage = () => {
    if (
      !transactions.hasNextPage ||
      transactions.isFetchingNextPage ||
      transactions.isFetchNextPageError ||
      inFlightRef.current
    ) {
      return;
    }
    inFlightRef.current = true;
    void transactions.fetchNextPage().finally(() => {
      inFlightRef.current = false;
    });
  };

  const retryNextPage = () => {
    if (transactions.isFetchingNextPage || inFlightRef.current) return;
    inFlightRef.current = true;
    void transactions.fetchNextPage().finally(() => {
      inFlightRef.current = false;
    });
  };

  const header = (
    <View style={{ gap: 10 }}>
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="Cari nota, plat nomor, atau nama…"
        icon={<Search size={17} color={colors.textMuted} />}
        accessibilityLabel="Cari transaksi"
        testID="history-search"
      />
      <SegmentedControl<Period>
        value={period}
        onChange={setPeriod}
        options={[
          { label: "Semua", value: "all" },
          { label: "Hari Ini", value: "today" },
          { label: "7 Hari", value: "week" },
        ]}
      />
    </View>
  );

  const empty =
    transactions.isLoading ? (
      <View style={styles.centerBox}>
        <Spinner color={colors.accent} />
      </View>
    ) : transactions.isError && transactions.data === undefined ? (
      <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerSoft }}>
        <AppText color={colors.danger} weight="600">
          {errorMessage(transactions.error)}
        </AppText>
        <Button label="Coba Lagi" variant="secondary" size="sm" onPress={() => void transactions.refetch()} style={{ marginTop: 10, alignSelf: "flex-start" }} />
      </Card>
    ) : (
      <EmptyState
        icon={<HistoryIcon size={26} color={colors.accent} />}
        title="Belum ada transaksi"
        description="Transaksi yang selesai akan muncul di sini."
      />
    );

  const footer =
    items.length > 0 ? (
      <View style={{ alignItems: "center", gap: 6, marginTop: 4 }}>
        <AppText variant="caption" color={colors.textMuted}>
          {`Menampilkan ${items.length} dari ${total} transaksi`}
        </AppText>
        {transactions.isFetchingNextPage ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : null}
        {transactions.isFetchNextPageError ? (
          <Button label="Coba Lagi" variant="secondary" size="sm" onPress={retryNextPage} />
        ) : null}
        {!transactions.hasNextPage &&
        !transactions.isFetchingNextPage &&
        !transactions.isFetchNextPageError ? (
          <AppText variant="caption" color={colors.textMuted}>
            Semua transaksi telah ditampilkan
          </AppText>
        ) : null}
      </View>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Topbar title="Riwayat" subtitle="Riwayat transaksi & cetak ulang nota" />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={transactions.isRefetching} onRefresh={() => void transactions.refetch()} tintColor={colors.accent} />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        onEndReached={loadNextPage}
        onEndReachedThreshold={0.4}
        renderItem={({ item: trx }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Transaksi ${trx.invoice_number}`}
            onPress={() => navigation.navigate("TransactionDetail", { transactionId: trx.id })}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: pressed ? colors.surface2 : colors.surface,
                borderColor: colors.border,
                borderStyle: trx.status === "voided" ? "dashed" : "solid",
              },
            ]}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <View style={{ minWidth: 0, flex: 1 }}>
                <AppText mono weight="700" style={{ fontSize: 12.5 }}>
                  {trx.invoice_number}
                </AppText>
                <AppText style={{ fontSize: 10.5, color: colors.textMuted, marginTop: 2 }}>
                  {formatDateTimeWib(trx.transacted_at)}
                </AppText>
              </View>
              <Badge tone={trx.status === "voided" ? "danger" : "success"} label={statusLabel(trx.status)} />
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <AppText variant="bodyMedium" weight="600" style={{ flexShrink: 1 }} numberOfLines={1}>
                {trx.customer_name ?? "Walk-in"}
              </AppText>
              {trx.plate_number ? <Plate plate={trx.plate_number} /> : null}
              {trx.vehicle_label ? (
                <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                  {trx.vehicle_label}
                </AppText>
              ) : null}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
              <AppText variant="caption" color={colors.textMuted}>
                {`${paymentMethodLabel(trx.payment_method)} · ${trx.item_count} item${trx.cashier_name ? ` · ${trx.cashier_name}` : ""}`}
              </AppText>
              <View style={{ alignItems: "flex-end" }}>
                <AppText numeric weight="700" style={{ fontSize: 14, color: trx.status === "voided" ? colors.textMuted : colors.text }}>
                  {rupiah(trx.total_amount)}
                </AppText>
                {(trx.rounding_adjustment ?? 0) !== 0 ? (
                  <AppText style={{ fontSize: 10.5, color: colors.textMuted }}>
                    {`Bayar ${rupiah(trx.total_amount + (trx.rounding_adjustment ?? 0))}`}
                  </AppText>
                ) : null}
              </View>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10, paddingBottom: 28 },
  centerBox: { paddingVertical: 40, alignItems: "center" },
  card: { borderRadius: 14, borderWidth: 1, padding: 12 },
});
