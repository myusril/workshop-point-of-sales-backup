import React, { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Check, Eye, EyeOff, LockKeyhole, LogIn, ShieldCheck, UserRound, Wrench } from "lucide-react-native";
import { Checkbox, CheckboxIndicator, CheckboxLabel } from "@gluestack-ui/themed";
import { useTheme } from "../theme/ThemeProvider";
import { radius } from "../theme/tokens";
import { LogoMark } from "../components/LogoMark";
import { AppText } from "../components/ui/Text";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { useToast } from "../components/ui/Toast";
import { useAuth } from "../auth/AuthContext";
import { errorMessage } from "../lib/format";

export function LoginScreen() {
  const { colors } = useTheme();
  const { login } = useAuth();
  const { showToast } = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const handleSubmit = async () => {
    if (inFlightRef.current || loading) return;
    if (!username.trim() || !password) {
      setError("Username dan kata sandi wajib diisi.");
      return;
    }
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const user = await login(username.trim(), password, remember);
      showToast(`Berhasil masuk sebagai ${user.name}.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.motifTop, { borderColor: colors.accentSoft }]} pointerEvents="none" />
        <View style={[styles.motifBottom, { borderColor: colors.accentSoft }]} pointerEvents="none" />

        <View style={styles.brandRow}>
          <LogoMark size={42} />
          <AppText style={styles.brandWord}>
            Auto<AppText style={[styles.brandWord, { color: colors.textMuted, fontWeight: "500" }]}>POS</AppText>
          </AppText>
        </View>

        <View style={styles.hero}>
          <View style={[styles.eyebrow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Wrench size={13} color={colors.accent} />
            <AppText style={{ fontSize: 11.5, fontWeight: "600", color: colors.textMuted }}>Mobile POS Bengkel</AppText>
          </View>
          <AppText variant="display" style={styles.h1}>
            Masuk ke Kasir
          </AppText>
          <AppText color={colors.textMuted} style={styles.heroText}>
            Proses servis, sparepart, dan nota thermal lebih cepat langsung dari meja kasir.
          </AppText>
        </View>

        <View style={styles.form}>
          <Input
            label="Username"
            value={username}
            onChangeText={setUsername}
            placeholder="mis. rina.kasir"
            icon={<UserRound size={17} color={colors.textMuted} />}
            autoCapitalize="none"
            returnKeyType="next"
            testID="login-username"
          />
          <Input
            label="Kata Sandi"
            value={password}
            onChangeText={setPassword}
            placeholder="Masukkan kata sandi"
            icon={<LockKeyhole size={17} color={colors.textMuted} />}
            secureTextEntry={!showPassword}
            rightSlot={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                onPress={() => setShowPassword((prev) => !prev)}
                style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
              >
                {showPassword ? <EyeOff size={18} color={colors.textMuted} /> : <Eye size={18} color={colors.textMuted} />}
              </Pressable>
            }
            returnKeyType="go"
            onSubmitEditing={() => void handleSubmit()}
            testID="login-password"
          />

          {error ? (
            <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
              <AppText variant="caption" color={colors.danger} weight="600">
                {error}
              </AppText>
            </View>
          ) : null}

          <View style={styles.rowBetween}>
            <Checkbox
              value="remember"
              isChecked={remember}
              onChange={(checked) => setRemember(checked)}
              accessibilityLabel="Ingat Perangkat Ini"
              style={styles.checkRow}
            >
              <CheckboxIndicator
                style={[
                  styles.checkbox,
                  { borderColor: remember ? colors.accent : colors.borderStrong, backgroundColor: remember ? colors.accent : "transparent" },
                ]}
              >
                {remember ? <Check size={12} color={colors.accentContrast} strokeWidth={3} /> : null}
              </CheckboxIndicator>
              <CheckboxLabel style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color: colors.textMuted }}>
                Ingat Perangkat Ini
              </CheckboxLabel>
            </Checkbox>
            <Pressable
              accessibilityRole="button"
              onPress={() => showToast("Hubungi Owner/Admin bengkel untuk mengatur ulang kata sandi.", "info")}
            >
              <AppText variant="caption" weight="600" color={colors.accent}>
                Lupa Kata Sandi?
              </AppText>
            </Pressable>
          </View>

          <Button
            label="Masuk"
            onPress={() => void handleSubmit()}
            size="lg"
            fullWidth
            loading={loading}
            disabled={loading}
            icon={<LogIn size={18} color={colors.accentContrast} />}
            testID="login-submit"
            style={{ marginTop: 8 }}
          />
        </View>

        <View style={styles.note}>
          <ShieldCheck size={15} color={colors.accent} />
          <AppText variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
            Akses terenkripsi · Sesi tersimpan aman di perangkat ini
          </AppText>
        </View>

        <View style={styles.foot}>
          <AppText variant="caption" color={colors.textMuted} align="center">
            Butuh akses? Hubungi Owner/Admin bengkel Anda.
          </AppText>
          <AppText style={[styles.micro, { color: colors.textMuted }]} align="center">
            AutoPOS · Mobile POS v1.0
          </AppText>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: 26, paddingTop: 22, paddingBottom: 24, minHeight: "100%" },
  motifTop: { position: "absolute", right: -90, top: -70, width: 260, height: 260, borderRadius: 130, borderWidth: 1 },
  motifBottom: { position: "absolute", left: -120, bottom: -110, width: 250, height: 250, borderRadius: 125, borderWidth: 1 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandWord: { fontSize: 20, fontWeight: "700", letterSpacing: -0.6 },
  hero: { marginTop: 48 },
  eyebrow: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, height: 26, paddingHorizontal: 9, borderRadius: 7, borderWidth: 1 },
  h1: { marginTop: 16, fontSize: 30, lineHeight: 34 },
  heroText: { marginTop: 10, maxWidth: 330 },
  form: { marginTop: 28, gap: 16 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: -4 },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  checkbox: { width: 16, height: 16, borderRadius: 4, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  errorBox: { borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9 },
  note: { marginTop: 18, flexDirection: "row", alignItems: "center", gap: 8 },
  foot: { marginTop: "auto", paddingTop: 28, gap: 6 },
  micro: { fontSize: 10.5, letterSpacing: 0.4 },
});
