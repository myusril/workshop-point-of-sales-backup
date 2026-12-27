import React from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { AppText } from "./Text";

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const { colors } = useTheme();
  const dim = size === "sm" ? 30 : size === "lg" ? 44 : 38;
  const fontSize = size === "sm" ? 11 : size === "lg" ? 13 : 12;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const label = parts.length > 1 ? `${(parts[0] ?? "?").charAt(0)}${(parts[1] ?? "").charAt(0)}` : name.slice(0, 2);
  return (
    <View style={[styles.avatar, { width: dim, height: dim, borderRadius: size === "sm" ? 9 : 12, backgroundColor: colors.accentSoft }]}>
      <AppText style={{ fontSize, fontWeight: "700", color: colors.accent, letterSpacing: 0.2 }}>{label.toUpperCase()}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: "center", justifyContent: "center" },
});
