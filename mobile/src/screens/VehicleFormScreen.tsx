import React, { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AlertCircle, ArrowLeft, Save } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { useCreateVehicle, useCustomers, useUpdateVehicle, useVehicles } from "../api/queries";
import { AppText } from "../components/ui/Text";
import { Spinner } from "../components/ui/Spinner";
import { Card } from "../components/ui/Card";
import { Input, IconButton } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { Topbar } from "../components/ui/Topbar";
import { useToast } from "../components/ui/Toast";
import { errorMessage, formatPlate, parseRupiahInput } from "../lib/format";
import type { RootStackParamList } from "../navigation/types";
import { useAuth } from "../auth/AuthContext";
import { userCan } from "../lib/permissions";

type Props = NativeStackScreenProps<RootStackParamList, "VehicleForm">;

export function VehicleFormScreen({ route, navigation }: Props) {
  const { customerId: paramCustomerId, vehicleId, presetPlate } = route.params ?? {};
  const { colors } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const isEdit = Boolean(vehicleId);
  const allowed = isEdit
    ? userCan(user, "customers", "update")
    : userCan(user, "customers", "create");

  const vehicles = useVehicles("");
  const customers = useCustomers("");
  const existing = useMemo(() => vehicles.data?.find((v) => v.id === vehicleId), [vehicles.data, vehicleId]);
  const customerId = paramCustomerId ?? existing?.customer_id;
  const customer = useMemo(() => customers.data?.find((c) => c.id === customerId), [customers.data, customerId]);

  const createVehicle = useCreateVehicle();
  const updateVehicle = useUpdateVehicle();

  const [plate, setPlate] = useState(presetPlate ?? "");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [color, setColor] = useState("");
  const [odometer, setOdometer] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const saveInFlightRef = useRef(false);

  useEffect(() => {
    if (existing && !hydrated) {
      setPlate(existing.plate_number);
      setBrand(existing.brand);
      setModel(existing.model);
      setYear(existing.year ? String(existing.year) : "");
      setColor(existing.color ?? "");
      setOdometer(existing.last_odometer_km !== null ? String(existing.last_odometer_km) : "");
      setNotes(existing.notes ?? "");
      setHydrated(true);
    }
  }, [existing, hydrated]);

  const saving = createVehicle.isPending || updateVehicle.isPending;

  const handleSave = async () => {
    if (saveInFlightRef.current || saving) return;
    if (!customerId) {
      setError("Pelanggan pemilik kendaraan belum dipilih.");
      return;
    }
    if (plate.trim().length < 4) {
      setError("Plat nomor wajib diisi dengan benar.");
      return;
    }
    if (!brand.trim() || !model.trim()) {
      setError("Merk dan model kendaraan wajib diisi.");
      return;
    }
    setError(null);
    const payload = {
      plate_number: plate.trim(),
      brand: brand.trim(),
      model: model.trim(),
      year: year.trim() ? Number.parseInt(year, 10) : null,
      color: color.trim() || null,
      last_odometer_km: odometer.trim() ? parseRupiahInput(odometer) : null,
      notes: notes.trim() || null,
    };
    saveInFlightRef.current = true;
    try {
      if (vehicleId) {
        await updateVehicle.mutateAsync({ id: vehicleId, input: payload });
        showToast("Data kendaraan berhasil diperbarui.");
      } else {
        await createVehicle.mutateAsync({ customer_id: customerId, ...payload });
        showToast(`Kendaraan ${formatPlate(plate)} berhasil ditambahkan.`);
      }
      navigation.goBack();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      saveInFlightRef.current = false;
    }
  };

  const loadingInitial = (isEdit && vehicles.isLoading) || (Boolean(customerId) && customers.isLoading);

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
        title={isEdit ? "Ubah Kendaraan" : "Tambah Kendaraan"}
        subtitle={customer ? `Pemilik: ${customer.name}` : "Lengkapi data kendaraan pelanggan"}
        left={
          <IconButton
            accessibilityLabel="Kembali"
            onPress={() => navigation.goBack()}
            icon={<ArrowLeft size={19} color={colors.text} />}
          />
        }
      />
      {loadingInitial ? (
        <View style={styles.centerBox}>
          <Spinner color={colors.accent} />
        </View>
      ) : (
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
              <Input
                label="Plat Nomor"
                value={plate}
                onChangeText={(value) => setPlate(value.toUpperCase())}
                placeholder="mis. B 1234 KJT"
                autoCapitalize="characters"
                testID="vehicle-plate"
              />
              <View style={styles.twoCol}>
                <Input label="Merk" value={brand} onChangeText={setBrand} placeholder="Toyota" autoCapitalize="words" style={{ flex: 1 }} />
                <Input label="Model" value={model} onChangeText={setModel} placeholder="Avanza" autoCapitalize="words" style={{ flex: 1 }} />
              </View>
              <View style={styles.twoCol}>
                <Input
                  label="Tahun"
                  value={year}
                  onChangeText={(value) => setYear(value.replace(/[^0-9]/g, "").slice(0, 4))}
                  placeholder="2019"
                  keyboardType="number-pad"
                  style={{ flex: 1 }}
                />
                <Input label="Warna" value={color} onChangeText={setColor} placeholder="Silver" autoCapitalize="words" style={{ flex: 1 }} />
              </View>
              <Input
                label="KM Terakhir"
                value={odometer}
                onChangeText={(value) => setOdometer(value.replace(/[^0-9]/g, ""))}
                placeholder="mis. 68000"
                keyboardType="number-pad"
              />
              <Input label="Catatan" value={notes} onChangeText={setNotes} placeholder="Opsional" multiline />
            </Card>

            <View style={styles.actions}>
              <Button label="Batal" variant="secondary" onPress={() => navigation.goBack()} disabled={saving} />
              <Button
                label={isEdit ? "Simpan Perubahan" : "Simpan Kendaraan"}
                icon={<Save size={17} color={colors.accentContrast} />}
                onPress={() => void handleSave()}
                loading={saving}
                disabled={saving}
                testID="vehicle-save"
                style={{ flex: 1 }}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centerBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  twoCol: { flexDirection: "row", gap: 10 },
  actions: { flexDirection: "row", gap: 10 },
});
