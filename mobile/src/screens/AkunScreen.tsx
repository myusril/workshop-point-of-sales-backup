import React, { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { ChevronRight, KeyRound, LogOut, Moon, Printer, ShieldCheck, Sun, UserRound } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { useAuth } from "../auth/AuthContext";
import { canChangeOwnPassword } from "../lib/permissions";
import { usePrinter } from "../printer/PrinterProvider";
import { AppText } from "../components/ui/Text";
import { Card } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Avatar } from "../components/ui/Avatar";
import { Button } from "../components/ui/Button";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { Topbar } from "../components/ui/Topbar";
import { useToast } from "../components/ui/Toast";
import { AppModal } from "../components/ui/AppModal";
import type { RootStackParamList, MainTab } from "../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function AkunScreen({ onOpenTab: _onOpenTab }: { onOpenTab: (tab: MainTab) => void }) {
  void _onOpenTab;
  const { colors, mode, setMode } = useTheme();
  const { user, logout } = useAuth();
  const canChangePassword = canChangeOwnPassword(user);
  const { state: printerState } = usePrinter();
  const { showToast } = useToast();
  const navigation = useNavigation<Nav>();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const logoutInFlightRef = useRef(false);

  const handleLogout = async () => {
    if (logoutInFlightRef.current || loggingOut) return;
    logoutInFlightRef.current = true;
    setLoggingOut(true);
    try {
      await logout();
      showToast("Berhasil keluar dari aplikasi.", "info");
    } finally {
      logoutInFlightRef.current = false;
      setLoggingOut(false);
      setLogoutOpen(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Topbar title="Akun" subtitle="Profil, tema, & pengaturan printer" />
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Avatar name={user?.name ?? "Pengguna"} size="lg" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="h2" weight="700" numberOfLines={1}>
                {user?.name ?? "Pengguna"}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                {`@${user?.username ?? "pengguna"}`}
              </AppText>
            </View>
            <Badge tone="info" label={user?.role === "owner" ? "Owner" : "Kasir"} />
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={15} color={colors.accent} />
            <AppText variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
              Sesi aktif tersimpan aman di perangkat ini (expo-secure-store).
            </AppText>
          </View>
        </Card>

        <Card>
          <AppText variant="bodyMedium" weight="700" style={{ marginBottom: 8 }}>
            Tema Tampilan
          </AppText>
          <SegmentedControl<"light" | "dark">
            value={mode}
            onChange={(next) => setMode(next)}
            options={[
              { label: "Light", value: "light" },
              { label: "Dark", value: "dark" },
            ]}
          />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
            {mode === "dark" ? <Moon size={15} color={colors.accent} /> : <Sun size={15} color={colors.accent} />}
            <AppText variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
              {mode === "dark"
                ? "Mode gelap aktif — kontras disesuaikan untuk kasir malam."
                : "Mode terang aktif — kontras tinggi untuk pencahayaan bengkel."}
            </AppText>
          </View>
        </Card>

        {canChangePassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ubah Kata Sandi"
            testID="akun-change-password"
            onPress={() => navigation.navigate("ChangePassword")}
            style={({ pressed }) => [
              styles.linkCard,
              { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.linkIcon, { backgroundColor: colors.accentSoft }]}>
              <KeyRound size={18} color={colors.accent} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="bodyMedium" weight="700">
                Ubah Kata Sandi
              </AppText>
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                Perbarui kata sandi akun Anda
              </AppText>
            </View>
            <ChevronRight size={17} color={colors.textMuted} />
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pengaturan Printer Bluetooth"
          onPress={() => navigation.navigate("Printer")}
          style={({ pressed }) => [
            styles.linkCard,
            { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={[styles.linkIcon, { backgroundColor: colors.accentSoft }]}>
            <Printer size={18} color={colors.accent} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="bodyMedium" weight="700">
              Printer Thermal Bluetooth
            </AppText>
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {printerState.device
                ? `${printerState.device.name} · Kertas ${printerState.paperSize} mm`
                : "Belum ada printer terhubung"}
            </AppText>
          </View>
          <Badge tone={printerState.connected ? "success" : "warn"} label={printerState.connected ? "Terhubung" : "Off"} />
          <ChevronRight size={17} color={colors.textMuted} />
        </Pressable>

        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <UserRound size={16} color={colors.textMuted} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyMedium" weight="600">
                AutoPOS Mobile POS
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                Versi 1.0.0 · Industrial-Minimal · White-label
              </AppText>
            </View>
          </View>
        </Card>

        <Button
          label="Keluar dari Akun"
          variant="danger"
          icon={<LogOut size={17} color={colors.dangerContrast} />}
          onPress={() => setLogoutOpen(true)}
          fullWidth
        />
      </ScrollView>

      <AppModal visible={logoutOpen} onClose={() => setLogoutOpen(false)}>
            <AppText variant="h2" weight="700">
              Keluar dari Akun?
            </AppText>
            <AppText variant="bodyMedium" color={colors.textMuted} style={{ marginTop: 6 }}>
              Anda perlu memasukkan username dan kata sandi lagi untuk membuka kasir.
            </AppText>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
              <Button label="Batal" variant="secondary" onPress={() => setLogoutOpen(false)} disabled={loggingOut} style={{ flex: 1 }} />
              <Button
                label="Ya, Keluar"
                variant="danger"
                icon={<LogOut size={15} color={colors.dangerContrast} />}
                onPress={() => void handleLogout()}
                loading={loggingOut}
                disabled={loggingOut}
                style={{ flex: 1 }}
              />
            </View>
      </AppModal>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  divider: { height: 1, marginVertical: 12 },
  linkCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderWidth: 1, borderRadius: 14 },
  linkIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  modalBackdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  modalCard: { width: "100%", maxWidth: 420, borderRadius: 16, borderWidth: 1, padding: 18 },
});
