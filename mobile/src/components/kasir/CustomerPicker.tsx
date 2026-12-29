import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Check, ChevronsUpDown, Plus, Search, UserRound, X } from "lucide-react-native";
import { useTheme } from "../../theme/ThemeProvider";
import type { Vehicle } from "../../api/types";
import { AppText } from "../ui/Text";
import { Spinner } from "../../components/ui/Spinner";
import { Avatar } from "../ui/Avatar";
import { Plate } from "../ui/Plate";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { vehicleLabel } from "../../lib/format";

interface CustomerPickerProps {
  vehicles: Vehicle[];
  loading: boolean;
  selectedVehicle: Vehicle | null;
  search: string;
  onSearchChange: (value: string) => void;
  onSelectVehicle: (vehicle: Vehicle | null) => void;
  onAddCustomer: () => void;
  onAddVehicle: () => void;
  allowAddCustomer?: boolean;
  allowAddVehicle?: boolean;
}

export function CustomerPicker({
  vehicles,
  loading,
  selectedVehicle,
  search,
  onSearchChange,
  onSelectVehicle,
  onAddCustomer,
  onAddVehicle,
  allowAddCustomer = true,
  allowAddVehicle = true,
}: CustomerPickerProps) {
  const { colors, isDark } = useTheme();
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return vehicles;
    const compact = needle.replace(/[^a-z0-9]/g, "");
    return vehicles.filter((vehicle) => {
      const haystack = [
        vehicle.customer_name ?? "",
        vehicle.customer_phone ?? "",
        vehicle.plate_number,
        vehicle.plate_normalized,
        vehicle.brand,
        vehicle.model,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle) || (compact.length > 0 && vehicle.plate_normalized.includes(compact.toUpperCase()));
    });
  }, [vehicles, search]);

  const handleSelect = (vehicle: Vehicle | null) => {
    onSelectVehicle(vehicle);
    setOpen(false);
  };

  return (
    <View testID="customer-picker">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Pilih Pelanggan & Kendaraan"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((prev) => !prev)}
        style={[
          styles.trigger,
          { backgroundColor: colors.surface, borderColor: open ? colors.accent : colors.border },
          !isDark ? styles.shadow : null,
        ]}
      >
        <Avatar name={selectedVehicle?.customer_name ?? "Walk-in"} size="lg" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText style={{ fontSize: 10.5, fontWeight: "600", color: colors.textMuted }}>Pelanggan & Kendaraan</AppText>
          <AppText variant="bodyMedium" weight="700" numberOfLines={1}>
            {selectedVehicle ? (selectedVehicle.customer_name ?? "Pelanggan") : "Walk-in (Tanpa Pelanggan)"}
          </AppText>
          {selectedVehicle ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7, marginTop: 2 }}>
              <Plate plate={selectedVehicle.plate_number} />
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={{ flex: 1 }}>
                {`${vehicleLabel(selectedVehicle.brand, selectedVehicle.model, selectedVehicle.year)}${selectedVehicle.last_odometer_km !== null ? ` · ${selectedVehicle.last_odometer_km.toLocaleString("id-ID")} km` : ""}`}
              </AppText>
            </View>
          ) : (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              Pilih kendaraan untuk mengaitkan transaksi
            </AppText>
          )}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <ChevronsUpDown size={14} color={colors.accent} />
          <AppText variant="caption" weight="600" color={colors.accent}>
            {open ? "Tutup" : "Ganti"}
          </AppText>
        </View>
      </Pressable>

      {open ? (
        <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.accent }]}>
          <Input
            value={search}
            onChangeText={onSearchChange}
            placeholder="Cari plat nomor, nama, atau no. HP…"
            icon={<Search size={16} color={colors.textMuted} />}
            accessibilityLabel="Cari pelanggan atau plat nomor"
            testID="kasir-customer-search"
            rightSlot={
              search ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian" onPress={() => onSearchChange("")}>
                  <X size={16} color={colors.textMuted} />
                </Pressable>
              ) : null
            }
          />
          <View style={styles.hintRow}>
            <AppText style={{ fontSize: 11, color: colors.textMuted }}>
              {`${filtered.length} dari ${vehicles.length} kendaraan cocok`}
            </AppText>
            <AppText style={{ fontSize: 11, color: colors.textMuted }}>Pilih untuk dikaitkan ke transaksi</AppText>
          </View>

          {loading ? (
            <View style={{ paddingVertical: 14, alignItems: "center" }}>
              <Spinner color={colors.accent} />
            </View>
          ) : (
            <View style={{ gap: 6 }}>
              {filtered.slice(0, 6).map((vehicle) => {
                const selected = selectedVehicle?.id === vehicle.id;
                return (
                  <Pressable
                    key={vehicle.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Pilih ${vehicle.plate_number}`}
                    onPress={() => handleSelect(vehicle)}
                    style={[
                      styles.result,
                      {
                        borderColor: selected ? colors.accent : colors.border,
                        backgroundColor: selected ? colors.accentSoft : colors.surface,
                      },
                    ]}
                  >
                    <Avatar name={vehicle.customer_name ?? "Walk-in"} size="sm" />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="bodyMedium" weight="600" numberOfLines={1}>
                        {vehicle.customer_name ?? "Tanpa Pelanggan"}
                      </AppText>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                        <Plate plate={vehicle.plate_number} />
                        <AppText style={{ fontSize: 11, color: colors.textMuted, flex: 1 }} numberOfLines={1}>
                          {`${vehicleLabel(vehicle.brand, vehicle.model, vehicle.year)}${vehicle.customer_phone ? ` · ${vehicle.customer_phone}` : ""}`}
                        </AppText>
                      </View>
                    </View>
                    {selected ? <Check size={18} color={colors.accent} /> : null}
                  </Pressable>
                );
              })}
              {filtered.length === 0 ? (
                <View style={{ paddingVertical: 10, alignItems: "center" }}>
                  <AppText variant="caption" color={colors.textMuted}>
                    Plat/pelanggan tidak ditemukan. Tambahkan pelanggan baru di bawah.
                  </AppText>
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Gunakan Walk-in tanpa pelanggan"
                onPress={() => handleSelect(null)}
                style={[styles.result, { borderColor: selectedVehicle ? colors.border : colors.accent, borderStyle: "dashed" }]}
              >
                <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" }}>
                  <UserRound size={15} color={colors.textMuted} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyMedium" weight="600">
                    Walk-in (Tanpa Pelanggan)
                  </AppText>
                  <AppText style={{ fontSize: 11, color: colors.textMuted }}>Transaksi tanpa kait pelanggan/kendaraan</AppText>
                </View>
                {selectedVehicle === null ? <Check size={18} color={colors.accent} /> : null}
              </Pressable>
            </View>
          )}

          <View style={[styles.panelFoot, { borderTopColor: colors.border }]}>
            {allowAddCustomer ? (
              <Button label="Tambah Pelanggan Baru" variant="secondary" size="sm" icon={<Plus size={14} color={colors.text} />} onPress={onAddCustomer} />
            ) : null}
            {allowAddVehicle ? (
              <Button
                label="Tambah Kendaraan Baru"
                variant="secondary"
                size="sm"
                icon={<Plus size={14} color={colors.text} />}
                onPress={onAddVehicle}
                disabled={!selectedVehicle}
              />
            ) : null}
          </View>
          {!selectedVehicle ? (
            <AppText style={{ fontSize: 10.5, color: colors.textMuted, marginTop: 6 }}>
              Pilih pelanggan terlebih dahulu untuk menambah kendaraan baru.
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 13,
  },
  shadow: { shadowColor: "#0C1613", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  panel: { borderWidth: 1, borderTopWidth: 0, borderBottomLeftRadius: 13, borderBottomRightRadius: 13, padding: 12 },
  hintRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 8, marginBottom: 7 },
  result: { flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 9, paddingVertical: 7, borderWidth: 1, borderRadius: 10 },
  panelFoot: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10, paddingTop: 10, borderTopWidth: 1 },
});
