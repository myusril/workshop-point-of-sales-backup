import { Platform } from "react-native";

export type ThemeMode = "light" | "dark";

export interface ThemeColors {
  bg: string;
  surface: string;
  surface2: string;
  surface3: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentContrast: string;
  accentRing: string;
  success: string;
  successSoft: string;
  warn: string;
  warnSoft: string;
  warnBorder: string;
  danger: string;
  dangerHover: string;
  dangerSoft: string;
  dangerContrast: string;
  overlay: string;
  plateBg: string;
  plateText: string;
  plateBorder: string;
  paper: string;
  paperText: string;
  paperMuted: string;
}

export const lightColors: ThemeColors = {
  bg: "#F3F5F4",
  surface: "#FFFFFF",
  surface2: "#ECF0EE",
  surface3: "#E2E8E5",
  border: "#DCE3E0",
  borderStrong: "#BCC9C4",
  text: "#0E1513",
  textMuted: "#5B6B65",
  accent: "#0F766E",
  accentHover: "#115E59",
  accentSoft: "#E3F3F0",
  accentContrast: "#FFFFFF",
  accentRing: "rgba(15, 118, 110, 0.26)",
  success: "#166534",
  successSoft: "#E7F5EB",
  warn: "#B45309",
  warnSoft: "#FDF3E1",
  warnBorder: "#F1D7A4",
  danger: "#B91C1C",
  dangerHover: "#991B1B",
  dangerSoft: "#FDECEC",
  dangerContrast: "#FFFFFF",
  overlay: "rgba(10, 18, 16, 0.48)",
  plateBg: "#0F1614",
  plateText: "#F2F6F4",
  plateBorder: "#2C3A35",
  paper: "#FFFFFF",
  paperText: "#131917",
  paperMuted: "#5A655F",
};

export const darkColors: ThemeColors = {
  bg: "#0B1110",
  surface: "#111A18",
  surface2: "#172320",
  surface3: "#1D2D29",
  border: "#22312D",
  borderStrong: "#334742",
  text: "#E7EEEB",
  textMuted: "#8EA39C",
  accent: "#2DD4BF",
  accentHover: "#5EEAD4",
  accentSoft: "#0D2B27",
  accentContrast: "#04241F",
  accentRing: "rgba(45, 212, 191, 0.32)",
  success: "#4ADE80",
  successSoft: "#0E2819",
  warn: "#FBBF24",
  warnSoft: "#2A2110",
  warnBorder: "#4A3A16",
  danger: "#F87171",
  dangerHover: "#FCA5A5",
  dangerSoft: "#2B1515",
  dangerContrast: "#2A0808",
  overlay: "rgba(0, 0, 0, 0.62)",
  plateBg: "#1B2A26",
  plateText: "#F2F6F4",
  plateBorder: "#3B504A",
  paper: "#FFFFFF",
  paperText: "#131917",
  paperMuted: "#5A655F",
};

export const typography = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: "700" as const, letterSpacing: -0.56 },
  h1: { fontSize: 22, lineHeight: 28, fontWeight: "700" as const, letterSpacing: -0.44 },
  h2: { fontSize: 16, lineHeight: 22, fontWeight: "600" as const, letterSpacing: -0.16 },
  body: { fontSize: 14, lineHeight: 20, fontWeight: "400" as const },
  bodyMedium: { fontSize: 13, lineHeight: 18, fontWeight: "500" as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "400" as const },
  micro: { fontSize: 11, lineHeight: 14, fontWeight: "600" as const, letterSpacing: 0.44, textTransform: "uppercase" as const },
};

export const radius = { sm: 6, md: 10, lg: 14, xl: 16, full: 999 };

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };

export const fonts = {
  sans: Platform.select({ ios: "System", android: "sans-serif", default: "System" }),
  mono: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
};

export const tabletBreakpoint = 768;
