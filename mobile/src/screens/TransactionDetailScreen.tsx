import React, { useRef, useState } from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AlertCircle, ArrowLeft, CheckCircle2, Printer, Share2, Trash2 } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { useTransaction, useVoidTransaction } from "../api/queries";
import { usePrinter } from "../printer/PrinterProvider";
import { AppText } from "../components/ui/Text";
import { Spinner } from "../components/ui/Spinner";
import { AppModal } from "../components/ui/AppModal";
import { Card, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Input, IconButton } from "../components/ui/Input";
import { Topbar } from "../components/ui/Topbar";
import { useToast } from "../components/ui/Toast";
import { Plate } from "../components/ui/Plate";
import {
  errorMessage,
  formatDateShort,
  formatDateTimeDot,
  formatKm,
  itemTypeLabel,
  paymentMethodLabel,
  rupiah,
} from "../lib/format";
import { buildReceiptText } from "../lib/receipt";
import type { RootStackParamList } from "../navigation/types";
import { useAuth } from "../auth/AuthContext";
import { userCan } from "../lib/permissions";

type Props = NativeStackScreenProps<RootStackParamList, "TransactionDetail">;

export function TransactionDetailScreen({ route, navigation }: Props) {
  const { transactionId } = route.params;
  const { colors } = useTheme();
  const { user } = useAuth();
  const canVoid = userCan(user, "transactions", "delete");
  const { showToast } = useToast();
  const { state: printerState } = usePrinter();
  const transaction = useTransaction(transactionId);
  const voidMutation = useVoidTransaction();
  const [voidOpen, setVoidOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [voidError, setVoidError] = useState<string | null>(null);
  const voidInFlightRef = useRef(false);

  const trx = transaction.data;

  const handleShare = async () => {
    if (!trx) return;
    try {
      await Share.share({ message: buildReceiptText(trx, printerState.paperSize) });
    } catch {
      showToast("Gagal membagikan nota.", "error");
    }
  };

  const handleVoid = async () => {
    if (voidInFlightRef.current || voidMutation.isPending) return;
    if (reason.trim().length < 3) {
      setVoidError("Alasan pembatalan minimal 3 karakter.");
      return;
    }
    setVoidError(null);
    voidInFlightRef.current = true;
    try {
      await voidMutation.mutateAsync({ id: transactionId, reason: reason.trim() });
      showToast("Transaksi berhasil dibatalkan dan stok sparepart dikembalikan.");
      setVoidOpen(false);
      setReason("");
      await transaction.refetch();
    } catch (err) {
      setVoidError(errorMessage(err));
    } finally {
      voidInFlightRef.current = false;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Topbar
        title="Detail Transaksi"
        subtitle={trx?.invoice_number ?? "Memuat nota…"}
        left={
          <IconButton accessibilityLabel="Kembali" onPress={() => navigation.goBack()} icon={<ArrowLeft size={19} color={colors.text} />} />
        }
        right={
          trx ? (
            <IconButton accessibilityLabel="Bagikan nota" onPress={handleShare} icon={<Share2 size={17} color={colors.textMuted} />} />
          ) : null
        }
      />
      {transaction.isLoading ? (
        <View style={styles.centerBox}>
          <Spinner color={colors.accent} />
        </View>
      ) : transaction.isError || !trx ? (
        <View style={{ padding: 16 }}>
          <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerSoft }}>
            <AppText color={colors.danger} weight="600">
              {errorMessage(transaction.error)}
            </AppText>
            <Button label="Muat Ulang" variant="secondary" size="sm" onPress={() => void transaction.refetch()} style={{ marginTop: 10, alignSelf: "flex-start" }} />
          </Card>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View
            style={[
              styles.banner,
              { backgroundColor: trx.status === "voided" ? colors.dangerSoft : colors.successSoft },
            ]}
          >
            <View style={[styles.bannerIcon, { backgroundColor: colors.surface }]}>
              {trx.status === "voided" ? (
                <AlertCircle size={19} color={colors.danger} />
              ) : (
                <CheckCircle2 size={19} color={colors.success} />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="bodyMedium" weight="700">
                {trx.status === "voided" ? "Transaksi Dibatalkan" : "Pembayaran Berhasil"}
              </AppText>
              <AppText style={{ fontSize: 10.5, color: colors.textMuted }}>
                {`${trx.invoice_number} · ${paymentMethodLabel(trx.payment_method)} · ${formatDateShort(trx.transacted_at)}`}
              </AppText>
            </View>
            <AppText numeric weight="700" color={trx.status === "voided" ? colors.danger : colors.success} style={{ fontSize: 16 }}>
              {rupiah(trx.total_amount)}
            </AppText>
          </View>

          {trx.status === "voided" ? (
            <View style={[styles.voidBanner, { backgroundColor: colors.dangerSoft }]}>
              <AlertCircle size={15} color={colors.danger} />
              <View style={{ flex: 1 }}>
                <AppText variant="bodyMedium" weight="700" color={colors.danger}>
                  {`Alasan pembatalan: ${trx.void_reason ?? "—"}`}
                </AppText>
                {trx.voided_at ? (
                  <AppText variant="caption" color={colors.textMuted}>
                    {`Dibatalkan ${formatDateTimeDot(trx.voided_at)}`}
                  </AppText>
                ) : null}
              </View>
            </View>
          ) : null}

          <Card padded={false}>
            <CardHeader title="Pelanggan & Kendaraan" />
            <View style={{ padding: 14, gap: 8 }}>
              <View style={styles.kv}>
                <AppText variant="caption" color={colors.textMuted} style={{ width: 92 }}>
                  Pelanggan
                </AppText>
                <AppText variant="bodyMedium" weight="600" style={{ flex: 1 }}>
                  {trx.customer?.name ?? "Walk-in"}
                </AppText>
              </View>
              {trx.customer?.phone ? (
                <View style={styles.kv}>
                  <AppText variant="caption" color={colors.textMuted} style={{ width: 92 }}>
                    No. HP
                  </AppText>
                  <AppText variant="bodyMedium" style={{ flex: 1 }}>
                    {trx.customer.phone}
                  </AppText>
                </View>
              ) : null}
              {trx.vehicle ? (
                <>
                  <View style={styles.kv}>
                    <AppText variant="caption" color={colors.textMuted} style={{ width: 92 }}>
                      Kendaraan
                    </AppText>
                    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <Plate plate={trx.vehicle.plate_number} />
                      <AppText variant="bodyMedium" weight="600">
                        {`${trx.vehicle.brand} ${trx.vehicle.model} ${trx.vehicle.year ?? ""}`.trim()}
                      </AppText>
                    </View>
                  </View>
                  <View style={styles.kv}>
                    <AppText variant="caption" color={colors.textMuted} style={{ width: 92 }}>
                      KM Servis
                    </AppText>
                    <AppText variant="bodyMedium" style={{ flex: 1 }}>
                      {formatKm(trx.odometer_km)}
                    </AppText>
                  </View>
                </>
              ) : null}
              <View style={styles.kv}>
                <AppText variant="caption" color={colors.textMuted} style={{ width: 92 }}>
                  Kasir
                </AppText>
                <AppText variant="bodyMedium" style={{ flex: 1 }}>
                  {trx.cashier?.name ?? "—"}
                </AppText>
              </View>
              <View style={styles.kv}>
                <AppText variant="caption" color={colors.textMuted} style={{ width: 92 }}>
                  Waktu
                </AppText>
                <AppText variant="bodyMedium" style={{ flex: 1 }}>
                  {formatDateTimeDot(trx.transacted_at)}
                </AppText>
              </View>
            </View>
          </Card>

          <Card padded={false}>
            <CardHeader title="Rincian Item" right={<Badge tone="muted" label={`${trx.items.length} item`} />} />
            <View style={{ paddingHorizontal: 14, paddingBottom: 6 }}>
              {trx.items.map((item, index) => (
                <View
                  key={item.id}
                  style={[
                    styles.itemRow,
                    index < trx.items.length - 1 ? { borderBottomWidth: 1, borderBottomColor: colors.border } : null,
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Badge tone={item.item_type === "service" ? "info" : "muted"} label={itemTypeLabel(item.item_type)} />
                      <AppText variant="bodyMedium" weight="600" style={{ flex: 1 }} numberOfLines={2}>
                        {item.item_name}
                      </AppText>
                    </View>
                    <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 3 }}>
                      {`${item.quantity} × ${rupiah(item.unit_price)}`}
                    </AppText>
                  </View>
                  <AppText numeric weight="700" style={{ fontSize: 13 }}>
                    {rupiah(item.line_total)}
                  </AppText>
                </View>
              ))}
            </View>
          </Card>

          <Card padded={false}>
            <CardHeader title="Ringkasan Pembayaran" />
            <View style={{ padding: 14, gap: 7 }}>
              <SummaryRow label="Subtotal" value={rupiah(trx.subtotal)} />
              {trx.discount_amount > 0 ? <SummaryRow label="Diskon" value={`-${rupiah(trx.discount_amount)}`} /> : null}
              {trx.tax_amount > 0 ? <SummaryRow label="Pajak" value={rupiah(trx.tax_amount)} /> : null}
              <View style={[styles.totalRow, { borderTopColor: colors.borderStrong }]}>
                <AppText variant="h2" weight="700">
                  Total Tagihan
                </AppText>
                <AppText numeric variant="h2" weight="700">
                  {rupiah(trx.total_amount)}
                </AppText>
              </View>
              {trx.payment_method === "cash" && (trx.rounding_adjustment ?? 0) !== 0 ? (
                <>
                  <SummaryRow
                    label="Pembulatan Tunai"
                    value={`${(trx.rounding_adjustment ?? 0) > 0 ? "+" : "-"}${rupiah(Math.abs(trx.rounding_adjustment ?? 0))}`}
                  />
                  <View style={[styles.totalRow, { borderTopColor: colors.borderStrong }]}>
                    <AppText variant="h2" weight="700">
                      Total Bayar
                    </AppText>
                    <AppText numeric variant="h2" weight="700">
                      {rupiah(trx.total_amount + (trx.rounding_adjustment ?? 0))}
                    </AppText>
                  </View>
                </>
              ) : null}
              <SummaryRow label="Metode Pembayaran" value={paymentMethodLabel(trx.payment_method)} />
              <SummaryRow
                label={trx.payment_method === "cash" ? "Tunai" : "Dibayar"}
                value={rupiah(trx.paid_amount)}
              />
              {trx.payment_method === "cash" ? <SummaryRow label="Kembalian" value={rupiah(trx.change_amount)} /> : null}
            </View>
          </Card>

          {trx.notes ? (
            <Card>
              <AppText variant="caption" color={colors.textMuted} weight="600" style={{ letterSpacing: 0.5 }}>
                CATATAN PENGERJAAN
              </AppText>
              <AppText variant="bodyMedium" style={{ marginTop: 4 }}>
                {trx.notes}
              </AppText>
            </Card>
          ) : null}

          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button
              label="Cetak Ulang Nota"
              icon={<Printer size={17} color={colors.accentContrast} />}
              onPress={() => navigation.navigate("Receipt", { transactionId: trx.id })}
              style={{ flex: 1 }}
              fullWidth
            />
          </View>
          {trx.status === "completed" && canVoid ? (
            <Button
              label="Batalkan Transaksi"
              variant="danger"
              icon={<Trash2 size={16} color={colors.dangerContrast} />}
              onPress={() => {
                setReason("");
                setVoidError(null);
                setVoidOpen(true);
              }}
              fullWidth
            />
          ) : null}
        </ScrollView>
      )}

      <AppModal visible={voidOpen} onClose={() => setVoidOpen(false)}>
            <AppText variant="h2" weight="700">
              Batalkan Transaksi
            </AppText>
            <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 4 }}>
              {`Transaksi ${trx?.invoice_number ?? ""} akan berstatus Dibatalkan dan stok sparepart dikembalikan. Tindakan ini tidak dapat diurungkan.`}
            </AppText>
            <Input
              label="Alasan Pembatalan"
              value={reason}
              onChangeText={setReason}
              placeholder="Minimal 3 karakter…"
              multiline
              error={voidError}
              style={{ marginTop: 12 }}
              testID="void-reason"
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
              <Button label="Batal" variant="secondary" onPress={() => setVoidOpen(false)} disabled={voidMutation.isPending} style={{ flex: 1 }} />
              <Button
                label="Ya, Batalkan"
                variant="danger"
                icon={<Trash2 size={15} color={colors.dangerContrast} />}
                onPress={() => void handleVoid()}
                loading={voidMutation.isPending}
                disabled={voidMutation.isPending}
                style={{ flex: 1 }}
                testID="void-confirm"
              />
            </View>
      </AppModal>
    </View>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <AppText variant="bodyMedium" color={colors.textMuted}>
        {label}
      </AppText>
      <AppText variant="bodyMedium" weight="600" numeric>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  centerBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  banner: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  bannerIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  voidBanner: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 12, padding: 12 },
  kv: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  totalRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderStyle: "dashed", paddingTop: 9, marginTop: 2 },
  modalBackdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  modalCard: { width: "100%", maxWidth: 420, borderRadius: 16, borderWidth: 1, padding: 18 },
  modalShadow: { shadowColor: "#0C1613", shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 10 },
});
