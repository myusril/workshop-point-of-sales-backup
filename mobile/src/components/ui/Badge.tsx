import React from "react";
import { StyleSheet, View } from "react-native";
import { Badge as GsBadge, BadgeText } from "@gluestack-ui/themed";
import { useTheme } from "../../theme/ThemeProvider";
import { fonts } from "../../theme/tokens";

export type BadgeTone = "success" | "warn" | "danger" | "info" | "muted";

export function Badge({ label, tone = "muted", dot, icon }: { label: string; tone?: BadgeTone; dot?: boolean; icon?: React.ReactNode }) {
  const { colors } = useTheme();
  const palette: Record<BadgeTone, { bg: string; text: string; border: string }> = {
    success: { bg: colors.successSoft, text: colors.success, border: "transparent" },
    warn: { bg: colors.warnSoft, text: colors.warn, border: colors.warnBorder },
    danger: { bg: colors.dangerSoft, text: colors.danger, border: "transparent" },
    info: { bg: colors.accentSoft, text: colors.accent, border: "transparent" },
    muted: { bg: colors.surface2, text: colors.textMuted, border: colors.border },
  };
  const tone_ = palette[tone];
  return (
    <GsBadge style={[styles.badge, { backgroundColor: tone_.bg, borderColor: tone_.border }]}>
      {dot ? <View style={[styles.dot, { backgroundColor: tone_.text }]} /> : icon}
      <BadgeText style={{ fontSize: 11, lineHeight: 14, fontWeight: "600", color: tone_.text, fontFamily: fonts.sans }} numberOfLines={1}>
        {label}
      </BadgeText>
    </GsBadge>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 23,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  dot: { width: 6, height: 6, borderRadius: 999 },
});
