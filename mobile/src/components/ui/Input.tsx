import React, { useState } from "react";
import { Pressable, StyleSheet, View, type KeyboardTypeOptions, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Input as GsInput, InputField } from "@gluestack-ui/themed";
import { useTheme } from "../../theme/ThemeProvider";
import { fonts, radius, typography } from "../../theme/tokens";
import { AppText } from "./Text";

interface InputProps {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  icon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  error?: string | null;
  helper?: string | null;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  editable?: boolean;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  autoCorrect?: boolean;
  maxLength?: number;
  onBlur?: () => void;
  onFocus?: () => void;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  testID?: string;
  accessibilityLabel?: string;
  returnKeyType?: "done" | "next" | "search" | "go";
  onSubmitEditing?: () => void;
}

export function Input({
  label,
  value,
  onChangeText,
  placeholder,
  icon,
  rightSlot,
  error,
  helper,
  secureTextEntry,
  keyboardType,
  multiline,
  editable = true,
  autoCapitalize,
  autoCorrect,
  maxLength,
  onBlur,
  onFocus,
  style,
  inputStyle,
  testID,
  accessibilityLabel,
  returnKeyType,
  onSubmitEditing,
}: InputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.accent : colors.border;

  return (
    <View style={style}>
      {label ? (
        <AppText variant="bodyMedium" weight="600" style={styles.label}>
          {label}
        </AppText>
      ) : null}
      <GsInput
        style={[
          styles.field,
          multiline ? styles.fieldMultiline : null,
          {
            backgroundColor: editable ? colors.surface : colors.surface2,
            borderColor,
          },
          focused && !error ? { shadowColor: colors.accent, shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } } : null,
        ]}
      >
        {icon ? <View style={styles.icon}>{icon}</View> : null}
        <InputField
          testID={testID}
          accessibilityLabel={accessibilityLabel ?? label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={secureTextEntry}
          keyboardType={keyboardType}
          multiline={multiline}
          editable={editable}
          autoCapitalize={autoCapitalize ?? "none"}
          autoCorrect={autoCorrect ?? false}
          maxLength={maxLength}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          style={[
            styles.input,
            multiline ? styles.inputMultiline : null,
            { color: colors.text, fontFamily: fonts.sans, opacity: editable ? 1 : 0.7 },
            inputStyle,
          ]}
        />
        {rightSlot ? <View style={styles.right}>{rightSlot}</View> : null}
      </GsInput>
      {error ? (
        <AppText variant="caption" color={colors.danger} style={styles.message}>
          {error}
        </AppText>
      ) : helper ? (
        <AppText variant="caption" color={colors.textMuted} style={styles.message}>
          {helper}
        </AppText>
      ) : null}
    </View>
  );
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  size = 42,
  bordered = true,
  testID,
}: {
  icon: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel: string;
  size?: number;
  bordered?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: 11,
        borderWidth: bordered ? 1 : 0,
        borderColor: colors.border,
        backgroundColor: bordered ? colors.surface : "transparent",
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 6 },
  field: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  fieldMultiline: { minHeight: 84, alignItems: "flex-start", paddingVertical: 8 },
  icon: { marginRight: 8 },
  input: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    paddingVertical: 0,
    paddingHorizontal: 0,
    minHeight: 46,
  },
  inputMultiline: { minHeight: 68, textAlignVertical: "top", paddingTop: 2 },
  right: { marginLeft: 8 },
  message: { marginTop: 4 },
});

export const inputTypography = typography.body;
