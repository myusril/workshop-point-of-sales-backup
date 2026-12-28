import React from "react";
import { StyleSheet } from "react-native";
import { Modal, ModalBackdrop, ModalContent } from "@gluestack-ui/themed";
import { useTheme } from "../../theme/ThemeProvider";

export function AppModal({
  visible,
  onClose,
  children,
  maxWidth = 420,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: number;
}) {
  const { colors, isDark } = useTheme();
  return (
    <Modal isOpen={visible} onClose={onClose} closeOnOverlayClick>
      <ModalBackdrop style={{ backgroundColor: colors.overlay }} />
      <ModalContent
        style={[
          styles.card,
          { maxWidth, backgroundColor: colors.surface, borderColor: colors.border },
          !isDark ? styles.shadow : null,
        ]}
      >
        {children}
      </ModalContent>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "90%",
    alignSelf: "center",
    marginTop: "auto",
    marginBottom: "auto",
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    overflow: "visible",
  },
  shadow: { shadowColor: "#0C1613", shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 10 },
});
