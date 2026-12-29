import React, { useEffect, useState } from "react";
import { useRoute, type RouteProp } from "@react-navigation/native";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { History, House, UserRound, Users, type LucideIcon } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { tabletBreakpoint } from "../theme/tokens";
import { LogoMark } from "../components/LogoMark";
import { Avatar } from "../components/ui/Avatar";
import { AppText } from "../components/ui/Text";
import { useAuth } from "../auth/AuthContext";
import { userCan } from "../lib/permissions";
import { useWindowDimensions } from "../hooks/useWindowDimensions";
import type { MainTab, RootStackParamList } from "./types";
import { BerandaScreen } from "../screens/BerandaScreen";
import { CustomersScreen } from "../screens/CustomersScreen";
import { HistoryScreen } from "../screens/HistoryScreen";
import { AkunScreen } from "../screens/AkunScreen";

interface TabItem {
  key: MainTab;
  label: string;
  icon: LucideIcon;
}

const TABS: TabItem[] = [
  { key: "beranda", label: "Beranda", icon: House },
  { key: "pelanggan", label: "Pelanggan", icon: Users },
  { key: "riwayat", label: "Riwayat", icon: History },
  { key: "akun", label: "Akun", icon: UserRound },
];

export function AppShell() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<MainTab>("beranda");
  const route = useRoute<RouteProp<RootStackParamList, "Main">>();
  const requestedTab = route.params?.tab;
  const isTablet = width >= tabletBreakpoint;
  const visibleTabs = TABS.filter((item) => {
    if (item.key === "pelanggan") return userCan(user, "customers", "view");
    if (item.key === "riwayat") return userCan(user, "transactions", "view");
    return true;
  });

  useEffect(() => {
    if (!visibleTabs.some((item) => item.key === tab)) {
      setTab(visibleTabs[0]?.key ?? "beranda");
    }
  }, [tab, visibleTabs]);

  useEffect(() => {
    if (requestedTab) setTab(requestedTab);
  }, [requestedTab]);

  const renderScreen = () => {
    switch (tab) {
      case "pelanggan":
        return <CustomersScreen onOpenTab={setTab} />;
      case "riwayat":
        return <HistoryScreen onOpenTab={setTab} />;
      case "akun":
        return <AkunScreen onOpenTab={setTab} />;
      case "beranda":
      default:
        return <BerandaScreen onOpenTab={setTab} />;
    }
  };

  if (isTablet) {
    return (
      <View style={[styles.shellRow, { backgroundColor: colors.bg }]} testID="tablet-shell">
        <View
          testID="left-rail"
          style={[styles.rail, { backgroundColor: colors.surface, borderRightColor: colors.border }]}
        >
          <View testID="rail-brand" style={[styles.railBrand, { borderBottomColor: colors.border }]}>
            <LogoMark size={40} />
          </View>
          <View style={styles.railNav}>
            {visibleTabs.map((item) => {
              const active = item.key === tab;
              const Icon = item.icon;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: active }}
                  onPress={() => setTab(item.key)}
                  style={[styles.railBtn, active ? { backgroundColor: colors.accentSoft } : null]}
                >
                  {active ? <View style={[styles.railActiveBar, { backgroundColor: colors.accent }]} /> : null}
                  <Icon size={19} color={active ? colors.accent : colors.textMuted} strokeWidth={1.9} />
                  <AppText style={{ fontSize: 10, fontWeight: "600", color: active ? colors.accent : colors.textMuted }}>
                    {item.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.railFoot}>
            <Pressable accessibilityRole="button" accessibilityLabel="Profil dan Akun" onPress={() => setTab("akun")}>
              <Avatar name={user?.name ?? "Pengguna"} />
            </Pressable>
          </View>
        </View>
        <View testID="rail-content" style={styles.railContent}>{renderScreen()}</View>
      </View>
    );
  }

  return (
    <View style={[styles.phoneShell, { backgroundColor: colors.bg }]} testID="phone-shell">
      <View testID="phone-content" style={styles.phoneContent}>{renderScreen()}</View>
      <View
        testID="bottom-nav"
        style={[
          styles.bottomNav,
          { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Math.max(4, insets.bottom > 0 ? 4 : 6) },
        ]}
      >
        {visibleTabs.map((item) => {
          const active = item.key === tab;
          const Icon = item.icon;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: active }}
              onPress={() => setTab(item.key)}
              style={[styles.bnavItem, active ? { backgroundColor: colors.accentSoft } : null]}
            >
              <Icon size={19} color={active ? colors.accent : colors.textMuted} strokeWidth={1.9} />
              <AppText style={{ fontSize: 10, fontWeight: "600", color: active ? colors.accent : colors.textMuted }}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shellRow: { flex: 1, flexDirection: "row" },
  rail: { width: 78, borderRightWidth: 1, alignItems: "center" },
  railBrand: { height: 58, width: "100%", alignItems: "center", justifyContent: "center", borderBottomWidth: 1 },
  railNav: { paddingTop: 10, gap: 6, alignItems: "center", width: "100%" },
  railBtn: {
    width: 58,
    minHeight: 54,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  railActiveBar: { position: "absolute", left: 0, top: 14, bottom: 14, width: 3, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  railFoot: { marginTop: "auto", paddingBottom: 14, alignItems: "center" },
  railContent: { flex: 1, minWidth: 0 },
  phoneShell: { flex: 1 },
  phoneContent: { flex: 1, minHeight: 0 },
  bottomNav: {
    height: 62,
    borderTopWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    gap: 4,
  },
  bnavItem: { flex: 1, minHeight: 48, borderRadius: 10, alignItems: "center", justifyContent: "center", gap: 3 },
});
