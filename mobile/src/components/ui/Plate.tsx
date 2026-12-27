import React from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { AppText } from "./Text";
import { formatPlate } from "../../lib/format";

export function Plate({ plate, variant = "inline" }: { plate: string; variant?: "inline" | "hero" }) {
  const { colors } = useTheme();
  if (variant === "hero") {
    return (
      <View style={[styles.hero, { backgroundColor: colors.plateBg, borderColor: colors.plateBorder }]}>
        <AppText mono numeric style={styles.heroText} color={colors.plateText}>
          {formatPlate(plate)}
        </AppText>
      </View>
    );
  }
  return (
    <View style={[styles.inline, { backgroundColor: colors.plateBg, borderColor: colors.plateBorder }]}>
      <AppText mono style={styles.inlineText} color={colors.plateText}>
        {formatPlate(plate)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { height: 21, paddingHorizontal: 7, borderRadius: 5, borderWidth: 1, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  inlineText: { fontSize: 10.5, fontWeight: "600", letterSpacing: 0.4, lineHeight: 14 },
  hero: { minWidth: 200, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 9, borderWidth: 1, alignItems: "center", alignSelf: "flex-start" },
  heroText: { fontSize: 22, fontWeight: "700", letterSpacing: 1.5, lineHeight: 28 },
});
