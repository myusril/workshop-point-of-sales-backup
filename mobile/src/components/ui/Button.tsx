import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { AppText } from "./Text";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  icon,
  iconRight,
  disabled,
  loading,
  fullWidth,
  accessibilityLabel,
  style,
  testID,
}: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;
  const height = size === "sm" ? 36 : size === "lg" ? 52 : 44;
  const paddingHorizontal = size === "sm" ? 11 : 16;
  const fontSize = size === "sm" ? 12.5 : size === "lg" ? 15 : 14;
  const radiusValue = size === "sm" ? 9 : size === "lg" ? 13 : 11;

  const palette: Record<ButtonVariant, { bg: string; border: string; text: string }> = {
    primary: { bg: colors.accent, border: colors.accent, text: colors.accentContrast },
    secondary: { bg: colors.surface, border: colors.border, text: colors.text },
    ghost: { bg: "transparent", border: "transparent", text: colors.textMuted },
    danger: { bg: colors.danger, border: colors.danger, text: colors.dangerContrast },
  };
  const tone = palette[variant];

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(isDisabled) }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          paddingHorizontal,
          borderRadius: radiusValue,
          backgroundColor: tone.bg,
          borderColor: tone.border,
          opacity: isDisabled ? 0.45 : pressed ? 0.85 : 1,
        },
        fullWidth ? styles.fullWidth : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={tone.text} />
      ) : icon ? (
        <View style={styles.icon}>{icon}</View>
      ) : null}
      <AppText style={{ fontSize, fontWeight: "600", color: tone.text }} numberOfLines={1}>
        {label}
      </AppText>
      {iconRight && !loading ? <View style={styles.icon}>{iconRight}</View> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
  },
  fullWidth: { width: "100%" },
  icon: { alignItems: "center", justifyContent: "center" },
});
