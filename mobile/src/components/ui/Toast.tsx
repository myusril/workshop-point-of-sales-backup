import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Box, HStack } from "@gluestack-ui/themed";
import { CheckCircle2, CircleAlert, Info } from "lucide-react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { AppText } from "./Text";

type ToastTone = "success" | "info" | "error";

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, tone: ToastTone = "success") => {
    setToast({ message, tone });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setToast(null);
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const value = useMemo(() => ({ showToast }), [showToast]);

  const toneColor = toast?.tone === "error" ? colors.danger : toast?.tone === "info" ? colors.textMuted : colors.accent;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <View pointerEvents="none" style={styles.layer}>
          <HStack style={[styles.toast, { backgroundColor: colors.surface, borderColor: colors.border }]} alignItems="center">
            {toast.tone === "error" ? (
              <CircleAlert size={16} color={toneColor} />
            ) : toast.tone === "info" ? (
              <Info size={16} color={toneColor} />
            ) : (
              <CheckCircle2 size={16} color={toneColor} />
            )}
            <Box style={styles.text}>
              <AppText variant="bodyMedium" weight="600" numberOfLines={3}>
                {toast.message}
              </AppText>
            </Box>
          </HStack>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast harus dipakai di dalam ToastProvider");
  return ctx;
}

const styles = StyleSheet.create({
  layer: { position: "absolute", top: 14, left: 0, right: 0, alignItems: "center", zIndex: 999, paddingHorizontal: 16 },
  toast: {
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    maxWidth: 420,
    shadowColor: "#0C1613",
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  text: { flexShrink: 1 },
});
