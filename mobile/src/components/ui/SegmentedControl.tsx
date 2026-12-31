import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { AppText } from "./Text";

export interface SegmentOption<T extends string | number> {
  label: string;
  value: T;
  count?: number;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  style,
  disabled = false,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: object;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surface2, borderColor: colors.border },
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active, disabled }}
            accessibilityLabel={option.label}
            disabled={disabled}
            onPress={() => {
              if (!disabled) onChange(option.value);
            }}
            style={[styles.item, active ? { backgroundColor: colors.surface } : null]}
          >
            <AppText style={{ fontSize: 12.5, fontWeight: "600", color: active ? colors.text : colors.textMuted }}>
              {option.label}
            </AppText>
            {option.count !== undefined ? (
              <View style={[styles.count, { backgroundColor: active ? colors.accentSoft : colors.surface2 }]}>
                <AppText style={{ fontSize: 10.5, fontWeight: "700", color: active ? colors.accent : colors.textMuted }}>{option.count}</AppText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: "row", padding: 3, gap: 2, borderRadius: 11, borderWidth: 1, alignSelf: "flex-start" },
  item: { minHeight: 34, paddingHorizontal: 12, borderRadius: 8, flexDirection: "row", alignItems: "center", gap: 6 },
  disabled: { opacity: 0.55 },
  count: { minWidth: 18, height: 18, borderRadius: 999, paddingHorizontal: 5, alignItems: "center", justifyContent: "center" },
});
