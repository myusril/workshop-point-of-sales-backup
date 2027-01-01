import React, { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ArrowLeft, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { radius } from "../theme/tokens";
import { useAuth } from "../auth/AuthContext";
import { getApi } from "../api/adapter";
import { canChangeOwnPassword } from "../lib/permissions";
import { errorMessage } from "../lib/format";
import { AppText } from "../components/ui/Text";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input, IconButton } from "../components/ui/Input";
import { Topbar } from "../components/ui/Topbar";
import { useToast } from "../components/ui/Toast";
import type { RootStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "ChangePassword">;

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

type PasswordField = keyof PasswordForm;

const EMPTY_FORM: PasswordForm = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

export function ChangePasswordScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const allowed = canChangeOwnPassword(user);
  const [form, setForm] = useState<PasswordForm>(EMPTY_FORM);
  const [visible, setVisible] = useState<Record<PasswordField, boolean>>({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<PasswordField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const inFlightRef = useRef(false);

  function updateField(field: PasswordField, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    setFormError(null);
  }

  function toggleVisible(field: PasswordField) {
    setVisible((prev) => ({ ...prev, [field]: !prev[field] }));
  }

  const renderPasswordInput = ({
    field,
    label,
    placeholder,
    helper,
    icon,
    testID,
    returnKeyType,
    onSubmitEditing,
  }: {
    field: PasswordField;
    label: string;
    placeholder: string;
    helper?: string;
    icon: React.ReactNode;
    testID: string;
    returnKeyType?: "done" | "next";
    onSubmitEditing?: () => void;
  }) => (
    <Input
      label={label}
      value={form[field]}
      onChangeText={(value) => updateField(field, value)}
      placeholder={placeholder}
      icon={icon}
      error={fieldErrors[field] ?? null}
      helper={fieldErrors[field] ? null : helper}
      secureTextEntry={!visible[field]}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType={returnKeyType}
      onSubmitEditing={onSubmitEditing}
      testID={testID}
      accessibilityLabel={label}
      rightSlot={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible[field] ? `Sembunyikan ${label.toLowerCase()}` : `Tampilkan ${label.toLowerCase()}`}
          onPress={() => toggleVisible(field)}
          style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
        >
          {visible[field] ? <EyeOff size={18} color={colors.textMuted} /> : <Eye size={18} color={colors.textMuted} />}
        </Pressable>
      }
    />
  );

  const handleSubmit = async () => {
    if (inFlightRef.current || loading) return;
    const errors: Partial<Record<PasswordField, string>> = {};
    if (!form.currentPassword) errors.currentPassword = "Kata sandi saat ini wajib diisi.";
    if (!form.newPassword) errors.newPassword = "Kata sandi baru wajib diisi.";
    else if (form.newPassword.length < 8) errors.newPassword = "Kata sandi baru minimal 8 karakter.";
    if (!form.confirmPassword) errors.confirmPassword = "Konfirmasi kata sandi baru wajib diisi.";
    else if (form.confirmPassword !== form.newPassword) errors.confirmPassword = "Konfirmasi kata sandi baru tidak sesuai.";
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError(Object.values(errors)[0] ?? "Periksa kembali isian formulir.");
      return;
    }
    if (form.newPassword === form.currentPassword) {
      const message = "Kata sandi baru harus berbeda dari kata sandi saat ini.";
      setFieldErrors({ newPassword: message });
      setFormError(message);
      return;
    }
    inFlightRef.current = true;
    setLoading(true);
    setFormError(null);
    try {
      const result = await getApi().changePassword({
        current_password: form.currentPassword,
        new_password: form.newPassword,
        confirm_password: form.confirmPassword,
      });
      if (!result.changed) throw new Error("Gagal mengubah kata sandi.");
      setForm(EMPTY_FORM);
      setFieldErrors({});
      showToast("Kata sandi berhasil diubah. Silakan masuk kembali dengan kata sandi baru.", "success");
      await logout();
    } catch (err) {
      const message = errorMessage(err);
      setFormError(message);
      showToast(message, "error");
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  };

  if (!allowed) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Topbar
          title="Ubah Kata Sandi"
          subtitle="Perbarui kata sandi akun Anda"
          left={<IconButton accessibilityLabel="Kembali" onPress={() => navigation.goBack()} icon={<ArrowLeft size={19} color={colors.text} />} />}
        />
        <View style={styles.guardWrap}>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={[styles.guardIcon, { backgroundColor: colors.accentSoft }]}>
                <ShieldCheck size={19} color={colors.accent} />
              </View>
              <AppText variant="bodyMedium" weight="700" style={{ flex: 1 }}>
                Kelola lewat Akun Pengguna
              </AppText>
            </View>
            <AppText variant="bodyMedium" color={colors.textMuted} style={{ marginTop: 8 }}>
              Akun Owner atau Admin dengan akses Akun Pengguna mengubah kata sandi melalui halaman Akun Pengguna di Web
              Back-Office. Menu Ubah Kata Sandi tidak tersedia untuk peran ini.
            </AppText>
          </Card>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Topbar
        title="Ubah Kata Sandi"
        subtitle="Perbarui kata sandi akun Anda"
        left={<IconButton accessibilityLabel="Kembali" onPress={() => navigation.goBack()} icon={<ArrowLeft size={19} color={colors.text} />} />}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <View style={[styles.headIcon, { backgroundColor: colors.accentSoft }]}>
              <KeyRound size={18} color={colors.accent} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="h2" weight="700">
                Kata Sandi Akun
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                Minimal 8 karakter dan berbeda dari kata sandi saat ini.
              </AppText>
            </View>
          </View>

          <View style={{ gap: 14 }}>
            {renderPasswordInput({
              field: "currentPassword",
              label: "Kata Sandi Saat Ini",
              placeholder: "Masukkan kata sandi saat ini",
              icon: <LockKeyhole size={17} color={colors.textMuted} />,
              testID: "change-current-password",
              returnKeyType: "next",
            })}
            {renderPasswordInput({
              field: "newPassword",
              label: "Kata Sandi Baru",
              placeholder: "Minimal 8 karakter",
              helper: "Kata sandi baru harus berbeda dari kata sandi saat ini.",
              icon: <KeyRound size={17} color={colors.textMuted} />,
              testID: "change-new-password",
              returnKeyType: "next",
            })}
            {renderPasswordInput({
              field: "confirmPassword",
              label: "Konfirmasi Kata Sandi Baru",
              placeholder: "Ulangi kata sandi baru",
              icon: <ShieldCheck size={17} color={colors.textMuted} />,
              testID: "change-confirm-password",
              returnKeyType: "done",
              onSubmitEditing: () => {
                void handleSubmit();
              },
            })}
          </View>

          <View style={[styles.noteBox, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
            <ShieldCheck size={15} color={colors.accent} />
            <AppText variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
              Setelah kata sandi berhasil diubah, sesi di semua perangkat akan diakhiri dan Anda perlu masuk kembali
              menggunakan kata sandi baru.
            </AppText>
          </View>

          {formError ? (
            <View testID="change-password-error" style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
              <AppText variant="caption" color={colors.danger} weight="600">
                {formError}
              </AppText>
            </View>
          ) : null}

          <Button
            label="Simpan Kata Sandi"
            onPress={() => void handleSubmit()}
            size="lg"
            fullWidth
            loading={loading}
            disabled={loading}
            icon={<KeyRound size={18} color={colors.accentContrast} />}
            testID="change-password-submit"
            style={{ marginTop: 14 }}
          />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  guardWrap: { padding: 16 },
  guardIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  headIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  noteBox: {
    marginTop: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  errorBox: { marginTop: 12, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9 },
});
