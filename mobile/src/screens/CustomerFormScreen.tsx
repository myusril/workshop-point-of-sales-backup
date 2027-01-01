import React, { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AlertCircle, ArrowLeft, Save } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { useCustomers, useCreateCustomer, useUpdateCustomer } from "../api/queries";
import { AppText } from "../components/ui/Text";
import { Card } from "../components/ui/Card";
import { Input, IconButton } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { Topbar } from "../components/ui/Topbar";
import { useToast } from "../components/ui/Toast";
import { errorMessage, parseRupiahInput } from "../lib/format";
import type { RootStackParamList } from "../navigation/types";
import { useAuth } from "../auth/AuthContext";
import { userCan } from "../lib/permissions";

type Props = NativeStackScreenProps<RootStackParamList, "CustomerForm">;

export function CustomerFormScreen({ route, navigation }: Props) {
  const { customerId, presetPlate } = route.params ?? {};
  const { colors } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const isEdit = Boolean(customerId);
  const allowed = isEdit
    ? userCan(user, "customers", "update")
    : userCan(user, "customers", "create");

  const customers = useCustomers("");
  const existing = useMemo(
    () => customers.data?.find((customer) => customer.id === customerId),
    [customers.data, customerId],
  );

  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [plate, setPlate] = useState(presetPlate ?? "");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [color, setColor] = useState("");
  const [odometer, setOdometer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const saveInFlightRef = useRef(false);

  useEffect(() => {
    if (existing && !hydrated) {
      setName(existing.name);
      setPhone(existing.phone ?? "");
      setNotes(existing.notes ?? "");
      setHydrated(true);
    }
  }, [existing, hydrated]);

  const saving = createCustomer.isPending || updateCustomer.isPending;

  const handleSave = async () => {
    if (saveInFlightRef.current || saving) return;
    if (name.trim().length < 2) {
      setError("Nama pelanggan wajib diisi (minimal 2 karakter).");
      return;
    }
    const withPlate = !isEdit && plate.trim().length > 0;
    if (withPlate && (brand.trim().length === 0 || model.trim().length === 0)) {
      setError("Merk dan model kendaraan wajib diisi jika plat nomor diisi.");
      return;
    }
    setError(null);
    saveInFlightRef.current = true;
    try {
      if (customerId) {
        await updateCustomer.mutateAsync({
          id: customerId,
          input: { name: name.trim(), phone: phone.trim() || null, notes: notes.trim() || null },
        });
        showToast("Data pelanggan berhasil diperbarui.");
      } else {
        await createCustomer.mutateAsync({
          name: name.trim(),
          phone: phone.trim() || null,
          notes: notes.trim() || null,
          initial_vehicle: withPlate
            ? {
                plate_number: plate.trim(),
                brand: brand.trim(),
                model: model.trim(),
                year: year.trim() ? Number.parseInt(year, 10) : null,
                color: color.trim() || null,
                last_odometer_km: odometer.trim() ? parseRupiahInput(odometer) : null,
              }
            : null,
        });
        showToast("Pelanggan baru berhasil disimpan.");
      }
      navigation.goBack();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      saveInFlightRef.current = false;
    }
  };

  if (!allowed) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Topbar
          title={isEdit ? "Ubah" : "Tambah"}
          left={
            <IconButton
              accessibilityLabel="Kembali"
              onPress={() => navigation.goBack()}
              icon={<ArrowLeft size={19} color={colors.text} />}
            />
          }
        />
        <View style={{ padding: 16 }}>
          <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerSoft }}>
            <AppText color={colors.danger} weight="600">
              Anda tidak memiliki izin untuk mengubah data pelanggan atau kendaraan.
            </AppText>
          </Card>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Topbar
        title={isEdit ? "Ubah Pelanggan" : "Tambah Pelanggan"}
        subtitle={isEdit ? "Perbarui identitas pelanggan" : "Daftarkan pelanggan baru"}
        left={
          <IconButton
            accessibilityLabel="Kembali"
            onPress={() => navigation.goBack()}
            icon={<ArrowLeft size={19} color={colors.text} />}
          />
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {error ? (
            <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
              <AlertCircle size={15} color={colors.danger} />
              <AppText variant="caption" color={colors.danger} weight="600" style={{ flex: 1 }}>
                {error}
              </AppText>
            </View>
          ) : null}

          <Card style={{ gap: 14 }}>
            <AppText variant="h2" weight="700">
              Identitas Pelanggan
            </AppText>
            <Input label="Nama Pelanggan" value={name} onChangeText={setName} placeholder="mis. Budi Santoso" autoCapitalize="words" testID="customer-name" />
            <Input label="No. HP" value={phone} onChangeText={setPhone} placeholder="mis. 0812-3456-7890" keyboardType="phone-pad" />
            <Input label="Catatan" value={notes} onChangeText={setNotes} placeholder="Opsional" multiline />
          </Card>

          {!isEdit ? (
            <Card style={{ gap: 14 }}>
              <View>
                <AppText variant="h2" weight="700">
                  Kendaraan Pertama
                </AppText>
                <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 2 }}>
                  Opsional — isi jika pelanggan membawa kendaraan saat ini.
                </AppText>
              </View>
              <Input
                label="Plat Nomor"
                value={plate}
                onChangeText={(value) => setPlate(value.toUpperCase())}
                placeholder="mis. B 1234 KJT"
                autoCapitalize="characters"
                inputStyle={{ fontVariant: ["tabular-nums"] }}
              />
              <View style={styles.twoCol}>
                <Input label="Merk" value={brand} onChangeText={setBrand} placeholder="Toyota" autoCapitalize="words" style={{ flex: 1 }} />
                <Input label="Model" value={model} onChangeText={setModel} placeholder="Avanza" autoCapitalize="words" style={{ flex: 1 }} />
              </View>
              <View style={styles.twoCol}>
                <Input label="Tahun" value={year} onChangeText={(value) => setYear(value.replace(/[^0-9]/g, "").slice(0, 4))} placeholder="2019" keyboardType="number-pad" style={{ flex: 1 }} />
                <Input label="Warna" value={color} onChangeText={setColor} placeholder="Silver" autoCapitalize="words" style={{ flex: 1 }} />
              </View>
              <Input
                label="KM Terakhir"
                value={odometer}
                onChangeText={(value) => setOdometer(value.replace(/[^0-9]/g, ""))}
                placeholder="mis. 68000"
                keyboardType="number-pad"
                helper="Kosongkan jika belum diketahui."
              />
            </Card>
          ) : null}

          <View style={styles.actions}>
            <Button label="Batal" variant="secondary" onPress={() => navigation.goBack()} disabled={saving} />
            <Button
              label={isEdit ? "Simpan Perubahan" : "Simpan Pelanggan"}
              icon={<Save size={17} color={colors.accentContrast} />}
              onPress={() => void handleSave()}
              loading={saving}
              disabled={saving}
              testID="customer-save"
              style={{ flex: 1 }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  twoCol: { flexDirection: "row", gap: 10 },
  actions: { flexDirection: "row", gap: 10 },
});
