import React from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { AppText } from "./Text";

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {icon ? <View style={[styles.iconWrap, { backgroundColor: colors.accentSoft }]}>{icon}</View> : null}
      <AppText variant="bodyMedium" weight="600" align="center">
        {title}
      </AppText>
      {description ? (
        <AppText variant="caption" color={colors.textMuted} align="center" style={styles.desc}>
          {description}
        </AppText>
      ) : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", paddingVertical: 28, paddingHorizontal: 16, gap: 6 },
  iconWrap: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  desc: { maxWidth: 300 },
  action: { marginTop: 8 },
});
