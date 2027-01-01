import React, { useCallback, useEffect, useRef } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Switch } from "@gluestack-ui/themed";
import { ArrowLeft, Bluetooth, CheckCircle2, CircleAlert, Printer, ReceiptText, Share2 } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { useTransaction } from "../api/queries";
import { usePrinter } from "../printer/PrinterProvider";
import { useAuth } from "../auth/AuthContext";
import { userCan } from "../lib/permissions";
import { AppText } from "../components/ui/Text";
import { Spinner } from "../components/ui/Spinner";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { IconButton } from "../components/ui/Input";
import { Topbar } from "../components/ui/Topbar";
import { ReceiptView } from "../components/ReceiptView";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { useToast } from "../components/ui/Toast";
import { errorMessage, formatDateTimeDot, paymentMethodLabel, rupiah } from "../lib/format";
import { buildReceiptText, type PaperSize } from "../lib/receipt";
import type { RootStackParamList } from "../navigation/types";
import { PAPER_SYNC_HELPER_TEXT, useWorkshopPaperSize } from "../printer/useWorkshopPaperSize";

type Props = NativeStackScreenProps<RootStackParamList, "Receipt">;

export function ReceiptScreen({ route, navigation }: Props) {
  const { transactionId, autoPrint } = route.params;
  const { colors } = useTheme();
  const { user } = useAuth();
  const canUpdatePaperSize = userCan(user, "settings", "update");
  const { showToast } = useToast();
  const transaction = useTransaction(transactionId);
  const { state: printerState, controller } = usePrinter();
  const { paperSize, changePaperSize } = useWorkshopPaperSize({
    onError: (message) => showToast(message, "error"),
  });
  const autoPrintedRef = useRef(false);
  const printInFlightRef = useRef(false);
  const testPrintInFlightRef = useRef(false);

  const trx = transaction.data;

  const handlePrint = useCallback(async () => {
    if (!trx || printInFlightRef.current) return;
    printInFlightRef.current = true;
    try {
      const result = await controller.printTransaction(trx);
      showToast(result.message, result.ok ? "success" : "error");
    } finally {
      printInFlightRef.current = false;
    }
  }, [controller, showToast, trx]);

  useEffect(() => {
    if (!autoPrint || !trx || autoPrintedRef.current) return;
    if (!printerState.autoPrint || !printerState.connected) return;
    autoPrintedRef.current = true;
    void handlePrint();
  }, [autoPrint, trx, printerState.autoPrint, printerState.connected, handlePrint]);

  const handleShare = async () => {
    if (!trx) return;
    try {
      await Share.share({ message: buildReceiptText(trx, paperSize) });
    } catch {
      showToast("Nota tidak dapat dibagikan di perangkat ini.", "error");
    }
  };

  const handleTestPrint = async () => {
    if (testPrintInFlightRef.current) return;
    testPrintInFlightRef.current = true;
    try {
      const result = await controller.testPrint();
      showToast(result.message, result.ok ? "success" : "error");
    } finally {
      testPrintInFlightRef.current = false;
    }
  };

  const device = printerState.device;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Topbar
        title="Nota & Printer"
        subtitle="Pratinjau nota thermal & pengaturan Bluetooth"
        left={<IconButton accessibilityLabel="Kembali" onPress={() => navigation.goBack()} icon={<ArrowLeft size={19} color={colors.text} />} />}
        right={<IconButton accessibilityLabel="Bagikan nota" onPress={handleShare} icon={<Share2 size={17} color={colors.textMuted} />} />}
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
          <View style={[styles.paidBanner, { backgroundColor: trx.status === "voided" ? colors.dangerSoft : colors.successSoft }]}>
            <View style={[styles.paidIcon, { backgroundColor: colors.surface }]}>
              {trx.status === "voided" ? (
                <CircleAlert size={18} color={colors.danger} />
              ) : (
                <CheckCircle2 size={18} color={colors.success} />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="bodyMedium" weight="700">
                {trx.status === "voided" ? "Transaksi Dibatalkan" : "Pembayaran Berhasil"}
              </AppText>
              <AppText style={{ fontSize: 10.5, color: colors.textMuted }} numberOfLines={1}>
                {`${trx.invoice_number} · ${paymentMethodLabel(trx.payment_method)} · ${formatDateTimeDot(trx.transacted_at)}`}
              </AppText>
            </View>
            <AppText numeric weight="700" color={trx.status === "voided" ? colors.danger : colors.success} style={{ fontSize: 16 }}>
              {rupiah(trx.total_amount + (trx.payment_method === "cash" ? trx.rounding_adjustment ?? 0 : 0))}
            </AppText>
          </View>

          <View style={styles.paperHead}>
            <AppText variant="bodyMedium" weight="700">
              Pratinjau Nota Thermal
            </AppText>
            <SegmentedControl<PaperSize>
              value={paperSize}
              onChange={(size) => {
                if (canUpdatePaperSize) changePaperSize(size);
              }}
              disabled={!canUpdatePaperSize}
              options={[
                { label: "58 mm", value: 58 },
                { label: "80 mm", value: 80 },
              ]}
            />
          </View>

          <View style={[styles.paperStage, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
            <ReceiptView transaction={trx} size={paperSize} />
          </View>
          <AppText style={{ fontSize: 10.5, color: colors.textMuted }}>{PAPER_SYNC_HELPER_TEXT}</AppText>
          {!canUpdatePaperSize ? (
            <AppText
              testID="receipt-paper-readonly-note"
              style={{ fontSize: 10.5, color: colors.textMuted }}
            >
              Hanya Owner yang dapat mengubah ukuran kertas. Nilai mengikuti pengaturan bengkel yang tersinkronisasi.
            </AppText>
          ) : null}

          <Card>
            <View style={styles.printerHead}>
              <View style={styles.printerTitle}>
                <View style={[styles.printerIcon, { backgroundColor: colors.accentSoft }]}>
                  <Printer size={18} color={colors.accent} />
                </View>
                <View>
                  <AppText variant="bodyMedium" weight="700">
                    Printer Thermal
                  </AppText>
                  <AppText style={{ fontSize: 10.5, color: colors.textMuted }}>Bluetooth · ESC/POS</AppText>
                </View>
              </View>
              <Badge
                tone={printerState.connected ? "success" : "warn"}
                dot
                label={printerState.connected ? "Terhubung" : "Belum Terhubung"}
              />
            </View>

            <View style={[styles.deviceRow, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
              <View style={[styles.deviceIcon, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Bluetooth size={16} color={colors.accent} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="bodyMedium" weight="600" numberOfLines={1}>
                  {device?.name ?? "Printer belum dipilih"}
                </AppText>
                <AppText mono style={{ fontSize: 10, color: colors.textMuted }} numberOfLines={1}>
                  {device ? `${device.address} · Kertas ${paperSize} mm` : `Kertas ${paperSize} mm`}
                </AppText>
              </View>
              <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Printer")}>
                <AppText variant="caption" weight="600" color={colors.accent}>
                  Ganti
                </AppText>
              </Pressable>
            </View>

            <View style={styles.switchRow}>
              <AppText variant="bodyMedium" style={{ flex: 1 }}>
                Cetak Otomatis Setelah Bayar
              </AppText>
              <Switch
                value={printerState.autoPrint}
                onValueChange={(value) => void controller.setAutoPrint(value)}
                trackColor={{ false: colors.borderStrong, true: colors.accent }}
                thumbColor="#FFFFFF"
                accessibilityLabel="Cetak otomatis setelah bayar"
              />
            </View>

            {printerState.transport === "simulated" ? (
              <View style={[styles.simNote, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
                <AppText style={{ fontSize: 10.5, color: colors.textMuted, lineHeight: 15 }}>
                  Mode simulasi (Expo Go / Jest): perintah cetak ESC/POS dicatat aman tanpa perangkat Bluetooth native.
                </AppText>
              </View>
            ) : null}

            <View style={styles.pcActions}>
              <Button
                label="Cetak Thermal"
                icon={<Printer size={17} color={colors.accentContrast} />}
                onPress={() => void handlePrint()}
                loading={printerState.printing}
                style={{ flex: 1.15 }}
                testID="print-thermal"
              />
              <Button
                label="Tes Cetak"
                variant="secondary"
                icon={<ReceiptText size={16} color={colors.text} />}
                onPress={() => void handleTestPrint()}
                disabled={printerState.printing}
                style={{ flex: 1 }}
                testID="test-print"
              />
            </View>
          </Card>

          <AppText style={{ fontSize: 10.5, color: colors.textMuted }} align="center">
            Printer Bluetooth tersimpan per perangkat kasir · Versi aplikasi v1.0
          </AppText>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centerBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 10, paddingBottom: 28 },
  paidBanner: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9 },
  paidIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  paperHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" },
  paperStage: { borderWidth: 1, borderRadius: 15, paddingHorizontal: 12, paddingTop: 16, paddingBottom: 22, alignItems: "center" },
  printerHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  printerTitle: { flexDirection: "row", alignItems: "center", gap: 9, flex: 1, minWidth: 0 },
  printerIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  deviceRow: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 9, padding: 9, borderWidth: 1, borderRadius: 11 },
  deviceIcon: { width: 32, height: 32, borderRadius: 9, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 },
  simNote: { marginTop: 9, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7 },
  pcActions: { flexDirection: "row", gap: 8, marginTop: 10 },
});
