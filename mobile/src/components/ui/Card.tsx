import React from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { Box, HStack } from "@gluestack-ui/themed";
import { useTheme } from "../../theme/ThemeProvider";
import { radius } from "../../theme/tokens";
import { AppText } from "./Text";

export function Card({ children, style, padded = true, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean; testID?: string }) {
  const { colors, isDark } = useTheme();
  return (
    <Box
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          padding: padded ? 16 : 0,
        },
        !isDark ? styles.shadow : null,
        style,
      ]}
    >
      {children}
    </Box>
  );
}

export function CardHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <HStack style={[styles.header, { borderBottomColor: colors.border }]} alignItems="center" justifyContent="space-between">
      <Box style={styles.headerTitle}>
        <AppText variant="h2" weight="700">
          {title}
        </AppText>
      </Box>
      {right}
    </HStack>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg },
  shadow: { shadowColor: "#0C1613", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  header: {
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: { flex: 1, flexDirection: "row", alignItems: "center" },
});
