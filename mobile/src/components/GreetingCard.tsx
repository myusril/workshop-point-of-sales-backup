import React from "react";
import { StyleSheet, View } from "react-native";
import { CalendarDays, Printer } from "lucide-react-native";
import { useTheme } from "../theme/ThemeProvider";
import { radius } from "../theme/tokens";
import { AppText } from "./ui/Text";
import { Badge } from "./ui/Badge";
import { formatLongDate, formatTimeWib, greetingForDate } from "../lib/format";

interface GreetingCardProps {
  userName: string;
  workshopName: string;
  date?: Date;
  printerConnected: boolean;
}

export function GreetingCard({ userName, workshopName, date = new Date(), printerConnected }: GreetingCardProps) {
  const { colors, isDark } = useTheme();
  const firstName = userName.split(" ")[0] ?? userName;
  return (
    <View
      testID="greeting-card"
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, !isDark ? styles.shadow : null]}
    >
      <View style={styles.textBlock}>
        <View style={styles.eyebrowRow}>
          <CalendarDays size={14} color={colors.textMuted} />
          <AppText style={{ fontSize: 11.5, fontWeight: "600", color: colors.textMuted }}>
            {`${formatLongDate(date)} · ${formatTimeWib(date)}`}
          </AppText>
        </View>
        <AppText style={styles.title}>{`${greetingForDate(date)}, ${firstName}`}</AppText>
        <AppText variant="caption" color={colors.textMuted} style={styles.sub}>
          {`Ringkasan operasional ${workshopName} hari ini.`}
        </AppText>
      </View>
      <View testID="printer-status-row" style={styles.statusRow}>
        <Badge
          tone={printerConnected ? "success" : "warn"}
          dot
          icon={<Printer size={13} color={printerConnected ? colors.success : colors.warn} />}
          label={printerConnected ? "Printer Terhubung" : "Printer Belum Terhubung"}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: radius.xl,
    borderWidth: 1,
    flexWrap: "wrap",
  },
  shadow: { shadowColor: "#0C1613", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  textBlock: { flex: 1, minWidth: 200 },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { marginTop: 5, fontSize: 26, lineHeight: 31, fontWeight: "700", letterSpacing: -0.7 },
  sub: { marginTop: 5 },
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
});
