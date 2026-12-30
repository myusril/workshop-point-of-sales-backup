import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "var(--bg)",
        foreground: "var(--text)",
        card: "var(--surface)",
        "card-foreground": "var(--text)",
        popover: "var(--surface)",
        "popover-foreground": "var(--text)",
        primary: "var(--accent)",
        "primary-foreground": "var(--accent-contrast)",
        "primary-hover": "var(--accent-hover)",
        secondary: "var(--surface-2)",
        "secondary-foreground": "var(--text)",
        muted: "var(--surface-2)",
        "muted-foreground": "var(--text-muted)",
        accent: "var(--accent-soft)",
        "accent-foreground": "var(--accent)",
        destructive: "var(--danger)",
        "destructive-foreground": "#ffffff",
        border: "var(--border)",
        "border-strong": "var(--border-strong)",
        input: "var(--border)",
        ring: "var(--accent)",
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        success: "var(--success)",
        "success-soft": "var(--success-soft)",
        warn: "var(--warn)",
        "warn-soft": "var(--warn-soft)",
        "warn-border": "var(--warn-border)",
        danger: "var(--danger)",
        "danger-hover": "var(--danger-hover)",
        "danger-soft": "var(--danger-soft)",
        "accent-soft": "var(--accent-soft)",
        overlay: "var(--overlay)",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: {
        sm: "6px",
        DEFAULT: "10px",
        lg: "14px",
        full: "999px",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
        pop: "var(--shadow-pop)",
        dialog: "var(--shadow-pop)",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
      },
      animation: {
        "fade-in": "fade-in 150ms ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
