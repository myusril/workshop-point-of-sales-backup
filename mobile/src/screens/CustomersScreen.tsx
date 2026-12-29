import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Car, ChevronRight, Pencil, Plus, Search, UserPlus, Users } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { useCustomers, useVehicles } from "../api/queries";
import { AppText } from "../components/ui/Text";
import { Spinner } from "../components/ui/Spinner";
import { Card } from "../components/ui/Card";
import { Input, IconButton } from "../components/ui/Input";
import { Avatar } from "../components/ui/Avatar";
import { Plate } from "../components/ui/Plate";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { Topbar } from "../components/ui/Topbar";
import { formatKm, vehicleLabel, errorMessage } from "../lib/format";
import type { RootStackParamList, MainTab } from "../navigation/types";
import { useAuth } from "../auth/AuthContext";
import { userCan } from "../lib/permissions";

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function CustomersScreen({ onOpenTab: _onOpenTab }: { onOpenTab: (tab: MainTab) => void }) {
  void _onOpenTab;
  const { colors } = useTheme();
  const { user } = useAuth();
  const canCreate = userCan(user, "customers", "create");
  const canUpdate = userCan(user, "customers", "update");
  const navigation = useNavigation<Nav>();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const vehicles = useVehicles(debounced);
  const customers = useCustomers(debounced);
  const loading = vehicles.isLoading || customers.isLoading;
  const error = vehicles.error ?? customers.error;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Topbar
        title="Pelanggan & Kendaraan"
        subtitle="Daftar pelanggan, kendaraan & riwayat pengerjaan"
        right={
          canCreate ? (
            <IconButton
              accessibilityLabel="Tambah Pelanggan"
              onPress={() => navigation.navigate("CustomerForm", {})}
              icon={<UserPlus size={18} color={colors.textMuted} />}
            />
          ) : null
        }
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Input
          value={search}
          onChangeText={setSearch}
          placeholder="Cari plat nomor, nama, atau no. HP…"
          icon={<Search size={17} color={colors.textMuted} />}
          accessibilityLabel="Cari pelanggan atau kendaraan"
          testID="customer-search"
        />

        {loading ? (
          <View style={styles.loadingBox}>
            <Spinner color={colors.accent} />
          </View>
        ) : error ? (
          <Card style={{ borderColor: colors.danger, backgroundColor: colors.dangerSoft }}>
            <AppText color={colors.danger} variant="bodyMedium" weight="600">
              {errorMessage(error)}
            </AppText>
            <Button
              label="Coba Lagi"
              variant="secondary"
              size="sm"
              onPress={() => {
                void vehicles.refetch();
                void customers.refetch();
              }}
              style={{ marginTop: 10, alignSelf: "flex-start" }}
            />
          </Card>
        ) : (
          <>
            <View style={styles.sectionHead}>
              <AppText variant="bodyMedium" weight="700">
                Kendaraan
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {`${vehicles.data?.length ?? 0} kendaraan`}
              </AppText>
            </View>
            {vehicles.data && vehicles.data.length > 0 ? (
              vehicles.data.map((vehicle) => (
                <Pressable
                  key={vehicle.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Detail kendaraan ${vehicle.plate_number}`}
                  onPress={() => navigation.navigate("VehicleDetail", { vehicleId: vehicle.id })}
                  style={({ pressed }) => [
                    styles.vehicleCard,
                    { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={[styles.vehicleIcon, { backgroundColor: colors.accentSoft }]}>
                    <Car size={18} color={colors.accent} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Plate plate={vehicle.plate_number} />
                    <AppText variant="bodyMedium" weight="600" numberOfLines={1} style={{ marginTop: 5 }}>
                      {vehicleLabel(vehicle.brand, vehicle.model, vehicle.year)}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                      {`${vehicle.customer_name ?? "Tanpa pemilik"} · ${formatKm(vehicle.last_odometer_km)}`}
                    </AppText>
                  </View>
                  <ChevronRight size={18} color={colors.textMuted} />
                </Pressable>
              ))
            ) : (
              <EmptyState
                icon={<Car size={26} color={colors.accent} />}
                title="Kendaraan tidak ditemukan"
                description="Ubah kata kunci atau tambahkan pelanggan & kendaraan baru."
                action={canCreate ? <Button label="Tambah Pelanggan" size="sm" icon={<Plus size={16} color={colors.accentContrast} />} onPress={() => navigation.navigate("CustomerForm", {})} /> : undefined}
              />
            )}

            <View style={[styles.sectionHead, { marginTop: 8 }]}>
              <AppText variant="bodyMedium" weight="700">
                Pelanggan
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {`${customers.data?.length ?? 0} pelanggan`}
              </AppText>
            </View>
            {customers.data && customers.data.length > 0 ? (
              customers.data.map((customer) => (
                <Card key={customer.id} style={styles.customerCard}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Avatar name={customer.name} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="bodyMedium" weight="700" numberOfLines={1}>
                        {customer.name}
                      </AppText>
                      <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                        {`${customer.phone ?? "Tanpa no. HP"} · ${customer.vehicles.length} kendaraan · ${customer.transaction_count ?? 0} transaksi`}
                      </AppText>
                    </View>
                  </View>
                  {customer.vehicles.length > 0 ? (
                    <View style={styles.chipsRow}>
                      {customer.vehicles.map((vehicle) => (
                        <Pressable key={vehicle.id} onPress={() => navigation.navigate("VehicleDetail", { vehicleId: vehicle.id })}>
                          <Plate plate={vehicle.plate_number} />
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  {canCreate || canUpdate ? (
                    <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                      {canCreate ? (
                        <Button
                          label="Tambah Kendaraan"
                          variant="secondary"
                          size="sm"
                          icon={<Plus size={15} color={colors.text} />}
                          onPress={() => navigation.navigate("VehicleForm", { customerId: customer.id })}
                        />
                      ) : null}
                      {canUpdate ? (
                        <Button
                          label="Ubah"
                          variant="secondary"
                          size="sm"
                          icon={<Pencil size={14} color={colors.text} />}
                          onPress={() => navigation.navigate("CustomerForm", { customerId: customer.id })}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </Card>
              ))
            ) : (
              <EmptyState
                icon={<Users size={26} color={colors.accent} />}
                title="Pelanggan tidak ditemukan"
                description="Coba kata kunci lain atau daftarkan pelanggan baru."
                action={canCreate ? <Button label="Tambah Pelanggan" size="sm" icon={<Plus size={16} color={colors.accentContrast} />} onPress={() => navigation.navigate("CustomerForm", {})} /> : undefined}
              />
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10, paddingBottom: 28 },
  loadingBox: { paddingVertical: 40, alignItems: "center" },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2, marginTop: 4 },
  vehicleCard: { flexDirection: "row", alignItems: "center", gap: 11, padding: 12, borderRadius: 14, borderWidth: 1 },
  vehicleIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  customerCard: { gap: 0 },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
});
