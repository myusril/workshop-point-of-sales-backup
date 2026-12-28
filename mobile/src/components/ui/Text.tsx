import React from "react";
import { Text as GsText } from "@gluestack-ui/themed";
import type { TextStyle } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { fonts, typography } from "../../theme/tokens";

export type TextVariant = keyof typeof typography;

interface AppTextProps extends Omit<React.ComponentProps<typeof GsText>, "children" | "style"> {
  variant?: TextVariant;
  color?: string;
  mono?: boolean;
  numeric?: boolean;
  weight?: TextStyle["fontWeight"];
  align?: TextStyle["textAlign"];
  uppercase?: boolean;
  style?: TextStyle | TextStyle[];
  children?: React.ReactNode;
}

export function AppText({ variant = "body", color, mono, numeric, weight, align, uppercase, style, children, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  const base = typography[variant];
  return (
    <GsText
      {...rest}
      style={[
        base,
        { color: color ?? colors.text, fontFamily: mono ? fonts.mono : fonts.sans },
        numeric ? ({ fontVariant: ["tabular-nums"] } as TextStyle) : null,
        weight ? { fontWeight: weight } : null,
        align ? { textAlign: align } : null,
        uppercase ? { textTransform: "uppercase" } : null,
        style,
      ]}
    >
      {children}
    </GsText>
  );
}

export { AppText as Text };
