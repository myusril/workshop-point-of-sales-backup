import React, { useRef } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Switch } from "@gluestack-ui/themed";
import { ArrowLeft, Bluetooth, Check, Printer, ReceiptText, RefreshCw, Unplug } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { usePrinter } from "../printer/PrinterProvider";
import { useAuth } from "../auth/AuthContext";
import { userCan } from "../lib/permissions";
import { AppText } from "../components/ui/Text";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { IconButton } from "../components/ui/Input";
import { Topbar } from "../components/ui/Topbar";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { EmptyState } from "../components/ui/EmptyState";
import { useToast } from "../components/ui/Toast";
import type { PaperSize } from "../lib/receipt";
import { PAPER_SYNC_HELPER_TEXT, useWorkshopPaperSize } from "../printer/useWorkshopPaperSize";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "Printer">;

export function PrinterScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const canUpdatePaperSize = userCan(user, "settings", "update");
  const { showToast } = useToast();
  const { state, controller } = usePrinter();
  const { paperSize, changePaperSize, isSaving } = useWorkshopPaperSize({
    onSaved: (size) => showToast(`Ukuran kertas ${size} mm disimpan dan tersinkronisasi.`),
    onError: (message) => showToast(message, "error"),
  });
  const scanInFlightRef = useRef(false);
  const connectInFlightRef = useRef(false);
  const testInFlightRef = useRef(false);
  const disconnectInFlightRef = useRef(false);

  const handlePaperChange = (size: PaperSize) => {
    if (!canUpdatePaperSize || isSaving) return;
    changePaperSize(size);
  };

  const handleConnect = async (deviceId: string) => {
    if (connectInFlightRef.current) return;
    const device = state.devices.find((item) => item.id === deviceId);
    if (!device) return;
    connectInFlightRef.current = true;
    try {
      await controller.connect(device);
      showToast(`Printer ${device.name} dipilih.`);
    } finally {
      connectInFlightRef.current = false;
    }
  };

  const handleDisconnect = async () => {
    if (disconnectInFlightRef.current) return;
    disconnectInFlightRef.current = true;
    try {
      await controller.disconnect();
      showToast("Printer diputuskan.", "info");
    } finally {
      disconnectInFlightRef.current = false;
    }
  };

  const handleScan = async () => {
    if (scanInFlightRef.current) return;
    scanInFlightRef.current = true;
    try {
      const devices = await controller.refreshDevices();
      showToast(`Pemindaian selesai · ${devices.length} printer ditemukan.`, "info");
    } finally {
      scanInFlightRef.current = false;
    }
  };

  const handleTest = async () => {
    if (testInFlightRef.current) return;
    testInFlightRef.current = true;
    try {
      const result = await controller.testPrint();
      showToast(result.message, result.ok ? "success" : "error");
    } finally {
      testInFlightRef.current = false;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Topbar
        title="Pengaturan Printer"
        subtitle="Bluetooth thermal ESC/POS 58mm / 80mm"
        left={<IconButton accessibilityLabel="Kembali" onPress={() => navigation.goBack()} icon={<ArrowLeft size={19} color={colors.text} />} />}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={[styles.iconBox, { backgroundColor: colors.accentSoft }]}>
              <Printer size={20} color={colors.accent} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="h2" weight="700">
                {state.device?.name ?? "Printer Thermal"}
              </AppText>
              <AppText style={{ fontSize: 10.5, color: colors.textMuted }}>
                {state.transport === "simulated" ? "Bluetooth · ESC/POS · Mode simulasi" : "Bluetooth · ESC/POS native"}
              </AppText>
            </View>
            <Badge tone={state.connected ? "success" : "warn"} dot label={state.connected ? "Terhubung" : "Belum Terhubung"} />
          </View>

          {state.device ? (
            <View style={[styles.deviceRow, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
              <Bluetooth size={16} color={colors.accent} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="bodyMedium" weight="600" numberOfLines={1}>
                  {state.device.name}
                </AppText>
                <AppText mono style={{ fontSize: 10, color: colors.textMuted }}>
                  {`${state.device.address} · Kertas ${paperSize} mm`}
                </AppText>
              </View>
              {state.connected ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Putuskan printer"
                  onPress={() => void handleDisconnect()}
                  style={{ flexDirection: "row", alignItems: "center", gap: 4, padding: 4 }}
                >
                  <Unplug size={14} color={colors.danger} />
                  <AppText variant="caption" weight="600" color={colors.danger}>
                    Putuskan
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {state.transport === "simulated" ? (
            <View style={[styles.noteBox, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
              <AppText style={{ fontSize: 11, color: colors.textMuted, lineHeight: 16 }}>
                Expo Go / Jest tidak memuat modul Bluetooth native, sehingga aplikasi otomatis memakai printer simulasi dan
                perintah ESC/POS tetap aman dikirim tanpa crash. Pada development build / build native (expo run:android,
                eas build --profile development), modul @ricka7x/expo-thermal-printer aktif dan dapat memindai, menghubungkan,
                serta mencetak ke printer thermal Bluetooth nyata. Di Android, pasangkan printer sekali lewat pengaturan
                Bluetooth perangkat; di iOS, printer harus mendukung BLE.
              </AppText>
            </View>
          ) : null}
        </Card>

        <Card>
          <AppText variant="bodyMedium" weight="700" style={{ marginBottom: 8 }}>
            Ukuran Kertas Thermal
          </AppText>
          <SegmentedControl<PaperSize>
            value={paperSize}
            onChange={handlePaperChange}
            disabled={!canUpdatePaperSize}
            options={[
              { label: "58 mm", value: 58 },
              { label: "80 mm", value: 80 },
            ]}
          />
          <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 8 }}>
            {paperSize === 58
              ? "58 mm — 32 karakter per baris, cocok untuk printer saku."
              : "80 mm — 46 karakter per baris, cocok untuk printer kasir standar."}
            {isSaving ? " Menyimpan…" : ""}
          </AppText>
          {!canUpdatePaperSize ? (
            <AppText
              testID="paper-size-readonly-note"
              variant="caption"
              color={colors.textMuted}
              style={{ marginTop: 6 }}
            >
              Hanya Owner yang dapat mengubah ukuran kertas. Perubahan dari web tetap tersinkronisasi otomatis ke perangkat ini.
            </AppText>
          ) : null}
          <View
            style={[
              styles.syncNote,
              { backgroundColor: colors.surface2, borderColor: colors.border },
            ]}
          >
            <AppText style={{ fontSize: 11, color: colors.textMuted, lineHeight: 16 }}>
              {PAPER_SYNC_HELPER_TEXT}
            </AppText>
          </View>
        </Card>

        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
            <AppText variant="bodyMedium" weight="700">
              Perangkat Bluetooth
            </AppText>
            <Button
              label="Pindai Ulang"
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={14} color={colors.text} />}
              onPress={() => void handleScan()}
              loading={state.connecting}
            />
          </View>

          {state.devices.length === 0 ? (
            <EmptyState
              icon={<Bluetooth size={26} color={colors.accent} />}
              title="Belum ada printer"
              description="Pastikan printer thermal Bluetooth sudah di-pair di pengaturan perangkat, lalu pindai ulang."
            />
          ) : (
            state.devices.map((device) => {
              const selected = state.device?.id === device.id;
              return (
                <Pressable
                  key={device.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Pilih printer ${device.name}`}
                  onPress={() => void handleConnect(device.id)}
                  style={[
                    styles.listRow,
                    {
                      borderColor: selected ? colors.accent : colors.border,
                      backgroundColor: selected ? colors.accentSoft : colors.surface,
                    },
                  ]}
                >
                  <View style={[styles.listIcon, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Bluetooth size={16} color={colors.accent} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="bodyMedium" weight="600" numberOfLines={1}>
                      {device.name}
                    </AppText>
                    <AppText style={{ fontSize: 10.5, color: colors.textMuted }} numberOfLines={1}>
                      {`${device.address}${device.simulated ? " · Simulasi" : device.paired === false ? " · Siap dihubungkan" : " · Siap dipakai"}`}
                    </AppText>
                  </View>
                  {selected ? <Check size={18} color={colors.accent} /> : null}
                </Pressable>
              );
            })
          )}
        </Card>

        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <AppText variant="bodyMedium" style={{ flex: 1 }}>
              Cetak Otomatis Setelah Bayar
            </AppText>
            <Switch
              value={state.autoPrint}
              onValueChange={(value) => void controller.setAutoPrint(value)}
              trackColor={{ false: colors.borderStrong, true: colors.accent }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Cetak otomatis setelah bayar"
            />
          </View>
          <Button
            label="Tes Cetak"
            variant="secondary"
            icon={<ReceiptText size={16} color={colors.text} />}
            onPress={() => void handleTest()}
            loading={state.printing}
            fullWidth
            style={{ marginTop: 12 }}
            testID="printer-test-print"
          />
          {state.lastMessage ? (
            <AppText variant="caption" color={state.error ? colors.danger : colors.textMuted} style={{ marginTop: 8 }}>
              {state.lastMessage}
            </AppText>
          ) : null}
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  deviceRow: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 10, padding: 9, borderWidth: 1, borderRadius: 11 },
  noteBox: { marginTop: 10, borderWidth: 1, borderRadius: 10, padding: 10 },
  listRow: { flexDirection: "row", alignItems: "center", gap: 9, padding: 9, borderWidth: 1, borderRadius: 11, marginTop: 7 },
  syncNote: { marginTop: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  listIcon: { width: 32, height: 32, borderRadius: 9, alignItems: "center", justifyContent: "center", borderWidth: 1 },
});
